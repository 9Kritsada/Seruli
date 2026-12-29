import {test,expect} from '@playwright/test';
async function loadSite(page){
  await page.addInitScript(()=>{
    if(!localStorage.getItem('seruli-sites'))localStorage.setItem('seruli-sites',JSON.stringify([{id:'campus',name:'Campus',location:'Bangkok',hosts:[
      {id:'core',name:'CoreSW',address:'10.0.0.1',port:22,username:'admin',role:'Switch',notes:''},
      {id:'art',name:'ARTHOUSE-SW1',address:'10.0.0.2',port:22,username:'admin',role:'Switch',notes:''},
      {id:'lib',name:'LIB-SW1',address:'10.0.0.3',port:22,username:'admin',role:'Switch',notes:''}
    ]}]));
  });await page.goto('/');await page.locator('.site-card-main').click();
}
const building=(page,name)=>page.locator('.device-group').filter({has:page.getByRole('heading',{name,exact:true})});
const order=page=>page.locator('[data-device-row]').evaluateAll(rows=>rows.map(r=>r.dataset.deviceRow));
async function createGroup(page,name){await page.getByRole('button',{name:'New group',exact:true}).click();await page.getByLabel('Building / group name').fill(name);await page.getByRole('button',{name:'Create group',exact:true}).click();await expect(page.locator('dialog')).not.toBeVisible();}

test('front handles drag devices and save order after reopening the site',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await loadSite(page);
  await page.getByRole('button',{name:'Reorder LIB-SW1',exact:true}).dragTo(page.locator('[data-device-row="core"]'));
  await expect.poll(()=>order(page)).toEqual(['lib','core','art']);
  await page.getByRole('button',{name:'Reorder LIB-SW1',exact:true}).focus();await page.keyboard.press('ArrowDown');
  await expect.poll(()=>order(page)).toEqual(['core','lib','art']);
  await page.reload();await page.locator('.site-card-main').click();await expect.poll(()=>order(page)).toEqual(['core','lib','art']);expect(errors).toEqual([]);
});
test('create buildings, drag between groups, edit group assignments and keep connections on deletion',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await loadSite(page);
  await createGroup(page,'Art House');await createGroup(page,'Library');
  await page.getByRole('button',{name:'Reorder ARTHOUSE-SW1',exact:true}).dragTo(building(page,'Art House').locator('.group-heading'));
  await expect(building(page,'Art House').locator('[data-device-row="art"]')).toBeVisible();
  await page.getByRole('button',{name:'Reorder LIB-SW1',exact:true}).dragTo(building(page,'Library').locator('.group-heading'));
  await expect(building(page,'Library').locator('[data-device-row="lib"]')).toBeVisible();
  await page.getByRole('button',{name:'Collapse Art House',exact:true}).click();await expect(building(page,'Art House').locator('.group-content')).not.toBeVisible();
  await page.getByLabel('Search workspace').fill('10.0.0.2');await expect(building(page,'Art House').locator('[data-device-row="art"]')).toBeVisible();await expect(page.getByRole('button',{name:'Reorder ARTHOUSE-SW1',exact:true})).toBeDisabled();
  await page.getByLabel('Search workspace').fill('');await page.getByRole('button',{name:'Expand Art House',exact:true}).click();
  await page.getByRole('button',{name:'Reorder group Library',exact:true}).dragTo(building(page,'Art House').locator('.group-heading'));
  await expect.poll(()=>page.locator('.group-toggle h3').allTextContents()).toEqual(['Ungrouped','Library','Art House']);
  await building(page,'Ungrouped').getByRole('button',{name:'Edit device',exact:true}).click();await page.getByLabel('Building / group',{exact:true}).selectOption({label:'Library'});await page.getByRole('button',{name:'Save device',exact:true}).click();
  await expect(building(page,'Library').locator('[data-device-row="core"]')).toBeVisible();
  await page.getByRole('button',{name:'Edit group Art House',exact:true}).click();await page.getByLabel('Building / group name').fill('Art building');await page.getByRole('button',{name:'Save group',exact:true}).click();
  await expect(building(page,'Art building')).toBeVisible();
  await page.getByRole('button',{name:'Edit site',exact:true}).click();await page.getByLabel('Location / customer').fill('Campus / Bangkok');await page.getByRole('button',{name:'Save changes',exact:true}).click();await expect(building(page,'Library')).toBeVisible();
  await page.reload();await page.locator('.site-card-main').click();await expect(building(page,'Library').locator('[data-device-row]')).toHaveCount(2);
  await page.getByRole('button',{name:'Edit group Library',exact:true}).click();await page.getByRole('button',{name:'Delete group',exact:true}).click();await page.locator('dialog').getByRole('button',{name:'Delete group',exact:true}).click();
  await expect(building(page,'Ungrouped').locator('[data-device-row]')).toHaveCount(2);await expect(page.locator('[data-device-row]')).toHaveCount(3);
  await expect(building(page,'Ungrouped').getByText('10.0.0.1',{exact:true})).toBeVisible();expect(errors).toEqual([]);
});
test('group membership is included in exports and new devices can be added directly to a building',async({page})=>{
  await loadSite(page);await createGroup(page,'Building A');
  await page.getByRole('button',{name:'Add device to Building A',exact:true}).click();await expect(page.getByLabel('Building / group',{exact:true})).toHaveValue(await page.evaluate(()=>JSON.parse(localStorage.getItem('seruli-sites'))[0].groups[0].id));
  await page.getByLabel('Device name').fill('A-SW2');await page.getByLabel('IP address / hostname').fill('10.0.0.4');await page.getByRole('button',{name:'Save device',exact:true}).click();await expect(building(page,'Building A').getByText('A-SW2',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'New group',exact:true}).click();await page.getByLabel('Building / group name').fill('building a');await page.getByRole('button',{name:'Create group',exact:true}).click();await expect(page.getByRole('alert')).toContainText('already has a group');await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('button',{name:'Data & sync'}).click();const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export workspace',exact:true}).click();const result=await download;const stream=await result.createReadStream();let content='';for await(const chunk of stream)content+=chunk.toString();const exported=JSON.parse(content);expect(exported.sites[0].groups[0].name).toBe('Building A');expect(exported.sites[0].hosts.find(h=>h.name==='A-SW2').groupId).toBe(exported.sites[0].groups[0].id);
});
