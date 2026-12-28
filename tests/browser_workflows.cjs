// Запуск на пустой учебной установке, как и для browser_smoke.cjs.
const { chromium, expect } = require('playwright/test');
const base = process.env.HF_TEST_URL || 'http://127.0.0.1:8000';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.HF_BROWSER_EXECUTABLE,headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.goto(base);
  await page.locator('#f-email').fill(process.env.HF_TEST_EMAIL || 'admin@example.local');
  await page.locator('#f-password').fill(process.env.HF_TEST_PASSWORD);
  await page.getByRole('button',{name:'Войти',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Проекты',exact:true})).toBeVisible();
  const me=await page.evaluate(async()=>await (await fetch('/api/me')).json());
  async function create(path,data){
   const r=await page.request.post(base+'/api'+path,{data,headers:{'X-CSRF-Token':me.csrf}});
   expect(r.status(),await r.text()).toBe(201);
   return await r.json();
  }
  const suffix=Date.now();
  const src=await create('/projects',{name:'Источник UI '+suffix,start_date:'2026-01-01'});
  const dst=await create('/projects',{name:'Назначение UI '+suffix,start_date:'2026-01-01'});
  await create('/projects/'+src.id+'/requirements',{code:'UI-REQ',title:'Требование из источника',description:'Проверка'});
  await page.goto(base+'/projects/'+dst.id+'/requirements');
  await page.getByText('Копировать из проекта',{exact:true}).click();
  await page.locator('#import-source').selectOption(String(src.id));
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await page.getByRole('checkbox',{name:'Требование из источника'}).check();
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await expect(page.getByRole('button',{name:'Требование из источника'})).toBeVisible();
  await page.getByRole('button',{name:'Изменить статус',exact:true}).click();
  await page.locator('#f-status').selectOption('review');
  await page.locator('#f-reason').fill('Проверено в браузере');
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await expect(page.locator('td .badge.review')).toBeVisible();
  await page.locator('a.brand').click();
  const card=page.locator('.project-card').filter({hasText:'Назначение UI '+suffix});
  await card.getByRole('button',{name:'Копировать',exact:true}).click();
  await page.locator('#f-name').fill('Копия UI');
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Копия UI',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Настройки проекта'}).click();
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'В архив',exact:true}).click();
  const archived=page.locator('.archive-row').filter({hasText:'Копия UI'});
  await expect(archived).toBeVisible();
  page.once('dialog',d=>d.accept());
  await archived.getByRole('button',{name:'Удалить навсегда'}).click();
  await expect(archived).toHaveCount(0);
  console.log('Workflow UI: OK — import, status comment, copy, archive, delete');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
