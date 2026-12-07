'use client';
import {useEffect,useState} from 'react';
import {api,Notice,type T} from './shared';
import {Exercise,Progress} from './sections';
import TextProviderSettings from './TextProviderSettings';
import CloudPermission from './CloudPermission';
import type {FullKnowledgeProfile} from '@/lib/knowledge';

const english:T=(_ru,en)=>en;
const pages=[
 ['dashboard','Dashboard'],['assessment','Adaptive Assessment'],['lesson','Personalized Learning Plan'],
 ['vocabulary','Vocabulary Mastery'],['speaking','AI Conversation Club'],
 ['progress','Learning Progress and Knowledge Map'],['settings','AI Provider Settings'],
];
const topics:Record<string,string>={
 conditionals:'Conditionals',perfect:'Present perfect',passive:'Passive voice',
 collocations:'Collocations',phrasals:'Phrasal verbs','reading-detail':'Reading for detail',clarification:'Asking for clarification',
};
const skills:Record<string,string>={
 grammar:'Grammar',vocabulary:'Vocabulary',reading:'Reading',listening:'Listening',
 writing:'Writing',speaking:'Speaking',pronunciation:'Pronunciation',
};
type Block={id:string;title:string;goal:string;entries:{id:string;term:string;definition:string}[]};
type DemoData={attempts:{score:number|null}[];plan:{days:{day:number;topicId:string;minutes:number}[]};skills:{skill:string;n:number}[]};
export default function EnglishDemo({data,page,go,startAssessment,exercise,refresh,closeExercise,switchLanguage}:{
 data:DemoData;page:string;go:(page:string)=>void;startAssessment:()=>void;exercise:unknown;
 refresh:()=>Promise<void>;closeExercise:()=>void;switchLanguage:()=>Promise<void>;
}){
 const [blocks,setBlocks]=useState<Block[]>([]);
 const [knowledge,setKnowledge]=useState<FullKnowledgeProfile>();
 const [error,setError]=useState(false);
 useEffect(()=>{
  if(page==='vocabulary')api<{blocks:Block[]}>('vocabulary/overview').then(result=>setBlocks(result.blocks)).catch(()=>setError(true));
  if(page==='progress')api<FullKnowledgeProfile>('knowledge').then(setKnowledge).catch(()=>setError(true));
 },[page]);
 const current=pages.some(([id])=>id===page)?page:'dashboard';
 return <div className="app">
  <aside className="sidebar"><a className="brand" href="#dashboard" onClick={()=>go('dashboard')}>English Mentor Pro</a>
   <nav aria-label="Demo screens">{pages.map(([id,title])=><button key={id} className={'nav-item'+(id===current?' selected':'')} onClick={()=>{setError(false);go(id);}}>{title}</button>)}</nav>
  </aside>
  <div className="workspace"><header><span>English Mentor Pro · Local demo</span><button className="secondary" onClick={switchLanguage}>Switch to Russian</button></header>
   <main><Notice>Synthetic learner data. This English preview uses an isolated database and cloud calls are disabled.</Notice>
    <div className="page-heading"><h1>{pages.find(([id])=>id===current)?.[1]}</h1></div>
    {error&&<p role="alert">Could not load this preview.</p>}
    {current==='dashboard'&&<><section className="hero"><div><h2>Turn practice into confident communication</h2><p>Your answers shape the next lesson, vocabulary review, and conversation practice.</p><button onClick={()=>go('lesson')}>View learning plan</button></div></section>
     <div className="two-col cards-space"><section className="panel"><h2>Learning activity</h2><p>{data.attempts.length} synthetic practice attempts</p><p>{data.attempts.filter(a=>a.score===1).length} correct answers recorded</p></section>
      <section className="panel"><h2>Next focus</h2><p>{topics[data.plan.days[0]?.topicId]??'Review recent results'}</p><button className="secondary" onClick={()=>go('progress')}>Explore the evidence</button></section></div></>}
    {current==='assessment'&&(exercise?<Exercise key="demo-assessment" initial={exercise} t={english} refresh={refresh} onClose={closeExercise}/>:<section className="panel"><h2>Find the right starting point</h2><p>Answer questions on grammar, vocabulary, reading, and listening. The app adjusts difficulty using your responses.</p><p>This is a placement aid. It does not certify an overall CEFR level.</p><button onClick={startAssessment}>Start assessment</button></section>)}
    {current==='lesson'&&<section className="panel"><h2>Your next seven days</h2><p>This sequence comes from the adaptive planner using the recorded demo attempts.</p><div className="two-col">{data.plan.days.map(day=><div className="panel" key={day.day}><h3>Day {day.day} · {topics[day.topicId]??'Focused practice'}</h3><p>{day.minutes} minutes</p></div>)}</div></section>}
    {current==='vocabulary'&&<>{blocks.map(block=><section className="panel" key={block.id}><h2>{block.title}</h2><p>{block.goal}</p><p>Learn in context, retrieve independently, then review with spaced repetition.</p><div className="two-col">{block.entries.map(entry=><article className="panel" key={entry.id}><h3>{entry.term}</h3><p>{entry.definition}</p></article>)}</div></section>)}</>}
    {current==='speaking'&&<section className="panel"><h2>Practise English in context</h2><p>Pick a role-play from the local scenario library.</p><DemoScenarios/></section>}
    {current==='progress'&&<><Progress data={data} t={english}/><section className="panel"><h2>Knowledge Map</h2><p>Evidence from {knowledge?.totals.attempts??0} saved practice attempts.</p><div className="two-col">{data.skills.filter(skill=>skill.n>0).map(skill=><div className="panel" key={skill.skill}><h3>{skills[skill.skill]??skill.skill}</h3><p>{skill.n} independently assessed items</p></div>)}</div></section></>}
    {current==='settings'&&<><CloudPermission t={english}/><TextProviderSettings t={english} preview/><Notice>Grok is selected for illustration. No key, billing permission, or successful live Grok request is shown.</Notice></>}
   </main>
  </div>
 </div>;
}

function DemoScenarios(){
 const [scenarios,setScenarios]=useState<{id:string;title:string;situation:string;opening:string;minutes:number}[]>([]);
 const [selected,setSelected]=useState<string>();
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  api<{scenarios:typeof scenarios}>('speaking/recommendations').then(value=>setScenarios(value.scenarios)).catch(()=>setFailed(true));
 },[]);
 return <>{failed&&<p role="alert">Could not load the scenarios.</p>}<div className="two-col">{scenarios.map(s=><article className="panel" key={s.id}><h3>{s.title}</h3><p>{s.situation}</p><p>{s.minutes} minutes</p><button className="secondary" onClick={()=>setSelected(s.id)}>Preview opening question</button>{selected===s.id&&<blockquote>{s.opening}</blockquote>}</article>)}</div></>;
}
