import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {readdirSync} from 'node:fs';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {dataDir} from '../src/lib/db';
import {tts} from '../src/lib/speech';

vi.mock('node:child_process',async importOriginal=>{
  const actual=await importOriginal<typeof import('node:child_process')>();
  return {...actual,spawn:vi.fn(actual.spawn)};
});

beforeEach(()=>{
  vi.mocked(spawn).mockClear();
});

const audioDir=path.join(dataDir,'audio');

describe.skipIf(process.platform!=='darwin')('macOS speech synthesis',()=>{
  it('preserves the say command, WAV format and existing cache key',async()=>{
    const text='The library opens at nine.';
    const voice='Daniel',rate=156;
    const hash=createHash('sha256').update(JSON.stringify([text,voice,rate])).digest('hex');
    const wav=await tts(text,voice,rate);
    expect(vi.mocked(spawn).mock.calls).toEqual([['/usr/bin/say',[
      '-v',voice,'-r',String(rate),'-o',path.join(audioDir,`${hash}.wav`),
      '--file-format=WAVE','--data-format=LEI16@22050',
    ],expect.anything()]]);
    expect(wav.subarray(0,4).toString()).toBe('RIFF');
    expect(wav.subarray(8,12).toString()).toBe('WAVE');
    expect(wav.length).toBeGreaterThan(44);
    expect(await tts(text,voice,rate)).toEqual(wav);
    expect(vi.mocked(spawn).mock.calls).toHaveLength(1);
  });
});

describe.skipIf(process.platform!=='linux')('Linux speech synthesis',()=>{
  it('generates audible PCM with eSpeak NG, applies the rate and reuses cached audio',async()=>{
    const text='The library opens at nine. The next train departs in ten minutes.';
    const slow=await tts(text,'Daniel',90);
    expect(vi.mocked(spawn).mock.calls).toEqual([['espeak-ng',[
      '-b','1','-v','en-gb','-s','90','-w','speech.wav','--stdin',
    ],expect.objectContaining({cwd:expect.stringContaining('.tts-')})]]);
    expect(slow.subarray(0,4).toString()).toBe('RIFF');
    expect(slow.subarray(8,12).toString()).toBe('WAVE');
    expect(slow.readUInt16LE(20)).toBe(1);
    expect(slow.readUInt16LE(22)).toBe(1);
    expect(slow.readUInt32LE(24)).toBe(22050);
    expect(slow.readUInt16LE(34)).toBe(16);
    expect(slow.subarray(36,40).toString()).toBe('data');
    expect(slow.readUInt32LE(40)).toBe(slow.length-44);
    expect(slow.subarray(44).some(byte=>byte!==0)).toBe(true);
    expect(await tts(text,'Daniel',90)).toEqual(slow);
    expect(vi.mocked(spawn).mock.calls).toHaveLength(1);

    const fast=await tts(text,'Daniel',239.7);
    expect(fast.length).toBeLessThan(slow.length);
    expect(vi.mocked(spawn).mock.lastCall).toEqual(['espeak-ng',[
      '-b','1','-v','en-gb','-s','240','-w','speech.wav','--stdin',
    ],expect.anything()]);
    expect(readdirSync(audioDir).some(name=>name.startsWith('.tts-'))).toBe(false);
  });

  it.each(['Samantha','Karen','Moira'])('generates WAV for the %s voice selection',async voice=>{
    const wav=await tts('Please close the window.',voice);
    expect(wav.subarray(44).some(byte=>byte!==0)).toBe(true);
  });

  it('gives installation instructions and leaves no cache file if the executable is missing',async()=>{
    const actual=await vi.importActual<typeof import('node:child_process')>('node:child_process');
    vi.mocked(spawn).mockImplementationOnce(()=>actual.spawn(path.join(dataDir,'missing-espeak-ng'),[],{
      stdio:['pipe','pipe','pipe'],
    }));
    const before=readdirSync(audioDir).sort();
    await expect(tts('A synthetic sentence for a missing speech engine.')).rejects.toThrow('sudo apt install espeak-ng');
    expect(readdirSync(audioDir).sort()).toEqual(before);
  });
});
