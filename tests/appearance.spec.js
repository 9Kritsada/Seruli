import {test,expect} from '@playwright/test';
async function nativeFixture(page){
  await page.addInitScript(()=>{
    let index=0;
    window.seruli={
      load:async()=>({sites:[],settings:JSON.parse(localStorage.getItem('seruli-settings')||'null')}),
      saveSettings:async settings=>{localStorage.setItem('seruli-settings',JSON.stringify(settings));return settings;},
      ports:async()=>[{path:'COM3'}],onEvent:cb=>{window.emitSession=cb;},connect:async()=>({id:'session-'+(++index)}),write:async()=>{},resize:async(id,cols)=>{window.terminalCols=cols;},disconnect:async id=>window.emitSession({id,type:'closed'}),saveLog:async data=>{window.savedLog=data;return true;}
    };
  });
}
async function serial(page){await page.getByRole('button',{name:/Serial console/}).click();await page.getByRole('button',{name:'Connect',exact:true}).click();}
const terminalRows=page=>page.locator('.terminal-panel:not([hidden]) .xterm-rows');
test('compact defaults, theme previews and appearance that applies at once and persists across reload',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await nativeFixture(page);await page.goto('/');await serial(page);
  await expect(terminalRows(page)).toHaveCSS('font-size','12px');
  await page.getByRole('button',{name:'Terminal appearance',exact:true}).click();
  await expect(page.getByLabel('Terminal font size')).toHaveValue('12');
  await expect(page.getByRole('radio')).toHaveCount(65);
  for(const theme of ['Paper Light','Hacker Green','Ocean','Seruli Dark']){
    await page.getByRole('radio',{name:new RegExp('^'+theme)}).check();
    await expect(page.locator('#appearance-preview-terminal .xterm')).toBeVisible();
  }
  // Every choice applies at once; closing the dialog keeps it.
  await page.getByRole('radio',{name:/Paper Light/}).check();await page.getByLabel('Terminal font size').fill('16');await page.getByLabel('Terminal font size').blur();
  await expect(terminalRows(page)).toHaveCSS('font-size','16px');await expect(page.locator('html')).toHaveAttribute('data-theme','paper');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('button',{name:'Appearance',exact:true}).click();
  await page.getByLabel('Terminal font size').fill('11');await page.getByLabel('Line spacing').selectOption('1.1');
  await page.getByRole('button',{name:'Workspace',exact:true}).click();await page.locator('.tab button').first().click();
  await expect(terminalRows(page)).toHaveCSS('font-size','11px');
  await page.reload();await serial(page);await expect(terminalRows(page)).toHaveCSS('font-size','11px');await expect(page.locator('html')).toHaveAttribute('data-theme','paper');
  expect(errors).toEqual([]);
});
test('network highlights survive split chunks and line rewrites; readable export is independent of highlighting',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await nativeFixture(page);await page.goto('/');await serial(page);
  const send=async data=>page.evaluate(data=>window.emitSession({id:'session-1',type:'data',data:btoa(data)}),data);
  await send('Gi1/0/1 10.0.');await send('0.1 up\r\nMAC 00:1A:2B:3C:4D:5E\r\nIPv6 2001:db8::1\r\n');
  await expect(page.locator('.terminal-mount [data-network-token="ip"]')).toHaveCount(2);
  await expect(page.locator('.terminal-mount [data-network-token="mac"]')).toHaveCount(1);
  await expect(page.locator('.terminal-mount [data-network-token="interface"]')).toHaveCount(1);
  const ip=page.locator('.terminal-mount [data-network-token="ip"]').first();
  await expect(ip).toHaveAttribute('title','10.0.0.1');
  await send('192.168.1.1');await expect(page.locator('.terminal-mount [data-network-token="ip"]')).toHaveCount(3);
  await send('\r\x1b[2Kno address\r\n');await expect(page.locator('.terminal-mount [data-network-token="ip"]')).toHaveCount(2);
  await page.getByRole('button',{name:'Save session log'}).click();
  expect(await page.evaluate(()=>window.savedLog)).toBe('Gi1/0/1 10.0.0.1 up\nMAC 00:1A:2B:3C:4D:5E\nIPv6 2001:db8::1\nno address\n');
  await page.getByRole('button',{name:'Terminal appearance'}).click();await page.getByLabel('Highlight network details').uncheck();await page.getByRole('button',{name:'Done',exact:true}).click();
  await expect(page.locator('.terminal-mount [data-network-token]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('settings update multiple live sessions and reset defaults without reconnecting',async({page})=>{
  await nativeFixture(page);await page.goto('/');await serial(page);
  await page.getByRole('button',{name:'Workspace',exact:true}).click();await serial(page);
  await page.getByRole('button',{name:'Terminal appearance'}).click();await page.getByLabel('Terminal font size').fill('18');await page.getByLabel('Terminal font size').blur();await page.getByRole('radio',{name:/^Ocean Dark/}).check();await page.getByRole('button',{name:'Done',exact:true}).click();
  await expect(page.locator('.terminal-panel')).toHaveCount(2);
  for(const rows of await page.locator('.terminal-mount .xterm-rows').all())await expect(rows).toHaveCSS('font-size','18px');
  await page.getByRole('button',{name:'Terminal appearance'}).click();await page.getByRole('button',{name:'Reset defaults'}).click();await page.getByRole('button',{name:'Done',exact:true}).click();
  for(const rows of await page.locator('.terminal-mount .xterm-rows').all())await expect(rows).toHaveCSS('font-size','12px');
  expect(await page.locator('.terminal-status.connected').count()).toBe(2);
});

test('terminal fits complete rows above the footer when search and command status appear',async({page})=>{
  await nativeFixture(page);await page.goto('/');await serial(page);
  const rows=terminalRows(page).locator(':scope > div');
  const initialRows=await rows.count();
  const expectRowsInsideMount=()=>expect.poll(()=>rows.last().evaluate(row=>{
    const mount=row.closest('.terminal-mount');
    return row.getBoundingClientRect().bottom<=mount.getBoundingClientRect().bottom-parseFloat(getComputedStyle(mount).paddingBottom)+0.5;
  })).toBe(true);
  await expectRowsInsideMount();
  await page.getByRole('button',{name:'Search terminal',exact:true}).click();
  await expect.poll(()=>rows.count()).toBeLessThan(initialRows);
  await expectRowsInsideMount();
  await page.getByRole('button',{name:'Close terminal search'}).click();
  await expect(rows).toHaveCount(initialRows);
  await page.evaluate(()=>window.emitSession({id:'session-1',type:'task-start',mode:'snippet'}));
  await expect.poll(()=>rows.count()).toBeLessThan(initialRows);
  await expectRowsInsideMount();
  await page.evaluate(()=>window.emitSession({id:'session-1',type:'task-end'}));
  await expect(rows).toHaveCount(initialRows);
});

test('network highlights stay painted when output arrives and terminal search is active',async({page})=>{
  await nativeFixture(page);await page.goto('/');await serial(page);
  const send=data=>page.evaluate(data=>window.emitSession({id:'session-1',type:'data',data:btoa(data)}),data);
  const ip=page.locator('.terminal-mount [data-network-token="ip"][title="10.0.0.1"]');
  await send('Gi1/0/1 10.0.0.1 up\r\n');
  await expect(ip).toBeVisible();
  const decoration=await ip.elementHandle();
  await send('another command\r\n');
  await expect(terminalRows(page)).toContainText('another command');
  await page.getByRole('button',{name:'Search terminal',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search terminal output'}).fill('10.0.0.1');
  await expect(page.locator('.find-results')).toHaveText('1/1');
  await expect(ip).toBeVisible();
  expect(await ip.evaluate((element,original)=>element===original,decoration)).toBe(true);
  const outputRow=terminalRows(page).locator(':scope > div').filter({hasText:'10.0.0.1'});
  await expect.poll(()=>outputRow.locator('span').evaluateAll(spans=>spans
    .filter(span=>getComputedStyle(span).color==='rgb(120, 217, 223)')
    .map(span=>span.textContent).join(''))).toBe('10.0.0.1');
});

test('an IP address stays highlighted across a terminal line wrap',async({page})=>{
  await nativeFixture(page);await page.goto('/');await serial(page);
  await page.setViewportSize({width:1000,height:720});
  await expect.poll(()=>page.evaluate(()=>window.terminalCols)).toBeGreaterThan(10);
  await page.evaluate(()=>{
    const line=' '.repeat(window.terminalCols-5)+'10.0.0.1\r\n';
    window.emitSession({id:'session-1',type:'data',data:btoa(line)});
  });
  const ip=page.locator('.terminal-mount [data-network-token="ip"][title="10.0.0.1"]');
  await expect(ip).toHaveCount(2);
  await expect(ip.first()).toBeVisible();
  await expect(ip.last()).toBeVisible();
});

test('every theme can be picked, recolours the app and survives a reload',async({page})=>{
  await nativeFixture(page);await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('button',{name:'Appearance',exact:true}).click();
  const ids=await page.locator('input[name="theme"]').evaluateAll(list=>list.map(input=>input.value));
  expect(new Set(ids).size).toBe(65);
  const seen=new Set();
  for(const id of ids){
    await page.locator(`label:has(input[value="${id}"])`).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme',id);
    seen.add(await page.locator('html').evaluate(e=>['--app-bg','--app-panel','--accent','--app-fg'].map(name=>e.style.getPropertyValue(name)).join()));
  }
  expect(seen.size).toBe(65);
  await page.getByRole('button',{name:'General',exact:true}).click();await page.getByRole('button',{name:'Appearance',exact:true}).click();
  await expect(page.locator(`input[value="${ids.at(-1)}"]`)).toBeChecked();
  await expect(page.locator(`label:has(input[value="${ids.at(-1)}"])`)).toBeInViewport();
  await page.getByRole('button',{name:'Light',exact:true}).click();await expect(page.locator('.theme-choice:visible')).toHaveCount(20);
  await page.getByRole('button',{name:'All',exact:true}).click();await expect(page.locator('.theme-choice:visible')).toHaveCount(65);
  await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme',ids.at(-1));
});
