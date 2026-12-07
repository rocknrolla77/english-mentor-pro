import {createHash} from 'node:crypto';
import {db} from '../db';
import {items} from '../../content/bank';
import {topics} from '../../content/lessons';
import {gradeAnswer,acceptedAnswers} from '../grading';
import {topicLabel} from '../topic-labels';
import {validateReview} from '../validation';
import {separateStyleSuggestions} from '../review-policy';
import {domains,type KnowledgeData,type Observation,type EvidenceKind,type CompetencyDefinition} from './types';
const parse=(v:unknown)=>{try{return JSON.parse(String(v));}catch{return null;}};
const grammarTitles:Record<string,string>={present:'Present Simple',continuous:'Present Continuous',past:'Past Simple',perfect:'Present Perfect', 'perfect-vs-past':'Present Perfect vs Past Simple',future:'Future Forms',passive:'Passive Voice',modal:'Modal Verbs',conditionals:'Conditionals',reported:'Reported Speech',articles:'Articles',prepositions:'Prepositions','word-order':'Word Order'};
const lexicalTargets:Record<string,string>={v1:'boarding pass',v2:'meet a deadline',v3:'follow up',v4:'actually',v5:'allocate resources',v6:'rule out',v7:'drawback',v8:'on behalf of',v9:'feasible',v10:'adhere to',v11:'discrepancy',v12:'mitigate'};
const grammar=(id:string)=>'grammar:'+id;
const lessonCompetency=(id:string)=>['conditionals','perfect','passive'].includes(id)?grammar(id):id==='reading-detail'?'reading':id==='clarification'?'formulation':id;
const categoryMap:Record<string,string>={idiom:'idioms',phrasal:'phrasals',collocation:'collocations',conversation:'expressions',business:'business',linker:'linkers',word:'expressions','false-friend':'expressions'};
const style=/optional|stylistic|style preference|более (точн|естествен|формальн)|стилистическ/i;
// Only explicit labels are classified; unknown free-form feedback remains unclassified.
function classify(text:string){for(const [pattern,id] of [[/present perfect.*past simple|past simple.*present perfect/i,'perfect-vs-past'],[/present perfect|перфект|since|yet/i,'perfect'],[/preposition|предлог/i,'prepositions'],[/article|артикл/i,'articles'],[/conditional|условн/i,'conditionals'],[/passive|пассив/i,'passive'],[/word order|порядок слов/i,'word-order'],[/past simple/i,'past'],[/present simple/i,'present'],[/modal|модальн/i,'modal']] as const)if(pattern.test(text))return grammar(id);return 'grammar:unclassified';}
export function collectKnowledgeData():KnowledgeData{
 const definitions=new Map<string,CompetencyDefinition>([...domains,...Object.entries(grammarTitles).map(([id,title])=>({id:grammar(id),title})),{id:'linkers',title:'Linking Expressions'},{id:'grammar:unclassified',title:'Ошибки без точной классификации'}].map(x=>[x.id,x]));
 for(const item of items.filter(i=>i.skill==='grammar')){const c=grammar(item.topic);if(!definitions.has(c))definitions.set(c,{id:c,title:topicLabel(item.topic),level:item.level});}
 for(const t of topics){const c=lessonCompetency(t.id);if(!definitions.has(c))definitions.set(c,{id:c,title:t.title,level:t.level});}
 const entries=db.prepare('SELECT * FROM vocab_entries').all();const entryMap=new Map(entries.map(r=>[String(r.id),parse(r.body)]));
 const observations:Observation[]=[];const studied=new Set<string>();const due:KnowledgeData['due']=[];for(const r of db.prepare('SELECT topic_id FROM learning_sessions').all())studied.add(lessonCompetency(String(r.topic_id)));
 const add=(o:Observation)=>{o.competencies=[...new Set(o.competencies)];observations.push(o);};
 for(const r of db.prepare('SELECT a.*,e.hinted,e.delayed FROM attempts a LEFT JOIN evidence e ON e.attempt_id=a.id ORDER BY a.created,a.rowid').all()){
  const item=items.find(i=>i.id===r.item_id);if(!item)continue;const verdict=gradeAnswer(item,String(r.answer));const term=lexicalTargets[item.id];const linked=term?entries.find(e=>entryMap.get(String(e.id))?.term?.toLowerCase()===term):undefined;const c=item.skill==='grammar'?grammar(item.topic):item.skill==='vocabulary'?(linked?'term:'+linked.id:'expression:'+item.id):item.skill;
  if(!definitions.has(c))definitions.set(c,{id:c,title:term||topicLabel(item.topic)});
  const kind:EvidenceKind=item.id==='v3'?'context':item.id==='v4'?'translation':item.kind==='choice'?'recognition':'gap';
  const competencies=item.skill==='grammar'?['grammar','structures',c]:item.skill==='vocabulary'?[kind==='context'||kind==='recognition'?'passive-lexicon':'active','expressions',c]:[c];
  add({id:'attempt:'+r.id,task:'item:'+item.id,source:'Диагностика / практика',created:String(r.created),competencies,kind,outcome:verdict.status==='review_required'?'pending':verdict.status,assisted:r.hinted==null?null:!!r.hinted,quality:'rule',target:verdict.targetConfirmed,answer:String(r.answer),correction:acceptedAnswers(item).join(' / '),explanation:verdict.reason,level:item.level,delayed:!!r.delayed,errorKey:c});
 }
 for(const r of db.prepare('SELECT e.*,s.topic_id,s.body FROM learning_events e JOIN learning_sessions s ON s.id=e.lesson_id ORDER BY e.created,e.rowid').all()){
  const topic=topics.find(t=>t.id===r.topic_id);if(!topic||['Navigation','Skipped'].includes(String(r.kind)))continue;const v=parse(r.verdict);if(!v)continue;
  const question=Object.values(topic.questions).find(q=>q.id===r.question_id);const c=lessonCompetency(topic.id);if(!definitions.has(c))definitions.set(c,{id:c,title:topic.title,level:topic.level});studied.add(c);
  const audio=String(r.answer).match(/\[Аудиозапись: ([^\]]+)\]/);const recorded=!!audio&&!!db.prepare('SELECT id FROM audio WHERE id=?').get(audio[1]);
  const competence=topic.skill==='grammar'?['grammar','structures',c]:topic.skill==='vocabulary'?['active',c]:[c];
  add({id:'lesson:'+r.id,task:'lesson-question:'+(r.question_id??r.id),source:'Ежедневный урок',created:String(r.created),competencies:competence,kind:r.kind==='Guided Practice'?'supported':question?.options?'recognition':question?'gap':r.stage_id==='speaking'&&recorded?'speaking':'writing',outcome:v.status==='correct'?'correct':v.status==='incorrect'?'incorrect':'pending',assisted:!!r.assisted||r.kind==='Guided Practice',quality:question?'rule':'unassessed',target:!!v.targetConfirmed,answer:String(r.answer),correction:question?.answers.join(' / '),explanation:v.reason||'Ответ ещё не оценён',level:topic.level,delayed:!!db.prepare('SELECT id FROM topic_checks WHERE event_id=? AND delayed=1').get(r.id),errorKey:c});
 }

 for(const r of entries){const e=entryMap.get(String(r.id));if(e)definitions.set('term:'+r.id,{id:'term:'+r.id,title:e.term,level:e.level});}
 for(const r of db.prepare('SELECT a.*,m.body,s.mode FROM vocab_attempts a JOIN vocab_materials m ON m.id=a.material_id JOIN vocab_sessions s ON s.id=a.session_id ORDER BY a.created,a.rowid').all()){
  const m=parse(r.body),v=parse(r.verdict),e=entryMap.get(String(r.entry_id));if(!m||!v||!e)continue;const audio=String(r.answer).match(/\[audio:([^\]]+)\]/);const recorded=!!audio&&!!db.prepare('SELECT id FROM audio WHERE id=?').get(audio[1]);
  const kind:EvidenceKind=r.assisted?'supported':m.kind==='context'?'context':m.kind==='choice'?'recognition':m.kind==='translation'?'translation':m.kind==='speaking'&&recorded?'speaking':['writing','speaking','production'].includes(m.kind)?'writing':'gap';
  const c='term:'+r.entry_id;studied.add(c);const passive=['context','recognition'].includes(kind);const categories=(e.categories||[]).map((k:string)=>categoryMap[k]).filter(Boolean);
  add({id:'vocab:'+r.id,task:'material:'+r.material_id+':'+r.entry_id,source:'Vocabulary Mastery',created:String(r.created),competencies:[c,passive?'passive-lexicon':'active',...categories,...(kind==='writing'?['writing','formulation']:kind==='speaking'?['formulation']:[])],kind,outcome:typeof v.correct!=='boolean'||v.kind==='uncertain'?'pending':v.correct?'correct':'incorrect',assisted:!!r.assisted,quality:v.source==='ai'?'ai':'rule',target:!!v.target,answer:String(r.answer),correction:e.term,explanation:v.reason,level:e.level,delayed:r.mode==='review',errorKey:c});
 }
 // FSRS ratings are self-reports, and linked VM reviews are not duplicate evidence.
 for(const r of db.prepare("SELECT r.*,c.term FROM reviews r JOIN cards c ON c.id=r.card_id WHERE r.algorithm='ts-fsrs' ORDER BY r.created").all()){
  const linked=entries.find(e=>e.card_id===r.card_id),c=linked?'term:'+linked.id:'card:'+r.card_id;if(!definitions.has(c))definitions.set(c,{id:c,title:String(r.term)});
  add({id:'review:'+r.id,task:'card:'+r.card_id,source:'FSRS · самооценка',created:String(r.created),competencies:[c,r.kind==='passive'?'passive-lexicon':'active'],kind:'self-review',outcome:'pending',assisted:!!r.hinted,quality:'self-report',target:false,answer:'Самооценка: '+r.rating,explanation:'Рейтинг карточки не является проверенным ответом',delayed:true});
 }
 function correctionObservation(base:Observation,quote:string,corrected:string,reason:string,category=''){
  if(!quote.trim()||!base.answer.includes(quote)||style.test(reason))return;
  const responsible=/responsible for/i.test(corrected),c=responsible?grammar('prepositions'):classify(category+' '+reason);
  add({...base,id:base.id+':error:'+createHash('sha256').update(quote+'|'+corrected).digest('hex').slice(0,16),competencies:['grammar','structures',c],outcome:'incorrect',answer:quote,correction:corrected,explanation:reason,errorKey:responsible?'construction:responsible-for':c,quality:'ai',target:false});
 }
 for(const r of db.prepare('SELECT * FROM writing ORDER BY created').all()){
  const base:Observation={id:'writing:'+r.id,task:'writing:'+r.id,source:'Письменный ответ',created:String(r.created),competencies:['writing','formulation'],kind:'writing',outcome:'pending',assisted:null,quality:'unassessed',target:false,answer:String(r.original),explanation:'Свободный ответ: нет независимой проверки конкретной конструкции',delayed:false};add(base);
  if(!r.assessment)continue;try{const review=separateStyleSuggestions(validateReview(parse(r.assessment),String(r.original),String(r.id)));for(const e of review.errors)correctionObservation(base,e.original,e.corrected,e.explanation,e.category);}catch{/* Invalid/obsolete AI results are not negative evidence. */}
 }
 const conversations:KnowledgeData['conversations']=[];
 for(const r of db.prepare('SELECT id,created,body FROM ai_live_sessions ORDER BY created').all()){
  const b=parse(r.body);if(!b)continue;const confirmed=!!b.saveTranscript&&!!b.confirmedTranscript&&!!b.connectedAt&&b.inputSeconds>=1;conversations.push({id:String(r.id),date:String(r.created),confirmed,analyzed:confirmed&&!!b.analysis});
  if(!confirmed)continue;const base:Observation={id:'live:'+r.id,task:'live:'+r.id,source:'Gemini Live · подтверждённый текст',created:String(r.created),competencies:['formulation'],kind:'speaking',outcome:'pending',assisted:null,quality:'unassessed',target:false,answer:b.confirmedTranscript,explanation:'Текст подтверждён пользователем; беглость и произношение не оценены',delayed:false};add(base);
  for(const c of Array.isArray(b.analysis?.corrections)?b.analysis.corrections:[])if(typeof c.quote==='string'&&typeof c.suggestion==='string'&&typeof c.reason==='string')correctionObservation(base,c.quote,c.suggestion,c.reason);
 }
 for(const r of db.prepare("SELECT topic_id,due FROM spaced_topics WHERE status='scheduled'").all())due.push({competency:lessonCompetency(String(r.topic_id)),date:String(r.due),source:'Повторение темы'});
 for(const r of db.prepare('SELECT id,term,due FROM cards').all()){const linked=entries.find(e=>e.card_id===r.id);if(!linked&&!definitions.has('card:'+r.id))definitions.set('card:'+r.id,{id:'card:'+r.id,title:String(r.term)});due.push({competency:linked?'term:'+linked.id:'card:'+r.id,date:String(r.due),source:'FSRS'});}
 const recentTerms=[...new Map(observations.filter(o=>o.source==='Vocabulary Mastery').flatMap(o=>o.competencies.filter(c=>c.startsWith('term:')).map(c=>[c,{id:c,term:definitions.get(c)!.title,date:o.created}] as const))).values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12);
 return {observations:[...new Map(observations.map(o=>[o.id,o])).values()],definitions:[...definitions.values()],studied:[...studied],due,recentTerms,conversations};
}
