import {existsSync,readFileSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const file='.runtime/server.json';if(!existsSync(file)){console.log('Приложение не запущено.');process.exit(0);}const s=JSON.parse(readFileSync(file));let command='';try{command=execFileSync('/bin/ps',['-p',String(s.pid),'-o','command='],{encoding:'utf8'}).trim();}catch{}
if(command.includes(`english-mentor-pro:${s.root}`)){process.kill(s.pid,'SIGTERM');console.log('English Mentor Pro остановлен. Ollama остаётся доступна другим приложениям.');}else if(command){throw Error('PID принадлежит другому процессу. Остановка отменена.');}unlinkSync(file);
