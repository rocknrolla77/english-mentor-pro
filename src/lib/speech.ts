import {spawn} from 'node:child_process';
import {chmodSync,existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {dataDir,db,id,now} from './db';
const audioDir=path.join(dataDir,'audio');mkdirSync(audioDir,{recursive:true,mode:0o700});if(process.platform!=='win32')chmodSync(audioDir,0o700);
export function run(bin:string,args:string[],input?:string,timeout=90000,cwd?:string):Promise<string>{return new Promise((resolve,reject)=>{const child=spawn(bin,args,{stdio:['pipe','pipe','pipe'],cwd,env:{...process.env,PATH:`/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH||''}`}});let out='',err='';const timer=setTimeout(()=>{child.kill('SIGTERM');reject(Error('Локальный процесс превысил тайм-аут'));},timeout);child.stdout.on('data',x=>{out+=x;if(out.length>2000000)child.kill();});child.stderr.on('data',x=>{err=(err+x).slice(-12000);});child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('close',code=>{clearTimeout(timer);code===0?resolve(out):reject(Error(`${path.basename(bin)}: ${err.slice(-500)}`));});child.stdin.on('error',()=>{ /* The child error or exit reports a closed input pipe. */ });child.stdin.end(input);});}
const linuxVoices = new Map([
  ['Daniel','en-gb'],
  ['Samantha','en-us+f1'],
  ['Karen','en-gb+f2'],
  ['Moira','en-gb+f3'],
]);

async function synthesizeLinux(text:string,voice:string,rate:number,wav:string){
  const temporaryDir=mkdtempSync(path.join(audioDir,'.tts-'));
  const filename='speech.wav';
  const output=path.join(temporaryDir,filename);
  try{
    try{
      await run('espeak-ng',['-b','1','-v',voice,'-s',String(rate),'-w',filename,'--stdin'],text,undefined,temporaryDir);
    }catch(error){
      if((error as NodeJS.ErrnoException).code==='ENOENT'){
        throw Error('Локальный синтез речи недоступен. Установите eSpeak NG (Ubuntu/Debian: sudo apt install espeak-ng).');
      }
      throw error;
    }
    const audio=readFileSync(output);
    // eSpeak NG writes a PCM WAV with consecutive fmt and data chunks.
    if(audio.length<=44||audio.toString('ascii',0,4)!=='RIFF'||audio.readUInt32LE(4)!==audio.length-8||audio.toString('ascii',8,16)!=='WAVEfmt '||
      audio.readUInt32LE(16)!==16||audio.readUInt16LE(20)!==1||audio.toString('ascii',36,40)!=='data'||
      audio.readUInt32LE(40)!==audio.length-44){
      throw Error('eSpeak NG не создал корректный WAV с аудиоданными.');
    }
    chmodSync(output,0o600);
    renameSync(output,wav);
  }finally{
    rmSync(temporaryDir,{recursive:true,force:true});
  }
}

export async function tts(text:string,voice='Daniel',rate=165){
  const linuxVoice=linuxVoices.get(voice);
  if(!linuxVoice)throw Error('Недопустимый голос');
  const linux=process.platform==='linux',linuxRate=Math.round(rate);
  const cacheKey=linux?['espeak-ng',text,voice,linuxRate]:[text,voice,rate];
  const hash=createHash('sha256').update(JSON.stringify(cacheKey)).digest('hex');
  const wav=path.join(audioDir,`${hash}.wav`);
  if(!existsSync(wav)){
    const start=Date.now();
    if(linux){
      await synthesizeLinux(text,linuxVoice,linuxRate,wav);
    }else{
      await run('/usr/bin/say',['-v',voice,'-r',String(rate),'-o',wav,'--file-format=WAVE','--data-format=LEI16@22050'],text);
    }
    db.prepare('INSERT INTO model_runs VALUES(?,?,?,?,?,?,?,?,?)').run(id(),voice,'tts',Date.now()-start,null,null,'v1','ok',now());
  }
  return readFileSync(wav);
}
export async function transcribe(audioId:string){const row=db.prepare('SELECT * FROM audio WHERE id=?').get(audioId);if(!row)throw Error('Запись не найдена');const model=path.join(process.cwd(),'models','ggml-base.en.bin');if(!existsSync(model))throw Error('Модель Whisper base.en не установлена. Запись сохранена.');const wav=path.join(audioDir,`${audioId}-16k.wav`),start=Date.now();await run('ffmpeg',['-y','-i',String(row.path),'-ar','16000','-ac','1','-c:a','pcm_s16le',wav]);const prefix=path.join(audioDir,`${audioId}-transcript`);await run('whisper-cli',['-m',model,'-f',wav,'-l','en','-otxt','-of',prefix,'-nt'],undefined,180000);const text=readFileSync(`${prefix}.txt`,'utf8').trim();if(!text)throw Error('Речь не распознана. Запись сохранена; попробуйте снова.');db.prepare('UPDATE audio SET transcript=?,status=? WHERE id=?').run(text,'transcribed',audioId);db.prepare('INSERT INTO model_runs VALUES(?,?,?,?,?,?,?,?,?)').run(id(),'whisper-base.en','stt',Date.now()-start,null,null,'v1','ok',now());return text;}
export function storeAudio(bytes:Buffer,mime:string){if(bytes.length>20*1024*1024||bytes.length<16)throw Error('Размер аудио должен быть от 16 байт до 20 МБ');const ext:Record<string,string>={'audio/webm':'.webm','audio/wav':'.wav','audio/mp4':'.m4a','audio/mpeg':'.mp3','audio/ogg':'.ogg'};const clean=mime.split(';')[0];if(!ext[clean])throw Error('Неподдерживаемый формат аудио');const key=id(),file=path.join(audioDir,`${key}${ext[clean]}`);writeFileSync(file,bytes,{mode:0o600,flag:'wx'});db.prepare('INSERT INTO audio VALUES(?,?,?,?,?,?)').run(key,file,clean,null,'recorded',now());return key;}
