import type {KnowledgeProfile} from './profile';
import type {Profile} from '../types';
export const priorityLabels={gaps:'Главные подтверждённые пробелы',reinforcement:'Конструкции для закрепления',activation:'Лексика для активации',review:'Плановое повторение',diagnosis:'Дополнительная диагностика'};
export type PriorityKind=keyof typeof priorityLabels;
export function goalTags(p:Pick<Profile,'goals'|'program'>){const text=p.goals+' '+p.program;return [...(/work|business|работ|делов|профессион|interview|собесед/i.test(text)?['business']:[]),...(/speak|говор|общен|переговор|interview|собесед/i.test(text)?['speaking']:[]),...(/writ|пис|письм/i.test(text)?['writing']:[]),...(/listen|аудир|слух/i.test(text)?['listening']:[])];}
export function knowledgePriorities(profile:KnowledgeProfile,p:Pick<Profile,'goals'|'program'|'targetLevel'>,time=Date.now()){
 const goals=goalTags(p);const rows=profile.competencies.filter(c=>!c.domain||['fluency','listening','writing','business','formulation'].includes(c.id)).flatMap(c=>{
  const errors=profile.errors.filter(e=>e.competency===c.id&&e.status!=='resolved');const repeats=errors.reduce((n,e)=>n+e.repeats,0),recovered=errors.reduce((n,e)=>n+e.successes.length,0);
  const activation=(c.id.startsWith('term:')||c.id.startsWith('card:')||c.id.startsWith('expression:'))&&c.counts.passiveSuccesses>0&&c.counts.autonomousSuccesses<2;
  let kind:PriorityKind|undefined=c.state==='study'?'gaps':activation?'activation':c.due&&Date.parse(c.due)<=time?'review':['reinforce','partial'].includes(c.state)?'reinforcement':['insufficient','unseen'].includes(c.state)?'diagnosis':undefined;
  if(!kind)return [];const goalRelevant=goals.some(g=>g==='speaking'?['formulation','fluency','active','phrasals','expressions'].includes(c.id):g===c.id)||goals.includes('business')&&c.evidence.some(o=>o.competencies.includes('business'));
  const days=c.last?Math.max(0,Math.floor((time-Date.parse(c.last))/86400000)):0;
  const overdue=c.due?Math.max(0,Math.floor((time-Date.parse(c.due))/86400000)):0;
  const recentTerm=profile.recentTerms.some(t=>t.id===c.id&&time-Date.parse(t.date)<=30*86400000);
  const materialLevels=c.evidence.map(o=>o.level).filter((x):x is string=>!!x);const relevantLevel=materialLevels.some(l=>l<=p.targetLevel);
  // An ordinal scheduling score, never a proficiency percentage.
  const score=({gaps:100,reinforcement:55,activation:70,review:65,diagnosis:15}[kind])+Math.min(5,repeats)*8-Math.min(3,recovered)*10+(goalRelevant?8:0)+(recentTerm?5:0)+(relevantLevel?3:0)+Math.min(30,kind==='review'?overdue:days)/10;
  const reason=[kind==='gaps'?`${repeats||c.reliableFailures} независимых подтверждений трудности.`:kind==='activation'?`Узнавание/понимание: ${c.counts.passiveSuccesses}; самостоятельные целевые успехи: ${c.counts.autonomousSuccesses}.`:kind==='review'?`Наступил срок существующего повторения: ${c.due?.slice(0,10)}.`:kind==='diagnosis'?'Данных для достоверного вывода недостаточно; это не установленный пробел.':`${c.counts.distinctTasks} разных проверенных заданий; нужны новые самостоятельные примеры.`,recovered?`После ошибки: ${recovered} успехов в новых контекстах, приоритет снижен.`:'',goalRelevant?'Связано с указанной учебной целью.':'',recentTerm?'Выражение недавно практиковалось.':'',relevantLevel?'Есть задания в пределах целевого уровня материала.':'',days?`Последняя проверка ${days} дн. назад.`:''].filter(Boolean).join(' ');
  return [{id:c.id,title:c.title,kind,score,reason,confidence:c.sufficient?'multiple-independent':c.counts.distinctTasks?'limited-observations':'insufficient',evidenceIds:c.evidence.map(o=>o.id),oralEvidence:c.kinds.speaking??0,writtenEvidence:c.kinds.writing??0}];
 }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 return {ranked:rows,groups:Object.fromEntries(Object.keys(priorityLabels).map(kind=>[kind,rows.filter(r=>r.kind===kind)])) as Record<PriorityKind,typeof rows>};
}
