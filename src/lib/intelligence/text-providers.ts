import {z} from 'zod';
import {AIError, classifyError} from './errors';
import type {GenerateOptions, Message, Result} from './types';

export type ExternalTextProvider = 'grok'|'ollama';
const GrokResponse = z.object({
 status:z.literal('completed'), model:z.string().max(120),
 output:z.array(z.object({type:z.string(),content:z.array(z.object({type:z.string(),text:z.string().optional()})).optional()})),
 usage:z.object({input_tokens:z.number().optional(),output_tokens:z.number().optional(),total_tokens:z.number().optional(),
  output_tokens_details:z.object({reasoning_tokens:z.number().optional()}).optional()}).optional(),
});
const OllamaResponse = z.object({
 done:z.literal(true), model:z.string().max(120), done_reason:z.string().optional(),
 message:z.object({content:z.string()}),prompt_eval_count:z.number().optional(),eval_count:z.number().optional(),
});

const OllamaText = z.object({text:z.string().trim().min(1)});

async function boundedJson(response:Response){
 if(!response.ok){
  await response.body?.cancel().catch(()=>{});
  if(response.status===402)throw new AIError('paid');
  throw classifyError({status:response.status,headers:response.headers});
 }
 const reader=response.body?.getReader();
 if(!reader)throw new AIError('invalid_json');
 const decoder=new TextDecoder();
 let bytes=0;
 let json='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>256*1024)throw new AIError('invalid_json');
   json+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(json+decoder.decode()) as unknown;
 }catch(error){
  await reader.cancel().catch(()=>{});
  if(error instanceof SyntaxError)throw new AIError('invalid_json');
  throw error;
 }finally{reader.releaseLock();}
}

export async function generateWithTextProvider(provider:ExternalTextProvider,model:string,messages:Message[],options:GenerateOptions):Promise<Result>{
 const started=Date.now();
 const signal=AbortSignal.any([
  AbortSignal.timeout(Math.min(120_000,options.timeoutMs??60_000)),
  ...(options.signal?[options.signal]:[]),
 ]);
 const maxTokens=Math.max(1,Math.min(options.maxTokens??(options.schema?12_000:1800),12_000));
 const headers:Record<string,string>={'Content-Type':'application/json'};
 let url:string;
 let request:object;
 // Qwen3 can still put a reasoning preamble in content when thinking is disabled.
 const wrapText=provider==='ollama'&&!options.schema&&/^qwen3(?::|$)/i.test(model);
 try{
  if(provider==='grok'){
   const key=process.env.XAI_API_KEY?.trim();
   if(!key)throw new AIError('key_missing');
   url='https://api.x.ai/v1/responses';
   headers.Authorization='Bearer '+key;
   const format=options.schema?{type:'json_schema',name:'english_mentor_result',schema:options.schema}:undefined;
   request={model,input:messages,store:false,max_output_tokens:maxTokens,text:format?{format}:undefined};
  }else{
   const tags=z.object({models:z.array(z.object({name:z.string(),remote_model:z.string().optional(),remote_host:z.string().optional()}))})
    .parse(await boundedJson(await fetch('http://127.0.0.1:11434/api/tags',{signal,redirect:'error'})));
   const safeTag=tags.models.some(tag=>(tag.name===model||tag.name===model+':latest')&&!tag.remote_model&&!tag.remote_host);
   if(!safeTag||/[-:]cloud(?:[:.-]|$)/i.test(model))throw new AIError('model_missing');
   url='http://127.0.0.1:11434/api/chat';
   // Thinking tokens can exhaust num_predict before the model starts the answer.
   const dialogue=[...messages];
   if(wrapText){
    const instruction='Return a JSON object with the final answer in the text field. Include only the answer in that field.';
    const system=dialogue[0];
    if(system?.role==='system')dialogue[0]={...system,content:system.content+'\n'+instruction};
    else dialogue.unshift({role:'system',content:instruction});
   }
   request={
    model,messages:dialogue,stream:false,think:options.reasoning??false,
    format:wrapText?z.toJSONSchema(OllamaText):options.schema,
    options:{num_predict:maxTokens},
   };
  }
  const body=JSON.stringify(request);
  if(Buffer.byteLength(body)>80*1024)throw new AIError('privacy');
  const raw=await boundedJson(await fetch(url,{method:'POST',headers,body,signal,redirect:'error'}));
  const result=provider==='grok'?parseGrok(raw):parseOllama(raw);
  if(!result.text.trim())throw new AIError('invalid_json');
  if(options.schema){
   try{options.validate?.(JSON.parse(result.text));if(!options.validate)JSON.parse(result.text);}
   catch{throw new AIError('invalid_json');}
  }
  let text=result.text;
  if(wrapText){
   try{text=OllamaText.parse(JSON.parse(text)).text;}
   catch{throw new AIError('invalid_json');}
  }
  return {...result,text,elapsedMs:Date.now()-started};
 }catch(error){
  const safe=error instanceof z.ZodError?new AIError('invalid_json'):classifyError(error);
  if(safe.code==='key_missing'||safe.code==='auth')safe.message='Проверьте серверный XAI_API_KEY.';
  if(safe.code==='network'||safe.code==='timeout'||safe.code==='overload'||safe.code==='permission'){
   safe.message=provider==='grok'?'Grok не ответил. Проверьте доступ к модели или повторите позже.':'Локальный Ollama не ответил. Проверьте запущенный сервер и модель.';
  }
  throw safe;
 }
}
function parseGrok(raw:unknown){
 const r=GrokResponse.parse(raw);
 return {model:r.model,modelVersion:r.model,text:r.output.filter(item=>item.type==='message')
  .flatMap(item=>item.content??[]).filter(part=>part.type==='output_text').map(part=>part.text??'').join(''),
  usage:{input:r.usage?.input_tokens??null,output:r.usage?.output_tokens??null,
   thinking:r.usage?.output_tokens_details?.reasoning_tokens??null,total:r.usage?.total_tokens??null}};
}
function parseOllama(raw:unknown){
 const r=OllamaResponse.parse(raw);
 if(r.done_reason==='length')throw new AIError('invalid_json');
 const input=r.prompt_eval_count??null;
 const output=r.eval_count??null;
 return {model:r.model,modelVersion:r.model,text:r.message.content,
  usage:{input,output,thinking:null,total:input!==null&&output!==null?input+output:null}};
}
