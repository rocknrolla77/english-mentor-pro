import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
if(process.platform!=='win32')process.umask(0o077);
const root=process.env.EMP_DATA_DIR||path.join(process.cwd(),'data');mkdirSync(path.join(root,'backups'),{recursive:true});if(!existsSync(path.join(root,'mentor.sqlite')))throw Error('База ещё не создана');const db=new DatabaseSync(path.join(root,'mentor.sqlite'));const file=path.join(root,'backups',`mentor-${Date.now()}.sqlite`);db.prepare('VACUUM INTO ?').run(file);db.close();console.log(file);
