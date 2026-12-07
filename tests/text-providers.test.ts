import {afterAll,afterEach,beforeAll,beforeEach,expect,it,vi} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'emp-text-'));
let db:typeof import('../src/lib/db').db;
let router:typeof import('../src/lib/intelligence/router').router;
let save:typeof import('../src/lib/intelligence/text-settings').saveTextSettings;
let saveConfig:typeof import('../src/lib/intelligence/config').saveConfig;
const messages=[{role:'user' as const,content:'A fictional learner question.'}];
const fakeKey='fixture-injected-test-value';
beforeAll(async()=>{
 process.env.EMP_DATA_DIR=dir;
 ({db}=await import('../src/lib/db'));
 ({router}=await import('../src/lib/intelligence/router'));
 ({saveTextSettings:save}=await import('../src/lib/intelligence/text-settings'));
 ({saveConfig}=await import('../src/lib/intelligence/config'));
});
beforeEach(()=>{
 db.exec('DELETE FROM ai_requests');
 save({provider:'grok',grokConsent:true});
 saveConfig({allowLearnerText:true});
 vi.stubEnv('XAI_API_KEY',fakeKey);
 vi.stubEnv('EMP_ALLOW_GROK_BILLING','1');
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();});
afterAll(()=>{db.close();rmSync(dir,{recursive:true,force:true});});

it('uses official Grok Responses with a server key, validates structured text and records actual model and usage',async()=>{
 const mock=vi.fn(async(input,init)=>{
  expect(input).toBe('https://api.x.ai/v1/responses');
  expect(init.headers.Authorization).toBe('Bearer '+fakeKey);
  expect(init.redirect).toBe('error');
  const body=JSON.parse(init.body);
  expect(body).toMatchObject({model:'grok-4.7',store:false,text:{format:{type:'json_schema'}}});
  expect(body).not.toHaveProperty('tools');
  return Response.json({status:'completed',model:'grok-test-revision',output:[{type:'message',content:[{type:'output_text',text:'{"ok":true}'}]}],usage:{input_tokens:9,output_tokens:2,total_tokens:11}});
 });
 vi.stubGlobal('fetch',mock);
 const result=await router.generateDetailed(messages,{task:'lesson',schema:{type:'object'},validate(value){expect(value).toEqual({ok:true});}});
 expect(result.model).toBe('grok-test-revision');
 expect(result.usage.total).toBe(11);
 const row=db.prepare('SELECT status,body FROM ai_requests').get()!;
 expect(row.status).toBe('success');
 expect(String(row.body)).not.toContain(fakeKey);
 expect(String(row.body)).not.toContain(messages[0].content);
 expect(mock).toHaveBeenCalledTimes(1);
});

it('requires both billing permission and data consent and rejects private data before transport',async()=>{
 const mock=vi.fn();
 vi.stubGlobal('fetch',mock);
 vi.stubEnv('EMP_ALLOW_GROK_BILLING','0');
 await expect(router.generateDetailed(messages)).rejects.toMatchObject({code:'paid'});
 vi.stubEnv('EMP_ALLOW_GROK_BILLING','1');
 saveConfig({allowLearnerText:false});
 await expect(router.generateDetailed(messages)).rejects.toMatchObject({code:'privacy'});
 saveConfig({allowLearnerText:true});
 await expect(router.generateDetailed([{role:'user',content:'Contact learner@example.test'}])).rejects.toMatchObject({code:'privacy'});
 expect(mock).not.toHaveBeenCalled();
});

it('exposes sanitized errors, respects the daily request cap and handles invalid schema output',async()=>{
 save({provider:'grok',grokConsent:true,dailyGrokRequests:1});
 const fetch=vi.fn(async()=>Response.json({error:'private upstream body'},{status:401}));
 vi.stubGlobal('fetch',fetch);
 await expect(router.generateDetailed(messages)).rejects.toMatchObject({code:'auth'});
 expect(String(db.prepare('SELECT body FROM ai_requests').get()!.body)).not.toContain('private upstream body');
 await expect(router.generateDetailed(messages)).rejects.toMatchObject({code:'daily_quota'});
 expect(fetch).toHaveBeenCalledTimes(1);
 db.exec('DELETE FROM ai_requests');
 fetch.mockResolvedValueOnce(Response.json({status:'completed',model:'grok-test',output:[{type:'message',content:[{type:'output_text',text:'not JSON'}]}]}));
 await expect(router.generateDetailed(messages,{schema:{type:'object'},validate:()=>true})).rejects.toMatchObject({code:'invalid_json'});
});

