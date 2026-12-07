import {tmpdir} from 'node:os';
import {join as joinTemp} from 'node:path';
import {beforeAll,afterAll,beforeEach,describe,it,expect,vi} from 'vitest';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import vm from 'node:vm';
const directory=mkdtempSync(joinTemp(tmpdir(),'emp-live-'));
let d:typeof import('../src/lib/db'),media:typeof import('../src/lib/intelligence/media'),registry:typeof import('../src/lib/intelligence/registry'),cfg:typeof import('../src/lib/intelligence/config'),router:typeof import('../src/lib/intelligence/router'),provider:typeof import('../src/lib/intelligence/provider');
beforeAll(async()=>{process.env.EMP_DATA_DIR=directory;process.env.EMP_SECRET_DIR=directory+'/secret';d=await import('../src/lib/db');media=await import('../src/lib/intelligence/media');registry=await import('../src/lib/intelligence/registry');cfg=await import('../src/lib/intelligence/config');router=await import('../src/lib/intelligence/router');provider=await import('../src/lib/intelligence/provider');await(await import('../src/lib/intelligence/secrets')).saveSecret('synthetic_live_fixture_credential');});
beforeEach(()=>{vi.restoreAllMocks();for(const table of ['ai_live_events','ai_live_sessions','ai_requests','ai_quota_reservations','ai_breakers','ai_models'])d.db.exec(`DELETE FROM ${table}`);cfg.saveConfig({...cfg.ConfigSchema.parse({}),cloudConsent:true,freeTierConfirmed:true,adultProfessionalUse:true,regionConfirmed:true,allowAudio:true,allowLearnerText:true});registry.putModel({...registry.model('live4'),cataloguePresent:true});});
afterAll(()=>{vi.restoreAllMocks();d.db.close();rmSync(directory,{recursive:true,force:true});});
function tokenStub(){return vi.spyOn(router.router.provider,'ephemeral').mockResolvedValue({token:'ephemeral-synthetic-secret',expires:new Date(Date.now()+600000).toISOString()});}
describe('Live lifecycle without real Google access',()=>{
 it('creates a single-use bounded token with locked model, system prompt and no tools',async()=>{let captured:any;const api=new provider.GeminiProvider(()=>({authTokens:{create:async(x:any)=>{captured=x;return {name:'temporary-token'};}}}) as any);await api.ephemeral('gemini-4-live',media.liveConfig('vocabulary'),5);expect(captured.config.uses).toBe(1);expect(captured.config.liveConnectConstraints.model).toBe('gemini-4-live');expect(captured.config.liveConnectConstraints.config.tools).toEqual([]);expect(captured.config.liveConnectConstraints.config.inputAudioTranscription).toEqual({});expect(captured.config.liveConnectConstraints.config.outputAudioTranscription).toEqual({});expect(captured.config.liveConnectConstraints.config.systemInstruction).toContain('target expressions');expect(captured.config.lockAdditionalFields).toContain('tools');expect(Date.parse(captured.config.expireTime)-Date.now()).toBeLessThanOrEqual(300000);});
 it('never persists the ephemeral token and prevents overlapping sessions',async()=>{const stub=tokenStub();const started=await media.startLive('conversation');expect(started.token).toBe('ephemeral-synthetic-secret');expect(JSON.stringify(d.exportData())).not.toContain(started.token);await expect(media.startLive('conversation')).rejects.toThrow('завершите');expect(stub).toHaveBeenCalledTimes(1);});
 it('records events idempotently and closes quota only once',async()=>{tokenStub();const s=await media.startLive('conversation');const connected={id:s.id,sequence:0,kind:'connected'};media.liveEvent(connected);media.liveEvent(connected);media.liveEvent({id:s.id,sequence:1,kind:'transcript',role:'user',text:'A fictional interview response.'});media.liveEvent({id:s.id,sequence:2,kind:'usage',usage:{input:100,output:30,thinking:0,total:130}});media.liveEvent({id:s.id,sequence:3,kind:'ended',inputSeconds:2});media.liveEvent({id:s.id,sequence:3,kind:'ended'});expect(d.db.prepare('SELECT count(*) n FROM ai_live_events').get()!.n).toBe(4);expect(media.liveHistory()[0].status).toBe('ended');expect(registry.model('live4').confirmedCapabilities.live).toBe(true);expect(d.db.prepare('SELECT status FROM ai_quota_reservations').get()!.status).toBe('used');});
 it('respects disabled transcript persistence',async()=>{cfg.saveConfig({...cfg.config(),saveLiveTranscript:false});tokenStub();const s=await media.startLive('conversation');media.liveEvent({id:s.id,sequence:0,kind:'transcript',role:'user',text:'Do not save this exact transcript'});expect(JSON.stringify(d.exportData())).not.toContain('Do not save this exact transcript');});
 it('does not mark a rejected connection available',async()=>{tokenStub();const s=await media.startLive('conversation');media.liveEvent({id:s.id,sequence:0,kind:'error'});expect(registry.model('live4').lastSuccess).toBeNull();expect(d.db.prepare('SELECT status FROM ai_requests').get()!.status).toBe('error');});
 it('requires a finished audio session and confirmed transcript before analysis',async()=>{tokenStub();const s=await media.startLive('conversation');await expect(media.analyzeLive(s.id,'Hello',false)).rejects.toThrow('подтвердите');await expect(media.analyzeLive(s.id,'Hello',true)).rejects.toThrow('завершите');media.liveEvent({id:s.id,sequence:0,kind:'ended'});await expect(media.analyzeLive(s.id,'Hello',true)).rejects.toThrow('аудио');});
 it('does not send a token request without audio consent',async()=>{cfg.saveConfig({...cfg.config(),allowAudio:false});const stub=tokenStub();await expect(media.startLive('conversation')).rejects.toThrow();expect(stub).not.toHaveBeenCalled();});
});
describe('audio format boundaries',()=>{
 it('wraps mono PCM as 24 kHz 16-bit WAV and rejects odd byte counts',()=>{const wav=media.pcmWave(Buffer.alloc(480));expect(wav.toString('ascii',0,4)).toBe('RIFF');expect(wav.readUInt32LE(24)).toBe(24000);expect(wav.readUInt16LE(22)).toBe(1);expect(wav.readUInt32LE(40)).toBe(480);expect(()=>media.pcmWave(Buffer.alloc(3))).toThrow();});
 it('resamples continuous 48 kHz audio into bounded 16 kHz PCM and flushes on mute',()=>{let Processor:any;const packets:ArrayBuffer[]=[];const ctx={sampleRate:48000,AudioWorkletProcessor:class{port={onmessage:null as any,postMessage:(b:ArrayBuffer)=>packets.push(b)};},registerProcessor:(_name:string,ctor:any)=>{Processor=ctor;},Int16Array};vm.runInNewContext(readFileSync('public/audio/live-pcm.js','utf8'),ctx);const node=new Processor();for(let n=0;n<375;n++)node.process([[new Float32Array(128).fill(.5)]],[[new Float32Array(128)]]);expect(packets.length).toBeGreaterThanOrEqual(9);expect(packets.length).toBeLessThanOrEqual(10);expect(packets.every(p=>p.byteLength===3200)).toBe(true);expect(new Int16Array(packets[0])[0]).toBe(16384);const count=packets.length;node.port.onmessage({data:{enabled:false}});for(let n=0;n<50;n++)node.process([[new Float32Array(128)]],[[new Float32Array(128)]]);expect(packets.length).toBe(count);});
});

