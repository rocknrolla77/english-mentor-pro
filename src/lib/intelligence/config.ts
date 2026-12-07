import {z} from 'zod';
import {setting,setSetting} from '../db';
export const defaults={tutor:'flash38',lesson:'flash38',vocabulary:'flash38',grammar:'flash38',context:'flash38',cloze:'flash38',translation:'lite35',writing:'hydrogen',diagnostic:'hydrogen','speaking-analysis':'hydrogen',quality:'hydrogen',recovery:'lite35',formatting:'lite31',live:'live4',tts:'tts38',benchmark:'flash38'};
export const ConfigSchema=z.object({mode:z.enum(['auto','manual','primary','offline']).default('auto'),freeOnly:z.literal(true).default(true),cloudEnabled:z.boolean().default(true),cloudConsent:z.boolean().default(false),freeTierConfirmed:z.boolean().default(false),adultProfessionalUse:z.boolean().default(false),regionConfirmed:z.boolean().default(false),country:z.string().min(2).max(80).default('Ukraine'),allowLearnerText:z.boolean().default(false),allowAudio:z.boolean().default(false),allowDocuments:z.boolean().default(false),saveLiveTranscript:z.boolean().default(true),autoPrepare:z.boolean().default(false),autoReviewPending:z.boolean().default(false),timeoutMs:z.number().int().min(10000).max(180000).default(90000),maxRetries:z.number().int().min(0).max(1).default(1),primaryReserve:z.number().int().min(0).max(10).default(3),liveMinutes:z.number().int().min(1).max(20).default(10),routes:z.record(z.enum(Object.keys(defaults) as [keyof typeof defaults,...(keyof typeof defaults)[]]),z.string().min(1).max(100)).default(defaults)});
export type AIConfig=z.infer<typeof ConfigSchema>;
export function config():AIConfig{return ConfigSchema.parse(setting('geminiConfig',{}));}
export function saveConfig(value:unknown){const c=ConfigSchema.parse(value);setSetting('geminiConfig',c);return c;}
export function restoreDefaults(){const c=config();return saveConfig({...c,mode:'auto',routes:defaults,freeOnly:true});}
export function cloudAvailable(c=config()){
 return process.env.EMP_DEMO_MODE!=='1'&&c.cloudEnabled&&c.mode!=='offline';
}
export function liveConsent(c=config()){
 return cloudAvailable(c)&&c.cloudConsent&&c.allowAudio;
}
export function assertCloudAllowed(kind:'text'|'audio'|'document'='text'){
 const c=config();if(!cloudAvailable(c)||!c.cloudConsent)throw new Error('AI_OFFLINE');
 if(!c.freeTierConfirmed)throw new Error('FREE_TIER_CONFIRMATION_REQUIRED');
 if(!c.adultProfessionalUse||!c.regionConfirmed)throw new Error('TERMS_CONFIRMATION_REQUIRED');
 const paidRegions=/^(?:Austria|Belgium|Bulgaria|Croatia|Cyprus|Czechia|Czech Republic|Denmark|Estonia|Finland|France|Germany|Greece|Hungary|Iceland|Ireland|Italy|Latvia|Liechtenstein|Lithuania|Luxembourg|Malta|Netherlands|Norway|Poland|Portugal|Romania|Slovakia|Slovenia|Spain|Sweden|Switzerland|United Kingdom|UK|EEA)$/i;
 if(paidRegions.test(c.country.trim()))throw new Error('REGION_REQUIRES_PAID_SERVICE');
 if(!['Ukraine','United States','Canada','Australia','Japan'].includes(c.country))throw new Error('REGION_CONFIRMATION_REQUIRED');
 if(kind==='audio'&&!c.allowAudio)throw new Error('AUDIO_CONSENT_REQUIRED');
 if(kind==='document'&&!c.allowDocuments)throw new Error('DOCUMENT_CONSENT_REQUIRED');
 return c;
}
