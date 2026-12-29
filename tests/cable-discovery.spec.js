import {test,expect} from '@playwright/test';
const neighbor={protocol:'LLDP',name:'ACCESS-SW1',chassis:'00:11:22:33:44:55',sourceMac:'00:11:22:33:44:55',port:'Gi1/0/24',portDescription:'Desk A-24',ttl:120,capturedAt:'2026-10-31T05:00:00Z',addresses:['10.0.0.1'],vlans:[{kind:'Port VLAN ID (PVID)',id:20}],capabilities:['Bridge / switch']};
const passing={link:{state:'pass',code:'up',speedMbps:1000,duplex:'full'},ip:{state:'pass',code:'dhcp',address:'10.0.20.15',netmask:'255.255.255.0',server:'10.0.20.1'},gateway:{state:'pass',code:'reachable',address:'10.0.20.1',ms:1.2,sent:4,received:4},dns:{state:'pass',code:'resolved',servers:['10.0.0.53'],ms:8},internet:{state:'pass',code:'online',ms:30}};
const usb={id:'en7',name:'USB LAN (en7)',link:'connected',speedMbps:1000,captureId:'en7'};
async function setup(page,{adapters=[usb],capture={available:true,message:''},steps=passing}={}){
  await page.addInitScript(({neighbor,adapters,capture,steps})=>{
    window.captureCalls=[];window.netCalls=[];window.mockSteps=steps;
    window.seruli={load:async()=>({sites:[]}),onEvent:()=>{},
      onDiscovery:cb=>window.discoveryEmit=cb,discoveryStatus:async()=>window.mockStatus||{phase:'idle',revision:0},
      startDiscovery:async input=>{window.captureCalls.push(input);return {source:'live',adapter:'USB LAN',neighbors:[neighbor]};},stopDiscovery:async()=>{},
      importDiscovery:async()=>({source:'import',neighbors:[{...neighbor,vlans:[],addresses:[],name:'<img src=x onerror=alert(1)>'}]}),
      onNetTest:cb=>window.netEmit=cb,netTestStatus:async()=>window.mockTest||null,netAdapters:async()=>({platform:'darwin',capture,adapters}),
      startNetTest:async input=>{window.netCalls.push(input);return input.kind==='speed'?{adapter:input.adapter,running:'',steps:window.mockSteps,speed:{phase:'done',ping:12,jitter:1.5,download:940.2,upload:512,used:300e6,verified:true}}:{adapter:input.adapter,running:'',steps:window.mockSteps,speed:{phase:'idle'}};},stopNetTest:async()=>{}};
  },{neighbor,adapters,capture,steps});
  await page.goto('/');await page.getByRole('button',{name:'Cable discovery',exact:true}).click();
}
const start=page=>page.getByRole('button',{name:'Start test',exact:true}).click();
const step=(page,key)=>page.locator(`[data-step="${key}"]`);
const speed=page=>page.getByRole('button',{name:/^Test speed/});