describe('role-labelled transcript persistence',()=>{
 it('upserts snapshots and handles duplicate event delivery without text duplication',async()=>{tokenStub();const s=await media.startLive('conversation');media.liveEvent({id:s.id,sequence:0,kind:'transcript',turnId:'u1',role:'user',text:'I '});const update={id:s.id,sequence:1,kind:'transcript',turnId:'u1',role:'user',text:'I work.',turnStatus:'complete'};media.liveEvent(update);media.liveEvent(update);media.liveEvent({id:s.id,sequence:2,kind:'transcript',turnId:'a1',role:'assistant',text:'Where?',turnStatus:'interrupted'});expect(media.liveHistory()[0].transcript).toEqual([{id:'u1',role:'user',text:'I work.',status:'complete'},{id:'a1',role:'assistant',text:'Where?',status:'interrupted'}]);});
 it('sends full roles to analysis and accepts evidence only from corrected learner text',async()=>{tokenStub();const s=await media.startLive('conversation');media.liveEvent({id:s.id,sequence:0,kind:'connected'});media.liveEvent({id:s.id,sequence:1,kind:'transcript',turnId:'u',role:'user',text:'I goed',turnStatus:'complete'});media.liveEvent({id:s.id,sequence:2,kind:'transcript',turnId:'a',role:'assistant',text:'Where did you go?',turnStatus:'complete'});media.liveEvent({id:s.id,sequence:3,kind:'ended',inputSeconds:2});const spy=vi.spyOn(router.router,'generateDetailed').mockImplementation(async(messages,options)=>{const context=JSON.parse(messages[1].content);expect(context.dialogue.map((t:any)=>t.role)).toEqual(['user','assistant']);expect(context.confirmedLearnerTranscript).toBe('I goed home');expect(()=>options!.validate!({summary:'Review',strengths:[],corrections:[{quote:'Where did you go?',suggestion:'x',reason:'x'}],nextPractice:[],limitations:['Text only']})).toThrow();return {text:JSON.stringify({summary:'Review',strengths:[],corrections:[],nextPractice:[],limitations:['Text only']}),model:'test',modelVersion:'test',usage:{input:0,output:0,thinking:0,total:0},elapsedMs:0};});await media.analyzeLive(s.id,'I goed',true,undefined,{u:'I goed home'});expect(spy).toHaveBeenCalledTimes(1);});
});

