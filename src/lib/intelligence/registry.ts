import type {Model} from '@google/genai';
import {db,now,tx} from '../db';
import {catalogue} from './catalog';
import type {ModelRecord,Task,Capabilities} from './types';
export function bootstrapModels(){for(const model of catalogue)db.prepare('INSERT OR IGNORE INTO ai_models VALUES(?,?,?)').run(model.id,JSON.stringify(model),now());}
export function models():ModelRecord[]{bootstrapModels();return db.prepare('SELECT body FROM ai_models ORDER BY rowid').all().map(r=>JSON.parse(String(r.body)));}
export function model(id:string):ModelRecord{bootstrapModels();const r=db.prepare('SELECT body FROM ai_models WHERE id=?').get(id);if(!r)throw new Error('Модель отсутствует в реестре');return JSON.parse(String(r.body));}
export function putModel(m:ModelRecord){db.prepare('INSERT INTO ai_models VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,updated=excluded.updated').run(m.id,JSON.stringify(m),now());return m;}
export function updateCatalogue(actual:Model[]){return tx(()=>models().map(m=>{
 let found=actual.find(x=>x.name?.replace(/^models\//,'')===m.apiId);
 if(!m.apiId&&m.id.startsWith('gemma')){const size=m.id==='gemma31'?'31':'26';found=actual.find(x=>new RegExp(`gemma[ -]?4.*${size}b`,'i').test(x.displayName||''));if(found?.name){m.apiId=found.name.replace(/^models\//,'');m.freeDocumented=true;}}
 m.cataloguePresent=!!found;m.checkedAt=now();if(found){if(m.version&&found.version&&m.version!==found.version){m.lastSuccess=null;m.quality={};m.confirmedCapabilities={};}m.methods=found.supportedActions??[];m.version=found.version??null;if(!m.lastSuccess)m.status='untested';}else if(m.enabled){m.status='unsupported';m.lastError='Не представлена в доступном каталоге проекта';}return putModel(m);
}));}
export function successful(id:string,elapsedMs:number,confirmed:Partial<Capabilities>={}){const m=model(id);m.averageMs=Math.round(((m.averageMs??0)*m.successes+elapsedMs)/(m.successes+1));m.successes++;m.lastSuccess=now();m.lastError=null;m.status='available';m.confirmedCapabilities={...m.confirmedCapabilities,...confirmed};return putModel(m);}
export function admit(id:string,task:Task,benchmarkId:string,sampleCount:number,passed:boolean){const m=model(id);m.quality[task]={status:passed?'provisional':'unverified',sampleCount,benchmarkId};if(!passed)m.lastError='Не пройден минимальный порог категории '+task;return putModel(m);}

export function resetVerification(){for(const m of models())putModel({...m,status:'untested',cataloguePresent:false,lastSuccess:null,quality:{},confirmedCapabilities:{},lastError:null});db.prepare('DELETE FROM ai_breakers').run();}
