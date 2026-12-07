import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';

const root=mkdtempSync(join(tmpdir(),'emp-demo-'));
process.env.EMP_DATA_DIR=root;
process.env.EMP_DEMO_MODE='1';
process.env.EMP_SECRET_DIR=join(root,'secrets');
process.env.GEMINI_API_KEY='';
process.env.XAI_API_KEY='';
process.env.EMP_ALLOW_GROK_BILLING='0';
process.env.EMP_OLLAMA_LOCAL_ONLY='0';

const {db,defaultProfile}=await import('../src/lib/db');
const {startSession,submitAnswer}=await import('../src/lib/service');
const {createBlock}=await import('../src/lib/vocabulary/store');
const {saveConfig}=await import('../src/lib/intelligence/config');
const {saveTextSettings}=await import('../src/lib/intelligence/text-settings');
saveConfig({cloudEnabled:false});
saveTextSettings({provider:'grok',grokConsent:false});
createBlock({topic:'Job interview: professional experience',title:'Professional Experience',goal:'Describe your responsibilities and achievements.',mode:'intensive',level:'B1',count:5});
const {items}=await import('../src/content/bank');
db.prepare('INSERT INTO profile VALUES(?,?)').run(1,JSON.stringify({
 ...defaultProfile,name:'Demo Learner (synthetic)', goals:'Practise everyday conversations and travel English',
 interests:'Travel and books',onboarded:true,uiLanguage:'en',
}));
// Submit real practice attempts through the learning engine for this fictional learner.
for(const [skill,topic] of [['grammar','perfect'],['grammar','conditionals'],['reading',undefined]] as const){
 let session=startSession('practice','quick',skill,topic);
 for(let n=0;n<4&&session.item;n++){
  const item=items.find(x=>x.id===session.item!.id);
  if(!item)break;
  const scripted:Record<string,string>={g13:'work',g20:'out',g23:'finished'};
  session=submitAnswer(session.id,item.id,scripted[item.id]??item.answers[0],false).session;
 }
}
db.close();

console.log('Synthetic demo at http://127.0.0.1:3200. Database:',root);
const child=spawn(process.execPath,['scripts/server.mjs'],{env:{...process.env,PORT:'3200'},stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>child.kill(signal));
child.on('exit',code=>{process.exitCode=code??0;});
