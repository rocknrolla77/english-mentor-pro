import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,chmodSync,lstatSync,closeSync,openSync,constants} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {Evidence,Profile} from './types';
import {ProfileSchema} from './validation';
export const dataDir=process.env.EMP_DATA_DIR||path.join(process.cwd(),'data');
mkdirSync(dataDir,{recursive:true,mode:0o700});
const databaseFile=path.join(dataDir,'mentor.sqlite');
if(process.platform!=='win32'){
 closeSync(openSync(databaseFile,constants.O_CREAT|constants.O_WRONLY|constants.O_NOFOLLOW,0o600));
 for(const suffix of ['', '-wal', '-shm']){
  const file=databaseFile+suffix;
  try{
   if(!lstatSync(/* turbopackIgnore: true */ file).isFile())throw Error('Unsafe SQLite file type');
   chmodSync(file,0o600);
  }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 }
}
export const db=new DatabaseSync(databaseFile);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
db.exec(`CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY, applied TEXT NOT NULL);`);
if(!db.prepare('SELECT version FROM migrations WHERE version=1').get()){
 db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE profile(id INTEGER PRIMARY KEY CHECK(id=1),value TEXT NOT NULL);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active',level TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL,state TEXT NOT NULL);
 CREATE TABLE attempts(id TEXT PRIMARY KEY,session_id TEXT NOT NULL REFERENCES sessions(id),item_id TEXT NOT NULL,answer TEXT NOT NULL,score REAL CHECK(score BETWEEN 0 AND 1),feedback TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(session_id,item_id));
 CREATE TABLE evidence(id TEXT PRIMARY KEY,attempt_id TEXT UNIQUE NOT NULL REFERENCES attempts(id),item_id TEXT NOT NULL,skill TEXT NOT NULL,level TEXT NOT NULL,score REAL NOT NULL CHECK(score BETWEEN 0 AND 1),hinted INTEGER NOT NULL,context TEXT NOT NULL,created TEXT NOT NULL,delayed INTEGER NOT NULL DEFAULT 0,algorithm TEXT NOT NULL);
 CREATE INDEX evidence_skill ON evidence(skill,created);
 CREATE TABLE plans(id TEXT PRIMARY KEY,created TEXT NOT NULL,body TEXT NOT NULL,version TEXT NOT NULL);
 CREATE TABLE mistakes(id TEXT PRIMARY KEY,attempt_id TEXT REFERENCES attempts(id),original TEXT NOT NULL,corrected TEXT NOT NULL,category TEXT NOT NULL,explanation TEXT NOT NULL,created TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'learning',due TEXT NOT NULL,UNIQUE(attempt_id));
 CREATE TABLE cards(id TEXT PRIMARY KEY,term TEXT NOT NULL UNIQUE,meaning TEXT NOT NULL,example TEXT NOT NULL,state TEXT NOT NULL,due TEXT NOT NULL,created TEXT NOT NULL,active_uses INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX cards_due ON cards(due);
 CREATE TABLE reviews(id TEXT PRIMARY KEY,card_id TEXT NOT NULL REFERENCES cards(id),rating INTEGER CHECK(rating BETWEEN 1 AND 4),kind TEXT NOT NULL,hinted INTEGER NOT NULL,created TEXT NOT NULL,log TEXT NOT NULL,algorithm TEXT NOT NULL);
 CREATE TABLE conversations(id TEXT PRIMARY KEY,scenario TEXT NOT NULL,mode TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT NOT NULL REFERENCES conversations(id),role TEXT NOT NULL,content TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE writing(id TEXT PRIMARY KEY,task TEXT NOT NULL,original TEXT NOT NULL,revised TEXT NOT NULL DEFAULT '',assessment TEXT,status TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE documents(id TEXT PRIMARY KEY,name TEXT NOT NULL,text TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE audio(id TEXT PRIMARY KEY,path TEXT NOT NULL,mime TEXT NOT NULL,transcript TEXT,status TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE model_runs(id TEXT PRIMARY KEY,model TEXT NOT NULL,kind TEXT NOT NULL,elapsed_ms INTEGER NOT NULL,first_token_ms INTEGER,tokens INTEGER,prompt_version TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE cache(key TEXT PRIMARY KEY,value TEXT NOT NULL,created TEXT NOT NULL);
 INSERT INTO migrations VALUES(1,datetime('now')); COMMIT;`);
}
// v0.1.1: append-only revisions and a separate teaching workflow.
if(!db.prepare('SELECT version FROM migrations WHERE version=2').get()){
 db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE grading_revisions(id TEXT PRIMARY KEY,attempt_id TEXT NOT NULL REFERENCES attempts(id),version TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('correct','incorrect','review_required')),score REAL CHECK(score BETWEEN 0 AND 1),reason TEXT NOT NULL,topic TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(attempt_id,version));
 CREATE TABLE learning_sessions(id TEXT PRIMARY KEY,topic_id TEXT NOT NULL,plan_id TEXT REFERENCES plans(id),status TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE learning_events(id TEXT PRIMARY KEY,lesson_id TEXT NOT NULL REFERENCES learning_sessions(id),stage_id TEXT NOT NULL,question_id TEXT,kind TEXT NOT NULL,answer TEXT NOT NULL,verdict TEXT NOT NULL,assisted INTEGER NOT NULL,created TEXT NOT NULL);
 CREATE TABLE item_exposures(item_id TEXT PRIMARY KEY,purpose TEXT NOT NULL,lesson_id TEXT REFERENCES learning_sessions(id),created TEXT NOT NULL);
 CREATE TABLE topic_checks(id TEXT PRIMARY KEY,event_id TEXT UNIQUE NOT NULL REFERENCES learning_events(id),topic_id TEXT NOT NULL,question_id TEXT UNIQUE NOT NULL,score REAL NOT NULL,delayed INTEGER NOT NULL,created TEXT NOT NULL);
 CREATE TABLE spaced_topics(id TEXT PRIMARY KEY,topic_id TEXT NOT NULL,lesson_id TEXT NOT NULL REFERENCES learning_sessions(id),due TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(lesson_id,due));
 CREATE INDEX spaced_topics_due ON spaced_topics(due,status);
 CREATE TABLE lesson_help(id TEXT PRIMARY KEY,lesson_id TEXT NOT NULL REFERENCES learning_sessions(id),stage_id TEXT NOT NULL,question TEXT NOT NULL,answer TEXT NOT NULL,source TEXT NOT NULL,created TEXT NOT NULL);
 INSERT INTO migrations VALUES(2,datetime('now')); COMMIT;`);
}
// Vocabulary Mastery: sense-level records, immutable block membership and attempt evidence.
if(!db.prepare('SELECT version FROM migrations WHERE version=3').get()){
 db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE vocab_entries(id TEXT PRIMARY KEY,canonical TEXT NOT NULL UNIQUE,body TEXT NOT NULL,quality TEXT NOT NULL,source TEXT NOT NULL,card_id TEXT UNIQUE REFERENCES cards(id),created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE vocab_flags(entry_id TEXT PRIMARY KEY REFERENCES vocab_entries(id),favourite INTEGER NOT NULL DEFAULT 0,familiar INTEGER NOT NULL DEFAULT 0,difficult INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE vocab_blocks(id TEXT PRIMARY KEY,title TEXT NOT NULL,goal TEXT NOT NULL,topic TEXT NOT NULL,level TEXT NOT NULL,mode TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE vocab_block_entries(block_id TEXT NOT NULL REFERENCES vocab_blocks(id),entry_id TEXT NOT NULL REFERENCES vocab_entries(id),position INTEGER NOT NULL,PRIMARY KEY(block_id,entry_id),UNIQUE(block_id,position));
 CREATE TABLE vocab_materials(id TEXT PRIMARY KEY,block_id TEXT NOT NULL REFERENCES vocab_blocks(id),body TEXT NOT NULL,fingerprint TEXT NOT NULL UNIQUE,version TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE vocab_sessions(id TEXT PRIMARY KEY,block_id TEXT NOT NULL REFERENCES vocab_blocks(id),mode TEXT NOT NULL,status TEXT NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE vocab_exposures(material_id TEXT PRIMARY KEY REFERENCES vocab_materials(id),session_id TEXT NOT NULL REFERENCES vocab_sessions(id),created TEXT NOT NULL);
 CREATE TABLE vocab_attempts(id TEXT PRIMARY KEY,request_id TEXT NOT NULL,session_id TEXT NOT NULL REFERENCES vocab_sessions(id),material_id TEXT NOT NULL REFERENCES vocab_materials(id),gap_id TEXT NOT NULL,entry_id TEXT NOT NULL REFERENCES vocab_entries(id),answer TEXT NOT NULL,verdict TEXT NOT NULL,assisted INTEGER NOT NULL,stage INTEGER NOT NULL,round INTEGER NOT NULL,phase TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(request_id,gap_id));
 CREATE INDEX vocab_attempts_entry ON vocab_attempts(entry_id,created);
 CREATE TABLE vocab_rounds(id TEXT PRIMARY KEY,session_id TEXT NOT NULL REFERENCES vocab_sessions(id),round INTEGER NOT NULL,status TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(session_id,round));
 CREATE TABLE vocab_reviews(id TEXT PRIMARY KEY,entry_id TEXT NOT NULL REFERENCES vocab_entries(id),block_id TEXT NOT NULL REFERENCES vocab_blocks(id),due TEXT NOT NULL,status TEXT NOT NULL,session_id TEXT REFERENCES vocab_sessions(id),created TEXT NOT NULL);
 CREATE INDEX vocab_reviews_due ON vocab_reviews(status,due);
 CREATE TABLE vocab_help(id TEXT PRIMARY KEY,session_id TEXT NOT NULL REFERENCES vocab_sessions(id),material_id TEXT REFERENCES vocab_materials(id),question TEXT NOT NULL,answer TEXT NOT NULL,source TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE vocab_ai_runs(id TEXT PRIMARY KEY,block_id TEXT REFERENCES vocab_blocks(id),kind TEXT NOT NULL,status TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE vocab_collections(id TEXT PRIMARY KEY,title TEXT NOT NULL,topic TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE vocab_collection_entries(collection_id TEXT NOT NULL REFERENCES vocab_collections(id),entry_id TEXT NOT NULL REFERENCES vocab_entries(id),PRIMARY KEY(collection_id,entry_id));
 INSERT INTO migrations VALUES(3,datetime('now')); COMMIT;`);
}
// v0.3: provider-neutral intelligence, persistent quotas and resumable work. No secrets.
if(!db.prepare('SELECT version FROM migrations WHERE version=4').get()){
 db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE ai_models(id TEXT PRIMARY KEY,body TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE ai_requests(id TEXT PRIMARY KEY,model_id TEXT NOT NULL,task TEXT NOT NULL,status TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,finished TEXT);
 CREATE INDEX ai_requests_created ON ai_requests(created);
 CREATE TABLE ai_quota_reservations(id TEXT PRIMARY KEY,model_id TEXT NOT NULL,day TEXT NOT NULL,created_ms INTEGER NOT NULL,input_tokens INTEGER NOT NULL,status TEXT NOT NULL,body TEXT NOT NULL);
 CREATE INDEX ai_quota_window ON ai_quota_reservations(model_id,day,created_ms);
 CREATE TABLE ai_breakers(model_id TEXT PRIMARY KEY,failures INTEGER NOT NULL,open_until INTEGER NOT NULL,reason TEXT NOT NULL);
 CREATE TABLE ai_benchmarks(id TEXT PRIMARY KEY,model_id TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE ai_content_reviews(id TEXT PRIMARY KEY,cache_key TEXT NOT NULL,generator TEXT NOT NULL,reviewer TEXT,status TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE ai_jobs(id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE ai_pending(id TEXT PRIMARY KEY,kind TEXT NOT NULL,request_id TEXT NOT NULL UNIQUE,status TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE ai_live_sessions(id TEXT PRIMARY KEY,model_id TEXT NOT NULL,status TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE ai_live_events(id TEXT PRIMARY KEY,session_id TEXT NOT NULL REFERENCES ai_live_sessions(id),sequence INTEGER NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(session_id,sequence));
 INSERT INTO migrations VALUES(4,datetime('now')); COMMIT;`);
}
export const now=()=>new Date().toISOString();
export const id=()=>randomUUID();
export function tx<T>(fn:()=>T):T{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}
export function setting<T>(key:string,fallback:T):T{const row=db.prepare('SELECT value FROM settings WHERE key=?').get(key);return row?JSON.parse(String(row.value)):fallback;}
export function setSetting(key:string,value:unknown){db.prepare('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));}
export const defaultProfile:Profile={name:'',age:18,languages:'',education:'',profession:'',goals:'',interests:'',selfLevel:'B1',targetLevel:'B2',minutes:30,accent:'International',program:'Balanced English',onboarded:false,uiLanguage:'ru'};
export function profile():Profile{
 const saved=db.prepare('SELECT value FROM profile WHERE id=1').get();
 if(saved)return JSON.parse(String(saved.value));
 let text:string;
 try{text=readFileSync(path.join(dataDir,'profile-defaults.json'),'utf8');}
 catch(error){
  if((error as NodeJS.ErrnoException).code==='ENOENT')return defaultProfile;
  throw Error('Не удалось прочитать локальные настройки профиля.');
 }
 try{return ProfileSchema.parse(JSON.parse(text));}
 catch{throw Error('Локальные настройки профиля имеют неверный формат.');}
}
export function evidence():Evidence[]{return db.prepare(`SELECT e.item_id AS itemId,e.skill,e.level,CASE WHEN r.id IS NULL THEN e.score ELSE r.score END AS score,e.hinted,e.context,e.created,e.delayed FROM evidence e JOIN attempts a ON a.id=e.attempt_id JOIN sessions s ON s.id=a.session_id LEFT JOIN grading_revisions r ON r.attempt_id=a.id AND r.version='contextual-v2' WHERE s.kind IN ('assessment','checkpoint') AND (r.id IS NULL OR r.score IS NOT NULL) ORDER BY e.created`).all().map(r=>({...r,hinted:!!r.hinted,delayed:!!r.delayed})) as Evidence[];}
export function exportData(){const tables=['profile','settings','sessions','attempts','evidence','plans','mistakes','cards','reviews','conversations','messages','writing','documents','audio','model_runs','migrations','grading_revisions','learning_sessions','learning_events','item_exposures','topic_checks','spaced_topics','lesson_help','vocab_entries','vocab_flags','vocab_blocks','vocab_block_entries','vocab_materials','vocab_sessions','vocab_exposures','vocab_attempts','vocab_rounds','vocab_reviews','vocab_help','vocab_ai_runs','vocab_collections','vocab_collection_entries','ai_models','ai_requests','ai_quota_reservations','ai_breakers','ai_benchmarks','ai_content_reviews','ai_jobs','ai_pending','ai_live_sessions','ai_live_events'];return {version:4,exported:now(),tables:Object.fromEntries(tables.map(t=>[t,db.prepare(`SELECT * FROM ${t}`).all()]))};}
export function backup(){const directory=path.join(dataDir,'backups');mkdirSync(directory,{recursive:true,mode:0o700});const file=path.join(directory,`mentor-${Date.now()}-${id().slice(0,8)}.sqlite`);db.prepare('VACUUM INTO ?').run(file);if(process.platform!=='win32')chmodSync(file,0o600);return {file,bytes:readFileSync(file).length};}
