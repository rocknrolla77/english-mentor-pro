import {test,expect} from '@playwright/test';
test('opens locally saved cards, hides targets and starts with the mentor question',async({page,request})=>{
 const state=await (await request.get('/api/state')).json();
 await request.post('/api/profile',{data:{...state.profile,onboarded:true}});
 await page.addInitScript(()=>{
  AudioContext.prototype.resume=async()=>{};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>new AudioContext().createMediaStreamDestination().stream});
 });
 const requests:string[]=[];
 const starts:{scenarioId?:string}[]=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/speaking/recommendations'))requests.push(r.url());});
 await page.route('**/api/ai/live/start',route=>{
  const body=route.request().postDataJSON();
  starts.push(body);
  return route.fulfill({json:{id:'synthetic',model:'gemini-4-live',modelName:'fixture',scenarioId:body.scenarioId,token:'fixture',expires:new Date(Date.now()+60000).toISOString()}});
 });
 await page.route('**/api/ai/live/event',route=>route.fulfill({json:{ok:true}}));
 let openings=0;
 await page.routeWebSocket(/googleapis/,ws=>ws.onMessage(raw=>{
  const msg=JSON.parse(String(raw));
  if(msg.setup)ws.send(JSON.stringify({setupComplete:{}}));
  if(msg.realtimeInput?.text){
   openings++;
   ws.send(JSON.stringify({serverContent:{outputTranscription:{text:'How would you spend the afternoon?'},turnComplete:true}}));
  }
 }));
 await page.goto('/#speaking');
 const cards=page.getByRole('button',{name:/^Начать разговор —/});
 await expect(cards.first()).toBeVisible();
 expect(await cards.count()).toBeGreaterThanOrEqual(3);
 const titles=await page.getByRole('article').getByRole('heading').allTextContents();
 await page.reload();
 await expect(cards.first()).toBeVisible();
 expect(await page.getByRole('article').getByRole('heading').allTextContents()).toEqual(titles);
 expect(requests).toHaveLength(0);
 await page.getByLabel('Скрыть целевую лексику').check();
 await expect(page.getByText('Целевая лексика',{exact:true})).toHaveCount(0);
 await cards.first().click();
 expect(starts).toHaveLength(0);
 await page.getByLabel('Разрешаю передачу аудио Google для этого разговора.').check();
 await page.getByRole('button',{name:'Начать Live-разговор'}).click();
 await expect(page.getByRole('log')).toContainText('How would you spend the afternoon?');
 expect(starts[0].scenarioId).toMatch(/^[\da-f-]{36}$/);
 expect(openings).toBe(1);
 await page.getByRole('button',{name:'Завершить',exact:true}).click();
 await page.getByRole('button',{name:'Свободный разговор',exact:true}).click();
 await page.getByRole('button',{name:'Начать Live-разговор'}).click();
 await expect(page.getByRole('button',{name:'Выключить микрофон'})).toBeVisible();
 expect(starts[1].scenarioId).toBeUndefined();
 expect(openings).toBe(1);
});
