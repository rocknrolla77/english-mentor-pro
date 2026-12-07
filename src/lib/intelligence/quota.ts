import {db,id,tx} from '../db';
import {AIError} from './errors';
import {config} from './config';
import type {ModelRecord,Priority,Usage} from './types';
export function pacificDay(time=Date.now()){const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(time);const v=(type:string)=>p.find(x=>x.type===type)!.value;return `${v('year')}-${v('month')}-${v('day')}`;}
export function nextPacificReset(time=Date.now()){const day=pacificDay(time);let low=time,high=time+27*3600000;while(high-low>1000){const mid=Math.floor((low+high)/2);if(pacificDay(mid)===day)low=mid;else high=mid;}return new Date(Math.ceil(high/1000)*1000).toISOString();}
export function usage(m:ModelRecord,time=Date.now()){
 const key=m.apiId??m.id,day=pacificDay(time);const row=db.prepare("SELECT count(*) minute,coalesce(sum(input_tokens),0) tokens FROM ai_quota_reservations WHERE model_id=? AND created_ms>? AND status!='released'").get(key,time-60000)!;
 const daily=Number(db.prepare("SELECT count(*) n FROM ai_quota_reservations WHERE model_id=? AND day=? AND status!='released'").get(key,day)!.n);
 const requests=db.prepare("SELECT status,created FROM ai_requests WHERE model_id=? AND created>=?").all(m.id,new Date(time-27*3600000).toISOString()).filter(r=>pacificDay(Date.parse(String(r.created)))===day);
 return {day,requests:daily,minute:Number(row.minute),inputTokensMinute:Number(row.tokens),remaining:m.quota.rpd===null?null:Math.max(0,m.quota.rpd-daily),resetAt:nextPacificReset(time),successes:requests.filter(r=>r.status==='success').length,errors:requests.filter(r=>r.status==='error').length,localEstimate:true};
}
export function reserve(m:ModelRecord,inputTokens:number,priority:Priority='normal',time=Date.now()){
 const allocate=()=>{const u=usage(m,time),q=m.quota;const reserved=m.id==='flash38'?config().primaryReserve:q.reserve;
 if(q.rpd!==null&&u.requests>=q.rpd)throw new AIError('daily_quota');if(q.rpd!==null&&priority!=='high'&&u.requests>=Math.max(0,q.rpd-reserved))throw new AIError('reserved_quota');
 if(q.rpm!==null&&u.minute>=q.rpm)throw new AIError('minute_quota',60000);if(u.inputTokensMinute+inputTokens>q.tpm)throw new AIError('token_quota',60000);
 const key=id();db.prepare('INSERT INTO ai_quota_reservations VALUES(?,?,?,?,?,?,?)').run(key,m.apiId??m.id,u.day,time,Math.max(1,Math.ceil(inputTokens)),'reserved',JSON.stringify({priority,model:m.id,projectScope:'Default Gemini Project; all keys share this conservative ledger'}));return key;
 };return db.isTransaction?allocate():tx(allocate);
}
export function settle(key:string,status:'used'|'unknown'|'released',usage?:Usage){const row=db.prepare('SELECT input_tokens,body FROM ai_quota_reservations WHERE id=?').get(key);if(!row)return;db.prepare('UPDATE ai_quota_reservations SET status=?,input_tokens=?,body=? WHERE id=?').run(status,usage?.input??Number(row.input_tokens),JSON.stringify({...JSON.parse(String(row.body)),usage:usage??null}),key);}
