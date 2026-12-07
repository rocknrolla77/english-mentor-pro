import {tmpdir} from 'node:os';
import {join as joinTemp} from 'node:path';
import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync,existsSync,writeFileSync,statSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {items} from '../src/content/bank';
let storage:typeof import('../src/lib/db');let service:typeof import('../src/lib/service');
const dir=mkdtempSync(joinTemp(tmpdir(),'emp-test-'));
beforeAll(async()=>{process.env.EMP_DATA_DIR=dir;storage=await import('../src/lib/db');service=await import('../src/lib/service');});
afterAll(()=>{storage.db.close();rmSync(dir,{recursive:true,force:true});});
describe('durable learning transactions',()=>{
 it('applies the migration',()=>{expect(storage.db.prepare('SELECT version FROM migrations').all()).toHaveLength(4);expect(storage.db.prepare('PRAGMA foreign_keys').get()?.foreign_keys).toBe(1);});
 it('saves and restores an unfinished lesson',()=>{const s=service.startSession('lesson','quick');service.saveSession(s.id,{draft:'unfinished',seconds:15});const restored=service.publicSession(s.id);expect(restored.state.draft).toBe('unfinished');expect(service.startSession('lesson','quick').id).toBe(s.id);});
 it('grades once, preserves evidence and an actual error',()=>{const s=service.startSession('assessment','quick','reading');const result=service.submitAnswer(s.id,s.item!.id,'finished',false);expect(result.correct).toBeNull();const again=service.submitAnswer(s.id,s.item!.id,'another answer',false);expect(again.replayed).toBe(true);expect(storage.db.prepare('SELECT * FROM attempts WHERE session_id=?').all(s.id)).toHaveLength(1);expect(storage.evidence()).toHaveLength(1);expect(storage.db.prepare('SELECT * FROM mistakes').all()).toHaveLength(1);expect(storage.db.prepare('SELECT * FROM plans').all()).toHaveLength(1);});
 it('does not reveal answer before submitting',()=>{const s=service.startSession('assessment','quick');expect(s.item).not.toHaveProperty('answers');expect(s.item).not.toHaveProperty('explanation');expect(s.item).not.toHaveProperty('audioText');});
 it('rejects out-of-sequence answers',()=>{const s=service.startSession('assessment','quick');expect(()=>service.submitAnswer(s.id,'unknown','x',false)).toThrow();});
 it('keeps incomplete sessions honest',()=>{const s=service.startSession('assessment','quick');expect(s.status).toBe('active');expect(storage.evidence().every(e=>e.skill!=='pronunciation')).toBe(true);});
 it('requires audio delivery before a listening answer',()=>{const s=service.startSession('practice','quick','listening');expect(()=>service.submitAnswer(s.id,s.item!.id,items.find(x=>x.id===s.item!.id)!.answers[0],false)).toThrow('прослушайте');});
 it('rolls back failed transactions',()=>{expect(()=>storage.tx(()=>{storage.setSetting('rollback',true);throw Error('fail');})).toThrow();expect(storage.setting('rollback',false)).toBe(false);});
 it('exports all persisted learning records',()=>{const exported=storage.exportData();expect(exported.tables.attempts.length).toBe(1);expect(exported.tables.evidence.length).toBe(1);});
 it('creates an integral SQLite snapshot',()=>{const result=storage.backup();expect(existsSync(result.file)).toBe(true);const copy=new DatabaseSync(result.file);expect(copy.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');expect(copy.prepare('SELECT COUNT(*) AS n FROM attempts').get()?.n).toBe(1);copy.close();});
 it('persists records after reopening SQLite',()=>{const copy=new DatabaseSync(dir+'/mentor.sqlite');expect(copy.prepare('SELECT COUNT(*) AS n FROM attempts').get()?.n).toBe(1);copy.close();});
});


it('uses private instance defaults only when the database has no saved profile',()=>{
 const defaults=joinTemp(dir,'profile-defaults.json');
 const before=storage.db.prepare('SELECT count(*) n FROM profile').get()!.n;
 expect(storage.profile()).toEqual(storage.defaultProfile);
 writeFileSync(defaults,JSON.stringify({...storage.defaultProfile,name:'Synthetic instance defaults'}));
 expect(storage.profile().name).toBe('Synthetic instance defaults');
 expect(storage.db.prepare('SELECT count(*) n FROM profile').get()!.n).toBe(before);
 storage.db.prepare('INSERT INTO profile VALUES(?,?)').run(1,JSON.stringify({...storage.defaultProfile,name:'Synthetic saved learner'}));
 expect(storage.profile().name).toBe('Synthetic saved learner');
});


it('restricts SQLite and backup file modes on POSIX',()=>{
 if(process.platform==='win32')return;
 for(const suffix of ['', '-wal', '-shm']){
  const file=joinTemp(dir,'mentor.sqlite'+suffix);
  expect(statSync(file).mode&0o777).toBe(0o600);
 }
 expect(statSync(storage.backup().file).mode&0o777).toBe(0o600);
});
