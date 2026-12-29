// Real Electron + local SSH server. Never touches the user's normal workspace.
const { _electron: electron } = require('@playwright/test');
const { Server } = require('ssh2');
const { generateKeyPairSync } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'seruli-smoke-'));await fs.writeFile(path.join(profile,'preferences.json'),JSON.stringify({version:1,language:'en',setupComplete:true}));
  const key = () => generateKeyPairSync('rsa', {modulusLength:2048, privateKeyEncoding:{type:'pkcs1',format:'pem'}, publicKeyEncoding:{type:'pkcs1',format:'pem'}}).privateKey;
  let app, server, sshPort;
  async function startServer(hostKey, port=0) {
    const s = new Server({hostKeys:[hostKey]}, client => {
      client.on('error',()=>{});
      client.on('authentication', ctx => ctx.username==='admin' && ctx.password==='local-test-only' ? ctx.accept() : ctx.reject());
      client.on('ready', () => client.on('session', accept => {
        const session=accept();session.on('pty',accept=>accept());session.on('window-change',accept=>accept?.());
        session.on('shell',accept=>{const stream=accept();stream.write('Local SSH test ready\r\nGi1/0/1 10.0.0.1 up\r\nVlan20 192.168.20.1 down\r\nSwitch>');stream.on('data',data=>stream.write('echo: '+data));});
      }));
    });
    await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(port,'127.0.0.1',resolve);});
    return s;
  }
  try {
    server=await startServer(key());sshPort=server.address().port;
    const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
    app=await electron.launch({executablePath:process.env.SERULI_EXECUTABLE || undefined,args:[...(process.env.SERULI_EXECUTABLE?[]:[path.resolve(__dirname,'..')]),`--user-data-dir=${profile}`],env});
    const page=await app.firstWindow();await page.waitForSelector('h1');
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    assert.equal(await page.evaluate(()=>Boolean(window.seruli)),true);
    assert.equal(await page.evaluate(()=>typeof window.require),'undefined');
    await app.evaluate(({dialog})=>{global.trustPrompts=0;dialog.showMessageBox=async (...args)=>{const options=args.at(-1);if(options.message?.startsWith('Trust SSH host'))global.trustPrompts++;return {response:1};};});
    const fixture=[{id:'hq',name:'Bangkok headquarters',location:'Bangkok · Main office',notes:'',hosts:[{id:'core',name:'Core switch 01',address:'10.10.0.1',port:22,username:'admin',role:'Switch',notes:'Rack A · Distribution'},{id:'edge',name:'Edge firewall',address:'10.10.0.254',port:22,username:'admin',role:'Firewall',notes:''}]},{id:'chiangmai',name:'Chiang Mai branch',location:'Chiang Mai · Branch office',notes:'',hosts:[]},{id:'lab',name:'Network lab',location:'Bangkok · Engineering',notes:'',hosts:[]}];
    await page.evaluate(sites=>window.seruli.save(sites),fixture);await page.reload();await page.waitForSelector('.site-card');
    await page.screenshot({path:path.join(profile,'workspace.png')});
    await fs.copyFile(path.join(profile,'workspace.png'),'/private/tmp/seruli-desktop.png');
    await page.locator('.site-card-main[data-site="hq"]').click();
    await page.screenshot({path:'/private/tmp/seruli-simple-devices.png'});
    await page.getByRole('button',{name:'Reorder Edge firewall',exact:true}).dragTo(page.locator('[data-device-row="core"]'));
    await page.waitForFunction(()=>document.querySelector('[data-device-row]').dataset.deviceRow==='edge');
    for(const name of ['Building A','Library']){
      await page.getByRole('button',{name:'New group',exact:true}).click();
      await page.getByLabel('Building / group name').fill(name);
      await page.getByRole('button',{name:'Create group',exact:true}).click();
      await page.locator('dialog').waitFor({state:'hidden'});
    }
    const group=page.locator('.device-group').filter({has:page.getByRole('heading',{name:'Building A',exact:true})});
    await page.getByRole('button',{name:'Reorder Edge firewall',exact:true}).dragTo(group.locator('.group-heading'));
    await group.locator('[data-device-row="edge"]').waitFor();
    const organized=(await page.evaluate(()=>window.seruli.load())).sites[0];
    assert.deepEqual(organized.groups.map(g=>g.name),['Building A','Library']);
    assert.equal(organized.hosts.find(h=>h.id==='edge').groupId,organized.groups[0].id);
    const exportPath=path.join(profile,'building-export.json');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},exportPath);
    await page.evaluate(()=>window.seruli.exportSites());
    const exported=JSON.parse(await fs.readFile(exportPath,'utf8'));assert.deepEqual(exported.sites[0],organized);
    await page.evaluate(()=>window.seruli.importSites());
    await page.reload();await page.locator('.site-card-main[data-site="hq"]').click();
    await group.locator('[data-device-row="edge"]').waitFor();
    assert.deepEqual((await page.evaluate(()=>window.seruli.load())).sites[0],organized);
    await page.screenshot({path:'/private/tmp/seruli-building-groups.png'});
    await page.locator('.back-link').click();
    assert.equal((await page.evaluate(()=>window.seruli.load())).sites.length,3);
    assert.equal((await page.evaluate(()=>window.seruli.load())).settings.fontSize,12);
    await page.getByRole('button',{name:'Appearance',exact:true}).click();
    await page.getByRole('radio',{name:/Ocean Dark/}).check();
    await page.getByLabel('Terminal font size').fill('11');
    await page.locator('#appearance-preview-terminal [data-network-token="ip"]').first().waitFor();
    await page.screenshot({path:'/private/tmp/seruli-appearance.png'});
    await page.getByRole('button',{name:'Save appearance'}).click();
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='ocean');
    await page.reload();await page.waitForSelector('.site-card');
    assert.deepEqual((await page.evaluate(()=>window.seruli.load())).settings,{theme:'ocean',fontSize:11,lineHeight:1.2,highlight:true});
    const ports=await page.evaluate(()=>window.seruli.ports());assert.ok(Array.isArray(ports));
    await page.evaluate(()=>{window.testEvents=[];window.seruli.onEvent(e=>window.testEvents.push(e));});
    const config={type:'ssh',address:'127.0.0.1',port:sshPort,username:'admin',password:'local-test-only'};
    await page.getByRole('button',{name:/Quick SSH/}).click();
    await page.getByLabel('IP address / hostname').fill(config.address);
    await page.getByLabel('Port',{exact:true}).fill(String(config.port));
    await page.getByLabel('Username',{exact:true}).fill(config.username);
    await page.getByLabel('Password',{exact:true}).fill(config.password);
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await page.waitForFunction(()=>window.testEvents.some(e=>e.type==='ready'));
    const id=await page.evaluate(()=>window.testEvents.find(e=>e.type==='ready').id);
    await page.waitForFunction(id=>window.testEvents.some(e=>e.id===id&&e.type==='ready'),id);
    await page.locator('.terminal-mount [data-network-token="ip"]').first().waitFor();
    assert.equal(await page.locator('.terminal-mount .xterm-rows').evaluate(el=>getComputedStyle(el).fontSize),'11px');
    await page.screenshot({path:'/private/tmp/seruli-terminal-appearance.png'});
    await page.evaluate(id=>window.seruli.write(id,'show version\r'),id);
    await page.waitForFunction(id=>window.testEvents.some(e=>e.id===id&&e.type==='data'&&atob(e.data).includes('echo: show version')),id);
    await page.evaluate(id=>window.seruli.resize(id,120,40),id);
    await page.evaluate(id=>window.seruli.disconnect(id),id);
    await page.waitForFunction(id=>window.testEvents.some(e=>e.id===id&&e.type==='closed'),id);
    assert.equal(await app.evaluate(()=>global.trustPrompts),1);
    // Reconnecting with the same host key must not ask for trust again.
    const second=await page.evaluate(config=>window.seruli.connect(config),config);
    await page.waitForFunction(id=>window.testEvents.some(e=>e.id===id&&e.type==='ready'),second.id);
    await page.evaluate(id=>window.seruli.disconnect(id),second.id);
    assert.equal(await app.evaluate(()=>global.trustPrompts),1);
    await new Promise(resolve=>server.close(resolve));
    server=await startServer(key(),sshPort);
    const changed=await page.evaluate(config=>window.seruli.connect(config),config);
    await page.waitForFunction(id=>window.testEvents.some(e=>e.id===id&&e.type==='error'&&e.message.includes('Host key changed')),changed.id);
    const data=await fs.readFile(path.join(profile,'workspace.json'),'utf8');assert.ok(!data.includes('local-test-only'));assert.equal(Object.keys(JSON.parse(data).knownHosts).length,1);assert.equal(JSON.parse(data).settings.theme,'ocean');
    assert.deepEqual(JSON.parse(data).sites[0],organized);
    assert.deepEqual(errors,[]);
    await app.close();app=null;
    app=await electron.launch({executablePath:process.env.SERULI_EXECUTABLE || undefined,args:[...(process.env.SERULI_EXECUTABLE?[]:[path.resolve(__dirname,'..')]),`--user-data-dir=${profile}`],env});
    const reopened=await app.firstWindow();await reopened.waitForSelector('.site-card');
    assert.deepEqual((await reopened.evaluate(()=>window.seruli.load())).sites[0],organized);
    console.log('PASS: native Electron bridge, drag order, building groups, export/import/reload persistence, serial enumeration, real SSH shell/input/resize/disconnect, host trust/reconnect, changed-key rejection, credentials excluded.');
    console.log('Preview: /private/tmp/seruli-desktop.png');
  } finally {
    if(app)await app.close();if(server)await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
