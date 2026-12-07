import {test,expect} from '@playwright/test';
import {items} from '../../src/content/bank';
test.describe.configure({mode:'serial'});
test.beforeEach(async({request})=>{const state=await(await request.get('/api/state')).json();expect((await request.post('/api/profile',{data:{...state.profile,onboarded:true}})).ok()).toBe(true);});
test('empty knowledge map is honest, expandable and does not spend AI quota',async({page,request})=>{
 const before=await(await request.get('/api/ai/status')).json();const calls:string[]=[];page.on('request',r=>{if(/googleapis|\/api\/ai\//.test(r.url()))calls.push(r.url());});
 await page.goto('/#knowledge');await expect(page.locator('main h1')).toHaveText('Мой профиль знаний');await expect(page.getByText(/0 сохранённых попыток/)).toBeVisible();await expect(page.getByText('Карта рассчитывается локально',{exact:false})).toBeVisible();
 await page.getByLabel('Найти компетенцию').fill('Present Perfect');const competency=page.locator('[data-competency="grammar:perfect"]');await competency.locator('summary').click();await expect(competency).toContainText('Результатов нет; это не свидетельство слабых знаний.');await expect(competency).toContainText('Не изучено');
 expect(calls).toEqual([]);await page.getByRole('button',{name:'Обновить профиль'}).click();const after=await(await request.get('/api/ai/status')).json();expect(after.requests).toEqual(before.requests);
});
test('real diagnostic results appear with provenance and persist across reload',async({page,request})=>{
 let session=await(await request.post('/api/session/start',{data:{kind:'practice',skill:'grammar',topic:'perfect'}})).json();
 while(session.item){const item=items.find(i=>i.id===session.item.id)!;const response=await request.post('/api/session/answer',{data:{id:session.id,itemId:item.id,answer:item.id==='g13'?'work':item.id==='g20'?'out':item.answers[0],hinted:false}});expect(response.ok()).toBe(true);session=(await response.json()).session;}
 const api=await(await request.get('/api/knowledge')).json();expect(api.competencies.find((c:any)=>c.id==='grammar:perfect').counts.incorrect).toBe(2);
 await page.goto('/#knowledge');await page.getByLabel('Найти компетенцию').fill('Present Perfect');const detail=page.locator('[data-competency="grammar:perfect"]');await detail.locator('summary').click();await expect(detail).toContainText('Диагностика / практика');await expect(detail).toContainText('Ваш ответ: work');await expect(detail).toContainText('Без подсказки');await expect(detail).toContainText('Неверно: 2');
 await page.screenshot({path:test.info().outputPath('knowledge-desktop.png'),fullPage:true});await page.reload();const restored=await(await request.get('/api/knowledge')).json();expect(restored).toEqual(api);
 await page.setViewportSize({width:390,height:844});await page.getByLabel('Найти компетенцию').fill('Present Perfect');await page.locator('[data-competency="grammar:perfect"] summary').click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:test.info().outputPath('knowledge-mobile.png'),fullPage:true});
 const context=await(await request.get('/api/knowledge/context')).json();expect(context.confirmedOverallLevel).toBeNull();expect(JSON.stringify(context)).not.toContain('Ваш ответ');expect(JSON.stringify(context).length).toBeLessThan(12000);
});
