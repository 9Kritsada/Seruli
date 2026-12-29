const {_electron:electron,expect}=require('@playwright/test');const {Server}=require('ssh2');const {generateKeyPairSync}=require('node:crypto');const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const profile=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-connections-'));await fs.writeFile(path.join(profile,'preferences.json'),JSON.stringify({version:1,language:'en',setupComplete:true}));let app,server;const secret='seruli-native-vault-test-only',clients=[],writes=[];let attempts=0;
try{
 const key=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs1',format:'pem'},publicKeyEncoding:{type:'pkcs1',format:'pem'}}).privateKey;
 server=new Server({hostKeys:[key]},client=>{const n=++attempts;clients.push(client);client.on('error',()=>{});client.on('authentication',ctx=>ctx.username==='engineer'&&ctx.password===secret?ctx.accept():ctx.reject());client.on('ready',()=>client.on('session',accept=>{const session=accept();session.on('pty',accept=>accept());session.on('window-change',accept=>accept?.());session.on('shell',accept=>{const stream=accept();stream.write(`Peer ${n} 10.0.0.${n}\r\nSW${n}#`);stream.on('data',data=>{writes.push({n,text:data.toString()});stream.write(data+'\r\nSW'+n+'#');});});}));});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const launch=()=>electron.launch({executablePath:process.env.SERULI_EXECUTABLE||undefined,args:[...(process.env.SERULI_EXECUTABLE?[]:[path.resolve(__dirname,'..')]),`--user-data-dir=${profile}`],env});app=await launch();let page=await app.firstWindow();await page.waitForSelector('h1');const errors=[];page.on('pageerror',e=>errors.push(e.message));await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1});});
 const loaded=await page.evaluate(()=>window.seruli.load());assert.equal(loaded.vaultAvailable,true,'OS encryption must be available for the native vault test.');
 await page.getByRole('button',{name:'Connection profiles',exact:true}).click();await page.getByRole('button',{name:'New credential',exact:true}).click();await page.getByLabel('Profile name',{exact:true}).fill('Lab reusable login');await page.getByLabel('Username',{exact:true}).fill('engineer');await page.getByLabel('Password',{exact:true}).fill(secret);await page.getByRole('button',{name:'Save credential',exact:true}).click();await expect(page.locator('dialog')).not.toBeVisible();
 const [credential]=(await page.evaluate(()=>window.seruli.load())).credentials;assert.equal(credential.hasSecret,true);assert.equal(credential.password,undefined);assert.equal(credential.encryptedSecret,undefined);assert.ok(!(await fs.readFile(path.join(profile,'credentials.json'),'utf8')).includes(secret));
 await page.evaluate(({port,id})=>window.seruli.save([{id:'lab',name:'Connection lab',hosts:[{id:'a',name:'Core A',address:'127.0.0.1',port,credentialId:id},{id:'b',name:'Access B',address:'127.0.0.1',port,credentialId:id}]}]),{port,id:credential.id});await page.reload();await page.locator('.site-card-main').click();
 async function open(host,auto=false){await page.locator(`[data-device-row="${host}"]`).getByRole('button',{name:'Connect',exact:true}).click();await expect(page.getByLabel('Credential profile',{exact:true})).toHaveValue(credential.id);await expect(page.getByLabel('Password',{exact:true})).not.toBeVisible();if(auto)await page.getByLabel('Reconnect if connection drops (up to 3 attempts)').check();await page.locator('dialog').getByRole('button',{name:'Connect',exact:true}).click();await expect(page.locator('.terminal-panel:not([hidden]) .terminal-status')).toHaveText('connected');}
 await open('a',true);const a=await page.locator('.terminal-panel:not([hidden])').getAttribute('data-id');await expect(page.locator('.terminal-panel:not([hidden]) .xterm-rows')).toContainText('Peer 1');await page.getByRole('button',{name:'Workspace',exact:true}).click();await open('b');await expect(page.locator('.terminal-panel:not([hidden]) .xterm-rows')).toContainText('Peer 2');
 await page.getByRole('button',{name:'Split view',exact:true}).click();await page.getByRole('button',{name:'Open split view',exact:true}).click();await expect(page.locator('.terminal-panel:not([hidden])')).toHaveCount(2);const paneA=page.locator(`.terminal-panel[data-id="${a}"]`);await paneA.getByRole('button',{name:'Search terminal',exact:true}).click();await paneA.getByLabel('Search terminal output',{exact:true}).fill('10.0.0.1');await expect(paneA.locator('.find-results')).toHaveText('1/1');await page.screenshot({path:'/private/tmp/seruli-split-search.png'});await paneA.getByRole('button',{name:'Close terminal search',exact:true}).click();await paneA.locator('.xterm-helper-textarea').focus();await paneA.locator('.xterm-helper-textarea').press('X');await expect.poll(()=>writes.length).toBeGreaterThan(0);assert.ok(writes.every(w=>w.n===1));
 clients[0].end();await expect.poll(()=>attempts,{timeout:12000}).toBe(3);await expect(paneA.locator('.terminal-status')).toHaveText('connected');await expect(paneA.locator('.xterm-rows')).toContainText('Peer 1');await expect(paneA.locator('.xterm-rows')).toContainText('Peer 3');await expect(page.locator('.terminal-panel:not([hidden])')).toHaveCount(2);
 await paneA.getByRole('button',{name:'Disconnect',exact:true}).click();await paneA.getByRole('button',{name:'Reconnect',exact:true}).click();await expect(paneA.locator('.terminal-status')).toHaveText('connected');assert.equal(attempts,4);
 await page.evaluate(()=>window.seruli.saveSerialProfile({name:'USB 115200',path:'COM7',baudRate:115200,dataBits:8,stopBits:1,parity:'none',serialNumber:'USB-test'}));
 const exportFile=path.join(profile,'site-export.json');await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},exportFile);await page.evaluate(()=>window.seruli.exportSites());assert.ok(!(await fs.readFile(exportFile,'utf8')).includes(secret));assert.ok(!(await fs.readFile(path.join(profile,'workspace.json'),'utf8')).includes(secret));
 await page.evaluate(()=>{window.events=[];window.seruli.onEvent(e=>window.events.push(e));});const bad=await page.evaluate(({port})=>window.seruli.connect({type:'ssh',address:'127.0.0.1',port,username:'engineer',password:'wrong'}),{port});await page.waitForFunction(id=>window.events.some(e=>e.id===id&&e.type==='closed'),bad.id);assert.equal(await page.evaluate(id=>window.events.find(e=>e.id===id&&e.type==='closed').retryable,bad.id),false);await page.evaluate(id=>window.seruli.forgetSession(id),bad.id);
 // Reproduce the legacy handshake with a real SSH server restricted to older algorithms.
 let legacyConnections=0, legacyAuth=0;
 legacyServer = new Server({
   hostKeys:[key],
   algorithms:{kex:['diffie-hellman-group1-sha1'],serverHostKey:['ssh-rsa'],cipher:['aes128-cbc'],hmac:['hmac-sha1-96']},
 }, client=>{
   legacyConnections++;
   client.on('error',()=>{});
   client.on('authentication',ctx=>{
     legacyAuth++;
     if(ctx.username==='engineer'&&ctx.password===secret)ctx.accept();
     else ctx.reject();
   });
   client.on('ready',()=>client.on('session',accept=>{
     const session=accept();
     session.on('pty',accept=>accept());
     session.on('shell',accept=>accept().write('LEGACY-SW# '));
   }));
 });
 await new Promise(resolve=>legacyServer.listen(0,'127.0.0.1',resolve));
 const legacyPort=legacyServer.address().port;
 await app.evaluate(({dialog})=>{
   global.sshPrompts=[];
   global.allowLegacy=false;
   dialog.showMessageBox=async (_parent,options)=>{
     global.sshPrompts.push(options.message);
     return {response:options.message.startsWith('Use legacy SSH')&&!global.allowLegacy?0:1,checkboxChecked:Boolean(options.checkboxLabel&&global.rememberLegacy)};
   };
 });
 const quickConnect=()=>page.evaluate(({port,id})=>window.seruli.connect({type:'ssh',address:'127.0.0.1',port,credentialId:id}),{port:legacyPort,id:credential.id});
 const denied=await quickConnect();
 await page.waitForFunction(id=>window.events.some(e=>e.id===id&&e.type==='closed'&&e.retryable===false),denied.id);
 assert.equal(legacyConnections,1);
 assert.equal(legacyAuth,0);
 assert.ok(await page.evaluate(id=>window.events.some(e=>e.id===id&&e.type==='error'&&e.message.includes('Legacy SSH retry cancelled')),denied.id));
 await page.evaluate(id=>window.seruli.forgetSession(id),denied.id);
 await app.evaluate(()=>{global.allowLegacy=true;global.sshPrompts=[];});
 const legacy=await quickConnect();
 async function waitForLegacy(id) {
   await page.waitForFunction(id=>window.events.some(e=>e.id===id&&(e.type==='ready'||e.type==='closed')),id);
   const events=await page.evaluate(id=>window.events.filter(e=>e.id===id),id);
   assert.ok(events.some(e=>e.type==='ready'),JSON.stringify(events));
 }
 await waitForLegacy(legacy.id);
 const prompts=await app.evaluate(()=>global.sshPrompts);
 assert.deepEqual(prompts.map(message=>message.split(' for ')[0]),[
   'Use legacy SSH key exchange','Use legacy SSH cipher','Use legacy SSH message authentication',`Trust SSH host 127.0.0.1:${legacyPort}?`,
 ]);
 assert.equal(legacyConnections,5);
 assert.equal(await page.evaluate(id=>window.events.filter(e=>e.id===id&&e.type==='closed').length,legacy.id),0);
 await page.evaluate(async id=>{await window.seruli.disconnect(id);window.events=[];await window.seruli.reconnect(id);},legacy.id);
 await waitForLegacy(legacy.id);
 assert.equal(legacyConnections,9);
 assert.deepEqual(await app.evaluate(()=>global.sshPrompts),prompts);
 await page.evaluate(id=>window.seruli.forgetSession(id),legacy.id);
 await app.evaluate(()=>{global.sshPrompts=[];global.rememberLegacy=true;});
 const optIn=await quickConnect();
 await waitForLegacy(optIn.id);
 assert.equal((await app.evaluate(()=>global.sshPrompts)).length,3,'Remembering legacy algorithms requires explicit opt-in');
 await page.evaluate(id=>window.seruli.forgetSession(id),optIn.id);
 const cached=(await page.evaluate(()=>window.seruli.knownHosts())).find(row=>row.endpoint==='127.0.0.1:'+legacyPort);
 assert.deepEqual(cached.legacy,['diffie-hellman-group1-sha1','aes128-cbc','hmac-sha1-96']);
 await app.evaluate(()=>{global.sshPrompts=[];global.rememberLegacy=false;global.allowLegacy=false;});
 const remembered=await quickConnect();
 await waitForLegacy(remembered.id);
 assert.deepEqual(await app.evaluate(()=>global.sshPrompts),[]);
 await page.evaluate(id=>window.seruli.forgetSession(id),remembered.id);
 await page.evaluate(row=>window.seruli.resetLegacy(row.legacyId,row.fingerprint),cached);
 const afterReset=await quickConnect();
 await page.waitForFunction(id=>window.events.some(e=>e.id===id&&e.type==='closed'&&e.retryable===false),afterReset.id);
 assert.equal((await app.evaluate(()=>global.sshPrompts)).length,1,'Reset must restore approval prompts');
 await page.evaluate(id=>window.seruli.forgetSession(id),afterReset.id);
 console.log('PASS: optional per-device legacy approvals retain only negotiated algorithms and can be reset.');
 console.log('PASS: legacy SSH negotiates KEX, cipher and MAC after approval in one session, verifies host key and reuses approval only for reconnect; cancellation does not authenticate.');
 assert.deepEqual(errors,[]);await app.close();app=null;app=await launch();page=await app.firstWindow();await page.waitForSelector('h1');await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1});});assert.equal((await page.evaluate(()=>window.seruli.load())).serialProfiles[0].baudRate,115200);await page.evaluate(()=>{window.events=[];window.seruli.onEvent(e=>window.events.push(e));});const restored=await page.evaluate(({port,id})=>window.seruli.connect({type:'ssh',address:'127.0.0.1',port,credentialId:id}),{port,id:credential.id});await page.waitForFunction(id=>window.events.some(e=>e.id===id&&e.type==='ready'),restored.id);await page.evaluate(id=>window.seruli.forgetSession(id),restored.id);
 console.log('PASS: native OS-encrypted credentials reused by two SSH hosts and after app restart; no plaintext in vault/Sites; search/split and targeted input; dropped-session auto reconnect, manual reconnect, auth failure is not retryable; saved serial profiles reload.');
}finally{if(app)await app.close();if(server)await new Promise(resolve=>server.close(resolve));if(legacyServer)await new Promise(resolve=>legacyServer.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
