import {test,expect,type BrowserContext,type Page} from '@playwright/test';
test.beforeEach(async({request})=>{const state=await(await request.get('/api/state')).json();expect((await request.post('/api/profile',{data:{...state.profile,onboarded:true}})).ok()).toBe(true);});
async function fixture(context:BrowserContext){
 const state={active:'',counter:0,dropBeacon:false,history:[] as any[],closed:[] as string[]};
 await context.addInitScript(()=>{AudioContext.prototype.resume=async()=>{};Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>new AudioContext().createMediaStreamDestination().stream});});
 await context.route('**/api/ai/live/state',r=>r.fulfill({json:{active:state.active?[{id:state.active,status:'active'}]:[],idleTimeoutMs:90000}}));
 await context.route('**/api/ai/live/history',r=>r.fulfill({json:state.history}));
 await context.route('**/api/ai/live/start',r=>{state.active='fixture-'+ ++state.counter;state.history.unshift({id:state.active,created:new Date().toISOString(),status:'active',mode:'conversation',transcript:[]});return r.fulfill({json:{id:state.active,model:'gemini-4-live',token:'fixture-token',expires:new Date(Date.now()+600000).toISOString()}});});
 await context.route('**/api/ai/live/event',r=>{const p=r.request().postDataJSON(),h=state.history.find(h=>h.id===p.id);if(p.kind==='transcript'&&h){const i=h.transcript.findIndex((t:any)=>t.id===p.turnId);const t={id:p.turnId,role:p.role,text:p.text,status:p.turnStatus};if(i<0)h.transcript.push(t);else h.transcript[i]=t;}const ended=p.id!==state.active;if(['ended','error'].includes(p.kind)&&p.id===state.active){state.active='';h.status=p.kind;}return r.fulfill({json:{ok:true,ended}});});
 await context.route('**/api/ai/live/close',r=>{const p=r.request().postDataJSON();if(state.dropBeacon&&p.reason==='pagehide')return r.abort();state.closed.push(p.reason);if(state.active===p.id)state.active='';const h=state.history.find(h=>h.id===p.id);if(h){h.status='error';if(p.turns)h.transcript=p.turns.map((t:any)=>({...t,status:t.status==='streaming'?'incomplete':t.status}));}return r.fulfill({json:{ok:true,ended:true}});});
 await context.routeWebSocket(/googleapis/,ws=>{ws.onMessage(raw=>{const m=JSON.parse(String(raw));if(m.setup){ws.send(JSON.stringify({setupComplete:{}}));ws.send(JSON.stringify({serverContent:{inputTranscription:{text:'Keep my words.'},outputTranscription:{text:'Saved mentor reply.'}}}));}});});
 return state;
}
async function start(page:Page){await page.getByLabel('Разрешаю передачу аудио Google для этого разговора.').check();await page.getByRole('button',{name:'Начать Live-разговор'}).click();await expect(page.getByRole('button',{name:'Выключить микрофон'})).toBeVisible();await expect(page.getByRole('log')).toContainText('Saved mentor reply.');}
test('reload attempts beacon, retains transcript and permits recovery and a new session',async({page,context})=>{
 const s=await fixture(context);await page.goto('/#speaking');await start(page);await page.evaluate(()=>{const send=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(url,data)=>{sessionStorage.setItem('beaconCalled',String(url));return send(url,data);};window.addEventListener('pagehide',()=>sessionStorage.setItem('pagehideCalled','yes'));});await page.reload();expect(await page.evaluate(()=>sessionStorage.getItem('beaconCalled'))).toBe('/api/ai/live/close');if(s.active)await page.getByRole('button',{name:'Завершить зависшую сессию'}).click();await expect.poll(()=>s.active).toBe('');expect(s.history[0].transcript.map((t:any)=>t.text)).toEqual(['Keep my words.','Saved mentor reply.']);
 await page.getByText('История Live-разговоров',{exact:true}).click();await page.getByRole('button',{name:'Открыть сохранённую транскрипцию'}).click();await expect(page.getByRole('log')).toContainText('Keep my words.');await start(page);expect(s.counter).toBe(2);await page.getByRole('button',{name:'Завершить',exact:true}).click();
});
test('lost unload requests expose an explicit recovery button after reload',async({page,context})=>{
 const s=await fixture(context);await page.goto('/#speaking');await start(page);s.dropBeacon=true;
 // Simulate abrupt termination: neither normal cleanup nor beacon reaches the server.
 await context.route('**/api/ai/live/event',r=>r.abort());await page.reload();
 await expect(page.getByRole('button',{name:'Завершить зависшую сессию'})).toBeVisible();await page.getByLabel('Разрешаю передачу аудио Google для этого разговора.').check();await expect(page.getByRole('button',{name:'Начать Live-разговор'})).toBeDisabled();
 await page.getByRole('button',{name:'Завершить зависшую сессию'}).click();await expect(page.getByRole('button',{name:'Начать Live-разговор'})).toBeEnabled();expect(s.active).toBe('');expect(s.history[0].transcript).toHaveLength(2);
});
test('closing the tab preserves history and offers recovery if unload delivery is lost',async({page,context})=>{
 const s=await fixture(context);await page.goto('/#speaking');await start(page);await page.close();const next=await context.newPage();await next.goto('/#speaking');await expect(next.getByRole('heading',{name:'Gemini Live · живой разговор'})).toBeVisible();
 if(s.active){await next.getByRole('button',{name:'Завершить зависшую сессию'}).click();}
 await expect.poll(()=>s.active).toBe('');expect(s.history[0].transcript.map((t:any)=>t.text)).toEqual(['Keep my words.','Saved mentor reply.']);
});
test('wake/online after server timeout closes the local microphone state',async({page,context})=>{
 const s=await fixture(context);await page.goto('/#speaking');await start(page);
 // Server lease expired while the browser was asleep/offline; waking rechecks it.
 s.active='';s.history[0].status='error';await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.getByText('Соединение прервано; микрофон выключен')).toBeVisible();await expect(page.getByRole('button',{name:'Начать Live-разговор'})).toBeEnabled();await expect(page.getByRole('button',{name:'Выключить микрофон'})).toHaveCount(0);expect(s.history[0].transcript).toHaveLength(2);
});

test('pagehide handler saves the final snapshots when delivery is available',async({page,context})=>{const s=await fixture(context);await page.goto('/#speaking');await start(page);await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));await expect.poll(()=>s.closed).toContain('pagehide');await expect.poll(()=>s.active).toBe('');expect(s.history[0].transcript.map((t:any)=>t.text)).toEqual(['Keep my words.','Saved mentor reply.']);});