it('falls back to the explicitly selected local model after overload and never chooses a cloud Ollama tag',async()=>{
 save({provider:'grok',grokConsent:true,fallback:'ollama',ollamaModel:'local-fixture'});
 vi.stubEnv('EMP_OLLAMA_LOCAL_ONLY','1');
 const f=vi.fn(async(url:string)=>url.includes('x.ai')?new Response(null,{status:503}):
  url.endsWith('tags')?Response.json({models:[{name:'local-fixture:latest'},{name:'remote:cloud',remote_host:'https://example.test'}]}):
   Response.json({model:'local-fixture',done:true,message:{content:'A local response.'},prompt_eval_count:3,eval_count:4}));
 vi.stubGlobal('fetch',f);
 const result=await router.generateDetailed(messages);
 expect(result).toMatchObject({model:'local-fixture',text:'A local response.',usage:{total:7}});
 expect(result.fallbackReason).toBeTruthy();
 save({provider:'ollama',ollamaModel:'remote:cloud'});
 await expect(router.generateDetailed(messages)).rejects.toMatchObject({code:'model_missing'});
 expect(f.mock.calls.filter(([url])=>url.endsWith('/api/chat'))).toHaveLength(1);
});

it('uses a validated envelope for Qwen3 text and rejects reasoning that overruns the token budget',async()=>{
 const {generateWithTextProvider}=await import('../src/lib/intelligence/text-providers');
 const body=vi.fn(async(url:string,init?:RequestInit)=>{
  if(url.endsWith('/api/tags'))return Response.json({models:[{name:'qwen3:4b'}]});
  expect(url).toBe('http://127.0.0.1:11434/api/chat');
  const request=JSON.parse(String(init?.body));
  expect(request.options.num_predict).toBe(100);
  const thinkingEnabled=request.think!==false;
  const structured=!!request.format?.properties?.text;
  const truncated=thinkingEnabled||!structured;
  return Response.json({
   model:'qwen3:4b',
   done:true,
   done_reason:truncated?'length':'stop',
   prompt_eval_count:31,
   eval_count:truncated?100:11,
   message:{
    content:thinkingEnabled?'':structured?JSON.stringify({text:'A blue kite drifted above the quiet park.'}):'Synthetic reasoning preamble truncated mid-sentence.',
    thinking:thinkingEnabled?'Synthetic trace in the separate thinking field.':'',
   },
  });
 });
 vi.stubGlobal('fetch',body);
 const dialogue=[{role:'system' as const,content:'Use a fictional tutoring example.'},...messages];
 const result=await generateWithTextProvider('ollama','qwen3:4b',dialogue,{maxTokens:100});
 expect(result.text).toBe('A blue kite drifted above the quiet park.');
 expect(result.usage.output).toBe(11);
 await expect(generateWithTextProvider('ollama','qwen3:4b',messages,{maxTokens:100,reasoning:true}))
  .rejects.toMatchObject({code:'invalid_json'});
 const chatRequests=body.mock.calls.filter(([url])=>url.endsWith('/api/chat'));
 const [plain,reasoning]=chatRequests.map(([,init])=>JSON.parse(String(init?.body)));
 expect([plain.think,reasoning.think]).toEqual([false,true]);
 expect(plain.messages).toHaveLength(dialogue.length);
 expect(plain.messages[0].content).toContain(dialogue[0].content);
});


it('rejects malformed Qwen3 text envelopes instead of printing thinking or unvalidated content',async()=>{
 const {generateWithTextProvider}=await import('../src/lib/intelligence/text-providers');
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.endsWith('/api/tags')
  ?Response.json({models:[{name:'qwen3:4b'}]})
  :Response.json({
   model:'qwen3:4b',done:true,done_reason:'stop',
   message:{thinking:'Synthetic trace',content:'{"text":"   "}'},
  })));
 await expect(generateWithTextProvider('ollama','qwen3:4b',messages,{maxTokens:100}))
  .rejects.toMatchObject({code:'invalid_json'});
});

it('blocks both cloud routes and their fallback while preserving a selected local model',async()=>{
 const {postIntelligence,getIntelligence}=await import('../src/lib/intelligence/api');
 const fetchSpy=vi.fn(async(url:string)=>{
  if(url.endsWith('/api/tags'))return Response.json({models:[{name:'local-fixture'}]});
  expect(url).toBe('http://127.0.0.1:11434/api/chat');
  return Response.json({done:true,model:'local-fixture',message:{content:'Local answer'}});
 });
 vi.stubGlobal('fetch',fetchSpy);
 await postIntelligence('cloud-permission',{enabled:false});
 await expect(getIntelligence('cloud-permission')).resolves.toEqual({enabled:false});
 save({provider:'grok',grokConsent:true,fallback:'gemini'});
 await expect(router.generateDetailed(messages)).rejects.toMatchObject({code:'offline'});
 save({provider:'gemini'});
 await expect(router.generateDetailed(messages)).rejects.toMatchObject({code:'offline'});
 expect(fetchSpy).not.toHaveBeenCalled();
 save({provider:'ollama',ollamaModel:'local-fixture'});
 vi.stubEnv('EMP_OLLAMA_LOCAL_ONLY','1');
 await expect(router.generateDetailed(messages)).resolves.toMatchObject({text:'Local answer'});
});