test('nothing runs before Start; one press reports link, switch, IP and internet; speed is a separate press',async({page})=>{
  await setup(page);await expect(page.getByLabel('Network adapter',{exact:true})).toHaveValue('en7');
  expect(await page.evaluate(()=>window.captureCalls.length+window.netCalls.length)).toBe(0);await expect(speed(page)).toBeDisabled();
  await start(page);
  await expect(page.locator('#ct-summary')).toContainText('ACCESS-SW1');await expect(page.locator('#ct-summary')).toContainText('Gi1/0/24');await expect(page.locator('#ct-summary')).toContainText('1 Gbps');
  await expect(page.locator('#ct-verdict')).toContainText('All tests passed');await expect(step(page,'ip')).toContainText('10.0.20.15');
  expect(await page.evaluate(()=>window.captureCalls)).toEqual([{adapter:'en7',seconds:90,mode:'quick'}]);
  expect(await page.evaluate(()=>window.netCalls)).toEqual([{adapter:'en7',kind:'check'}]);
  await speed(page).click();await expect(page.locator('[data-metric="download"]')).toContainText('940.2');await expect(page.locator('[data-metric="upload"]')).toContainText('512');
});
test('missing capture support only skips the switch lookup',async({page})=>{
  await setup(page,{capture:{available:false,message:'Install Wireshark with Npcap'}});await start(page);
  await expect(step(page,'internet')).toContainText('Pass');await expect(step(page,'switch')).toContainText('Install Wireshark with Npcap');
  await expect(page.getByRole('button',{name:'Wireshark download',exact:true})).toBeVisible();expect(await page.evaluate(()=>window.captureCalls.length)).toBe(0);await expect(speed(page)).toBeEnabled();
});
test('a cancelled capture permission affects only the switch step',async({page})=>{
  await setup(page);await page.evaluate(()=>window.seruli.startDiscovery=async()=>{throw Error('macOS capture permission was cancelled. Start again and approve the system dialog.');});await start(page);
  await expect(step(page,'switch')).toContainText('permission was cancelled');await expect(step(page,'internet')).toContainText('Pass');await expect(speed(page)).toBeEnabled();
});
test('failures are explained and speed stays disabled without internet',async({page})=>{
  await setup(page,{steps:{...passing,link:{state:'warn',code:'slow-link',speedMbps:100},internet:{state:'fail',code:'offline'}}});await start(page);
  await expect(page.locator('#ct-verdict')).toContainText('1 problem(s) found');await expect(step(page,'link')).toContainText('Below 1 Gbps');await expect(step(page,'internet')).toContainText('Not reachable');await expect(speed(page)).toBeDisabled();
});
test('no announcement is not a broken cable, and Stop ends both tests',async({page})=>{
  await setup(page);await page.evaluate(()=>{window.stopped=[];window.seruli.startDiscovery=async()=>new Promise(resolve=>window.finish=resolve);window.seruli.stopDiscovery=async()=>{window.stopped.push('capture');window.finish({neighbors:[],stopped:true,source:'live'});};});
  await start(page);await page.getByRole('button',{name:'Stop',exact:true}).click();
  await expect(step(page,'switch')).toContainText('No LLDP/CDP announcement yet');await expect(step(page,'switch')).toContainText('does not mean the cable is faulty');expect(await page.evaluate(()=>window.stopped)).toEqual(['capture']);
});
test('imported advertisements are historical, escaped and do not invent a missing VLAN or IP',async({page})=>{
  await setup(page);await page.getByText('Advanced',{exact:true}).click();await page.getByRole('button',{name:'Open LLDP/CDP PCAP',exact:true}).click();
  await expect(page.locator('.cable-results')).toContainText('historical packet data');await expect(page.locator('.cable-results')).toContainText('<img src=x onerror=alert(1)>');await expect(page.locator('#content img')).toHaveCount(0);
  await expect(page.locator('.cable-neighbor')).toContainText('Not advertised');await expect(page.locator('#ct-summary')).not.toContainText('ACCESS-SW1');
});
test('one connected wired adapter is preselected over Wi-Fi, and the choice is remembered',async({page})=>{
  await setup(page,{adapters:[{id:'en0',name:'Wi-Fi (en0)',wireless:true,link:'connected'},usb]});
  await expect(page.getByLabel('Network adapter',{exact:true})).toHaveValue('en7');
  await page.getByLabel('Network adapter',{exact:true}).selectOption('en0');await expect(page.locator('#ct-hint')).toContainText('This is Wi-Fi');
  await page.getByRole('button',{name:/^All sites/}).click();await page.getByRole('button',{name:'Cable discovery',exact:true}).click();
  await expect(page.getByLabel('Network adapter',{exact:true})).toHaveValue('en0');await start(page);expect(await page.evaluate(()=>window.captureCalls.length)).toBe(0);
});
test('live results survive navigation, ignore stale events and keep opened sections',async({page})=>{
  await setup(page);await page.evaluate(()=>{window.seruli.startDiscovery=async()=>new Promise(resolve=>window.finish=resolve);});await start(page);
  await page.evaluate(()=>window.discoveryEmit({revision:1,phase:'permission',adapterId:'en7',seconds:90,mode:'quick',neighbors:[]}));
  await expect(step(page,'switch')).toContainText('Waiting for macOS permission');await expect(page.locator('#ct-elapsed')).toContainText('Timing starts once the adapter opens');
  await step(page,'ip').locator('summary').click();await expect(step(page,'ip')).toContainText('DHCP server');
  await page.evaluate(n=>{window.mockStatus={revision:3,phase:'collecting',adapterId:'en7',seconds:90,mode:'quick',startedAt:Date.now()-2000,deadline:Date.now()+5000,neighbors:[n],source:'live'};window.discoveryEmit(window.mockStatus);window.discoveryEmit({revision:2,phase:'listening',neighbors:[]});},neighbor);
  await expect(page.locator('#ct-summary')).toContainText('ACCESS-SW1');await expect(page.locator('#ct-elapsed')).toContainText('elapsed');await expect(step(page,'ip').getByText('DHCP server')).toBeVisible();
  await page.getByRole('button',{name:/^All sites/}).click();await page.getByRole('button',{name:'Cable discovery',exact:true}).click();
  await expect(page.getByRole('button',{name:'Stop',exact:true})).toBeVisible();await expect(page.locator('#ct-summary')).toContainText('ACCESS-SW1');
});
test('advanced options are sent, and the copied report carries results and source',async({page})=>{
  await setup(page);await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text},configurable:true}));
  await page.getByText('Advanced',{exact:true}).click();await page.getByLabel('Scan mode',{exact:true}).selectOption('full');await page.getByLabel('Listen window',{exact:true}).selectOption('120');
  await start(page);expect(await page.evaluate(()=>window.captureCalls[0])).toEqual({adapter:'en7',seconds:120,mode:'full'});
  await speed(page).click();await page.getByRole('button',{name:'Copy report',exact:true}).click();
  for(const text of ['Port: Gi1/0/24','IP address: 10.0.20.15','Download: 940.2 Mbps'])expect(await page.evaluate(()=>window.copied)).toContain(text);
  await page.getByRole('button',{name:'Open LLDP/CDP PCAP',exact:true}).click();await page.getByRole('button',{name:'Copy report',exact:true}).click();expect(await page.evaluate(()=>window.copied)).toContain('Imported capture');
});
test('the test screen fits a small light-theme window without page overflow',async({page})=>{
  await page.setViewportSize({width:1000,height:700});await page.addInitScript(()=>localStorage.setItem('seruli-settings',JSON.stringify({theme:'paper'})));
  await setup(page);await start(page);await expect(speed(page)).toBeEnabled();
  expect(await page.locator('#content').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});
test('Stop before the end and a skipped switch step never read as all passed',async({page})=>{
  await setup(page,{steps:{...passing,gateway:{state:'idle'},dns:{state:'idle'},internet:{state:'idle'}}});await start(page);
  await expect(page.locator('#ct-verdict')).toContainText('Stopped before finishing');
  await page.getByText('Advanced',{exact:true}).click();await page.getByLabel('Find the switch port (LLDP/CDP)').uncheck();await page.evaluate(s=>window.mockSteps=s,passing);await start(page);
  await expect(page.locator('#ct-verdict')).toHaveText('5 passed · 1 not tested');
});
test('results stay with the adapter they were measured on',async({page})=>{
  await setup(page,{adapters:[usb,{id:'en0',name:'Wi-Fi (en0)',wireless:true,link:'connected'}]});await start(page);await expect(step(page,'ip')).toContainText('10.0.20.15');
  await page.evaluate(()=>{let revision=100;window.seruli.netTestStatus=async()=>({adapter:'en7',running:'',revision:revision++,steps:window.mockSteps,speed:{phase:'idle'}});});
  await page.getByLabel('Network adapter',{exact:true}).selectOption('en0');await page.getByRole('button',{name:'Refresh adapters'}).click();
  await expect(page.getByRole('button',{name:'Refresh adapters'})).toBeEnabled();await expect(step(page,'ip')).not.toContainText('10.0.20.15');await expect(step(page,'link')).toContainText('Wi-Fi connection');
});
test('an import after a live test stays out of the live result',async({page})=>{
  await setup(page);await start(page);await expect(page.locator('#ct-verdict')).toContainText('All tests passed');
  await page.getByText('Advanced',{exact:true}).click();await page.getByRole('button',{name:'Open LLDP/CDP PCAP',exact:true}).click();
  await expect(page.locator('.cable-results')).toContainText('historical packet data');await expect(page.locator('#ct-summary')).not.toContainText('ACCESS-SW1');await expect(page.locator('#ct-verdict')).toHaveText('5 passed · 1 not tested');
});

test('a project is created first, then chosen to save results with an optional LAN port',async({page})=>{
  await setup(page);
  await page.evaluate(()=>{window.projects=[];window.saved=[];window.seruli.listCableTests=async()=>({projects:window.projects,records:window.saved});
    window.seruli.createCableProject=async name=>{window.projects=[...window.projects,name];return name;};
    window.seruli.deleteCableProject=async name=>{window.projects=window.projects.filter(p=>p!==name);window.saved=window.saved.filter(r=>r.project!==name);};
    window.seruli.saveCableTest=async input=>{const record={...input,id:input.id||'r'+window.saved.length,savedAt:'2026-12-29T10:00:00Z'};window.saved=[record,...window.saved.filter(r=>r.id!==record.id)];return record;};
    window.seruli.deleteCableTest=async id=>{window.saved=window.saved.filter(r=>r.id!==id);};});
  const target=page.getByLabel('Save to',{exact:true}),port=page.getByLabel('LAN port name (optional)'),results=page.getByRole('tab',{name:'Results'}),testTab=page.getByRole('tab',{name:'Test',exact:true}),rows=page.locator('#ct-saved tbody tr');
  await expect(page.locator('#ct-save')).toBeHidden();await target.selectOption('+new');
  await page.getByLabel('New project name').fill('Floor 1');await page.getByRole('button',{name:'Create project'}).click();await testTab.click();
  await expect(target).toHaveValue('Floor 1');await expect(page.locator('#ct-save')).toBeDisabled();
  await port.fill('LAN-F1-09');await start(page);await expect(page.locator('#ct-save-note')).toContainText('Saved');
  await speed(page).click();await results.click();await expect(rows).toHaveCount(1);await expect(rows).toContainText('LAN-F1-09');await expect(rows).toContainText('940.2 / 512');await expect(rows).toContainText('Gi1/0/24');
  await testTab.click();await start(page);await expect(port).toHaveValue('LAN-F1-10');await expect(page.locator('#ct-save-note')).toContainText('Saved');
  await port.fill('lan-f1-09');await port.blur();await expect(page.locator('#ct-save-note')).toContainText('already has');
  await results.click();await expect(rows).toHaveCount(2);await testTab.click();await page.locator('#ct-replace').click();await results.click();await expect(rows).toHaveCount(1);
  await testTab.click();await port.fill('LAN-F1-20');await port.blur();await start(page);await results.click();await expect(rows).toHaveCount(2);
  const remove=page.locator('[data-record-delete]').first();await remove.click();await remove.click();await expect(rows).toHaveCount(1);
  await page.locator('#ct-drop').click();await page.locator('#ct-drop').click();await expect(page.locator('.ct-folder')).toHaveCount(0);
});
