import {describe,it,expect} from 'vitest';
import {checkAnswer,normalize,nextDifficulty,priority,summarize,makePlan,selectItem,prerequisite} from '../src/lib/engine';
import {items,counts} from '../src/content/bank';
import {schedule,newCard} from '../src/lib/srs';
import {validateReview,ReviewSchema,assertLocal} from '../src/lib/validation';
import type {Evidence} from '../src/lib/types';
const e=(i:number,score=1):Evidence=>({itemId:`i${i}`,skill:'grammar',level:'B2',score,hinted:false,context:`context-${i}`,created:new Date().toISOString(),delayed:false});
describe('assessment and adaptation',()=>{
 it('uses normalized variants',()=>{expect(normalize('  HAVE  worked. ')).toBe('have worked');expect(checkAnswer(items.find(i=>i.id==='g13')!,'have been working')).toBe(true);expect(checkAnswer(items[0],'open')).toBe(false);});
 it('accepts US and UK spelling explicitly',()=>{const item=items.find(i=>i.id==='g34')!;expect(checkAnswer(item,'would have canceled')).toBe(true);expect(checkAnswer(item,'would have cancelled')).toBe(true);});
 it('does not change difficulty after one response',()=>expect(nextDifficulty('B2',[1])).toBe('B2'));
 it('raises and lowers after three consistent responses',()=>{expect(nextDifficulty('B2',[1,1,1])).toBe('C1');expect(nextDifficulty('B2',[0,0,0])).toBe('B1');expect(nextDifficulty('C2',[1,1,1])).toBe('C2');});
 it('normalizes priority weights and clips factors',()=>{expect(priority([1,0,0,0,0])).toBe(.35);expect(priority([2,0,0,0,0])).toBe(.35);expect(priority([1,0,0,0,0],[35,25,20,10,10])).toBe(.35);expect(()=>priority([1,1,1,1,1],[0,0,0,0,0])).toThrow();});
 it('does not mistake unknown for weak',()=>{expect(summarize([],'speaking' as any).status).toBe('Not assessed');const p=makePlan([],60,'Balanced English');expect(p.ranked.every(x=>x.action==='diagnose')).toBe(true);expect(p.overallLevel).toBeNull();});
 it('requires independent items',()=>{expect(summarize([e(1),e(1),e(1)],'grammar').n).toBe(1);expect(summarize([e(1),e(1),e(1)],'grammar').estimatedLevel).toBeNull();});
 it('excludes hinted answers',()=>expect(summarize([{...e(1),hinted:true}],'grammar').n).toBe(0));
 it('requires delayed evidence before mastery',()=>{const rows=Array.from({length:5},(_,i)=>e(i));expect(summarize(rows,'grammar').status).toBe('Developing');rows[4].delayed=true;expect(summarize(rows,'grammar').status).toBe('Practically mastered');});
 it('identifies skill level only with three successful comparable items',()=>{expect(summarize([e(1),e(2)],'grammar').estimatedLevel).toBeNull();expect(summarize([e(1),e(2),e(3)],'grammar').estimatedLevel).toBe('B2');});
 it('selects unseen items and respects exhausted banks',()=>{expect(selectItem(items,items.map(i=>i.id),'B2')).toBeNull();expect(selectItem(items,[],'B2','reading')?.skill).toBe('reading');});
 it('honours prerequisite gaps',()=>expect(prerequisite('mixed-conditionals',{conditionals:.3})).toBe('conditionals'));
 it('keeps all items original and complete',()=>{expect(new Set(items.map(i=>i.id)).size).toBe(items.length);expect(items.every(i=>i.answers.length&&i.explanation&&i.quality&&i.source)).toBe(true);expect(counts.objective).toBeGreaterThan(60);});
});
describe('FSRS',()=>{
 it('schedules Good after now',()=>expect(schedule(newCard(),3).card.due.getTime()).toBeGreaterThan(Date.now()));
 it('limits hinted ratings',()=>{const c=newCard();expect(schedule(c,4,true).card.scheduled_days).toBe(schedule(c,2).card.scheduled_days);});
 it('round trips persisted dates',()=>expect(()=>schedule(JSON.parse(JSON.stringify(newCard())),3)).not.toThrow());
 it('rejects invalid ratings',()=>expect(()=>schedule(newCard(),9)).toThrow());
});
describe('AI evidence and API isolation',()=>{
 const review={taskId:'t',rubricVersion:'production-v1',estimatedLevel:'B2',score:.7,confidence:.6,taskAchievement:.7,grammarAccuracy:.7,vocabularyRange:.7,coherence:.7,fluency:null,strengths:['Clear'],errors:[],alternativeExpressions:[],recommendedSkills:[],evidence:[{quote:'Hello',reason:'Greeting'}],limitations:['Short sample']};
 it('rejects malformed AI responses',()=>expect(()=>ReviewSchema.parse({score:99})).toThrow());
 it('validates actual quotations',()=>expect(validateReview(review,'Hello there','t').score).toBe(.7));
 it('rejects invented evidence',()=>expect(()=>validateReview(review,'Good morning','t')).toThrow());
 it('rejects wrong task IDs',()=>expect(()=>validateReview(review,'Hello there','x')).toThrow());
 it('rejects invented error fragments',()=>expect(()=>validateReview({...review,errors:[{original:'bad',corrected:'good',category:'grammar',explanation:'x',confidence:.8,impact:'minor'}]},'Hello there','t')).toThrow());
 it('rejects foreign hosts',()=>expect(()=>assertLocal(new Request('http://evil.test/api/state'))).toThrow());
 it('rejects cross-origin changes',()=>expect(()=>assertLocal(new Request('http://127.0.0.1:3000/api/profile',{headers:{origin:'https://evil.test'}}))).toThrow());
 it('allows same-origin local requests',()=>expect(()=>assertLocal(new Request('http://127.0.0.1:3000/api/profile',{headers:{origin:'http://127.0.0.1:3000'}}))).not.toThrow());
});
