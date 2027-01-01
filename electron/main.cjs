const { app, BrowserWindow, ipcMain, dialog, Menu, shell, safeStorage, clipboard, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { SerialPort } = require('serialport');
const { Client } = require('ssh2');
const { sshCompatibilityFailure, selectedLegacyAlgorithms } = require('./ssh-compatibility.cjs');
const { hostTarget, preferredHostKeys, inspectHostKey, checkCurrent, saveVerifiedHost, savedLegacy, hostPrompt, listKnownHosts, forgetHostKey } = require('./ssh-hosts.cjs');
const { SshPrompts, asksForPassword, loginTimer } = require('./ssh-prompts.cjs');
const { validateSites, serialOptions, validateSettings, validateSnippets } = require('./model.cjs');
const { Archive } = require('./archive.cjs');
const { CommandRunner, promptAtEnd } = require('./command-runner.cjs');
const { StringDecoder } = require('node:string_decoder');
const {CredentialVault}=require('./vault.cjs');
const {validateSerialProfile,selectSerialPort}=require('./serial-profiles.cjs');
const {LinkCapture}=require('./link-capture.cjs');
const {PcapReader}=require('./link-discovery.cjs');
const {NetworkTest}=require('./network-test.cjs');
const {TopologyStore}=require('./topology-store.cjs');
const {CableTestStore}=require('./cable-test-store.cjs');
const {windowChrome,titleOverlay}=require('./window-chrome.cjs');
const {SitesFile}=require('./sites-file.cjs');
const {restoreLegacyData}=require('./legacy-data.cjs');
const {DataLocation,MANAGED}=require('./data-location.cjs');
const {Preferences}=require('./preferences.cjs');
const {Updater,installMac,installWindows,PAGE:RELEASES_PAGE}=require('./updater.cjs');
let preferences,location,dataRoot,folderPlan=null;
let sitesFile;const filePlans=new Map();
const terminalText=import('../shared/terminal-text.mjs');
const topologyModel=import('../shared/topology.mjs'),topologyDrawing=import('../shared/topology-svg.mjs');
const pendingTopologies=new Map();
let topology,cableTests;
const discovery=new LinkCapture({onUpdate:snapshot=>{if(win&&!win.isDestroyed())win.webContents.send('discovery:event',snapshot);}});
const netTest=new NetworkTest({onUpdate:snapshot=>{if(win&&!win.isDestroyed())win.webContents.send('nettest:event',snapshot);}});
let win, store, archive, vault;
const recipes=new Map(),reconnecting=new Set(),closingSessions=new Map(),attempts=new Map();
let connectingCount=0;
const sessions = new Map();
const selectedKeys = new Set();
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
const dataPath = () => path.join(dataRoot, 'workspace.json');
const newLocation = () => new DataLocation(app.getPath('userData'), 'storage-location.json');
/** Returns false when the user chooses to quit. A missing custom folder is never replaced with an empty one. */
async function resolveDataFolder() {
  const tr = (...args) => preferences.tr(...args);
  for (;;) {
    location = newLocation();
    try { await location.init(); return true; }
    catch (error) {
      const choice = dialog.showMessageBoxSync({ type: 'error', message: tr('Data folder unavailable'), detail: error.message + '\n\n' + tr('Your data has not been changed. Reconnect the drive or wait for cloud sync, then try again.'), buttons: [tr('Try again'), tr('Choose folder…'), tr('Use data on this computer'), tr('Quit')], defaultId: 0, cancelId: 3 });
      if (choice === 3) return false;
      if (choice === 2) { await location.recoverDefault(); continue; }
      if (choice === 1) {
        const picked = dialog.showOpenDialogSync({ properties: ['openDirectory'] });
        if (picked) try { await location.recoverExisting(await location.choose(picked[0])); }
        catch (failure) { dialog.showErrorBox(tr('Data folder unavailable'), tr(failure.message)); }
      }
    }
  }
}
/** Loads everything that lives in the data folder, then swaps it in as one step. */
async function openWorkspace(root) {
  let next;
  try { next = JSON.parse(await fs.readFile(path.join(root, 'workspace.json'), 'utf8')); next.sites = validateSites(next.sites); next.knownHosts ||= {}; next.snippets = validateSnippets(next.snippets || []); next.serialProfiles = (next.serialProfiles || []).map(validateSerialProfile); }
  catch (error) { if (error.code !== 'ENOENT' || root !== app.getPath('userData')) throw error; next = { sites: [], knownHosts: {}, snippets: [], serialProfiles: [] }; }
  const nextArchive = new Archive(path.join(root, 'artifacts')); await nextArchive.init();
  const nextTopology = new TopologyStore(path.join(root, 'topology.json')); await nextTopology.init();
  const nextCableTests = new CableTestStore(path.join(root, 'cable-tests.json')); await nextCableTests.init();
  dataRoot = root; store = next; archive = nextArchive; topology = nextTopology; cableTests = nextCableTests;
}
async function persist(next) {
  const target = dataPath();
  await fs.writeFile(target + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
  await fs.rename(target + '.tmp', target); store = next;
}
let saving = Promise.resolve();
function saveStore(update) { const result = saving.then(() => persist(update(store))); saving = result.catch(() => {}); return result; }
function emit(event) { if (win && !win.isDestroyed()) win.webContents.send('session:event', event); }
const pendingLogs=new Set();
function contextFor(config){
  const site=store.sites.find(s=>s.id===config.siteId),saved=site?.hosts.find(h=>h.id===config.hostId);
  const host=saved&&(!config.address||saved.address===String(config.address).trim())&&(!config.port||saved.port===Number(config.port))?saved:null;
  return {siteId:site?.id||'',hostId:host?.id||'',siteName:site?.name||'Quick connections',deviceName:host?.name||String(config.deviceName||config.address||config.path||'Console').slice(0,200),address:host?.address||String(config.address||config.path||'').slice(0,253),protocol:config.type==='serial'||config.protocol==='serial'?'serial':'ssh',groupName:site?.groups?.find(g=>g.id===host?.groupId)?.name||''};
}
async function beginLog(id,session,config){
  session.context=contextFor(config);session.decoder=new StringDecoder('utf8');session.tail='';session.prompt=null;
  if(config.autoLog!==false)session.log=await archive.startLog(session.context,error=>emit({id,type:'log-error',message:error.message}));
}
function receiveData(id,data,expected){const s=sessions.get(id);if(!s||(expected&&s!==expected))return;s.log?.append(data);const text=s.decoder.write(data);s.tail=(s.tail+text).slice(-4096);s.prompt=promptAtEnd(s.tail);s.task?.feed(text);emit({id,type:'data',data:data.toString('base64')});}
function writeSession(s,data){return new Promise((resolve,reject)=>{const target=s.port?.isOpen?s.port:s.stream;if(!target){reject(new Error('Session is not ready.'));return;}target.write(data,error=>error?reject(error):resolve());});}
const sshPrompts = new SshPrompts(message => { if (win && !win.isDestroyed()) win.webContents.send('ssh:prompt', message); });
function close(id,reason='remote',expected) {
  const s = sessions.get(id); if (!s) return closingSessions.get(id);if(expected&&s!==expected)return;
  sessions.delete(id);sshPrompts.cancel(id);s.task?.fail('Session disconnected before the task completed. No partial backup was saved.');if(s.log){const flush=s.log.finish().catch(error=>emit({id,type:'log-error',message:error.message}));pendingLogs.add(flush);flush.finally(()=>pendingLogs.delete(flush));s.finishing=flush;} if (s.port?.isOpen) s.port.close(); if (s.client) s.client.end();
  if(s.finishing){closingSessions.set(id,s.finishing);s.finishing.finally(()=>{if(closingSessions.get(id)===s.finishing)closingSessions.delete(id);});}emit({id,type:'closed',reason,retryable:reason!=='manual'&&s.retryable!==false});return s.finishing;
}
function handler(channel, fn) { ipcMain.handle(channel, async (event, ...args) => {
  if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Unauthorized request.');
  return fn(...args);
}); }
app.whenReady().then(async () => {
  if (!app.hasSingleInstanceLock()) return;
  try{await restoreLegacyData(app.getPath('userData'));}catch(error){dialog.showErrorBox('Previous workspace could not be restored',error.message+'\nYour original files are preserved. Reconnect the previous folder and restart.');app.quit();return;}
  preferences=new Preferences(app.getPath('userData'));
  try{await preferences.init(app.getLocale());}catch(error){dialog.showErrorBox('Preferences could not be loaded',error.message);app.quit();return;}
  if(!await resolveDataFolder()){app.quit();return;}
  try{await openWorkspace(location.root);}catch(error){dialog.showErrorBox(preferences.tr('Workspace could not be loaded'),preferences.tr('Your saved file has been preserved.')+' '+error.message);app.quit();return;}
  vault=new CredentialVault(path.join(app.getPath('userData'),'credentials.json'),safeStorage);
  try{await vault.init();}catch(error){dialog.showErrorBox('Profiles could not be loaded',error.message);app.quit();return;}
  // Windows uses the in-app controls; avoid the native menu strip (including Alt reveal).
  if(process.platform==='win32'){Menu.setApplicationMenu(null);app.setAppUserModelId('com.seruli.desktop');}
  win = new BrowserWindow({ width: 1440, height: 940, minWidth: 1000, minHeight: 700, backgroundColor: '#10121b', title: 'Seruli', icon:path.join(__dirname,'../assets/'+(process.platform==='win32'?'icon.ico':'icon.png')), ...windowChrome(process.platform,validateSettings(store.settings).theme), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  // A reloaded or crashed page can no longer answer.
  win.webContents.on('did-start-loading', () => sshPrompts.cancel()); win.webContents.on('render-process-gone', () => sshPrompts.cancel()); win.on('closed', () => sshPrompts.cancel());
  if(process.platform==='win32')win.removeMenu();
  else Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, app.isPackaged ? { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] } : { role: 'viewMenu' }, { role: 'windowMenu' }]));
  const topologySite=id=>{const site=store.sites.find(s=>s.id===id);if(!site)throw Error('Select an existing Site.');return site;};
  function pendingTopology(site,records,errors=[]){for(const [id,p] of pendingTopologies)if(Date.now()-p.created>600000)pendingTopologies.delete(id);while(pendingTopologies.size>=16)pendingTopologies.delete(pendingTopologies.keys().next().value);const token=crypto.randomUUID();pendingTopologies.set(token,{siteId:site.id,records,created:Date.now()});return {token,siteId:site.id,captures:records,errors};}
  handler('topology:get',async id=>{await topology.flush();return topology.get(topologySite(id));});
  handler('topology:change',(id,change)=>topology.change(topologySite(id),change));
  handler('topology:parse',async input=>{const site=topologySite(input.siteId),host=site.hosts.find(h=>h.id===input.hostId);if(!host)throw Error('Choose a source device from this Site.');const model=await topologyModel,parsed=model.parseNeighbors(input.content,input.protocol,input.profile);return pendingTopology(site,[{hostId:host.id,address:host.address,protocol:input.protocol,profile:model.clean(input.profile),hostname:model.clean(input.hostname),neighbors:parsed.neighbors,raw:input.content,commands:'Pasted neighbor output',source:'paste',capturedAt:new Date().toISOString()}]);});
  handler('topology:save',async token=>{const pending=pendingTopologies.get(token);if(!pending||Date.now()-pending.created>600000)throw Error('Capture preview expired. Collect or paste again.');const result=await topology.captures(topologySite(pending.siteId),pending.records);pendingTopologies.delete(token);return result;});
  handler('topology:collect',async input=>{
    const site=topologySite(input.siteId),host=site.hosts.find(h=>h.id===input.hostId),s=sessions.get(input.sessionId),model=await topologyModel;
    if(!s||!host)throw Error('Choose a connected session and a device from this Site.');if(s.task||s.topologyJob)throw Error('Another command task is running.');if(!s.prompt||/\([^)]*\)/.test(s.prompt))throw Error('Wait for an EXEC prompt outside configuration mode.');
    if(s.context.hostId&&(s.context.hostId!==host.id||s.context.siteId!==site.id||s.context.address!==host.address))throw Error('This saved SSH session belongs to a different Site or device.');
    const profile=model.topologyProfiles.find(p=>p.id===input.profile);if(!profile||!Array.isArray(input.protocols)||!input.protocols.length||input.protocols.length>2||input.protocols.some(p=>!Object.hasOwn(profile.protocols,p)))throw Error('Choose a supported collection profile and protocol.');
    const job={cancelled:false};s.topologyJob=job;const records=[],errors=[],hostname=model.clean(s.prompt.replace(/[#$>]$/,'').trim());emit({id:input.sessionId,type:'task-start',mode:'topology'});
    try{await topology.visit(site,host.id,host.address);for(const protocol of [...new Set(input.protocols)]){if(job.cancelled||sessions.get(input.sessionId)!==s)throw Error('Topology collection cancelled or disconnected. Previous topology was kept.');
      const commands=profile.paging+'\n'+profile.protocols[protocol];let task;
      try{task=new CommandRunner({commands,prompt:s.prompt,mode:'capture',maxBytes:512*1024,write:data=>{s.prompt=null;return writeSession(s,data);},onStep:progress=>emit({id:input.sessionId,type:'task-progress',mode:'topology',...progress})});s.task=task;const result=await task.start();const parsed=model.parseNeighbors(result.content,protocol,profile.id);records.push({hostId:host.id,address:host.address,protocol,profile:profile.id,hostname,neighbors:parsed.neighbors,raw:result.content,commands,source:s.port?'serial':'ssh',capturedAt:new Date().toISOString()});}
      catch(e){if(job.cancelled||sessions.get(input.sessionId)!==s)throw e;errors.push(protocol+': '+e.message);}finally{if(s.task===task)s.task=null;}}
      if(!records.length)throw Error(errors.join('\n')||'No neighbor data collected.');return pendingTopology(site,records,errors);
    }finally{s.topologyJob=null;if(sessions.get(input.sessionId)===s)emit({id:input.sessionId,type:'task-end'});}
  });
  handler('topology:export',async input=>{
    const site=topologySite(input.siteId),drawing=await topologyDrawing,model=await topologyModel;await topology.flush();let bytes;
    if(input.format==='svg'){const doc=topology.get(site),graph=model.graphForSite(site,doc,input.includeAll===true),layout=drawing.layoutGraph(graph,doc.rootId,drawing.savedPositions(doc));bytes=Buffer.from(drawing.topologySvg(graph,layout,{labels:drawing.diagramLabels(key=>preferences.tr(key),preferences.value.language==='th'?'th-TH':'en-US'),portLabels:input.portLabels!==false}));}
    else if(input.format==='png'){if(typeof input.data!=='string'||input.data.length>48*1024*1024||!/^[a-z0-9+/=]+$/i.test(input.data))throw Error('Invalid PNG image.');bytes=Buffer.from(input.data,'base64');if(bytes.length<24||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid PNG image.');const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);if(!w||!h||w>16384||h>16384||w*h>40000000)throw Error('Diagram image is too large. Export SVG instead.');}
    else throw Error('Choose PNG or SVG.');
    const file=await dialog.showSaveDialog(win,{defaultPath:site.name.replace(/[^a-z0-9 _-]/gi,'_')+'-topology.'+input.format,filters:[{name:input.format.toUpperCase(),extensions:[input.format]}]});if(file.canceled)return false;await fs.writeFile(file.filePath,bytes,{mode:0o600});return true;
  });
  sitesFile=new SitesFile(app.getPath('userData'),async snapshot=>{
    await saveStore(current=>({...current,sites:snapshot.sites}));
    if(win&&!win.isDestroyed())win.webContents.send('sites:changed',snapshot);
  });
  try{await sitesFile.init(store.sites);}catch(error){dialog.showErrorBox('Site file could not be configured',error.message);app.quit();return;}
  sitesFile.start();win.on('focus',()=>sitesFile.refresh().catch(()=>{}));
  handler('inventory:info',()=>sitesFile.info());
  handler('inventory:refresh',()=>sitesFile.refresh());
  handler('inventory:choose',async mode=>{
    let picked,file;if(mode==='create'){picked=await dialog.showSaveDialog(win,{title:preferences.tr('Create Site file'),defaultPath:'seruli-sites.json',filters:[{name:'Seruli Site data',extensions:['json']}]});file=picked.filePath;}
    else if(mode==='open'){picked=await dialog.showOpenDialog(win,{title:preferences.tr('Open Site file'),filters:[{name:'Seruli Site data',extensions:['json']}],properties:['openFile']});file=picked.filePaths[0];}
    else throw Error('Choose Open or Create.');if(picked.canceled)return null;
    const reserved=['workspace.json','credentials.json','topology.json','cable-tests.json','sites-file.json','data-location.json','storage-location.json','preferences.json'].map(name=>path.join(app.getPath('userData'),name)).concat(MANAGED.map(name=>path.join(dataRoot,name)));
    if(reserved.some(target=>path.resolve(target).toLowerCase()===path.resolve(file).toLowerCase()))throw Error('Choose a separate Site export file, outside the app internal files.');
    const plan=await sitesFile.preview(file,mode),token=crypto.randomUUID();filePlans.clear();filePlans.set(token,{plan,created:Date.now()});return {token,path:plan.path,mode:plan.mode,sites:plan.sites?.length,devices:plan.sites?.reduce((n,site)=>n+site.hosts.length,0)};
  });
  handler('inventory:use',async token=>{const entry=filePlans.get(token);if(!entry||Date.now()-entry.created>600000)throw Error('File preview expired. Choose it again.');const result=await sitesFile.link(entry.plan,store.sites);filePlans.clear();return result;});
  handler('inventory:local',()=>sitesFile.detach());
  handler('inventory:folder',()=>{if(sitesFile.path)shell.showItemInFolder(sitesFile.path);});
  handler('inventory:save',(sites,revision)=>sitesFile.save(sites,revision));
  handler('store:load', () => ({ sites: store.sites, settings: validateSettings(store.settings), snippets:store.snippets||[],credentials:vault.list(),vaultAvailable:vault.available(),serialProfiles:store.serialProfiles||[],inventory:sitesFile.info(), setupRequired:!preferences.value.setupComplete, language:preferences.value.language, dataFolder:location.info() }));
  handler('settings:save', async settings => { const clean = validateSettings(settings); await saveStore(current => ({ ...current, settings: clean })); if(process.platform==='win32')win.setTitleBarOverlay(titleOverlay(clean.theme)); return clean; });
  handler('store:save', async (sites,revision) => (await sitesFile.save(sites,revision)).sites);
  // Release notes open once after an update; the version is recorded here, not taken from the page.
  handler('release:pending',()=>preferences.value.lastSeenVersion!==app.getVersion());
  // Use an in-memory session so update checks follow the system proxy without initializing the disk cookie store / macOS Keychain on startup.
  const updaterSession=session.fromPartition('seruli-updater');
  const updater=new Updater({current:app.getVersion(),dir:path.join(app.getPath('userData'),'updates'),fetch:(url,options)=>updaterSession.fetch(url,{...options,credentials:'omit'})});
  handler('update:check',()=>updater.check());
  handler('update:page',()=>shell.openExternal(RELEASES_PAGE));
  handler('update:cancel',()=>updater.cancel());
  handler('update:install',async()=>{
    if(!app.isPackaged)throw Error('Updates are installed only in the packaged app.');
    if(updater.busy)return;updater.busy=true;
    try{
      const file=await updater.download(percent=>{if(win&&!win.isDestroyed())win.webContents.send('update:progress',percent);});
      if(process.platform==='darwin')await installMac(file,path.resolve(process.execPath,'../../..'));else installWindows(file);
      app.quit();
    }finally{updater.busy=false;}
  });
  handler('about:website',()=>shell.openExternal('https://9krits.com'));
  handler('release:seen',async()=>{await preferences.save({lastSeenVersion:app.getVersion()});return true;});
  handler('preferences:language',async language=>(await preferences.save({language})).language);
  handler('setup:choose-folder',async()=>{
    if(preferences.value.setupComplete)throw Error('Setup is already complete.');
    const picked=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(picked.canceled)return null;
    folderPlan=await location.choose(picked.filePaths[0]);
    const info=folderPlan.mode==='same'?await location.inspect(location.root).catch(()=>({})):folderPlan;
    return {path:folderPlan.target,mode:folderPlan.mode,sites:info.sites||0,devices:info.devices||0};
  });
  handler('setup:complete',async input=>{
    if(preferences.value.setupComplete)throw Error('Setup is already complete.');
    const local=app.getPath('userData');let target=location.root;
    if(input.useDefault===true){if(location.info().custom){await location.recoverDefault();target=local;}}
    else if(folderPlan&&folderPlan.mode!=='same'){
      await saveStore(current=>current);await archive.persist();await topology.flush();await cableTests.flush(); // copy mode verifies a saved source
      await location.apply(folderPlan);target=folderPlan.target;
      await unlinkForOtherWorkspace(folderPlan);
    }else if(!location.info().custom&&!folderPlan)throw Error('Choose a folder first.');
    await openWorkspace(target);location.root=target;location.pendingRoot=null;folderPlan=null;
    const settings=validateSettings({...store.settings,theme:input.theme});
    await saveStore(current=>({...current,settings}));await sitesFile.init(store.sites);
    if(process.platform==='win32')win.setTitleBarOverlay(titleOverlay(settings.theme));
    await preferences.save({language:input.language,setupComplete:true,lastSeenVersion:app.getVersion()});return true;
  });
  handler('data-folder:open',async()=>{const error=await shell.openPath(dataRoot);if(error)throw new Error(error);return true;});
  handler('data-folder:choose',async()=>{
    const picked=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(picked.canceled)return null;
    folderPlan=await location.choose(picked.filePaths[0]);
    const info=folderPlan.mode==='same'?await location.inspect(location.root).catch(()=>({})):folderPlan;
    return {path:folderPlan.target,mode:folderPlan.mode,sites:info.sites||0,devices:info.devices||0};
  });
  // A linked Site file belongs to the workspace being left: keeping the link would overwrite that file
  // with the other workspace's sites on the next save. A copy is the same workspace, so it stays linked.
  async function unlinkForOtherWorkspace(plan){if(plan.mode!=='copy'&&sitesFile.path)await sitesFile.detach();}
  handler('data-folder:default-preview',async()=>{const plan=await location.defaultPlan();return {mode:plan.mode,path:plan.target,sites:plan.sites||0,devices:plan.devices||0};});
  handler('data-folder:apply',async(input={})=>{
    if(sessions.size||connectingCount)throw Error('Disconnect active sessions before changing the data folder.');
    let plan=folderPlan;
    if(input.useDefault===true){plan=await location.defaultPlan();}
    if(!plan)throw Error('Choose a folder first.');
    if(plan.mode==='same'){folderPlan=null;return location.info();}
    if(plan.mode==='copy'){await Promise.allSettled([...pendingLogs]);await saveStore(current=>current);await archive.persist();await topology.flush();await cableTests.flush();}
    await location.apply(plan);
    await unlinkForOtherWorkspace(plan);
    const target=plan.target;
    await openWorkspace(target);location.root=target;location.pendingRoot=null;folderPlan=null;
    await sitesFile.init(store.sites);
    if(process.platform==='win32')win.setTitleBarOverlay(titleOverlay(validateSettings(store.settings).theme));
    return location.info();
  });
  handler('nettest:adapters',async()=>{
    // Network tests work without a capture driver; only the switch lookup needs one.
    const [tested,capture]=await Promise.all([netTest.list(),discovery.list()]);
    const match=a=>capture.adapters.find(c=>process.platform==='win32'?c.name===a.name:c.id===a.id)?.id||'';
    return {platform:process.platform,capture:{available:capture.available,message:capture.message||''},adapters:tested.adapters.map(a=>({...a,captureId:match(a)}))};
  });
  handler('cabletests:list',()=>cableTests.list());
  handler('cabletests:save',input=>cableTests.save(input));
  handler('cabletests:delete',id=>cableTests.remove(id));
  handler('cabletests:create-project',name=>cableTests.createProject(name));
  handler('cabletests:delete-project',name=>cableTests.removeProject(name));
  handler('nettest:start',input=>netTest.start(input));
  handler('nettest:stop',()=>netTest.stop());
  handler('nettest:status',()=>netTest.status());
  handler('discovery:status',()=>discovery.status());
  handler('discovery:adapters',()=>discovery.list());
  handler('discovery:start',input=>discovery.start(input));
  handler('discovery:stop',()=>discovery.stop());
  handler('discovery:setup',target=>shell.openExternal(target==='npcap'?'https://npcap.com/#download':'https://www.wireshark.org/download.html'));
  handler('discovery:import',async()=>{const result=await dialog.showOpenDialog(win,{title:preferences.tr('Open LLDP/CDP PCAP'),filters:[{name:'PCAP',extensions:['pcap','cap']}],properties:['openFile']});if(result.canceled)return null;const file=result.filePaths[0],stat=await fs.stat(file);if(stat.size>2*1024*1024)throw new Error('Maximum capture file size is 2 MiB.');const reader=new PcapReader();reader.push(await fs.readFile(file));return {neighbors:reader.finish(),source:'import',adapter:'Imported capture',packets:reader.packets,invalid:reader.invalid};});
  handler('serial:ports', () => SerialPort.list());
  handler('key:choose', async () => { const result = await dialog.showOpenDialog(win, { title: preferences.tr('Choose a key file'), properties: ['openFile'] }); if (result.canceled) return null; selectedKeys.add(result.filePaths[0]); return result.filePaths[0]; });
  handler('sites:export', async () => { await sitesFile.refresh();const result = await dialog.showSaveDialog(win, { defaultPath: 'seruli-sites.json', filters: [{ name: 'JSON', extensions: ['json'] }] }); if (result.canceled) return false;
    if(sitesFile.path&&path.resolve(result.filePath).toLowerCase()===path.resolve(sitesFile.path).toLowerCase())throw Error('This is your linked Site file. Changes are saved there automatically. Choose another file for an export copy.');
    await fs.writeFile(result.filePath, require('./sites-file.cjs').encode(store.sites), { mode: 0o600 }); return true; });
  handler('sites:import', async () => { await sitesFile.refresh();const revision=sitesFile.revision;const result = await dialog.showOpenDialog(win, { filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] }); if (result.canceled) return null; const raw = JSON.parse(await fs.readFile(result.filePaths[0], 'utf8')); const sites = validateSites(raw.sites); const confirm = await dialog.showMessageBox(win, { type: 'question', message: preferences.tr('Replace your workspace with {n} imported sites?',{n:sites.length}), detail: preferences.tr(sitesFile.path?'This also updates your linked Site file. Export a backup first if needed.':'Export your current sites first if you need a backup.'), buttons: [preferences.tr('Cancel'), preferences.tr('Replace')], defaultId: 0, cancelId: 0 }); if (confirm.response !== 1) return null; return (await sitesFile.save(sites,revision)).sites; });
  handler('clipboard:write',text=>{if(typeof text!=='string'||text.length>20000000)throw Error('Clipboard text is too large.');clipboard.writeText(text);return true;});
  handler('log:save', async content => { if (typeof content !== 'string' || content.length > 20000000) throw new Error('Log is too large.'); const result = await dialog.showSaveDialog(win, { defaultPath: `seruli-session-${Date.now()}.txt` }); if (result.canceled) return false; await fs.writeFile(result.filePath, (await terminalText).readableTerminalText(content), { mode: 0o600 }); return true; });
  handler('snippets:save',async input=>{const snippets=validateSnippets(input);await saveStore(current=>({...current,snippets}));return snippets;});
  handler('archive:list',()=>archive.list());
  handler('archive:read',id=>archive.read(id));
  handler('archive:folder',async id=>{if(id){shell.showItemInFolder(archive.absolute(archive.find(id).file));return;}const error=await shell.openPath(archive.root);if(error)throw new Error(error);});
  handler('archive:export',async(id,format='text')=>{
    if(!['text','raw'].includes(format))throw Error('Choose text or raw export.');
    const ids=Array.isArray(id)?id:[id];if(!ids.length||ids.length>1000||ids.some(v=>typeof v!=='string'))throw Error('Invalid archive selection.');
    const entries=[...new Set(ids)].map(id=>archive.find(id));if(entries.length>1&&entries.some(e=>e.kind!=='log'))throw Error('Only session logs can be combined.');
    for(const s of sessions.values())if(entries.some(e=>e.id===s.log?.id))await s.log.queue;
    const entry=entries[0],raw=format==='raw',name=String(entry.label||entry.context.deviceName||'session').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_');
    const result=await dialog.showSaveDialog(win,{defaultPath:`${name}-${entry.id.slice(0,8)}.${raw&&entry.kind==='log'?'log':'txt'}`,filters:[{name:raw?'Original archive':'Readable UTF-8 text',extensions:[raw&&entry.kind==='log'?'log':'txt']}]});
    if(result.canceled)return false;for(let i=0;i<entries.length;i++)await archive.exportText(entries[i].id,result.filePath,{raw,append:i>0});return true;
  });
  handler('archive:delete',id=>archive.remove(id));
  handler('backup:save',input=>archive.saveBackup({...input,context:contextFor(input.context||{})}));
  handler('session:task',async(id,input)=>{
    const s=sessions.get(id);if(!s)throw new Error('Session is disconnected.');if(s.task||s.topologyJob)throw new Error('Another command task is already running.');
    const mode=input.mode==='capture'?'capture':'snippet';
    const task=new CommandRunner({commands:input.commands,prompt:s.prompt,mode,write:data=>{s.prompt=null;return writeSession(s,data);},onStep:progress=>emit({id,type:'task-progress',mode,...progress})});
    s.task=task;emit({id,type:'task-start',mode});
    try{const result=await task.start();if(mode==='capture'&&!result.content.trim())throw new Error('The device returned no configuration content. Nothing was saved.');return {...result,context:s.context,profile:String(input.profile||'Custom').slice(0,100),capturedAt:new Date().toISOString()};}
    finally{if(s.task===task)s.task=null;if(sessions.get(id)===s)emit({id,type:'task-end'});}
  });
  handler('session:cancel-task',id=>{const s=sessions.get(id);if(s?.topologyJob)s.topologyJob.cancelled=true;s?.task?.cancel();});
  handler('credentials:save',async input=>{if(input?.auth==='key'){const old=vault.list().find(p=>p.id===input.id);if(!selectedKeys.has(input.keyPath)&&old?.keyPath!==input.keyPath)throw new Error('Choose the private key using Browse first.');}return vault.save(input);});
  handler('credentials:delete',async id=>{const result=await vault.remove(id);for(const [key,recipe] of recipes)if(recipe.credentialId===id)recipes.delete(key);return result;});
  handler('serial-profile:save',async input=>{const clean=validateSerialProfile(input);if(!clean.id)clean.id=crypto.randomUUID();await saveStore(current=>{const profiles=current.serialProfiles||[],exists=profiles.some(p=>p.id===clean.id);if(!exists&&profiles.length>=200)throw new Error('Maximum 200 serial profiles.');return {...current,serialProfiles:exists?profiles.map(p=>p.id===clean.id?clean:p):[...profiles,clean]};});return store.serialProfiles;});
  handler('serial-profile:delete',async id=>{await saveStore(current=>({...current,serialProfiles:(current.serialProfiles||[]).filter(p=>p.id!==id)}));return store.serialProfiles;});
  handler('serial:break',async id=>{const s=sessions.get(id);if(!s?.port?.isOpen)throw new Error('Connect to a serial console first.');if(s.task||s.topologyJob)throw new Error('Wait for the command task to finish.');const set=value=>new Promise((resolve,reject)=>s.port.set({brk:value},error=>error?reject(error):resolve()));try{await set(true);await new Promise(resolve=>setTimeout(resolve,250));}finally{if(s.port.isOpen)await set(false);}});
  handler('ssh:known-hosts', () => listKnownHosts(store));
  handler('ssh:prompt-answer', input => sshPrompts.answer(input));
  handler('ssh:forget-host', async row => { await saveStore(current => forgetHostKey(current, row)); return true; });
  handler('ssh:reset-legacy', async (id, fingerprint) => {
    await saveStore(current => {
      if (typeof id !== 'string' || !Object.hasOwn(current.sshLegacy || {}, id)
          || current.sshLegacy[id].fingerprint !== fingerprint) throw new Error('Reopen Known hosts to refresh this entry.');
      const sshLegacy = { ...current.sshLegacy };
      delete sshLegacy[id];
      return { ...current, sshLegacy };
    });
  });
  async function connectNative(input,reuseId){
    if(sessions.size+connectingCount>=16)throw new Error('Maximum 16 sessions.');
    connectingCount++;let attemptId,token;
    try{
    const config={...input},id=reuseId||crypto.randomUUID();attemptId=id;token={cancelled:false};attempts.set(id,token);
    let fromVault=false;
    if(config.type==='ssh'&&config.credentialId){const resolved=await vault.resolve(config.credentialId);config.username=resolved.username;config.password=resolved.password;config.keyPath=resolved.keyPath;fromVault=true;}
    if(token.cancelled)throw new Error('Connection cancelled.');const recipe={...config,sshCompatibility:reuseId?new Set(recipes.get(id)?.sshCompatibility):new Set()};if(fromVault){delete recipe.password;delete recipe.keyPath;}recipes.set(id,recipe);
    while(recipes.size>64){const oldest=[...recipes.keys()].find(key=>!sessions.has(key)&&key!==id);if(!oldest)break;recipes.delete(oldest);}
    if (config.type === 'serial') {
      const available=await SerialPort.list(),portInfo=selectSerialPort(config,available);config.path=portInfo.path;config.serialNumber=portInfo.serialNumber||config.serialNumber||'';config.vendorId=portInfo.vendorId||'';config.productId=portInfo.productId||'';recipes.set(id,{...config});
      if(token.cancelled)throw new Error('Connection cancelled.');const options=serialOptions(config);
      const port = new SerialPort(options),session={port};await beginLog(id,session,config);if(token.cancelled){await session.log?.finish();throw new Error('Connection cancelled.');}sessions.set(id,session);
      port.on('data', data => receiveData(id,data,session));
      port.on('error',error=>{if(sessions.get(id)!==session)return;emit({id,type:'error',message:error.message});close(id,'remote',session);});
      port.on('close',()=>close(id,'remote',session));
      try { await new Promise((resolve, reject) => port.open(error => error ? reject(error) : resolve())); } catch (error) { close(id); throw error; }
      // The renderer attaches before native I/O events are sent on the next turn.
      return { id,context:session.context,logId:session.log?.id||null };
    }
    if (config.type !== 'ssh') throw new Error('Unsupported connection.');
    const host = validateSites([{ name: 'connection', hosts: [config] }])[0].hosts[0];
    if (!host.username) throw new Error('SSH username is required.');
    const key = `${host.address}:${host.port}`;
    const options = {
      host: host.address, port: host.port, username: host.username,
      readyTimeout: 0, // loginTimer enforces the limit so it can pause for questions keepaliveInterval: 15000, keepaliveCountMax: 3,
    };
    if (config.keyPath) {
      if (!fromVault && !selectedKeys.has(config.keyPath)) throw new Error('Choose the private key using Browse first.');
      options.privateKey = await fs.readFile(config.keyPath);
      if (config.password) options.passphrase = config.password;
    } else {
      options.password = String(config.password || '');
    }

    const session = {};
    await beginLog(id, session, config);
    if (token.cancelled) {
      await session.log?.finish();
      throw new Error('Connection cancelled.');
    }
    sessions.set(id, session);
    // This approval set stays in the native process and is tied to this session's reconnect recipe.
    const approved = recipe.sshCompatibility;
    const algorithms = {};
    const target = hostTarget(key, session.context);
    const remembered = savedLegacy(store, target);
    const reused = new Set(), remember = new Set();
    // This decision is valid for this attempt only, never for a later Reconnect.
    let acceptedKey;
    const fail = (message, retryable = false) => {
      session.retryable = retryable;
      emit({ id, type: 'error', message });
      close(id, 'remote', session);
    };
    const startClient = () => {
      const client = new Client();
      session.client = client;
      let timer;
      const isCurrent = () => sessions.get(id) === session && session.client === client;
      let authenticated = false;
      let reviewing = false;
      let kbdAutoUsed = false;
      let handshake;
      client.once('handshake', details => { handshake = details; });
      client.on('keyboard-interactive', (name, instructions, _lang, prompts, finish) => {
        if (!isCurrent() || !Array.isArray(prompts) || !prompts.length) { finish([]); return; }
        if (!kbdAutoUsed && options.password && asksForPassword(prompts)) {
          kbdAutoUsed = true;
          finish([options.password]);
          return;
        }
        timer?.pause();
        sshPrompts.ask(id, {
          action: 'kbdint',
          endpoint: key,
          name: String(name || '').slice(0, 200),
          instructions: String(instructions || '').slice(0, 1000),
          prompts: prompts.slice(0, 8).map(p => ({ prompt: String(p.prompt || '').slice(0, 200), echo: Boolean(p.echo) })),
          site: session.context.siteName || '',
          device: session.context.deviceName || '',
        }).then(result => {
          timer?.resume();
          if (!isCurrent()) { finish([]); return; }
          if (!result.accepted) { finish([]); fail('SSH authentication cancelled.'); return; }
          finish(prompts.map((_, i) => String(result.responses?.[i] ?? '')));
        }).catch(() => {
          finish([]);
          if (isCurrent()) fail('SSH authentication cancelled.');
        });
      });

      client.on('error', async error => {
        timer?.stop();
        if (!isCurrent()) return;
        // The server or ssh2 may time out while the user compares fingerprints.
        // Hold the tab open and check the exact reviewed key on a fresh transport.
        if (reviewing && ['client-timeout', 'client-socket'].includes(error.level)) {
          session.client = undefined;
          return;
        }
        const fallback = !authenticated && sshCompatibilityFailure(error);
        if (!fallback?.algorithms.length || (Object.hasOwn(algorithms, fallback.category) && !reused.has(fallback.category))) {
          const retryable = !['handshake', 'client-authentication'].includes(error.level)
            && !/verification|authentication|handshake failed/i.test(error.message);
          fail(error.message, retryable);
          return;
        }

        // A failed transport closes while the prompt is open. Keep the terminal and log alive.
        session.client = undefined;
        try {
          const category = fallback.category;
          const cached = remembered && remembered === savedLegacy(store, target)
            ? fallback.algorithms.filter(name => remembered.algorithms[category]?.includes(name)) : [];
          // Only try a previously approved algorithm after the modern offer fails.
          // If that exact algorithm no longer works, ask before trying others.
          if (cached.length && !reused.has(category)) {
            reused.add(category);
            algorithms[category] = { append: cached };
          } else {
            reused.delete(category);
            algorithms[category] = { append: fallback.algorithms };
          }
          if (!reused.has(category) && !approved.has(category)) {
            const result = await sshPrompts.ask(id, { action: 'legacy', endpoint: key, label: fallback.label, algorithms: fallback.algorithms,
              site: session.context.siteName || '', device: session.context.deviceName || '' });
            if (sessions.get(id) !== session) return;
            if (!result.accepted) {
              fail(preferences.tr('{error}. Legacy SSH retry cancelled.',{error:error.message}));
              return;
            }
            approved.add(category);
            if (result.remember) remember.add(category);
          }
          emit({ id, type: 'notice', message: preferences.tr('Retrying with legacy SSH {label}…',{label:preferences.tr(fallback.label)}) });
          startClient();
        } catch (retryError) {
          if (sessions.get(id) === session) fail(retryError.message);
        }
      });
      client.on('close', () => {
        timer?.stop();
        if (!isCurrent()) return;
        if (reviewing) session.client = undefined;
        else close(id, 'remote', session);
      });
      client.on('ready', async () => {
        timer?.stop();
        if (!isCurrent()) return;
        authenticated = true;
        if (!acceptedKey) { fail('Missing SSH host key verification.'); return; }
        const persistCategories = new Set(remember);
        if (remembered?.fingerprint === acceptedKey.fingerprint && remembered === savedLegacy(store, target)) {
          for (const category of reused) persistCategories.add(category);
        }
        if (acceptedKey.pins[acceptedKey.keyType] !== acceptedKey.fingerprint || remember.size) {
          const selected = selectedLegacyAlgorithms(handshake, persistCategories);
          try {
            await saveStore(current => {
              if (!isCurrent()) throw new Error('Connection cancelled.');
              return saveVerifiedHost(current, acceptedKey, selected);
            });
            if (!isCurrent()) return;
            if (acceptedKey.action === 'replace') emit({ id, type: 'notice', message: 'SSH host key updated.' });
          } catch (error) {
            if (isCurrent()) fail(error.message);
            return;
          }
        }
        client.shell({ term: 'xterm-256color', cols: config.cols || 100, rows: config.rows || 30 }, (error, stream) => {
          if (!isCurrent()) { stream?.close(); return; }
          if (error) { fail(error.message); return; }
          session.stream = stream;
          emit({ id, type: 'ready' });
          const visitedSite = store.sites.find(site => site.id === session.context.siteId);
          if (visitedSite) topology.visit(visitedSite, session.context.hostId, session.context.address)
            .catch(error => emit({ id, type: 'topology-error', message: error.message }));
          stream.on('data', data => receiveData(id, data, session));
          stream.stderr.on('data', data => receiveData(id, data, session));
          stream.on('close', () => close(id, 'remote', session));
        });
      });

      const hostAlgorithms = preferredHostKeys(store.knownHosts, target);
      timer = loginTimer(20000, () => {
        client.emit('error', Object.assign(new Error('Timed out while waiting for handshake'), { level: 'client-timeout' }));
        client.destroy();
      });
      client.connect({
        ...options,
        tryKeyboard: true,
        algorithms: { ...algorithms, serverHostKey: hostAlgorithms.concat(algorithms.serverHostKey?.append || []) },
        hostVerifier: (rawKey, verify) => {
          if (!isCurrent()) { verify(false); return; }
          // ssh2 treats any non-undefined return value (even a Promise) as a
          // synchronous decision. Always use its callback for async approval.
          const authorize = async () => {
            const review = inspectHostKey(store.knownHosts, target, rawKey);
            if (acceptedKey) {
              if (review.fingerprint !== acceptedKey.fingerprint || review.keyType !== acceptedKey.keyType) {
                throw new Error('SSH host key changed again during verification. Reconnect to review the device.');
              }
              checkCurrent(store.knownHosts, acceptedKey);
            } else {
              const legacyWarning = reused.size && (remembered?.fingerprint !== review.fingerprint || remembered !== savedLegacy(store, target))
                ? 'This key has no saved approval for the weaker SSH settings used here. Continuing allows them for this connection only.' : '';
              if (review.action === 'match' && !legacyWarning) {
                acceptedKey = review;
                verify(true);
                return;
              }
              reviewing = true;
              const { accepted } = await sshPrompts.ask(id, hostPrompt(review, session.context, legacyWarning));
              reviewing = false;
              if (sessions.get(id) !== session) return;
              if (!accepted) throw new Error('SSH connection cancelled. No host key was saved.');
              if (recipes.get(id) !== recipe) throw new Error('Connection details expired. Start a new connection.');
              checkCurrent(store.knownHosts, review);
            }
            acceptedKey ??= review;
            if (isCurrent()) verify(true);
            else if (!session.client) startClient();
          };
          authorize().catch(error => {
            if (sessions.get(id) !== session) return;
            fail(error.message);
            if (session.client === client) verify(false);
          });
        },
      });
    };
    try {
      startClient();
      return { id, context: session.context, logId: session.log?.id || null };
    } catch (error) {
      close(id, 'remote', session);
      throw error;
    }
  }finally{if(attempts.get(attemptId)===token)attempts.delete(attemptId);connectingCount--;}
  }
  handler('session:connect',input=>connectNative(input));
  handler('session:reconnect', async id => {
    if (sessions.has(id) || reconnecting.has(id)) throw new Error('This session is already connected or reconnecting.');
    const recipe = recipes.get(id);
    if (!recipe) throw new Error('Connection details expired. Open a new connection.');
    reconnecting.add(id);
    try {
      await closingSessions.get(id);
      if (recipes.get(id) !== recipe) throw new Error('Connection details expired. Open a new connection.');
      return await connectNative(recipe, id);
    } finally {
      reconnecting.delete(id);
    }
  });
  handler('session:forget',async id=>{if(attempts.has(id))attempts.get(id).cancelled=true;recipes.delete(id);return close(id,'manual');});
  handler('session:write', (id, data) => { if (typeof data !== 'string' || data.length > 65536) throw new Error('Input too large.'); const s=sessions.get(id);if(!s)throw new Error('Session is disconnected.');if(s.task||s.topologyJob)throw new Error('A command task is running. Wait or cancel it before typing.');s.prompt=null;return writeSession(s,data); });
  handler('session:resize', (id, cols, rows) => { if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || cols > 1000 || rows > 1000) return; sessions.get(id)?.stream?.setWindow(rows, cols, 0, 0); });
  handler('session:disconnect',id=>{if(attempts.has(id))attempts.get(id).cancelled=true;return close(id,'manual');});
  win.on('closed', () => { for (const id of sessions.keys()) close(id,'manual'); });
  await win.loadFile(path.join(__dirname, '../dist/index.html'));
});
let flushedOnQuit=false;
app.on('before-quit',event=>{if(flushedOnQuit)return;event.preventDefault();for(const id of sessions.keys())close(id,'manual');Promise.allSettled([...pendingLogs,sitesFile?.stop(),saving,archive?.saving,vault?.queue,discovery.shutdown(),netTest.stop(),cableTests?.flush(),topology?.flush()]).then(()=>{flushedOnQuit=true;app.quit();});});
app.on('window-all-closed', () => app.quit());
