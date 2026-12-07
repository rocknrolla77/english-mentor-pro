import type {ModelRecord,Modality} from './types';
const checked='2026-12-04',pricingSource='https://aistudio.google.com/docs/pricing';
function candidate(id:string,name:string,apiId:string|null,modality:Modality,rpm:number|null,tpm:number,rpd:number|null):ModelRecord{return {id,name,apiId,version:null,modality,status:'untested',enabled:true,cataloguePresent:false,methods:[],capabilities:{text:modality==='text',structured:modality==='text'&&!id.startsWith('gemma'),stream:modality==='text',audio:modality!=='text',live:modality==='live'},confirmedCapabilities:{},freeDocumented:!!apiId,pricingSource,documentationChecked:checked,quota:{rpm,tpm,rpd,reserve:id==='flash38'||id==='hydrogen'?3:0},checkedAt:null,lastSuccess:null,averageMs:null,successes:0,lastError:null,quality:{}};}
// Documented IDs only. Quotas are the user's initial Free Tier settings, not Google telemetry.
export const catalogue:ModelRecord[]=[
 candidate('flash38','Gemini 3.8 Flash','gemini-3.8-flash','text',5,250000,20),
 candidate('hydrogen','Gemini 4 Hydrogen','gemini-4-hydrogen','text',5,250000,20),
 candidate('flash36','Gemini 3.6 Flash','gemini-3.6-flash','text',5,250000,20),
 candidate('flash3','Gemini 3 Flash','gemini-3-flash-preview','text',5,250000,20),
 candidate('lite35','Gemini 3.5 Flash Lite','gemini-3.5-flash-lite','text',15,250000,500),
 candidate('lite31','Gemini 3.1 Flash Lite','gemini-3.1-flash-lite','text',15,250000,500),
 candidate('lite25','Gemini 2.5 Flash Lite','gemini-2.5-flash-lite','text',10,250000,20),
 candidate('gemma31','Gemma 4 31B',null,'text',30,16000,14400),
 candidate('gemma26','Gemma 4 26B',null,'text',30,16000,14400),
 candidate('live4','Gemini 4 Live','gemini-4-live','live',null,65000,null),
 candidate('live38','Gemini 3.8 Live','gemini-3.8-live','live',null,65000,null),
 candidate('live38thinking','Gemini 3.8 Live Extended Thinking','gemini-3.8-live-extended-thinking','live',null,65000,null),
 candidate('live31','Gemini 3.1 Flash Live','gemini-3.1-flash-live-preview','live',null,65000,null),
 candidate('live25','Gemini 2.5 Flash Native Audio Dialog','gemini-2.5-flash-native-audio-preview-12-2025','live',null,1000000,null),
 candidate('tts38','Gemini 3.8 Flash TTS','gemini-3.8-flash-tts','tts',3,10000,10),
 candidate('ttslite38','Gemini 3.8 Flash Lite TTS','gemini-3.8-flash-lite-tts','tts',3,10000,10),
 candidate('tts31','Gemini 3.1 Flash TTS','gemini-3.1-flash-tts-preview','tts',3,10000,10),
 candidate('tts25','Gemini 2.5 Flash TTS','gemini-2.5-flash-preview-tts','tts',3,10000,10)
];
export const fallbackText=['flash38','flash36','flash3','lite35','lite31','gemma31','gemma26'];
export const fallbackLive=['live4','live38','live31','live25'];
export const fallbackTts=['tts38','ttslite38','tts31','tts25'];
export const statusLabels={untested:'Не проверена',available:'Доступна',temporary:'Временно недоступна',quota:'Исчерпан лимит',permission:'Недостаточно разрешений',paid:'Требуется платный тариф',unsupported:'Не поддерживает нужную функцию',disabled:'Отключена',quality_failed:'Не прошла проверку качества'};
