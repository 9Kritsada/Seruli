const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {createReadStream}=require('node:fs');
const {validateSites,validateSnippets}=require('./model.cjs');
const MANAGED=['workspace.json','topology.json','cable-tests.json','artifacts'],MARKER='.seruli-workspace.json';
const exists=async file=>{try{return await fs.lstat(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
const key=file=>process.platform==='win32'?path.resolve(file).toLowerCase():path.resolve(file);
const inside=(file,parent)=>key(file).startsWith(key(parent)+path.sep);
async function hash(file){const h=crypto.createHash('sha256');for await(const chunk of createReadStream(file))h.update(chunk);return h.digest('hex');}
class DataLocation{
 constructor(localDir,configName='data-location.json'){this.localDir=path.resolve(localDir);this.root=this.localDir;this.pendingRoot=null;this.configFile=path.join(this.localDir,configName);}
 info(){return {path:this.root,defaultPath:this.localDir,credentialsPath:path.join(this.localDir,'credentials.json'),custom:key(this.root)!==key(this.localDir),pendingPath:this.pendingRoot,restartRequired:Boolean(this.pendingRoot)};}
 async init(){await fs.mkdir(this.localDir,{recursive:true,mode:0o700});let config;try{config=JSON.parse(await fs.readFile(this.configFile,'utf8'));}catch(e){if(e.code==='ENOENT')return this.info();this.invalidConfig=true;throw new Error('Cannot read the local data-folder preference. Your data has not been changed.');}
  if(config.version!==1||typeof config.path!=='string'||!path.isAbsolute(config.path)){this.invalidConfig=true;throw Error('Invalid data-folder preference. Your data has not been changed.');}
  this.root=path.resolve(config.path);if(key(this.root)!==key(this.localDir)){try{const inspected=await this.inspect(this.root);if(config.workspaceId&&inspected.marker?.id!==config.workspaceId)throw Error('Workspace identity changed. Choose the correct synced folder.');}catch(e){throw Error('Saved data folder is unavailable or incomplete: '+this.root+'\n'+e.message);}}return this.info();
 }
 async inspect(root){const dir=await fs.stat(root);if(!dir.isDirectory())throw Error('Select a folder.');const file=path.join(root,'workspace.json'),stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw Error('Workspace file must be a regular file.');const value=JSON.parse(await fs.readFile(file,'utf8'));const sites=validateSites(value.sites);if(value.snippets!==undefined)validateSnippets(value.snippets);let marker=null;const m=await exists(path.join(root,MARKER));if(m){if(!m.isFile()||m.isSymbolicLink())throw Error('Invalid workspace marker.');marker=JSON.parse(await fs.readFile(path.join(root,MARKER),'utf8'));if(marker.format!=='seruli-workspace'||marker.version!==1||typeof marker.id!=='string'||!marker.id)throw Error('Invalid workspace marker.');}
  for(const item of ['topology.json','artifacts']){const entry=await exists(path.join(root,item));if(entry?.isSymbolicLink())throw Error('Workspace data cannot contain symbolic links.');}
  // Validate existing topology before changing the saved location, without modifying it.
  if(await exists(path.join(root,'topology.json'))){const {TopologyStore}=require('./topology-store.cjs');await new TopologyStore(path.join(root,'topology.json')).init();}
  const index=await exists(path.join(root,'artifacts','index.json'));if(index){if(!index.isFile()||index.isSymbolicLink())throw Error('Invalid archive index.');const parsed=JSON.parse(await fs.readFile(path.join(root,'artifacts','index.json'),'utf8'));if(!Array.isArray(parsed.entries))throw Error('Invalid archive index.');}
  return {sites:sites.length,devices:sites.reduce((n,s)=>n+s.hosts.length,0),marker};
 }
 async choose(parent){const canonical=await fs.realpath(parent),direct=await exists(path.join(canonical,'workspace.json'));const target=direct||await exists(path.join(canonical,MARKER))?canonical:path.basename(canonical)==='Seruli Workspace'?canonical:path.join(canonical,'Seruli Workspace');return this.plan(target);}
 async defaultPlan(){if(key(this.root)===key(this.localDir))return {mode:'same',target:this.localDir};if(await exists(path.join(this.localDir,'workspace.json')))return this.plan(this.localDir);return {mode:'empty-default',target:this.localDir,sites:0,devices:0};}
 async plan(target){target=path.resolve(target);if(key(target)===key(this.root))return {mode:'same',target};if(inside(target,this.root)||inside(this.root,target))throw Error('Choose a folder outside the current data folder.');if(key(target)!==key(this.localDir)&&inside(target,this.localDir))throw Error('Choose a folder outside the local app settings folder.');
  const stat=await exists(target);if(stat){if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Choose a regular folder.');if(await exists(path.join(target,'workspace.json')))return {mode:'open',target,...await this.inspect(target)};const entries=await fs.readdir(target);if(entries.length)throw Error('This folder already contains other files. Choose another folder; nothing was overwritten.');}
  return {mode:'copy',target,sites:null,devices:null};
 }
 async files(){const files=[];const visit=async relative=>{const file=path.join(this.root,relative),stat=await exists(file);if(!stat)return;if(stat.isSymbolicLink())throw Error('Cannot migrate a symbolic link in workspace data: '+relative);if(stat.isDirectory()){for(const entry of await fs.readdir(file))await visit(path.join(relative,entry));}else if(stat.isFile()){if(relative.endsWith('.tmp'))return;files.push({relative,size:stat.size,mtime:stat.mtimeMs});}else throw Error('Unsupported workspace data file: '+relative);};for(const item of MANAGED)await visit(item);return files;}
 async pointer(target,marker){const temp=this.configFile+'.tmp-'+crypto.randomUUID();try{if(this.invalidConfig&&await exists(this.configFile))await fs.copyFile(this.configFile,this.configFile+'.recovery-'+Date.now());await fs.writeFile(temp,JSON.stringify({version:1,path:target,workspaceId:marker?.id||null},null,2),{mode:0o600});await fs.rename(temp,this.configFile);}finally{await fs.rm(temp,{force:true}).catch(()=>{});}this.pendingRoot=target;}
 async apply(plan,onProgress=()=>{}){
  if(plan.mode==='same')return this.info();const target=path.resolve(plan.target);let marker;
  if(plan.mode==='copy'){
   const current=await this.plan(target);if(current.mode!=='copy')throw Error('Destination changed. Select the folder again.');
   const source=await this.inspect(this.root),files=await this.files();const totalBytes=files.reduce((sum,f)=>sum+f.size,0);let bytes=0,done=0;let staging=await fs.mkdtemp(path.join(path.dirname(target),'.seruli-migrate-'));await fs.chmod(staging,0o700);
   try{onProgress({phase:'copying',files:0,totalFiles:files.length,bytes:0,totalBytes});for(const file of files){const from=path.join(this.root,file.relative),to=path.join(staging,file.relative);await fs.mkdir(path.dirname(to),{recursive:true,mode:0o700});await fs.copyFile(from,to,require('node:fs').constants.COPYFILE_EXCL);await fs.chmod(to,0o600);const after=await fs.stat(from);if(after.size!==file.size||after.mtimeMs!==file.mtime||await hash(from)!==await hash(to))throw Error('Source data changed or could not be verified. No data-folder preference was changed.');done++;bytes+=file.size;onProgress({phase:'copying',files:done,totalFiles:files.length,bytes,totalBytes});}
    marker=source.marker||{format:'seruli-workspace',version:1,id:crypto.randomUUID(),createdAt:new Date().toISOString()};await fs.writeFile(path.join(staging,MARKER),JSON.stringify(marker,null,2),{mode:0o600});await this.inspect(staging);
    const targetNow=await exists(target);if(targetNow){if(!targetNow.isDirectory()||(await fs.readdir(target)).length)throw Error('Destination is no longer empty. Nothing was overwritten.');await fs.rmdir(target);}
    await fs.rename(staging,target);staging=null;
   }finally{if(staging)await fs.rm(staging,{recursive:true,force:true}).catch(()=>{});}
  }else if(plan.mode==='open'){const value=await this.inspect(target);marker=value.marker;}
  else if(plan.mode==='empty-default'){if(key(target)!==key(this.localDir))throw Error('Invalid default folder.');if(await exists(path.join(target,'workspace.json')))throw Error('Default workspace changed. Select it again.');await fs.writeFile(path.join(target,'workspace.json'),JSON.stringify({sites:[],knownHosts:{}}),{flag:'wx',mode:0o600});}
  else throw Error('Unsupported data-folder operation.');
  await this.pointer(target,marker);return {...this.info(),targetPath:target,mode:plan.mode};
 }
 async recoverDefault(){await this.pointer(this.localDir);this.root=this.localDir;this.pendingRoot=null;return this.info();}
 async recoverExisting(plan){if(plan.mode!=='open'&&plan.mode!=='same')throw Error('Choose a folder that already contains a Seruli workspace.');if(key(plan.target)!==key(this.localDir))await this.inspect(plan.target);await this.pointer(plan.target,plan.marker);this.root=plan.target;this.pendingRoot=null;return this.info();}
}
module.exports={DataLocation,MANAGED,MARKER};
