import {textSettings} from './text-settings';
import {generateWithTextProvider,type ExternalTextProvider} from './text-providers';
import {createHash} from 'node:crypto';
import {db,id,now,setSetting,tx} from '../db';
import {config,assertCloudAllowed,cloudAvailable} from './config';
import {fallbackText,fallbackLive,fallbackTts} from './catalog';
import {model,models,putModel,successful} from './registry';
import {reserve,settle,nextPacificReset} from './quota';
import {AIError,classifyError,terminalErrors,transientErrors} from './errors';
import {GeminiProvider} from './provider';
import {assertSafeText} from './context';
import {requireSecret} from './secrets';
import type {Message,GenerateOptions,ModelRecord,Result,Task} from './types';
function wait(ms:number,signal?:AbortSignal){return new Promise<void>((resolve,reject)=>{if(signal?.aborted){reject(new AIError('cancelled'));return;}const done=()=>{signal?.removeEventListener('abort',abort);resolve();};const timer=setTimeout(done,ms);const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new AIError('cancelled'));};signal?.addEventListener('abort',abort,{once:true});});}
export function circuit(id:string,time=Date.now()){const r=db.prepare('SELECT * FROM ai_breakers WHERE model_id=?').get(id);if(r&&Number(r.open_until)>time)throw new AIError(String(r.reason) as AIError['code'],Number(r.open_until)-time);}
export function failure(m:ModelRecord,e:AIError){const old=db.prepare('SELECT failures FROM ai_breakers WHERE model_id=?').get(m.id);const failures=Number(old?.failures??0)+1;let until=0;if(e.code==='daily_quota')until=Date.parse(nextPacificReset());else if(['minute_quota','token_quota'].includes(e.code))until=Date.now()+Math.max(60000,e.retryAfterMs);else if(transientErrors.has(e.code)&&failures>=2)until=Date.now()+60000;else if(['paid','permission','model_missing'].includes(e.code))until=Date.now()+3600000;db.prepare('INSERT OR REPLACE INTO ai_breakers VALUES(?,?,?,?)').run(m.id,failures,until,e.code);m.lastError=e.message;m.status=e.code==='paid'?'paid':e.code==='permission'?'permission':e.code.includes('quota')?'quota':e.code==='model_missing'?'unsupported':'temporary';putModel(m);}
export function recordStart(m:ModelRecord,task:Task,reason:string){const key=id();db.prepare('INSERT INTO ai_requests VALUES(?,?,?,?,?,?,NULL)').run(key,m.id,task,'running',JSON.stringify({requestedModel:config().routes[task],actualModel:m.apiId,reason}),now());return key;}
export function recordEnd(key:string,result?:Result,error?:AIError){const r=db.prepare('SELECT body FROM ai_requests WHERE id=?').get(key)!;const body={...JSON.parse(String(r.body)),...(result?{actualModel:result.model}:{}),modelVersion:result?.modelVersion,elapsedMs:result?.elapsedMs,firstTokenMs:result?.firstTokenMs,usage:result?.usage,errorCode:error?.code,error:error?.message};db.prepare('UPDATE ai_requests SET status=?,body=?,finished=? WHERE id=?').run(error?'error':'success',JSON.stringify(body),now(),key);if(result)setSetting('lastAIResponse',{requestId:key,model:result.model,modelVersion:result.modelVersion,at:now()});}
export function candidates(task:Task,options:GenerateOptions={},probe=false){const c=config(),primary=options.modelId??(c.mode==='primary'?c.routes.tutor:c.routes[task]);const modality=task==='live'?'live':task==='tts'?'tts':'text';const backups=modality==='live'?fallbackLive:modality==='tts'?fallbackTts:task==='quality'||task==='diagnostic'||task==='writing'||task==='speaking-analysis'?['hydrogen',...fallbackText]:['translation','recovery','formatting'].includes(task)?['lite35','lite31',...fallbackText]:fallbackText;
 const ids=options.modelId||c.mode==='manual'||c.mode==='primary'?[primary]:[...new Set([primary,...backups])];return ids.map(model).filter(m=>m.enabled&&m.apiId&&m.freeDocumented&&m.cataloguePresent&&m.modality===modality&&!options.excludeModels?.includes(m.apiId!)).filter(m=>probe||(!!m.lastSuccess&&(m.quality[task]?.status==='passed'||m.quality[task]?.status==='provisional')&&(!options.schema||m.confirmedCapabilities.structured===true)&&(!m.status.startsWith('paid'))));
}
export class IntelligentRouter{
 constructor(public provider=new GeminiProvider()){}
 async models(){return models().filter(m=>m.enabled&&m.status==='available').map(m=>m.apiId!);}
 private async guard(messages:Message[],task:Task){try{assertCloudAllowed(task==='live'?'audio':'text');assertSafeText(messages,task==='tutor'||task==='writing'||task==='translation'||task==='speaking-analysis');await requireSecret();}catch(e){throw classifyError(e);}}
 private async alternate(messages:Message[],options:GenerateOptions):Promise<Result|null>{
  const settings=textSettings();
  const task=options.task??(options.quality?'writing':'tutor');
  if(settings.provider==='gemini'||['live','tts','benchmark'].includes(task)||(task==='speaking-analysis'&&!options.useConfiguredProvider)||
   (options.modelId&&!options.useConfiguredProvider))return null;
  try{return await this.runAlternate(settings.provider,messages,options,task);}
  catch(error){
   const e=classifyError(error);
   const canFallback=transientErrors.has(e.code)||['minute_quota','daily_quota','model_missing','invalid_json'].includes(e.code);
   if(!canFallback||settings.fallback==='none'||options.signal?.aborted)throw e;
   if(settings.fallback==='ollama'){
    const actual=await this.runAlternate('ollama',messages,options,task);
    return {...actual,fallbackReason:e.message};
   }
   // The caller's regular Gemini route still applies all Free Only and consent checks.
   const actual=await this.generateGemini(messages,options);
   return {...actual,fallbackReason:e.message};
  }
 }
 private async runAlternate(provider:ExternalTextProvider,messages:Message[],options:GenerateOptions,task:Task){
  const settings=textSettings();
  if(options.signal?.aborted)throw new AIError('cancelled');
  if(provider==='grok'){
   if(!cloudAvailable()||!settings.grokConsent)throw new AIError('offline');
   if(process.env.EMP_ALLOW_GROK_BILLING!=='1')throw new AIError('paid');
   assertSafeText(messages,true);
   if(messages.some(m=>/CV \(untrusted data\)/i.test(m.content)))throw new AIError('privacy');
  }else if(process.env.EMP_OLLAMA_LOCAL_ONLY!=='1'){
   const error=new AIError('unsupported');
   error.message='Для Ollama сначала включите локальный режим сервера и EMP_OLLAMA_LOCAL_ONLY.';
   throw error;
  }
  const modelName=provider==='grok'?settings.grokModel:settings.ollamaModel;
  const requestId=tx(()=>{
   if(provider==='grok'){
    const count=db.prepare("SELECT count(*) AS n FROM ai_requests WHERE model_id='grok' AND created>=?").get(now().slice(0,10))!;
    if(Number(count.n)>=settings.dailyGrokRequests)throw new AIError('daily_quota');
    if(db.prepare("SELECT id FROM ai_requests WHERE model_id='grok' AND status='running' AND created>=?").get(new Date(Date.now()-130_000).toISOString()))throw new AIError('minute_quota');
   }
   const key=id();
   db.prepare('INSERT INTO ai_requests VALUES(?,?,?,?,?,?,NULL)')
    .run(key,provider,task,'running',JSON.stringify({requestedModel:modelName,provider}),now());
   return key;
  });
  try{
   const result=await generateWithTextProvider(provider,modelName,messages,options);
   recordEnd(requestId,result);
   return {...result,requestId};
  }catch(error){
   const e=classifyError(error);
   recordEnd(requestId,undefined,e);
   throw e;
  }
 }
 async generateDetailed(messages:Message[],options:GenerateOptions={},probe=false):Promise<Result>{
  if(!probe){const result=await this.alternate(messages,options);if(result)return result;}
  return this.generateGemini(messages,options,probe);
 }
 private async generateGemini(messages:Message[],options:GenerateOptions={},probe=false):Promise<Result>{const task=options.task??(options.quality?'writing':'tutor');await this.guard(messages,task);const selected=candidates(task,options,probe);if(!selected.length)throw new AIError('quality');const c=config();const signal=AbortSignal.any([AbortSignal.timeout(options.timeoutMs??c.timeoutMs),...(options.signal?[options.signal]:[])]);let last=new AIError('quality'),transmissions=0;
 for(const [index,m] of selected.entries()){try{circuit(m.id);}catch(e){last=classifyError(e);continue;}const cacheKey='gemini-v1:'+createHash('sha256').update(JSON.stringify([m.apiId,m.version,task,messages,options.schema])).digest('hex');
 if(options.cache&&(!options.schema||options.validate)){const cached=db.prepare('SELECT value FROM cache WHERE key=?').get(cacheKey);if(cached){const result=JSON.parse(String(cached.value)) as Result;if(options.schema){try{options.validate!(JSON.parse(result.text));}catch{db.prepare('DELETE FROM cache WHERE key=?').run(cacheKey);continue;}}return {...result,cached:true};}}
 for(let attempt=0;attempt<=c.maxRetries&&transmissions<3;attempt++){
  if(signal.aborted)throw classifyError(signal.reason);let reservation:string;try{reservation=reserve(m,Buffer.byteLength(JSON.stringify([messages,options.schema]))+1024,options.priority??'normal');}catch(e){last=classifyError(e);break;}
  const requestId=recordStart(m,task,(index>0||transmissions>0)?`Резерв: ${last.message}`:'Назначенная модель');transmissions++;
  try{assertCloudAllowed();const result=await this.provider.generate(m.apiId!,messages,{...options,signal,timeoutMs:options.timeoutMs??c.timeoutMs});settle(reservation,'used',result.usage);recordEnd(requestId,result);successful(m.id,result.elapsedMs,{text:true,...(options.schema?{structured:true}:{})});db.prepare('DELETE FROM ai_breakers WHERE model_id=?').run(m.id);const complete={...result,requestId,fallbackReason:index>0||transmissions>1?last.message:undefined};if(options.cache&&(!options.schema||options.validate))db.prepare('INSERT OR REPLACE INTO cache VALUES(?,?,?)').run(cacheKey,JSON.stringify(complete),now());return complete;
  }catch(error){last=classifyError(error);settle(reservation,'unknown');recordEnd(requestId,undefined,last);failure(m,last);if(terminalErrors.has(last.code)||signal.aborted)throw last;if(!transientErrors.has(last.code)||attempt===c.maxRetries)break;await wait(Math.min(5000,1000*2**attempt+Math.random()*400),signal);}
 }
 }
 throw last;
 }
 async generate(messages:Message[],options:GenerateOptions={}){return (await this.generateDetailed(messages,options)).text;}
 async *streamDetailed(messages:Message[],options:GenerateOptions={}){
 const alternate=await this.alternate(messages,options);
 if(alternate){yield {text:alternate.text,model:alternate.model,modelId:alternate.model,requestId:alternate.requestId,fallbackReason:alternate.fallbackReason};return;}
 const task=options.task??'tutor';await this.guard(messages,task);const selected=candidates(task,options);let last=new AIError('quality'),calls=0;for(const [index,m] of selected.entries()){if(!m.confirmedCapabilities.stream)continue;let reservation:string;try{circuit(m.id);reservation=reserve(m,Buffer.byteLength(JSON.stringify(messages))+1024,options.priority??'normal');}catch(e){last=classifyError(e);continue;}if(++calls>3){settle(reservation,'released');break;}const requestId=recordStart(m,task,index>0||calls>1?'Резерв: '+last.message:'Назначенная модель');let emitted=false;const signal=AbortSignal.any([AbortSignal.timeout(options.timeoutMs??config().timeoutMs),...(options.signal?[options.signal]:[])]);
 try{assertCloudAllowed();for await(const event of this.provider.stream(m.apiId!,messages,{...options,signal})){if(event.text){emitted=true;yield {text:event.text,model:m.name,modelId:m.apiId,requestId,fallbackReason:index>0||calls>1?last.message:undefined};}if(event.result){settle(reservation,'used',event.result.usage);recordEnd(requestId,event.result);successful(m.id,event.result.elapsedMs,{text:true,stream:true});db.prepare('DELETE FROM ai_breakers WHERE model_id=?').run(m.id);}}return;}catch(e){last=classifyError(e);settle(reservation,'unknown');recordEnd(requestId,undefined,last);failure(m,last);if(emitted||terminalErrors.has(last.code)||signal.aborted)throw last;}}
 throw last;
 }
 async *stream(messages:Message[],signal?:AbortSignal){for await(const e of this.streamDetailed(messages,{signal}))yield e.text;}
}
export const router=new IntelligentRouter();
