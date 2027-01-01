const { contextBridge, ipcRenderer } = require('electron');
const invoke = channel => (...args) => ipcRenderer.invoke(channel, ...args);
contextBridge.exposeInMainWorld('seruli', {
  platform:process.platform,
  chooseDataFolder:invoke('setup:choose-folder'),completeSetup:invoke('setup:complete'),openDataFolder:invoke('data-folder:open'),pickDataFolder:invoke('data-folder:choose'),applyDataFolder:invoke('data-folder:apply'),previewDefaultFolder:invoke('data-folder:default-preview'),setLanguage:invoke('preferences:language'),openWebsite:invoke('about:website'),
  releaseNotesPending:invoke('release:pending'),releaseNotesSeen:invoke('release:seen'),
  knownHosts: invoke('ssh:known-hosts'),
  forgetHost: invoke('ssh:forget-host'), answerSshPrompt: invoke('ssh:prompt-answer'),
  onSshPrompt: callback => { const listener = (_, message) => callback(message); ipcRenderer.on('ssh:prompt', listener); return () => ipcRenderer.removeListener('ssh:prompt', listener); },
  resetLegacy: invoke('ssh:reset-legacy'),
  inventoryInfo:invoke('inventory:info'),refreshInventory:invoke('inventory:refresh'),chooseSitesFile:invoke('inventory:choose'),useSitesFile:invoke('inventory:use'),useLocalSites:invoke('inventory:local'),openSitesFolder:invoke('inventory:folder'),saveSites:invoke('inventory:save'),
  onSitesChanged:callback=>{const listener=(_,value)=>callback(value);ipcRenderer.on('sites:changed',listener);return ()=>ipcRenderer.removeListener('sites:changed',listener);},
  discoveryAdapters:invoke('discovery:adapters'),startDiscovery:invoke('discovery:start'),stopDiscovery:invoke('discovery:stop'),importDiscovery:invoke('discovery:import'),discoverySetup:invoke('discovery:setup'),
  discoveryStatus:invoke('discovery:status'),
  listCableTests:invoke('cabletests:list'),saveCableTest:invoke('cabletests:save'),deleteCableTest:invoke('cabletests:delete'),createCableProject:invoke('cabletests:create-project'),deleteCableProject:invoke('cabletests:delete-project'),
  checkUpdate:invoke('update:check'),installUpdate:invoke('update:install'),openReleases:invoke('update:page'),cancelUpdate:invoke('update:cancel'),
  onUpdateProgress:callback=>{const listener=(_,percent)=>callback(percent);ipcRenderer.on('update:progress',listener);return ()=>ipcRenderer.removeListener('update:progress',listener);},
  netAdapters:invoke('nettest:adapters'),startNetTest:invoke('nettest:start'),stopNetTest:invoke('nettest:stop'),netTestStatus:invoke('nettest:status'),
  onNetTest:callback=>{const listener=(_,snapshot)=>callback(snapshot);ipcRenderer.on('nettest:event',listener);return ()=>ipcRenderer.removeListener('nettest:event',listener);},
  onDiscovery:callback=>{const listener=(_,snapshot)=>callback(snapshot);ipcRenderer.on('discovery:event',listener);return ()=>ipcRenderer.removeListener('discovery:event',listener);},
  loadTopology:invoke('topology:get'),changeTopology:invoke('topology:change'),parseTopology:invoke('topology:parse'),collectTopology:invoke('topology:collect'),saveTopologyCapture:invoke('topology:save'),exportTopology:invoke('topology:export'),
  writeClipboard:invoke('clipboard:write'),load: invoke('store:load'), save: invoke('store:save'), saveSettings: invoke('settings:save'), ports: invoke('serial:ports'),
  connect: invoke('session:connect'), write: invoke('session:write'), resize: invoke('session:resize'), disconnect: invoke('session:disconnect'),
  chooseKey: invoke('key:choose'), exportSites: invoke('sites:export'), importSites: invoke('sites:import'), saveLog: invoke('log:save'),
  saveSnippets:invoke('snippets:save'),listArchive:invoke('archive:list'),readArchive:invoke('archive:read'),openArchive:invoke('archive:folder'),exportArchive:invoke('archive:export'),deleteArchive:invoke('archive:delete'),saveBackup:invoke('backup:save'),runTask:invoke('session:task'),cancelTask:invoke('session:cancel-task'),
  saveCredential:invoke('credentials:save'),deleteCredential:invoke('credentials:delete'),saveSerialProfile:invoke('serial-profile:save'),deleteSerialProfile:invoke('serial-profile:delete'),reconnect:invoke('session:reconnect'),forgetSession:invoke('session:forget'),sendBreak:invoke('serial:break'),
  onEvent: callback => { const listener = (_, event) => callback(event); ipcRenderer.on('session:event', listener); return () => ipcRenderer.removeListener('session:event', listener); }
});
