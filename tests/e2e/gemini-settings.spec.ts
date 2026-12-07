import {test,expect} from '@playwright/test';
const synthetic='AQ.synthetic_ui_'+ 'a'.repeat(512)+'_key';
test('secure key UI persists masked status, rejects unapproved cloud and removes key',async({page,request})=>{
 const network:string[]=[];page.on('request',r=>{if(/googleapis|11434/.test(r.url()))network.push(r.url());});
 await page.goto('/#settings');await expect(page.getByRole('heading',{name:'Google Gemini · Intelligent AI Router'})).toBeVisible();
 const field=page.getByLabel('Gemini API-ключ',{exact:true});await expect(field).toHaveAttribute('type','password');await field.fill('  '+synthetic+'  ');await page.getByRole('button',{name:'Сохранить и проверить ключ'}).click();await expect(field).toHaveValue('');await expect(page.getByText('Ключ сохранён и принят Google',{exact:false})).toBeVisible();
 const status=await(await request.get('/api/ai/status')).json();expect(status.key.present).toBe(true);expect(status.key.source).toBe('restricted-file');expect(JSON.stringify(status)).not.toContain(synthetic);expect(status.models.find((m:any)=>m.id==='flash38').status).toBe('untested');
 expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain(synthetic);expect(await page.evaluate(()=>JSON.stringify(sessionStorage))).not.toContain(synthetic);
 await page.reload();await expect(page.getByLabel('Gemini API-ключ',{exact:true})).toHaveValue('');await expect(page.getByText('Ключ: ••••••••_key · restricted-file',{exact:true})).toBeVisible();
 const blocked=await request.post('/api/ai/catalogue',{data:{}});expect(blocked.status()).toBe(400);expect((await blocked.json()).error).toContain('отключён');
 const exported=await request.get('/api/export');expect(await exported.text()).not.toContain(synthetic);
 const foreign=await request.post('/api/ai/key/save',{headers:{origin:'https://foreign.example'},data:{key:synthetic}});expect(foreign.status()).toBe(400);
 await field.fill('AQ.synthetic_ui_rejected');await page.getByRole('button',{name:'Сохранить и проверить ключ'}).click();await expect(page.locator('.error[role=alert]')).toContainText('прежний ключ не изменён');expect((await(await request.get('/api/ai/status')).json()).key.masked).toBe(status.key.masked);await field.fill('');
 await page.getByRole('button',{name:'Удалить ключ',exact:true}).click();await expect(page.getByText('Ключ: не добавлен',{exact:true})).toBeVisible();expect((await(await request.get('/api/ai/status')).json()).key.present).toBe(false);expect(network).toEqual([]);
 await page.screenshot({path:test.info().outputPath('gemini-settings-desktop.png'),fullPage:true});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:test.info().outputPath('gemini-settings-mobile.png'),fullPage:true});
});
test('Live microphone denial closes the attempt without cloud or fabricated transcript',async({page,request})=>{
 await page.addInitScript(()=>{Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>Promise.reject(new DOMException('Permission denied','NotAllowedError'))});});
 await page.goto('/#speaking');await expect(page.getByRole('heading',{name:'Gemini Live · живой разговор'})).toBeVisible();await page.getByLabel('Разрешаю передачу аудио Google для этого разговора.').check();await page.getByRole('button',{name:'Начать Live-разговор'}).click();await expect(page.getByText('Соединение прервано; микрофон выключен')).toBeVisible();await expect(page.getByRole('button',{name:'Начать Live-разговор'})).toBeEnabled();expect(await(await request.get('/api/ai/live/history')).json()).toEqual([]);
});

test('cancelling while microphone permission is pending stops a late stream',async({page,request})=>{
 await page.addInitScript(()=>{(window as any).stoppedTracks=0;Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>new Promise(resolve=>{(window as any).resolveMicrophone=()=>resolve({getTracks:()=>[{stop:()=>{(window as any).stoppedTracks++;}}]});})});});
 await page.goto('/#speaking');await page.getByLabel('Разрешаю передачу аудио Google для этого разговора.').check();await page.getByRole('button',{name:'Начать Live-разговор'}).click();await expect.poll(()=>page.evaluate(()=>typeof (window as any).resolveMicrophone)).toBe('function');await page.getByRole('button',{name:'Завершить',exact:true}).click();await page.evaluate(()=>(window as any).resolveMicrophone());await expect.poll(()=>page.evaluate(()=>(window as any).stoppedTracks)).toBe(1);await expect(page.getByRole('button',{name:'Начать Live-разговор'})).toBeEnabled();expect(await(await request.get('/api/ai/live/history')).json()).toEqual([]);
});
