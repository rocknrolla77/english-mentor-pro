'use client';
import {useEffect,useState} from 'react';
import {api,type T} from './shared';

export default function CloudPermission({t}:{t:T}){
 const [enabled,setEnabled]=useState<boolean>();
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  api<{enabled:boolean}>('ai/cloud-permission').then(value=>setEnabled(value.enabled)).catch(()=>setFailed(true));
 },[]);
 async function change(){
  setBusy(true);setFailed(false);
  try{
   const result=await api<{enabled:boolean}>('ai/cloud-permission',{enabled:!enabled});
   setEnabled(result.enabled);
   if(!result.enabled)localStorage.setItem('emp-live-revocation',String(Date.now()));
  }catch{setFailed(true);}finally{setBusy(false);}
 }
 return <section className="panel">
  <h2>{t('Облачный доступ','Cloud access')}</h2>
  <p>{t('Общий выключатель для Gemini и Grok. Локальный Ollama доступен отдельно.','Control access to Gemini and Grok here. Local Ollama is available separately.')}</p>
  {enabled!==undefined&&<><p role="status">{enabled?t('Действуют отдельные согласия провайдеров.','Individual provider permissions apply.'):t('Облачные запросы заблокированы.','Cloud requests are blocked.')}</p>
  <button disabled={busy} onClick={change}>{enabled?t('Заблокировать все облачные запросы','Block all cloud requests'):t('Включить облачный доступ','Enable cloud access')}</button></>}
  {failed&&<p role="alert">{t('Не удалось проверить или изменить доступ.','Could not check or change cloud access.')}</p>}
 </section>;
}
