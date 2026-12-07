'use client';
import {useEffect,useState} from 'react';
import type {textProviderStatus} from '@/lib/intelligence/text-settings';
import {api,type T} from './shared';

type Status = ReturnType<typeof textProviderStatus>;
export default function TextProviderSettings({t,preview=false}:{t:T;preview?:boolean}){
 const [status,setStatus]=useState<Status>();
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  api<Status>('ai/text-provider').then(setStatus).catch(()=>setMessage(t('Не удалось загрузить настройки.','Could not load settings.')));
 },[]);
 if(!status)return message?<p role="alert">{message}</p>:null;
 const settings=status.settings;
 function update(patch:Partial<Status['settings']>){
  setStatus(value=>value&&({...value,settings:{...value.settings,...patch}}));
 }
 async function save(){
  setBusy(true);
  try{setStatus(await api('ai/text-provider',settings));setMessage(t('Настройки текстового AI сохранены.','Text provider settings saved.'));}
  catch(error){setMessage(error instanceof Error?error.message:t('Не удалось сохранить настройки.','Could not save settings.'));}
  finally{setBusy(false);}
 }
 return <section className="panel">
  <h2>{t('Провайдер текстового AI','Text AI provider')}</h2>
  <p>{t('Применяется к учебным текстам, рекомендациям и текстовому чату. Настройки голосовых сессий находятся в разделе Gemini.','Choose a text provider for learning materials, recommendations, and chat. Voice sessions use the separate Gemini settings.')}</p>
  <fieldset disabled={busy||preview}>
   <label htmlFor="text-ai-provider">{t('Провайдер','Provider')}</label><select id="text-ai-provider" value={settings.provider} onChange={event=>{
    const provider=event.target.value as Status['settings']['provider'];
    update({provider,fallback:provider===settings.fallback?'none':settings.fallback});
   }}>
    <option value="gemini">Gemini · Free Only</option>
    <option value="ollama">{t('Ollama · локальный сервер','Ollama · local server')}</option>
    <option value="grok">{t('Grok · тарифицируемый API','Grok · metered API')}</option>
   </select>
   {settings.provider==='grok'&&<>
    <label>{t('Модель Grok','Grok model')}<input value={settings.grokModel} onChange={event=>update({grokModel:event.target.value})}/></label>
    <label>{t('Максимум запросов Grok в сутки','Daily Grok request limit')}<input type="number" min={1} max={50} value={settings.dailyGrokRequests} onChange={event=>update({dailyGrokRequests:Number(event.target.value)})}/></label>
    <p>{t('Серверный ключ','Server key')} · {status.grokKeyPresent?t('установлен','configured'):t('отсутствует','missing')}. {t('Разрешение на расходы','Billing permission')} · {status.grokBillingEnabled?t('включено','enabled'):t('отключено','disabled')}.</p>
    <label className="check"><input type="checkbox" checked={settings.grokConsent} onChange={event=>update({grokConsent:event.target.checked})}/>
     {t('Разрешаю отправку учебных запросов в тарифицируемый Grok API','Allow learning requests to the metered Grok API')}
    </label>
    <p>{t('В Gemini-настройках разрешите отправку учебного текста. Ограничение числа запросов действует на эту базу и не устанавливает денежный лимит в xAI.','Learner text also requires the separate text permission. This request limit applies to this database and is not a spending cap in xAI.')}</p>
   </>}
   {(settings.provider==='ollama'||settings.fallback==='ollama')&&<>
    <label>{t('Установленная модель Ollama','Installed Ollama model')}<input value={settings.ollamaModel} onChange={event=>update({ollamaModel:event.target.value})}/></label>
    <p>{t('Запустите Ollama вручную в локальном режиме.','Start Ollama manually in local-only mode.')}</p>
   </>}
   {settings.provider!=='gemini'&&<label>{t('Резервный провайдер','Fallback provider')}<select value={settings.fallback} onChange={event=>update({fallback:event.target.value as Status['settings']['fallback']})}>
    <option value="none">{t('Без автоматического переключения','No automatic fallback')}</option>
    <option value="gemini">Gemini · Free Only</option>
    {settings.provider!=='ollama'&&<option value="ollama">{t('Ollama · локальный сервер','Ollama · local server')}</option>}
   </select></label>}
   <button onClick={save}>{t('Сохранить текстовый провайдер','Save text provider')}</button>
  </fieldset>
  {message&&<p role="status">{message}</p>}
 </section>;
}