describe('abandoned Live session lifecycle',()=>{
 it('force-closes idempotently, preserves history and cannot be revived by late events',async()=>{tokenStub();const s=await media.startLive('conversation');media.liveEvent({id:s.id,sequence:0,kind:'connected'});media.liveEvent({id:s.id,sequence:1,kind:'transcript',turnId:'u',role:'user',text:'I work',turnStatus:'streaming'});media.closeLive({id:s.id,reason:'pagehide',inputSeconds:2,turns:[{id:'u',role:'user',text:'I work here.',status:'streaming'},{id:'a',role:'assistant',text:'Tell me',status:'streaming'}]});media.closeLive({id:s.id,reason:'manual'});media.liveEvent({id:s.id,sequence:2,kind:'reconnect'});expect(media.liveState().active).toEqual([]);expect(media.liveHistory()[0]).toMatchObject({status:'error',closeReason:'pagehide',transcript:[{text:'I work here.',status:'incomplete'},{text:'Tell me',status:'incomplete'}]});expect(d.db.prepare('SELECT status FROM ai_quota_reservations').get()!.status).toBe('unknown');});
 it('closes missed-heartbeat/sleep sessions, but allows reconnect during the grace window',async()=>{tokenStub();const s=await media.startLive('conversation');media.liveEvent({id:s.id,sequence:0,kind:'connected'});d.db.prepare('UPDATE ai_live_sessions SET updated=? WHERE id=?').run(new Date(Date.now()-60000).toISOString(),s.id);media.liveEvent({id:s.id,sequence:1,kind:'reconnect'});expect(media.liveState().active).toHaveLength(1);d.db.prepare('UPDATE ai_live_sessions SET updated=? WHERE id=?').run(new Date(Date.now()-media.LIVE_IDLE_MS-1).toISOString(),s.id);expect(media.liveEvent({id:s.id,sequence:2,kind:'heartbeat'})).toMatchObject({ended:true});expect(media.liveHistory()[0].closeReason).toBe('idle');expect(media.liveState().active).toEqual([]);});
 it('enforces absolute token expiry even with recent browser activity',async()=>{tokenStub();const s=await media.startLive('conversation');const row=d.db.prepare('SELECT body FROM ai_live_sessions WHERE id=?').get(s.id)!;d.db.prepare('UPDATE ai_live_sessions SET body=? WHERE id=?').run(JSON.stringify({...JSON.parse(String(row.body)),expires:new Date(Date.now()-1).toISOString()}),s.id);expect(media.reapLiveSessions()).toBe(1);expect(media.liveHistory()[0].closeReason).toBe('expired');});
 it('never persists beacon snapshots without transcript consent',async()=>{cfg.saveConfig({...cfg.config(),saveLiveTranscript:false});tokenStub();const s=await media.startLive('conversation');media.closeLive({id:s.id,reason:'pagehide',turns:[{id:'u',role:'user',text:'PRIVATE UNSAVED SPEECH',status:'streaming'}]});expect(JSON.stringify(d.exportData())).not.toContain('PRIVATE UNSAVED SPEECH');});
 it('cannot return a usable session after termination during token creation',async()=>{let resolve!:(v:any)=>void;vi.spyOn(router.router.provider,'ephemeral').mockImplementation(()=>new Promise(r=>resolve=r));const pending=media.startLive('conversation');const active=media.liveState().active[0];media.closeLive({id:active.id});resolve({token:'never-return-this-token',expires:new Date(Date.now()+600000).toISOString()});await expect(pending).rejects.toThrow();expect(media.liveState().active).toEqual([]);expect(JSON.stringify(d.exportData())).not.toContain('never-return-this-token');});
 it('recovers persisted abandoned sessions in a fresh server process',async()=>{tokenStub();const s=await media.startLive('conversation');media.liveEvent({id:s.id,sequence:0,kind:'transcript',role:'user',text:'Preserved across restart'});d.db.prepare('UPDATE ai_live_sessions SET updated=? WHERE id=?').run(new Date(Date.now()-media.LIVE_IDLE_MS-1).toISOString(),s.id);const {execFileSync}=await import('node:child_process');const raw=execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',"import {liveState,liveHistory} from './src/lib/intelligence/media.ts';console.log(JSON.stringify({state:liveState(),history:liveHistory()}));"],{cwd:process.cwd(),env:process.env,encoding:'utf8'});const result=JSON.parse(raw);expect(result.state.active).toEqual([]);expect(result.history[0].transcript[0].text).toBe('Preserved across restart');expect(result.history[0].closeReason).toBe('idle');});
});

describe('personalized speaking recommendations',()=>{
 it('uses current evidence, falls back offline, and keeps selected scenarios in Live history',async()=>{
  const {speakingRecommendations,refreshSpeakingRecommendations,savedScenario}=await import('../src/lib/speaking/recommendations');
  cfg.saveConfig({...cfg.config(),mode:'offline'});
  const initial=speakingRecommendations();
  expect(initial.scenarios[0].intent).toBe('diagnosis');
  expect(initial.scenarios[0].evidenceIds).toEqual([]);
  const ai=vi.spyOn(router.router,'generateDetailed');
  expect((await refreshSpeakingRecommendations(true)).source).toBe('local');
  expect(ai).not.toHaveBeenCalled();
  const {db,id,now}=d;
  const assessment=id();
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,?,?)').run(assessment,'assessment','completed','B1',now(),now(),'{}');
  for(const [question,answer] of [['g13','work'],['g20','out']]){
   const attempt=id();
   db.prepare('INSERT INTO attempts VALUES(?,?,?,?,?,?,?)').run(attempt,assessment,question,answer,0,'fixture',now());
   db.prepare('INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id(),attempt,question,'grammar','B1',0,0,'perfect',now(),0,'fixture');
  }
  const current=speakingRecommendations();
  const scenario=current.scenarios[0];
  expect(scenario.intent).toBe('gap');
  expect(scenario.grammar).toEqual(['Present Perfect']);
  expect(scenario.evidenceIds).toHaveLength(2);
  expect(speakingRecommendations().scenarios).toEqual(current.scenarios);
  expect(savedScenario(initial.scenarios[0].id)).toEqual(initial.scenarios[0]);
  cfg.saveConfig({...cfg.config(),mode:'auto',liveMinutes:5});
  const ephemeral=tokenStub();
  await expect(media.startLive('conversation',undefined,id())).rejects.toThrow('не найдено');
  const live=await media.startLive('conversation',undefined,scenario.id);
  expect(ephemeral.mock.calls[0][1].systemInstruction).toContain(scenario.opening);
  expect(ephemeral.mock.calls[0][1].systemInstruction).not.toContain(scenario.evidenceIds[0]);
  media.liveEvent({id:live.id,sequence:1,kind:'ended'});
  expect(media.liveHistory().find(row=>row.id===live.id)).toMatchObject({scenarioId:scenario.id,scenarioTitle:scenario.title});
  const free=await media.startLive('conversation');
  expect(free.scenarioId).toBeUndefined();
  const {execFileSync}=await import('node:child_process');
  const persisted=execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',`
   import {savedScenario} from './src/lib/speaking/recommendations.ts';
   import {liveHistory} from './src/lib/intelligence/media.ts';
   console.log(JSON.stringify({scenario:savedScenario(process.argv[1])?.id,history:liveHistory().find(row=>row.id===process.argv[2])?.scenarioId}));
  `,scenario.id,live.id],{encoding:'utf8',env:process.env,cwd:process.cwd()});
  expect(JSON.parse(persisted)).toEqual({scenario:scenario.id,history:scenario.id});
  expect(ephemeral.mock.calls[1][1].systemInstruction).not.toContain(scenario.opening);
 });
});

it('requests one structured batch, rejects fabricated slot assignments and keeps its offline fallback',async()=>{
 const {speakingRecommendations,refreshSpeakingRecommendations}=await import('../src/lib/speaking/recommendations');
 const initial=speakingRecommendations();
 const spy=vi.spyOn(router.router,'generateDetailed').mockImplementation(async(messages,options)=>{
  const payload=JSON.parse(messages[1].content);
  expect(options?.modelId).toBe('flash38');
  expect(payload.slots).toHaveLength(initial.scenarios.length);
  expect(payload.slots[0]).not.toHaveProperty('reason');
  expect(payload.slots[0]).not.toHaveProperty('evidenceIds');
  const invalid=initial.scenarios.map(s=>({...s,slot:0}));
  expect(()=>options?.validate?.({scenarios:invalid})).toThrow('Invalid scenario slots');
  throw Error('simulated overload');
 });
 const result=await refreshSpeakingRecommendations(true);
 expect(result.scenarios).toEqual(initial.scenarios);
 expect(result.notice).toContain('недоступен');
 expect(speakingRecommendations().nextRefreshMs).toBeNull();
 await refreshSpeakingRecommendations(false);
 expect(spy).toHaveBeenCalledTimes(1);
});

it('marks active Live sessions ended when the master cloud permission is revoked',async()=>{
 tokenStub();
 const {postIntelligence}=await import('../src/lib/intelligence/api');
 const started=await media.startLive('conversation');
 media.liveEvent({id:started.id,sequence:1,kind:'connected'});
 await postIntelligence('cloud-permission',{enabled:false});
 expect(media.liveState().active).toHaveLength(0);
 expect(media.liveEvent({id:started.id,sequence:2,kind:'heartbeat'})).toMatchObject({ended:true});
 await expect(media.startLive('conversation')).rejects.toMatchObject({code:'offline'});
});
