import {tmpdir} from 'node:os';
import {join as joinTemp} from 'node:path';
import {describe,it,expect,vi,beforeAll,afterAll} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {separateStyleSuggestions} from '../src/lib/review-policy';
const dir=mkdtempSync(joinTemp(tmpdir(),'emp-providers-'));
let ai:typeof import('../src/lib/ai');let speech:typeof import('../src/lib/speech');let storage:typeof import('../src/lib/db');
beforeAll(async()=>{process.env.EMP_DATA_DIR=dir;ai=await import('../src/lib/ai');speech=await import('../src/lib/speech');storage=await import('../src/lib/db');});
afterAll(()=>{vi.restoreAllMocks();storage.db.close();rmSync(dir,{recursive:true,force:true});});
describe('provider boundaries',()=>{
 it('keeps cloud off until explicit consent',async()=>{await expect(ai.ai.generate([{role:'user',content:'hello'}])).rejects.toThrow('отключён');expect(await ai.ai.models()).toEqual([]);});
 it('rejects a missing or invalid voice clearly',async()=>{await expect(speech.tts('hello','Unknown')).rejects.toThrow('голос');});
 it('preserves a recording if the model is absent',async()=>{const key=speech.storeAudio(Buffer.alloc(32),'audio/wav');const cwd=vi.spyOn(process,'cwd').mockReturnValue(dir);await expect(speech.transcribe(key)).rejects.toThrow('Запись сохранена');expect(storage.db.prepare('SELECT status FROM audio WHERE id=?').get(key)?.status).toBe('recorded');cwd.mockRestore();});
 it('rejects unsupported or oversized audio',()=>{expect(()=>speech.storeAudio(Buffer.alloc(32),'text/html')).toThrow();expect(()=>speech.storeAudio(Buffer.alloc(21*1024*1024),'audio/wav')).toThrow();});
 it('moves explicit style preferences out of confirmed errors',()=>{const r=separateStyleSuggestions({taskId:'x',rubricVersion:'production-v1',estimatedLevel:'B2',score:.8,confidence:.8,taskAchievement:.8,grammarAccuracy:.8,vocabularyRange:.8,coherence:.8,fluency:null,strengths:[],errors:[{original:'working',corrected:'operational',category:'vocabulary',explanation:'Operational is more precise in business contexts.',confidence:.9,impact:'minor'}],alternativeExpressions:[],recommendedSkills:[],evidence:[{quote:'working',reason:'style'}],limitations:['Short sample']});expect(r.errors).toHaveLength(0);expect(r.alternativeExpressions).toHaveLength(1);expect(r.estimatedLevel).toBeNull();});
});
