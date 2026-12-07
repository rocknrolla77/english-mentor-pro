import {tmpdir} from 'node:os';
import {join as joinTemp} from 'node:path';
import {beforeAll,afterAll,describe,it,expect,vi} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {topics,topicById} from '../src/content/lessons';
import {items} from '../src/content/bank';
import {gradeAnswer} from '../src/lib/grading';
import type {Evidence} from '../src/lib/types';
let storage:typeof import('../src/lib/db'),learning:typeof import('../src/lib/learning'),planner:typeof import('../src/lib/pedagogy');
const dir=mkdtempSync(joinTemp(tmpdir(),'emp-pedagogy-'));
const row=(itemId:string,score:number,skill:Evidence['skill']='grammar'):Evidence=>({itemId,score,skill,level:'B2',hinted:false,context:itemId,delayed:false,created:'2026-12-01T10:00:00Z'});
beforeAll(async()=>{process.env.EMP_DATA_DIR=dir;storage=await import('../src/lib/db');learning=await import('../src/lib/learning');planner=await import('../src/lib/pedagogy');});
afterAll(()=>{storage.db.close();rmSync(dir,{recursive:true,force:true});});
function finish(s:ReturnType<typeof learning.publicLesson>){for(let i=0;s.status==='active'&&i<40;i++){const q=Object.values(topicById(s.topic.id).questions).find(q=>q.id===s.question?.id);s=learning.lessonAction(s.id,s.stage!.id,q?'answer':['listening','writing','speaking'].includes(s.stage!.id)?'answer':'next',q?q.answers[0]:'The project has made progress. I will confirm the dates with the supplier.');}expect(s.status).toBe('completed');return s;}
describe('three diagnostic profiles produce substantive programmes',()=>{
 it('A grammar, B vocabulary, C interaction differ in content, actions, time, repeats',()=>{
 const A=[row('g14',0),row('g23',0),row('g34',0),row('v5',1,'vocabulary'),row('v7',1,'vocabulary')];
 const B=[row('g14',1),row('g23',1),row('g34',1),row('v5',0,'vocabulary'),row('v7',0,'vocabulary')];
 const C=[row('r2',1,'reading'),row('r6',1,'reading'),row('speech-1',0,'spokenInteraction'),row('speech-2',0,'spokenInteraction')];
 const plans=[A,B,C].map(x=>planner.makeLearningPlan(x,storage.defaultProfile));
 expect(plans.map(p=>p.firstTopic)).toEqual(['conditionals','collocations','clarification']);
 expect(new Set(plans.map(p=>topicById(p.firstTopic).simple)).size).toBe(3);
 expect(new Set(plans.map(p=>JSON.stringify(p.strands))).size).toBe(3);
 expect(plans.map(p=>topicById(p.firstTopic).level)).toEqual(['B1 → B2','B1 → B2','B1']);
 expect(topicById(plans[0].firstTopic).questions.guided.options).toBeUndefined();expect(topicById(plans[2].firstTopic).questions.guided.options).toBeDefined();
 const stages=plans.map(p=>learning.stagesFor(topicById(p.firstTopic),60));
 expect(stages[2].findIndex(s=>s.id==='speaking')).toBeLessThan(stages[2].findIndex(s=>s.id==='writing'));
 expect(stages[0].findIndex(s=>s.id==='speaking')).toBeGreaterThan(stages[0].findIndex(s=>s.id==='writing'));
 expect(new Set(stages.map(s=>JSON.stringify(s.map(x=>x.minutes)))).size).toBeGreaterThan(1);
 expect(plans[0].reviewDays).not.toEqual(plans[2].reviewDays);
 expect(plans.every(p=>p.days.length===7&&p.weeks.length===4)).toBe(true);for(const schedule of stages){expect(schedule.reduce((n,s)=>n+s.minutes,0)).toBe(60);expect(schedule.find(s=>s.id==='summary')!.minutes).toBeLessThan(5);}
 });
 it('prioritizes repeated new check failures even without diagnostic errors',()=>{const p=planner.makeLearningPlan([],storage.defaultProfile,[{topic_id:'passive',score:0,delayed:0,created:'x'},{topic_id:'passive',score:0,delayed:0,created:'y'}]);expect(p.firstTopic).toBe('passive');expect(p.ranked[0].state).toBe('gap');});
 it('treats one error as a probe and unknown as unknown',()=>{const p=planner.makeLearningPlan([row('g15',0)],storage.defaultProfile);expect(p.ranked.find(r=>r.id==='passive')!.state).toBe('probe');expect(p.ranked.find(r=>r.id==='perfect')!.state).toBe('unknown');});
 it('uses new and delayed outcomes to change later lessons',()=>{const r=[row('g14',0),row('g23',0)];const before=planner.makeLearningPlan(r,storage.defaultProfile),after=planner.makeLearningPlan(r,storage.defaultProfile,[{topic_id:'conditionals',score:1,delayed:0,created:'x'},{topic_id:'conditionals',score:1,delayed:1,created:'y'}]);expect(after.firstTopic).not.toBe(before.firstTopic);expect(after.ranked.find(r=>r.id==='conditionals')!.state).toBe('retained');});
});
describe('grading conserves uncertainty and history',()=>{
 it('accepts natural alternatives and quarantines unresolved answers',()=>{for(const [id,answer] of [['v4','really'],['v5','assign'],['g20','already'],['g34','could have cancelled']])expect(gradeAnswer(items.find(i=>i.id===id)!,answer).status).toBe('correct');expect(gradeAnswer(items.find(i=>i.id==='v2')!,'skip').status).toBe('review_required');expect(gradeAnswer(items.find(i=>i.id==='v5')!,'have').status).toBe('incorrect');});
 it('has separate, globally unique teaching and reserve questions',()=>{const all=topics.flatMap(t=>Object.values(t.questions));expect(new Set(all.map(q=>q.id)).size).toBe(all.length);expect(all.some(q=>items.some(i=>i.id===q.id))).toBe(false);});
});
describe('persisted teaching state machine',()=>{
 it('runs offline with teaching, remediation and a bounded recovery loop',()=>{let s=learning.startLesson('conditionals');expect(s.stage!.id).toBe('goal');const request=storage.id();s=learning.lessonAction(s.id,'goal','next','',0,undefined,request);const again=learning.lessonAction(s.id,'goal','next','',0,undefined,request);expect(again.stage!.id).toBe('pre');expect(storage.db.prepare('SELECT * FROM learning_events WHERE id=?').all(request)).toHaveLength(1);s=learning.lessonAction(s.id,'pre','answer','Будущее');expect(s.stage!.id).toBe('explanation');expect(s.topic.simple).toContain('would');expect(JSON.stringify(s)).not.toContain('cond-check');expect(s).not.toHaveProperty('topic.questions');while(s.stage!.id!=='guided')s=learning.lessonAction(s.id,s.stage!.id,'next');s=learning.lessonAction(s.id,'guided','answer','had tested');expect(s.state.feedback).toContain('Подсказка');s=learning.lessonAction(s.id,'guided','answer','had tested');expect(s.question!.id).toBe('cond-alt');s=learning.lessonAction(s.id,'guided','answer','had visited');expect(s.state.remedial).toBe(true);expect(s.stage!.id).toBe('explanation');while(s.stage!.id!=='guided')s=learning.lessonAction(s.id,s.stage!.id,'next');s=learning.lessonAction(s.id,'guided','answer','had tested');expect(s.stage!.id).toBe('independent');s=learning.lessonAction(s.id,'independent','answer','would install');expect(s.state.harder).toBe(true);s=finish(s);expect(s.reviews).toHaveLength(3);expect(storage.db.prepare('SELECT * FROM topic_checks').all()).toHaveLength(2);expect(storage.evidence()).toHaveLength(0);});
 it('does not repeat a seen check as independent evidence',()=>{let s=learning.startLesson('conditionals');expect(s.stages.find(st=>st.id==='check')!.kind).toBe('Retrieval Practice');s=finish(s);expect(storage.db.prepare('SELECT * FROM topic_checks').all()).toHaveLength(2);});
 it('restores draft and exact stage after a new process opens database',()=>{let s=learning.startLesson('collocations');s=learning.lessonAction(s.id,'goal','next');learning.lessonAction(s.id,'pre','save','Наличие',3);const child=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',`import {publicLesson} from './src/lib/learning.ts'; console.log(JSON.stringify(publicLesson('${s.id}')));`],{cwd:process.cwd(),env:{...process.env,EMP_DATA_DIR:dir},encoding:'utf8'});expect(child.status,child.stderr).toBe(0);const restored=JSON.parse(child.stdout);expect(restored.stage.id).toBe('pre');expect(restored.state.draft).toBe('Наличие');expect(learning.startLesson('passive').id).toBe(s.id);finish(learning.publicLesson(s.id));});
 it('keeps prepared help usable if Ollama fails',async()=>{const s=learning.startLesson('perfect');const ai=await import('../src/lib/ai');const spy=vi.spyOn(ai.ai,'generate').mockRejectedValue(Error('offline'));const h=await learning.lessonHelp(s.id,'Объясни проще');expect(h.source).toBe('Подготовленное объяснение');expect(h.answer).toContain('Present Perfect');spy.mockRestore();finish(h.lesson);});
 it('only unlocks scheduled review when due and uses new items',()=>{const r=storage.db.prepare("SELECT * FROM spaced_topics WHERE topic_id='perfect' ORDER BY due LIMIT 1").get()!;expect(()=>learning.startLesson(undefined,String(r.id))).toThrow('Срок');storage.db.prepare('UPDATE spaced_topics SET due=? WHERE id=?').run('2026-01-01T00:00:00Z',r.id);let s=learning.startLesson(undefined,String(r.id));expect(s.question!.id).toBe('perf-d1');expect(s.stage!.kind).toBe('Knowledge Check');s=finish(s);expect(storage.db.prepare('SELECT delayed FROM topic_checks WHERE question_id=?').get('perf-d1')!.delayed).toBe(1);});
});
