import {saveTextSettings,textProviderStatus} from './text-settings';
import {createPreparation,tickPreparation,cancelPreparation} from './jobs';
import {startLive,liveState,closeLive,liveEvent,analyzeLive,liveHistory,liveModes,type LiveMode} from './media';
import {processPending} from './pending';
import {z} from 'zod';
import {db,setting} from '../db';
import {config,ConfigSchema,saveConfig,restoreDefaults,assertCloudAllowed,liveConsent} from './config';
import {models,updateCatalogue,resetVerification,model,putModel} from './registry';
import {secretStatus,saveSecret,deleteSecret,normalizeSecret} from './secrets';
import {usage} from './quota';
import {router} from './router';
import {benchmark} from './benchmark';
import {classifyError} from './errors';
function saveCloudConfig(value:unknown){
 const saved=saveConfig(value);
 if(!liveConsent(saved)){
  for(const row of db.prepare("SELECT id FROM ai_live_sessions WHERE status IN ('starting','active')").all()){
   closeLive({id:row.id,reason:'manual'});
  }
 }
 return saved;
}
export async function getIntelligence(route:string){if(route==='cloud-permission')return {enabled:config().cloudEnabled};if(route==='text-provider')return textProviderStatus();if(route==='live/state')return liveState();if(route==='live/history')return liveHistory();if(route==='status')return {blocks:db.prepare('SELECT id,title FROM vocab_blocks ORDER BY updated DESC').all(),config:config(),key:await secretStatus(),models:models().map(m=>({...m,usage:usage(m)})),lastResponse:setting('lastAIResponse',null),requests:db.prepare('SELECT * FROM ai_requests ORDER BY created DESC LIMIT 100').all().map(r=>({...r,body:JSON.parse(String(r.body))})),benchmarks:db.prepare('SELECT * FROM ai_benchmarks ORDER BY created DESC LIMIT 30').all().map(r=>({...r,body:JSON.parse(String(r.body))})),pending:db.prepare("SELECT id,kind,status,created FROM ai_pending WHERE status!='completed' ORDER BY created").all(),jobs:db.prepare('SELECT * FROM ai_jobs ORDER BY created DESC LIMIT 30').all().map(r=>({...r,body:JSON.parse(String(r.body))}))};throw Error('Неизвестный запрос AI');}
export async function postIntelligence(route:string,body:unknown,signal?:AbortSignal){
 if(route==='cloud-permission'){const {enabled}=z.object({enabled:z.boolean()}).parse(body);return {enabled:saveCloudConfig({...config(),cloudEnabled:enabled}).cloudEnabled};}
 if(route==='text-provider')return saveTextSettings(body);
 if(route==='pending/review'){const p=z.object({id:z.string().uuid()}).parse(body);return processPending(p.id,signal);}
 if(route==='live/start'){const p=z.object({mode:z.enum(Object.keys(liveModes) as [LiveMode,...LiveMode[]]),scenarioId:z.string().uuid().optional()}).parse(body);return startLive(p.mode,signal,p.scenarioId);}
 if(route==='live/close')return closeLive(body);
 if(route==='live/event')return liveEvent(body);
 if(route==='live/analyze'){const p=z.object({id:z.string().uuid(),transcript:z.string().min(1).max(30000),confirmed:z.boolean(),edits:z.record(z.string().max(100),z.string().max(30000)).optional()}).parse(body);return analyzeLive(p.id,p.transcript,p.confirmed,signal,p.edits);}
 if(route==='jobs/create')return createPreparation(body);
 if(route==='jobs/tick'||route==='jobs/cancel'){const p=z.object({id:z.string().uuid()}).parse(body);return route.endsWith('tick')?tickPreparation(p.id,signal):cancelPreparation(p.id);}
 if(route==='key/save'){if(!config().cloudEnabled)throw Error('Cloud access is blocked.');if(process.env.EMP_DEMO_MODE==='1')throw Error('В демонстрационном режиме облачные ключи отключены.');const p=z.object({key:z.string()}).parse(body),key=normalizeSecret(p.key);let catalogue;try{// Credential-only check: no learner text, generation or billing changes.
 catalogue=await router.provider.listModels(AbortSignal.any([AbortSignal.timeout(15000),...(signal?[signal]:[])]),key);
 }catch(e){const error=classifyError(e);const detail=error.code==='network'||error.code==='timeout'?'Не удалось связаться с Google для проверки ключа. Повторите позже.':error.code==='permission'?'Google запретил доступ к каталогу для этого ключа. Проверьте ограничения ключа и разрешения проекта.':error.message;throw Error('Ключ не сохранён; прежний ключ не изменён. '+detail);}
 const result=await saveSecret(key);resetVerification();updateCatalogue(catalogue);return {...result,verified:true,verification:'models.list',message:'Ключ сохранён и принят Google для чтения каталога. Генерация моделей ещё не проверена.'};}
 if(route==='key/delete'){const result=await deleteSecret();resetVerification();return result;}
 if(route==='config'){const next=ConfigSchema.parse(body);for(const [task,selected] of Object.entries(next.routes)){const m=model(selected);if(m.modality!==(task==='live'?'live':task==='tts'?'tts':'text'))throw Error('Тип модели не соответствует задаче');}return saveCloudConfig({...next,cloudEnabled:config().cloudEnabled});}
 if(route==='defaults')return restoreDefaults();
 if(route==='catalogue'){try{assertCloudAllowed();const actual=await router.provider.listModels(signal);updateCatalogue(actual);return {count:actual.length,message:'Ключ принят для чтения каталога. Генерация ещё не проверена.'};}catch(e){throw classifyError(e);}}
 if(route==='benchmark'){const p=z.object({modelId:z.string(),extended:z.boolean().default(false)}).parse(body);return benchmark(p.modelId,p.extended,signal);}
 if(route==='model'){const p=z.object({modelId:z.string(),enabled:z.boolean().optional(),quota:z.object({rpm:z.number().int().positive().nullable(),tpm:z.number().int().positive(),rpd:z.number().int().positive().nullable(),reserve:z.number().int().nonnegative()}).optional()}).parse(body);const m=model(p.modelId);return putModel({...m,...(p.enabled!==undefined?{enabled:p.enabled}:{}),...(p.quota?{quota:p.quota}:{})});}
 throw Error('Неизвестное действие AI');
}
