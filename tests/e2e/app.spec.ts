import {test,expect} from '@playwright/test';
import {topicById} from '../../src/content/lessons';
import {items} from '../../src/content/bank';
const base='http://127.0.0.1:3100';
async function post(request:any,route:string,data:unknown){const r=await request.post(`${base}/api/${route}`,{data});expect(r.ok(),await r.text()).toBeTruthy();return r.json();}
test('onboarding, diagnosis, plan, lesson, error, FSRS, chat and persistence',async({page,request})=>{
 test.setTimeout(180000);
 const baseline=await(await request.get('/api/state')).json();
 await post(request,'profile',{...baseline.profile,selfLevel:'B2'});
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Английский, который работает на вас'})).toBeVisible();
 await page.getByLabel('Имя',{exact:true}).fill('Тестовый ученик');
 await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Проверим звук и микрофон'})).toBeVisible();
 await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await page.getByRole('button',{name:'Открыть обучение'}).click();
 await expect(page.getByRole('button',{name:'Начать диагностику',exact:true})).toBeVisible();
 await page.screenshot({path:test.info().outputPath('dashboard-desktop.png'),fullPage:true});
 await page.getByRole('button',{name:'Начать диагностику',exact:true}).click();
 await page.getByLabel('Ваш ответ',{exact:true}).fill('finished');
 await page.getByRole('button',{name:'Проверить ответ'}).click();
 await expect(page.getByRole('status')).toContainText('Ответ сохранён');
 await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 const state=await (await request.get('/api/state')).json();
 const s=state.sessions.find((s:any)=>s.kind==='assessment');
 let current=await (await request.get(`/api/session?id=${s.id}`)).json();
 while(current.item){
  const item=items.find(i=>i.id===current.item.id)!;
  if(current.item.hasAudio){
   const audio=await request.post('/api/session/listen',{data:{id:s.id}});
   expect(audio.ok(),audio.ok()?undefined:await audio.text()).toBeTruthy();
   expect(audio.headers()['content-type']).toBe('audio/wav');
   const wav=await audio.body();
   expect(wav.subarray(0,4).toString()).toBe('RIFF');
   expect(wav.subarray(8,12).toString()).toBe('WAVE');
   expect(wav.length).toBeGreaterThan(44);
  }
  const r=await post(request,'session/answer',{id:s.id,itemId:item.id,answer:item.answers[0]});
  current=r.session;
 }
 expect(current.status).toBe('completed');
 const plan=await post(request,'plan',{});expect(plan.days).toHaveLength(7);expect(plan.overallLevel).toBeNull();
 const lesson=await post(request,'lesson/start',{topicId:'conditionals'});let l=lesson;
 while(l.status==='active'){const q=Object.values(topicById(l.topic.id).questions).find(q=>q.id===l.question?.id);l=await post(request,'lesson/action',{id:l.id,stageId:l.stage.id,action:q?'answer':['writing','speaking','listening'].includes(l.stage.id)?'answer':'next',answer:q?q.answers[0]:'If the budget is approved, we will begin the work.'});}
 expect(l.status).toBe('completed');expect(l.reviews).toHaveLength(3);
 await post(request,'cards/add',{term:'raise a concern',meaning:'высказать опасение',example:'May I raise a concern?'});
 let state2=await (await request.get('/api/state')).json();const card=state2.cards[0];
 await post(request,'cards/review',{id:card.id,requestId:crypto.randomUUID(),rating:3,kind:'active',hinted:false});
 const c=await post(request,'conversation/start',{scenario:'Introduce yourself to a colleague.',mode:'Fluency'});
 const chat=await request.post('/api/chat',{data:{id:c.id,message:'Hello. I manage airport infrastructure projects. What do you do?',role:'speaking'},timeout:150000});
 expect(chat.ok()).toBeTruthy();expect(await chat.text()).toContain('Облачный AI отключён');
 await page.reload();
 await expect(page.getByRole('heading',{name:/Ваш английский/})).toBeVisible();
 state2=await (await request.get('/api/state')).json();expect(state2.mistakes.length).toBeGreaterThan(0);expect(state2.attempts.length).toBe(18);expect(state2.cards.length).toBe(1);expect(state2.conversations.length).toBe(1);expect(new Date(state2.cards[0].due).getTime()).toBeGreaterThan(Date.now());
 const snapshot=await post(request,'backup',{});expect(snapshot.bytes).toBeGreaterThan(0);
 await page.screenshot({path:test.info().outputPath('dashboard-results.png'),fullPage:true});
});
test('resumes drafts and supports all navigation',async({page,request})=>{
 const s=await post(request,'lesson/start',{topicId:'perfect'});await post(request,'lesson/action',{id:s.id,stageId:'goal',action:'next'});await post(request,'lesson/action',{id:s.id,stageId:'pre',action:'answer',answer:'has checked'});
 await page.goto('/#lesson');await page.getByRole('button',{name:'Начать / продолжить занятие',exact:true}).click();await expect(page.getByRole('heading',{name:'Разберём материал',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Я уже знаю этот материал'}).click();await expect(page.getByRole('heading',{name:'Посмотрим на примеры'})).toBeVisible();
 await page.getByRole('button',{name:'Сохранить и выйти',exact:true}).click();
 for(const label of ['Аудирование','Произношение','Грамматика','Словарь','Чтение','Письмо','Деловой английский','Собеседования','Мои ошибки','Прогресс','Диагностика','Настройки']){await page.locator('nav').getByRole('button',{name:label,exact:true}).click();await expect(page.locator('main h1')).toContainText(label);}
 await page.locator('nav').getByRole('button',{name:'Обзор',exact:true}).click();await page.setViewportSize({width:768,height:1024});await page.screenshot({path:test.info().outputPath('dashboard-tablet.png'),fullPage:false});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('microphone denial is actionable and does not crash',async({page})=>{
 await page.addInitScript(()=>{Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>Promise.reject(new DOMException('Permission denied','NotAllowedError'))});});
 await page.goto('/#settings');await page.getByRole('button',{name:'Записать ответ'}).click();await expect(page.locator('.recorder [role=alert]')).toContainText('Нет доступа к микрофону');
});
test('server rejects foreign origins and malformed input',async({request})=>{
 const r=await request.post('/api/profile',{headers:{origin:'https://malicious.example'},data:{}});expect(r.status()).toBe(400);expect((await r.json()).error).toContain('Forbidden');
 const bad=await request.post('/api/cards/add',{data:{term:''}});expect(bad.status()).toBe(400);
 const path=await request.get('/api/audio?id=../../etc/passwd');expect(path.status()).toBe(400);
});
test('imports and exports local documents and cards',async({request})=>{
 const r=await request.post('/api/import-document',{multipart:{file:{name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('A local document about project delivery.')}}});expect(r.ok()).toBe(true);expect((await r.json()).text).toContain('project delivery');
 await post(request,'cards/import',{rows:[{term:'delivery window',meaning:'окно доставки',example:'Please confirm the delivery window.'}]});
 const csv=await request.get('/api/vocabulary.csv');expect(await csv.text()).toContain('delivery window');const data=await request.get('/api/export');expect((await data.json()).tables.documents).toHaveLength(1);
});

test('connected lesson, offline prepared help, draft and mobile layout',async({page,request})=>{
 test.setTimeout(180000);await page.goto('/#lesson');await page.getByRole('button',{name:'Начать / продолжить занятие',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Посмотрим на примеры'})).toBeVisible();
 await page.getByRole('button',{name:'Объясни проще',exact:true}).click();await expect(page.locator('.lesson-answer')).toContainText('подготовленное объяснение',{timeout:60000});
 expect(await page.locator('.lesson-answer').innerText()).toContain('Present Perfect');
 await page.screenshot({path:test.info().outputPath('lesson-tutor-v011.png'),fullPage:true});
 for(let i=0;i<4;i++)await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Попробуем вместе'})).toBeVisible();
 await page.getByLabel('Ваш ответ',{exact:true}).fill('has led');await page.getByRole('button',{name:'Сохранить и выйти',exact:true}).click();
 await page.reload();await page.getByRole('button',{name:'Начать / продолжить занятие',exact:true}).click();await expect(page.getByLabel('Ваш ответ',{exact:true})).toHaveValue('has led');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:test.info().outputPath('lesson-mobile-v011.png'),fullPage:true});
 const result=await(await request.get('/api/learning')).json();expect(result.history.length).toBeGreaterThan(0);expect(result.report.total).toBe(18);
});
