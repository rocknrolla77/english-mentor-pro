import {z} from 'zod';
import {setting, setSetting} from '../db';

const modelName = z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/);
export const TextSettings = z.object({
 provider: z.enum(['gemini','grok','ollama']).default('gemini'),
 grokModel: modelName.default('grok-4.7'),
 ollamaModel: modelName.default('qwen2.5:7b'),
 fallback: z.enum(['none','gemini','ollama']).default('none'),
 grokConsent: z.boolean().default(false),
 dailyGrokRequests: z.number().int().min(1).max(50).default(5),
});
export type TextProvider = 'gemini'|'grok'|'ollama';
export function textSettings(){return TextSettings.parse(setting('textProvider',{}));}
export function saveTextSettings(value:unknown){
 const config=TextSettings.parse(value);
 if(config.fallback===config.provider)throw Error('Выберите другой резервный провайдер.');
 setSetting('textProvider',config);
 return textProviderStatus();
}
export function textProviderStatus(){
 return {
  settings:textSettings(),
  grokKeyPresent:!!process.env.XAI_API_KEY?.trim(),
  grokBillingEnabled:process.env.EMP_ALLOW_GROK_BILLING==='1',
  ollamaLocalOnly:process.env.EMP_OLLAMA_LOCAL_ONLY==='1',
 };
}
