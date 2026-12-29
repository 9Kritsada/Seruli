import {test,expect} from '@playwright/test';
test('find a device by IP across sites and open its saved SSH connection',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('seruli-sites',JSON.stringify([
    {id:'hq',name:'Bangkok HQ',location:'Bangkok',hosts:[{id:'core',name:'Core switch',address:'10.10.0.1',port:2222,username:'engineer',role:'Switch',notes:''}]},
    {id:'branch',name:'Chiang Mai branch',location:'Chiang Mai',hosts:[]}
  ])));
  await page.goto('/');
  await expect(page.locator('.site-card')).toHaveCount(2);
  await expect(page.locator('.site-card').first().getByText('10.10.0.1',{exact:true})).toBeVisible();
  await page.getByLabel('Search workspace').fill('10.10.0.1');
  await expect(page.locator('.site-card')).toHaveCount(1);
  await page.getByRole('button',{name:'Connect',exact:true}).click();
  await expect(page.getByLabel('IP address / hostname')).toHaveValue('10.10.0.1');
  await expect(page.getByLabel('Username',{exact:true})).toHaveValue('engineer');
  await expect(page.getByLabel('Port',{exact:true})).toHaveValue('2222');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'New connection',exact:true}).click();
  await page.locator('dialog').getByRole('button',{name:/Serial console/}).click();
  await expect(page.getByRole('heading',{name:'Serial console'})).toBeVisible();
  await expect(page.locator('dialog').getByRole('button',{name:'Connect',exact:true})).toBeDisabled();
});
test('simplified workspace fits a small desktop window and works in a light theme',async({page})=>{
  await page.setViewportSize({width:1000,height:700});
  await page.addInitScript(()=>{
    localStorage.setItem('seruli-settings',JSON.stringify({theme:'paper',fontSize:12,lineHeight:1.2,highlight:true}));
    localStorage.setItem('seruli-sites',JSON.stringify([{id:'hq',name:'Bangkok headquarters with a long project name',location:'Building A',hosts:[{id:'h',name:'Core switch',address:'switch-01.example.internal',port:22,username:'admin',role:'Switch',notes:''}]}]));
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme','paper');
  await expect(page.getByRole('button',{name:'New site',exact:true})).toBeInViewport();
  await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeInViewport();
  expect(await page.locator('#content').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.locator('.site-card-main').click();
  await expect(page.getByRole('button',{name:'Connect',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('button',{name:'Data & sync'}).click();
  await expect(page.getByRole('button',{name:'Export workspace'})).toBeVisible();
});

test('a newer release is offered beside the version and installs only when asked',async({page})=>{
  await page.addInitScript(()=>{window.installs=0;window.seruli={load:async()=>({sites:[]}),onEvent:()=>{},checkUpdate:async()=>({available:true,current:'0.13.3',version:'0.14.0',installable:true}),installUpdate:async()=>{window.installs++;}};});
  await page.goto('/');await expect(page.locator('#modal')).toContainText('Update 0.14.0');await expect(page.locator('#modal')).toContainText('0.13.3');
  await page.locator('.close-modal').click();await page.getByRole('button',{name:'Update 0.14.0'}).click();
  expect(await page.evaluate(()=>window.installs)).toBe(0);await page.getByRole('button',{name:'Update and restart'}).click();expect(await page.evaluate(()=>window.installs)).toBe(1);
});
