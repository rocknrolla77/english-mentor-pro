'use client';
import {useEffect, useState} from 'react';
import type {Recommendations} from '@/lib/speaking/recommendations';
import {api} from './shared';

export default function SpeakingRecommendations({disabled, onChoose}:{
 disabled:boolean;
 onChoose:(scenario:Recommendations['scenarios'][number])=>void;
}){
 const [data,setData]=useState<Recommendations>();
 const [hidden,setHidden]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{
  let mounted=true;
  api<Recommendations>('speaking/recommendations').then(value=>{if(mounted)setData(value);})
   .catch(()=>{if(mounted)setError('Не удалось загрузить рекомендации.');});
  return ()=>{mounted=false;};
 },[]);
 useEffect(()=>{
  if(data?.nextRefreshMs==null||disabled||busy)return;
  let mounted=true;
  const timer=setTimeout(()=>{
   api<Recommendations>('speaking/recommendations',{manual:false})
    .then(value=>{if(mounted)setData(value);})
    .catch(()=>{if(mounted)setError('Не удалось обновить рекомендации.');});
  },Math.max(100,data.nextRefreshMs));
  return ()=>{mounted=false;clearTimeout(timer);};
 },[data,disabled,busy]);
 async function refresh(){
  setBusy(true);
  setError('');
  try{setData(await api<Recommendations>('speaking/recommendations',{manual:true}));}
  catch{setError('Не удалось обновить рекомендации.');}
  finally{setBusy(false);}
 }
 return <section className="panel" aria-labelledby="speaking-recommendations-title">
  <div className="between">
   <h2 id="speaking-recommendations-title">AI Mentor рекомендует</h2>
   <button className="secondary" disabled={disabled||busy} onClick={refresh}>Обновить рекомендации AI</button>
  </div>
  <label className="check"><input type="checkbox" checked={hidden} onChange={e=>setHidden(e.target.checked)}/>Скрыть целевую лексику</label>
  {data&&<p>{data.source==='local'?'Локальные сценарии':'Сценарии · '+(data.model??data.source)} · {new Date(data.created).toLocaleString('ru-RU')}</p>}
  {data?.notice&&<p role="status">{data.notice}</p>}
  {busy&&<p role="status">Готовлю рекомендации…</p>}
  {error&&<p role="alert">{error}</p>}
  {!data&&!busy&&!error&&<p role="status">Загружаю рекомендации…</p>}
  <div className="two-col">
   {data?.scenarios.map((s,i)=><article className="panel" key={s.id} style={i===0?{borderColor:'var(--accent)'}:undefined}>
    <small>{i===0?'Приоритетное занятие · ':''}{s.minutes} мин · {{guided:'Мягкий старт',standard:'Средняя нагрузка',stretch:'Повышенная нагрузка'}[s.difficulty]}</small>
    <h3 lang="en">{s.title}</h3>
    <p>{s.description}</p>
    <p><strong>Почему рекомендовано</strong><br/>{s.reason}</p>
    <p><strong>Цель</strong><br/>{s.objective}</p>
    <p><strong>Грамматика</strong><br/>{s.grammar.join(', ')}</p>
    {!hidden&&<p><strong>Целевая лексика</strong><br/>{s.vocabulary.join(', ')}</p>}
    <button disabled={disabled} aria-label={`Начать разговор — ${s.title}`} onClick={()=>onChoose(s)}>Начать разговор</button>
   </article>)}
  </div>
 </section>;
}
