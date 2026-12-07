import {spawn} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync,unlinkSync,chmodSync,lstatSync} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {AIError} from './errors';
const service='com.englishmentorpro.gemini',account='developer-api';
const directory=()=>process.env.EMP_SECRET_DIR||path.join(process.cwd(),'private-config');
const file=()=>path.join(directory(),'gemini-key');
const useKeychain=()=>process.platform==='darwin'&&process.env.EMP_KEY_STORAGE!=='file'&&!process.env.EMP_SECRET_DIR;
function security(args:string[],input?:string):Promise<{ok:boolean;value:string}>{return new Promise(resolve=>{let value='';const child=spawn('/usr/bin/security',args,{stdio:['pipe','pipe','pipe']});const timer=setTimeout(()=>{child.kill();resolve({ok:false,value:''});},15000);child.stdout.on('data',b=>value+=String(b));child.stderr.resume();child.on('error',()=>{clearTimeout(timer);resolve({ok:false,value:''});});child.on('close',code=>{clearTimeout(timer);resolve({ok:code===0,value:value.trim()});});child.stdin.end(input);});}
function readFileKey(){if(!existsSync(file()))return '';const stat=lstatSync(file());if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Недопустимый файл ключа');chmodSync(file(),0o600);return readFileSync(file(),'utf8').trim();}
export async function readSecret(){if(process.env.GEMINI_API_KEY)return {key:normalizeSecret(process.env.GEMINI_API_KEY),source:'environment'};if(useKeychain()){const r=await security(['find-generic-password','-s',service,'-a',account,'-w']);if(r.ok&&r.value)return {key:r.value,source:'keychain'};}const key=readFileKey();return {key,source:key?'restricted-file':'none'};}
export async function secretStatus(){const {key,source}=await readSecret();return {present:!!key,source,masked:key?'••••••••'+key.slice(-4):'',fingerprint:key?createHash('sha256').update(key).digest('hex').slice(0,12):null};}
export async function requireSecret(){const {key}=await readSecret();if(!key)throw new AIError('key_missing');return key;}
export function normalizeSecret(raw:string){const key=raw.trim();if(!key||!/^[A-Za-z0-9._~+\/=-]+$/.test(key))throw new Error('Вставьте ключ без внутренних пробелов, переносов строк и кавычек. Значение не сохранено.');return key;}
export async function saveSecret(raw:string){const key=normalizeSecret(raw);if(process.env.GEMINI_API_KEY)throw new Error('Сейчас используется GEMINI_API_KEY. Измените переменную окружения и перезапустите приложение.');
 if(useKeychain()){const r=await security(['-i'],`add-generic-password -U -s ${service} -a ${account} -w "${key}"\n`);if(r.ok){const check=await security(['find-generic-password','-s',service,'-a',account,'-w']);if(check.ok&&check.value===key){if(existsSync(file()))unlinkSync(file());return secretStatus();}}const previous=await security(['find-generic-password','-s',service,'-a',account]);if(previous.ok)throw new Error('Keychain не разрешил заменить существующий ключ.');}
 mkdirSync(directory(),{recursive:true,mode:0o700});if(lstatSync(directory()).isSymbolicLink())throw new Error('Недопустимое хранилище ключа');chmodSync(directory(),0o700);const temporary=path.join(directory(),'.key-'+randomUUID());writeFileSync(temporary,key,{mode:0o600,flag:'wx'});renameSync(temporary,file());return secretStatus();
}
export async function deleteSecret(){if(process.env.GEMINI_API_KEY)throw new Error('Удалите GEMINI_API_KEY из окружения и перезапустите приложение.');if(useKeychain()){const found=await security(['find-generic-password','-s',service,'-a',account]);if(found.ok){const removed=await security(['delete-generic-password','-s',service,'-a',account]);if(!removed.ok)throw new Error('Keychain не разрешил удаление ключа.');}}if(existsSync(file()))unlinkSync(file());return secretStatus();}
