import {DatabaseSync} from 'node:sqlite';
import {existsSync,readFileSync,copyFileSync,renameSync,unlinkSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
if(process.platform!=='win32')process.umask(0o077);
const root=process.env.EMP_DATA_DIR||path.join(process.cwd(),'data'),source=process.argv[2];if(!source||!existsSync(source))throw Error('Укажите путь к резервной копии SQLite.');
if(existsSync('.runtime/server.json')){const s=JSON.parse(readFileSync('.runtime/server.json'));try{process.kill(s.pid,0);throw Error('Сначала выполните ./stop.sh');}catch(e){if(e.code!=='ESRCH')throw e;}}
const check=new DatabaseSync(source,{readOnly:true});if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Резервная копия повреждена');check.prepare('SELECT version FROM migrations').get();check.close();
const rl=readline.createInterface({input:process.stdin,output:process.stdout});const answer=await rl.question('Восстановить учебные данные? Текущая база будет сохранена. Введите RESTORE: ');rl.close();if(answer!=='RESTORE'){console.log('Отменено.');process.exit(0);}
mkdirSync(path.join(root,'backups'),{recursive:true});const target=path.join(root,'mentor.sqlite');if(existsSync(target)){const db=new DatabaseSync(target);db.prepare('VACUUM INTO ?').run(path.join(root,'backups',`before-restore-${Date.now()}.sqlite`));db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.close();}copyFileSync(source,target+'.restore');for(const suffix of ['-wal','-shm'])if(existsSync(target+suffix))unlinkSync(target+suffix);renameSync(target+'.restore',target);console.log('Учебные данные восстановлены. Аудиофайлы восстанавливайте из отдельного архива.');
