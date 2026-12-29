// Device-local choices. Kept in userData so they are known before the data folder opens.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const thai=require('../shared/locales/th.json');
const LANGUAGES=['en','th'];
const exists=file=>fs.access(file).then(()=>true,()=>false);
class Preferences{
 constructor(localDir){this.localDir=localDir;this.file=path.join(localDir,'preferences.json');this.value={version:1,language:'en',setupComplete:false};this.queue=Promise.resolve();}
 async init(systemLocale='en'){
  try{const saved=JSON.parse(await fs.readFile(this.file,'utf8'));if(saved.version===1){this.value={version:1,language:LANGUAGES.includes(saved.language)?saved.language:'en',setupComplete:saved.setupComplete===true,...(typeof saved.lastSeenVersion==='string'?{lastSeenVersion:saved.lastSeenVersion}:{})};return this.value;}}
  catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}
  // Anyone who already has a workspace is upgrading: skip Setup and keep the English interface.
  const upgrading=await exists(path.join(this.localDir,'workspace.json'))||await exists(path.join(this.localDir,'storage-location.json'));
  return this.save({language:!upgrading&&String(systemLocale).toLowerCase().startsWith('th')?'th':'en',setupComplete:upgrading});
 }
 save(patch){
  const next={...this.value,...patch,version:1};if(!LANGUAGES.includes(next.language))return Promise.reject(Error('Unsupported language.'));
  const task=this.queue.then(async()=>{await fs.mkdir(this.localDir,{recursive:true,mode:0o700});const temp=this.file+'.tmp-'+crypto.randomUUID();await fs.writeFile(temp,JSON.stringify(next,null,2),{mode:0o600});await fs.rename(temp,this.file);this.value=next;return next;});
  this.queue=task.catch(()=>{});return task;
 }
 /** English text is the key, as in the renderer. */
 tr(key,values){const text=this.value.language==='th'&&Object.hasOwn(thai,key)?thai[key]:key;return values?text.replace(/\{(\w+)\}/g,(match,name)=>name in values?values[name]:match):text;}
}
module.exports={Preferences};
