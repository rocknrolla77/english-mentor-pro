import {gradeAnswer} from './grading';
import {levels, skills, type Evidence, type Item, type Level, type Skill} from './types';
export const ENGINE_VERSION='evidence-v1';
export function normalize(s:string){return s.normalize('NFKC').trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');}
export function checkAnswer(item:Item, answer:string){return gradeAnswer(item,answer).status==='correct';}
export function nextDifficulty(current:Level,recent:number[]):Level{if(recent.length<3)return current;const last=recent.slice(-3);let n=levels.indexOf(current);if(last.every(x=>x>=.85))n++;else if(last.every(x=>x<.5))n--;return levels[Math.max(0,Math.min(5,n))];}
export function summarize(evidence:Evidence[],skill:Skill){
 const unique=[...new Map(evidence.filter(e=>e.skill===skill&&!e.hinted).map(e=>[e.itemId,e])).values()];
 const n=unique.length, mastery=n?unique.reduce((a,e)=>a+e.score,0)/n:null;
 const candidates=levels.filter(l=>{const es=unique.filter(e=>e.level===l);return es.length>=3&&es.reduce((a,e)=>a+e.score,0)/es.length>=.75;});
 const estimatedLevel=candidates.at(-1)??null;
 const contexts=new Set(unique.filter(e=>e.score>=.85).map(e=>e.context)).size;
 const delayed=unique.filter(e=>e.delayed&&e.score>=.85).length;
 let status='Not assessed';
 if(n)status=mastery!<.4?'Not mastered':mastery!<.65?'Learning':'Developing';
 if(n>=5&&mastery!>=.85&&contexts>=3&&delayed>=1)status='Practically mastered';
 if(status==='Practically mastered'&&delayed>=2)status='Retained';
 return {skill,n,mastery,estimatedLevel,confidence:Math.min(.85,n/20),contexts,delayed,status,last:unique.at(-1)?.created??null};
}
export const defaultWeights=[.35,.25,.20,.10,.10];
export function priority(v:number[],weights=defaultWeights){if(v.length!==5||weights.length!==5||weights.some(x=>x<0)||weights.reduce((a,b)=>a+b,0)<=0)throw Error('Invalid priorities');return v.reduce((s,x,i)=>s+Math.min(1,Math.max(0,x))*weights[i],0)/weights.reduce((a,b)=>a+b,0);}
export function makePlan(evidence:Evidence[],minutes:number,program:string,weights=defaultWeights){
 const ranked=skills.map(skill=>{const s=summarize(evidence,skill);const relevance=(program.includes('Speaking')&&skill.startsWith('spoken'))||(program.includes('Grammar')&&skill==='grammar')||(program.includes('Listening')&&skill==='listening')?1:.65;const days=s.last?(Date.now()-Date.parse(s.last))/86400000:0;const p=priority([s.mastery===null?0:1-s.mastery,relevance,Math.min(1,days/21),s.n?1-s.mastery!:0,1-s.confidence],weights);return {...s,priority:p,reason:s.n===0?'Нужна диагностика: данных пока нет':`Пробел ${Math.round((1-s.mastery!)*100)}%; ${s.n} независимых проверок`,action:s.n===0?'diagnose':'practice'};}).sort((a,b)=>b.priority-a.priority);
 return {version:ENGINE_VERSION,created:new Date().toISOString(),minutes,program,ranked,strands:[{name:'Meaning-focused input',minutes:minutes*.25},{name:'Meaning-focused output',minutes:minutes*.25},{name:'Language-focused learning',minutes:minutes*.25},{name:'Fluency development',minutes:minutes*.25}],weeks:['Уточнить профиль и закрыть основные пробелы','Применять конструкции в новых ситуациях','Проверить сохранение знаний и спонтанную речь','Повторная диагностика на новых заданиях'],days:Array.from({length:7},(_,i)=>({day:i+1,skill:ranked[i%ranked.length].skill,minutes,checkpoint:i===6})),overallLevel:null,overallReason:'Общий CEFR не установлен: необходимы независимые продуктивные и рецептивные проверки.'};
}
export function selectItem(bank:Item[],seen:string[],level:Level,skill?:Skill){return bank.filter(i=>!seen.includes(i.id)&&(!skill||i.skill===skill)).sort((a,b)=>Math.abs(levels.indexOf(a.level)-levels.indexOf(level))-Math.abs(levels.indexOf(b.level)-levels.indexOf(level)))[0]??null;}
export const dependencies:Record<string,string[]>={'mixed-conditionals':['conditionals'],'inversion':['word-order'],'perfect-continuous':['perfect','continuous']};
export function prerequisite(topic:string,mastery:Record<string,number>){return (dependencies[topic]??[]).find(t=>(mastery[t]??0)<.7)??topic;}
export function selectAdaptiveItem(bank:Item[],seen:string[],evidence:Evidence[],level:Level,skill:Skill){
 const available=bank.filter(i=>!seen.includes(i.id)&&i.skill===skill);
 const byTopic:Record<string,number[]>={};
 evidence.filter(e=>e.skill===skill&&!e.hinted).forEach(e=>(byTopic[e.context]??=[]).push(e.score));
 const mastery=Object.fromEntries(Object.entries(byTopic).map(([topic,scores])=>[topic,scores.reduce((a,b)=>a+b,0)/scores.length]));
 const weak=Object.entries(mastery).filter(([,v])=>v<.7).sort((a,b)=>a[1]-b[1]);
 for(const [topic] of weak){const target=prerequisite(topic,mastery);const candidates=available.filter(i=>i.topic===target);const selected=selectItem(candidates,seen,level,skill);if(selected)return selected;}
 return selectItem(available,seen,level,skill);
}
