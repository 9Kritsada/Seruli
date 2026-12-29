// Real Electron, fresh profile: Setup chooses language, theme and data folder, and all three survive a restart.
const {_electron:electron}=require('@playwright/test'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
(async()=>{const base=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-setup-')),profile=path.join(base,'profile'),chosen=path.join(base,'chosen'),shots=process.env.SERULI_SHOTS;let app;
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const launch=async()=>{app=await electron.launch({executablePath:process.env.SERULI_EXECUTABLE||undefined,args:[...(process.env.SERULI_EXECUTABLE?[]:[path.resolve(__dirname,'..')]),`--user-data-dir=${profile}`],env});const page=await app.firstWindow();await page.waitForSelector('h1');return page;};
const next=page=>page.locator('.setup-card [type=submit]').click();
const shot=async(page,name)=>{if(shots){await page.waitForTimeout(300);await page.screenshot({path:path.join(shots,name+'.png')});}};
try{await fs.mkdir(chosen,{recursive:true});let page=await launch();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,700));
 await next(page);await page.getByRole('radio',{name:'ไทย'}).check();await next(page);await shot(page,'welcome-features');await next(page);await page.getByRole('radio',{name:/Paper Light/}).check();await next(page);
 await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});},chosen);
 await page.getByRole('radio',{name:/โฟลเดอร์ที่เลือกเอง/}).check();await page.getByRole('button',{name:'เลือกโฟลเดอร์…'}).click();await page.getByText('จะสร้างโฟลเดอร์ข้อมูล Seruli ใหม่ที่นี่').waitFor();await shot(page,'setup');
 await next(page);await page.getByRole('button',{name:'ย้อนกลับ'}).click();await next(page);await page.getByRole('button',{name:'เริ่มใช้งาน'}).click();await page.locator('.setup-screen').waitFor({state:'detached'});
 await page.getByRole('heading',{name:'ไซต์ทั้งหมด'}).waitFor();await shot(page,'th-home');
 // A new user has nothing to catch up on.
 assert.equal(await page.locator('#modal[open]').count(),0);
 await page.evaluate(()=>window.seruli.saveBackup({label:'first',content:'hostname Core\n',context:{}}));
 await page.evaluate(()=>window.seruli.save([{id:'hq',name:'HQ',hosts:[{id:'core',name:'Core',address:'10.0.0.1'}]}]));
 await page.evaluate(()=>window.seruli.changeTopology('hq',{type:'endpoint',name:'Camera',category:'camera',deviceType:'camera'}));
 await app.close();app=null;page=await launch();page.on('pageerror',e=>errors.push(e.message));
 assert.equal(await page.locator('.setup-screen').count(),0);
 const loaded=await page.evaluate(()=>window.seruli.load()),folder=path.join(await fs.realpath(chosen),'Seruli Workspace');
 assert.equal(loaded.language,'th');assert.equal(loaded.settings.theme,'paper');assert.equal(loaded.dataFolder.path,folder);assert.equal(loaded.sites[0].name,'HQ');
 assert.equal((await page.evaluate(()=>window.seruli.listArchive())).length,1);
 await fs.stat(path.join(folder,'artifacts','index.json'));await fs.stat(path.join(folder,'topology.json'));await assert.rejects(fs.stat(path.join(profile,'topology.json')).then(async()=>{const local=JSON.parse(await fs.readFile(path.join(profile,'topology.json'),'utf8'));assert.ok(!JSON.stringify(local).includes('Camera'));throw Object.assign(Error('source copy only'),{code:'ENOENT'});}),{code:'ENOENT'});await assert.rejects(fs.stat(path.join(folder,'credentials.json')),{code:'ENOENT'});
 assert.equal(JSON.parse(await fs.readFile(path.join(folder,'workspace.json'),'utf8')).sites.length,1);
 await page.locator('.site-card-main').click();await shot(page,'th-site');
 for(const view of ['topology','cable','archive','snippets']){await page.locator(`.sidebar [data-nav="${view}"]`).click();await shot(page,'th-'+view);}
 await page.locator('.sidebar [data-nav="settings"]').click();
 for(const tab of ['appearance','connections','data','about']){await page.locator(`[data-settings="${tab}"]`).click();await shot(page,'th-'+tab);}
 // The tour can be watched again and changes nothing.
 await page.locator('[data-action="tour"]').click();await next(page);await next(page);await page.locator('.setup-screen').waitFor({state:'detached'});
 // Only the fixed address can be opened.
 await app.evaluate(({shell})=>{global.opened=[];shell.openExternal=async url=>{global.opened.push(url);};});
 await page.locator('[data-action="website"]').click();await page.evaluate(()=>window.seruli.load());assert.deepEqual(await app.evaluate(()=>global.opened),['https://9krits.com']);
 await page.locator('[data-settings="general"]').click();await page.locator('input[name="language"][value="en"]').check();
 await page.getByRole('button',{name:'Connections',exact:true}).waitFor();
 // topology lives with the rest of the work data
 await page.evaluate(()=>window.seruli.load());
 await app.close();app=null;
 // After an update the notes open once: for a profile with an older version, and one from before the field existed.
 const prefs=path.join(profile,'preferences.json');
 for(const older of ['0.12.2',undefined]){
  const saved=JSON.parse(await fs.readFile(prefs,'utf8'));saved.lastSeenVersion=older;await fs.writeFile(prefs,JSON.stringify(saved));
  page=await launch();await page.getByRole('heading',{name:'Release notes'}).waitFor();await page.getByRole('button',{name:'Got it'}).click();await app.close();app=null;
  page=await launch();await page.locator('.version-button').waitFor();await page.waitForTimeout(600);assert.equal(await page.locator('#modal[open]').count(),0);await app.close();app=null;
 }
 // A missing data folder is never replaced by an empty workspace.
 const moved=folder+' moved';
 const stub=path.join(base,'stub.cjs'),answers=async(choice,pick)=>fs.writeFile(stub,`const {dialog}=require('electron');let n=0;dialog.showMessageBoxSync=()=>n++===0?${choice}:3;dialog.showOpenDialogSync=()=>[${JSON.stringify(pick||'')}];`);
 const start=()=>electron.launch({executablePath:process.env.SERULI_EXECUTABLE||undefined,args:['-r',stub,...(process.env.SERULI_EXECUTABLE?[]:[path.resolve(__dirname,'..')]),`--user-data-dir=${profile}`],env});
 if(!process.env.SERULI_EXECUTABLE){ // packaged builds ignore -r, so the dialogs cannot be stubbed there
  await fs.rename(folder,moved);
  await answers(3);await assert.rejects(start().then(async a=>{app=a;await a.firstWindow({timeout:8000});}));await app?.close().catch(()=>{});app=null;
  await assert.rejects(fs.stat(folder),{code:'ENOENT'});
  await answers(1,moved);app=await start();page=await app.firstWindow();await page.waitForSelector('h1');
  let state=await page.evaluate(()=>window.seruli.load());assert.equal(state.dataFolder.path,moved);assert.equal(state.sites[0].name,'HQ');await app.close();app=null;
  await fs.rename(moved,folder);await answers(2);app=await start();page=await app.firstWindow();await page.waitForSelector('h1');
  state=await page.evaluate(()=>window.seruli.load());assert.equal(state.dataFolder.custom,false);await app.close();app=null;
 }
 // Setup can adopt a folder that already holds Seruli data, without rewriting its sites.
 const second=path.join(base,'second');app=await electron.launch({executablePath:process.env.SERULI_EXECUTABLE||undefined,args:[...(process.env.SERULI_EXECUTABLE?[]:[path.resolve(__dirname,'..')]),`--user-data-dir=${second}`],env});page=await app.firstWindow();await page.waitForSelector('.setup-screen');page.on('pageerror',e=>errors.push(e.message));
 await next(page);await page.getByRole('radio',{name:'ไทย'}).check();await next(page);await next(page);await next(page);await page.getByRole('radio',{name:/โฟลเดอร์ที่เลือกเอง/}).check();
 const cluttered=path.join(base,'cluttered');await fs.mkdir(path.join(cluttered,'Seruli Workspace'),{recursive:true});await fs.writeFile(path.join(cluttered,'Seruli Workspace','notes.txt'),'x');
 await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});},cluttered);
 await page.getByRole('button',{name:'เลือกโฟลเดอร์…'}).click();await page.locator('.setup-card .form-error',{hasText:'โฟลเดอร์นี้มีไฟล์อื่นอยู่'}).waitFor();
 assert.doesNotMatch(await page.locator('.setup-card .form-error').innerText(),/Error invoking|This folder/);
 await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});},folder);
 await page.getByRole('button',{name:'เลือกโฟลเดอร์…'}).click();await page.getByText('1 ไซต์ 1 อุปกรณ์').waitFor();await shot(page,'setup-open');
 await next(page);await page.getByRole('button',{name:'เริ่มใช้งาน'}).click();await page.locator('.setup-screen').waitFor({state:'detached'});
 const adopted=await page.evaluate(()=>window.seruli.load());assert.equal(adopted.sites[0].name,'HQ');assert.equal(adopted.dataFolder.path,folder);assert.equal((await page.evaluate(()=>window.seruli.listArchive())).length,1);
 assert.deepEqual(errors,[]);console.log('PASS: first-run language, theme and data folder persist across restart; credentials stay local; language can be changed later.');
}finally{await app?.close();await fs.rm(base,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1);});
