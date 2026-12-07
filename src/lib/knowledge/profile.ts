import type {KnowledgeData,Observation} from './types';
export const KNOWLEDGE_VERSION='knowledge-1';
export const stateLabels={insufficient:'Недостаточно данных',unseen:'Не изучено',study:'Требует изучения',reinforce:'Требует закрепления',partial:'Частично освоено',confident:'Уверенно освоено',review:'Требует повторения'};
export type KnowledgeState=keyof typeof stateLabels;
const production=new Set(['gap','translation','writing','speaking']);
const reliable=(o:Observation)=>o.quality==='rule'&&o.outcome!=='pending';
const independent=(o:Observation)=>reliable(o)&&o.assisted===false;
const autonomous=(o:Observation)=>independent(o)&&production.has(o.kind);
const uniqueTasks=(rows:Observation[])=>[...new Map(rows.map(o=>[o.task,o])).values()];
const attemptId=(o:Observation)=>o.id.split(':error:')[0];
function attempts(rows:Observation[]){const map=new Map<string,Observation>();for(const o of rows){const previous=map.get(attemptId(o));if(!previous||o.outcome==='incorrect'||previous.outcome==='pending'&&o.outcome==='correct')map.set(attemptId(o),o);}return [...map.values()];}
export function buildKnowledgeProfile(data:KnowledgeData,time=Date.now()){
 const observations=[...new Map(data.observations.map(o=>[o.id,o])).values()].sort((a,b)=>a.created.localeCompare(b.created)||a.id.localeCompare(b.id));
 const competencies=data.definitions.map(def=>{
  const rows=observations.filter(o=>o.competencies.includes(def.id)),all=attempts(rows),assessed=all.filter(reliable),distinct=uniqueTasks(rows.filter(autonomous)),recent=distinct.slice(-3),successes=distinct.filter(o=>o.outcome==='correct'&&o.target),failures=distinct.filter(o=>o.outcome==='incorrect');
  const dates=new Set(recent.map(o=>o.created.slice(0,10)));const sufficient=!def.domain&&recent.length===3&&recent.every(o=>o.outcome==='correct'&&o.target&&!rows.some(p=>p.task===o.task&&reliable(p)&&p.outcome==='incorrect'))&&dates.size>=2&&recent.some(o=>o.delayed);
  const last=assessed.at(-1)?.created??null;const due=data.due.filter(d=>d.competency===def.id).sort((a,b)=>a.date.localeCompare(b.date))[0]?.date??null;
  let state:KnowledgeState=!rows.length?(def.domain||data.studied.includes(def.id)?'insufficient':'unseen'):!assessed.length?'insufficient':recent.filter(o=>o.outcome==='incorrect').length>=2?'study':sufficient?'confident':successes.length>=2?'partial':'reinforce';
  if(due&&Date.parse(due)<=time&&assessed.length&&state!=='study')state='review';
  const prior=distinct.slice(-6,-3),trend=prior.length>=2&&recent.length>=2?(recent.filter(o=>o.outcome==='correct').length/recent.length>prior.filter(o=>o.outcome==='correct').length/prior.length?'improving':recent.filter(o=>o.outcome==='correct').length/recent.length<prior.filter(o=>o.outcome==='correct').length/prior.length?'declining':'stable'):'insufficient';
  const counts={attempts:all.length,correct:assessed.filter(o=>o.outcome==='correct').length,incorrect:assessed.filter(o=>o.outcome==='incorrect').length,pending:all.filter(o=>!reliable(o)).length,independent:all.filter(o=>o.assisted===false&&o.quality!=='self-report').length,hinted:all.filter(o=>o.assisted===true).length,unknownAssistance:all.filter(o=>o.assisted===null).length,distinctTasks:uniqueTasks(assessed).length,autonomousSuccesses:successes.length,passiveSuccesses:uniqueTasks(rows.filter(o=>independent(o)&&['recognition','context'].includes(o.kind)&&o.outcome==='correct')).length};
  return {...def,state,label:stateLabels[state],counts,last,due,trend,sufficient,recheck:!sufficient||state==='review',reason:!rows.length?'Результатов нет; это не свидетельство слабых знаний.':!assessed.length?'Есть только предварительные, неподтверждённые или самостоятельные оценки. Нужна проверка.':`${counts.correct} верных и ${counts.incorrect} неверных проверенных ответов; ${counts.distinctTasks} разных заданий. ${sufficient?'Три самостоятельных успеха на разных заданиях, в разные дни, включая отсроченную проверку.':'Для уверенного освоения нужны независимые проверки в новых контекстах и отсроченное подтверждение.'}`,sources:[...new Set(rows.map(o=>o.source))],evidence:rows,kinds:Object.fromEntries(['recognition','context','supported','translation','writing','speaking','gap','self-review'].map(k=>[k,attempts(rows.filter(o=>o.kind===k)).length])),reliableFailures:failures.length};
 });
 const grouped=new Map<string,Observation[]>();for(const o of observations.filter(o=>o.outcome==='incorrect'&&o.errorKey&&['rule','ai'].includes(o.quality))){const key=o.errorKey!;grouped.set(key,[...(grouped.get(key)||[]),o]);}
 const errors=[...grouped].map(([key,examples])=>{
  const confirmed=examples.filter(reliable),latest=confirmed.at(-1)?.created??examples.at(-1)!.created;const failedTasks=new Set(examples.map(o=>o.task));
  const successes=uniqueTasks(observations.filter(o=>autonomous(o)&&o.target&&o.outcome==='correct'&&o.created>latest&&!failedTasks.has(o.task)&&(key==='construction:responsible-for'?/responsible for/i.test(o.answer):o.competencies.includes(key))));
  const resolved=confirmed.length>0&&successes.length>=3&&new Set(successes.map(o=>o.created.slice(0,10))).size>=2&&successes.some(o=>o.delayed);
  const repeats=uniqueTasks(confirmed).length;return {key,title:key==='construction:responsible-for'?'be responsible for':data.definitions.find(d=>d.id===key)?.title??key,competency:examples[0].competencies.find(c=>c.startsWith('grammar:')||c.startsWith('term:'))??key,repeats,occurrences:confirmed.length,provisional:examples.length-confirmed.length,first:examples[0].created,last:latest,successes:successes.map(o=>({id:o.id,task:o.task,date:o.created,answer:o.answer})),status:resolved?'resolved':!confirmed.length?'provisional':successes.length?'improving':'open',needsPractice:!resolved,examples};
 });
 return {version:KNOWLEDGE_VERSION,competencies,errors,recentTerms:data.recentTerms,conversations:data.conversations,totals:{observations:observations.length,attempts:attempts(observations).length,confirmedErrors:errors.reduce((n,e)=>n+e.occurrences,0)},limitations:['Самооценка уровня не считается доказанным CEFR.','AI-разборы предварительные: они не заменяют независимую проверку и не понижают подтверждённое освоение.','Транскрипция не доказывает беглость или произношение.','Пропуски исторических данных о подсказках не трактуются как самостоятельный ответ.']};
}
export type KnowledgeProfile=ReturnType<typeof buildKnowledgeProfile>;
