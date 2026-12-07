import {db,id,now,tx} from './db';
import {items} from '../content/bank';
import {gradeAnswer,acceptedAnswers,concreteTopic,GRADING_VERSION} from './grading';
export function auditPastAttempts(){return tx(()=>{let added=0;for(const a of db.prepare('SELECT * FROM attempts ORDER BY created').all()){
 if(db.prepare('SELECT id FROM grading_revisions WHERE attempt_id=? AND version=?').get(a.id,GRADING_VERSION))continue;
 const item=items.find(i=>i.id===a.item_id);if(!item)continue;const v=gradeAnswer(item,String(a.answer));
 db.prepare('INSERT INTO grading_revisions VALUES(?,?,?,?,?,?,?,?)').run(id(),a.id,GRADING_VERSION,v.status,v.score,v.reason,concreteTopic(item),now());added++;
 }return {added};});}
export function diagnosticReport(){
 const session=db.prepare("SELECT * FROM sessions WHERE kind='assessment' AND status IN ('completed','partial') ORDER BY created DESC LIMIT 1").get();if(!session)return null;
 const rows=db.prepare(`SELECT a.*,r.status AS revisedStatus,r.score AS revisedScore,r.reason AS revisedReason,r.topic FROM attempts a LEFT JOIN grading_revisions r ON r.attempt_id=a.id AND r.version=? WHERE a.session_id=? ORDER BY a.created`).all(GRADING_VERSION,session.id);
 const state=JSON.parse(String(session.state));
 const attempts=rows.map(a=>{const item=items.find(i=>i.id===a.item_id)!;const v=a.revisedStatus?{status:String(a.revisedStatus),score:a.revisedScore===null?null:Number(a.revisedScore),reason:String(a.revisedReason)}:gradeAnswer(item,String(a.answer));return {id:a.id,itemId:item.id,prompt:item.prompt,passage:item.passage,audioText:item.audioText,answer:String(a.answer),originalScore:Number(a.score),originalFeedback:a.feedback,status:v.status,score:v.score,reason:v.reason,topic:concreteTopic(item),skill:item.skill,level:item.level,targetConfirmed:gradeAnswer(item,String(a.answer)).targetConfirmed,accepted:acceptedAnswers(item),needsCheck:v.status==='review_required'||v.status==='incorrect',listens:state.listens?.[item.id]||0,created:a.created};});
 return {id:session.id,created:session.created,originalCorrect:attempts.filter(a=>a.originalScore===1).length,correct:attempts.filter(a=>a.score===1).length,incorrect:attempts.filter(a=>a.score===0).length,pending:attempts.filter(a=>a.score===null).length,total:attempts.length,attempts,overallLevel:null};
}
