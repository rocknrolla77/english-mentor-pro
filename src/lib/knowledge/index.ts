import {profile as learnerProfile} from '../db';
import {config} from '../intelligence/config';
import {assertSafeText} from '../intelligence/context';
import {collectKnowledgeData} from './data';
import {buildKnowledgeProfile} from './profile';
import {knowledgePriorities,goalTags} from './priorities';
export function knowledgeProfile(){const p=learnerProfile(),knowledge=buildKnowledgeProfile(collectKnowledgeData());return {...knowledge,priorities:knowledgePriorities(knowledge,p),goals:p.goals,targetMaterialLevel:p.targetLevel};}
export type FullKnowledgeProfile=ReturnType<typeof knowledgeProfile>;
// Prepared for a future caller; this function never sends an AI request.
// No quotations, names, raw goals or full conversation history leave this boundary.
export function speakingKnowledgeContext(){
 const k=knowledgeProfile(),p=learnerProfile(),settings=config();
 function term(text:string){if(!settings.cloudConsent||!settings.allowLearnerText)return null;try{assertSafeText([{role:'user',content:text}],true);return text.slice(0,150);}catch{return null;}}
 const title=(id:string,text:string)=>id.startsWith('term:')||id.startsWith('card:')?term(text):text;
 const compact=(kind:keyof typeof k.priorities.groups)=>k.priorities.groups[kind].slice(0,5).flatMap(x=>{const label=title(x.id,x.title);return label?[{competency:x.id,title:label,confidence:x.confidence,oralEvidence:x.oralEvidence,writtenEvidence:x.writtenEvidence}]:[];});
 return {version:k.version,task:'future-adaptive-speaking-context',confirmedOverallLevel:null,targetMaterialLevel:p.targetLevel,goals:goalTags(p),competencies:k.competencies.filter(c=>c.domain).map(c=>({id:c.id,state:c.state,checked:c.counts.correct+c.counts.incorrect,pending:c.counts.pending})),confirmedGaps:compact('gaps'),activation:compact('activation'),reinforcement:compact('reinforcement'),repeatedErrors:k.errors.filter(e=>e.repeats>=2&&e.status!=='resolved').slice(0,5).flatMap(e=>{const label=title(e.key,e.title);return label?[{construction:label,repeats:e.repeats,subsequentSuccesses:e.successes.length}]:[];}),preliminaryFindings:k.errors.filter(e=>e.provisional>0).slice(0,5).flatMap(e=>{const label=title(e.key,e.title);return label?[{construction:label,status:'AI feedback; requires independent check',count:e.provisional}]:[];}),recentExpressions:k.recentTerms.slice(0,8).flatMap(t=>{const text=term(t.term);return text?[text]:[];}),previousConversations:k.conversations.slice(-3).map(c=>({...c,preliminaryFindings:k.errors.filter(e=>e.examples.some(o=>o.id.startsWith('live:'+c.id+':'))).length})),resolvedGaps:k.errors.filter(e=>e.status==='resolved').slice(0,5).flatMap(e=>{const label=title(e.key,e.title);return label?[label]:[];}),limits:['Do not infer fluency or pronunciation from text.','AI feedback remains preliminary.','Use fictional scenarios; request no private information.'],learnerTermsIncluded:settings.cloudConsent&&settings.allowLearnerText};
}
