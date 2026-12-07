import {profile,evidence,db} from '../db';
import {vocabularyContext} from '../vocabulary/tracker';
import {config} from './config';
import {AIError} from './errors';
import type {Message} from './types';
export function learningContext(){const p=profile();return {goal:p.program,targetMaterialLevel:p.targetLevel,confirmedOverallLevel:null,minutes:p.minutes,language:p.uiLanguage,knowledge:evidence().slice(-20).map(e=>({skill:e.skill,topic:e.itemId,level:e.level,score:e.score,assisted:e.hinted})),vocabulary:vocabularyContext(),professionalScenario:'Fictional adult professional learning English for work. Do not infer actual employers, facilities, locations or personal biography.'};}
export function relevantMistakes(){return db.prepare('SELECT category,explanation FROM mistakes ORDER BY created DESC LIMIT 6').all();}
export function assertSafeText(messages:Message[],learnerText=false){
 if(learnerText&&!config().allowLearnerText)throw new AIError('privacy');
 const text=messages.map(x=>x.content).join('\n');
 if(/\bAQ\.[A-Za-z0-9._~+\/=-]+|AIza[\w-]{30,}|\bxai-[\w-]{24,}|sk-(?:proj-)?[\w-]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:\d[ -]?){13,19}\b|\b(?:passport|паспорт|password|пароль|api[_ -]?key)\s*[:=]\s*\S+/i.test(text))throw new AIError('privacy');
}
