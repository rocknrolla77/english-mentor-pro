import {spawn} from 'node:child_process';
import {mkdirSync,existsSync,readFileSync,writeFileSync,openSync} from 'node:fs';
import net from 'node:net';
import path from 'node:path';
const root=process.cwd(),runtime=path.join(root,'.runtime');mkdirSync(runtime,{recursive:true});
const metadata=path.join(runtime,'server.json');
async function ready(port){try{const r=await fetch(`http://127.0.0.1:${port}/api/health`,{signal:AbortSignal.timeout(5000)});const j=await r.json();return j.database==='ok'&&j.counts?.objective>0;}catch{return false;}}
if(existsSync(metadata)){const old=JSON.parse(readFileSync(metadata));if(await ready(old.port)){console.log(`http://127.0.0.1:${old.port}`);if(process.platform==='darwin'&&process.env.EMP_NO_OPEN!=='1')spawn('open',[`http://127.0.0.1:${old.port}`],{stdio:'ignore'});process.exit(0);}}
function available(port){return new Promise(resolve=>{const s=net.createServer();s.once('error',()=>resolve(false));s.listen(port,'127.0.0.1',()=>s.close(()=>resolve(true)));});}
let port=3000;while(port<3050&&!await available(port))port++;if(port===3050)throw Error('Нет свободного порта в диапазоне 3000–3049');
const log=openSync(path.join(runtime,'server.log'),'a');const child=spawn(process.execPath,[path.join(root,'scripts/server.mjs')],{detached:true,stdio:['ignore',log,log],cwd:root,env:{...process.env,PORT:String(port),NEXT_TELEMETRY_DISABLED:'1'}});child.unref();writeFileSync(metadata,JSON.stringify({pid:child.pid,port,root}));
for(let i=0;i<40;i++){if(await ready(port)){console.log(`English Mentor Pro: http://127.0.0.1:${port}`);if(process.platform==='darwin'&&process.env.EMP_NO_OPEN!=='1')spawn('open',[`http://127.0.0.1:${port}`],{stdio:'ignore'});process.exit(0);}await new Promise(r=>setTimeout(r,500));}
throw Error('Сервер не ответил. Проверьте .runtime/server.log');
