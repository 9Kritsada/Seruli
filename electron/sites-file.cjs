const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {validateSites}=require('./model.cjs');
const digest=text=>crypto.createHash('sha256').update(text).digest('hex');
const encode=sites=>JSON.stringify({version:1,sites:validateSites(sites)},null,2)+'\n';
async function atomic(file,text){const tmp=file+'.tmp-'+crypto.randomUUID();try{await fs.writeFile(tmp,text,{mode:0o600,flag:'wx'});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}}
async function read(file){const stat=await fs.stat(file);if(!stat.isFile()||stat.size>64*1024*1024)throw Error('Choose a Site JSON file smaller than 64 MiB.');const text=await fs.readFile(file,'utf8'),doc=JSON.parse(text);if(doc.version!==1)throw Error('Unsupported Site file version. Use a Seruli Export file.');return {sites:validateSites(doc.sites),revision:digest(text)};}
class SitesFile{
 constructor(localDir,onChange=()=>{}){this.config=path.join(localDir,'sites-file.json');this.path=null;this.sites=[];this.revision=null;this.error='';this.queue=Promise.resolve();this.onChange=onChange;}
 run(fn){const task=this.queue.then(fn);this.queue=task.catch(()=>{});return task;}
 info(){return {path:this.path,linked:!!this.path,error:this.error,revision:this.revision,sites:this.sites};}
 async init(cached){this.sites=validateSites(cached);try{const config=JSON.parse(await fs.readFile(this.config,'utf8'));if(config.version!==1||(config.path!==null&&(typeof config.path!=='string'||!path.isAbsolute(config.path))))throw Error('Invalid Site-file preference.');this.path=config.path;}catch(e){if(e.code!=='ENOENT')throw e;}if(this.path)await this.refresh();return this.info();}
 async notify(source='external'){await this.onChange({...this.info(),source});return this.info();}
 async adopt(value,source='external'){const changed=value.revision!==this.revision||this.error;this.sites=value.sites;this.revision=value.revision;this.error='';if(changed)await this.notify(source);return this.info();}
 refresh(){return this.run(async()=>{if(!this.path)return this.info();try{return await this.adopt(await read(this.path));}catch(e){const message='Site file is unavailable or invalid. Cached data is shown; saving is paused. '+e.message;if(this.error!==message){this.error=message;await this.notify();}return this.info();}});}
 async preference(file){await atomic(this.config,JSON.stringify({version:1,path:file},null,2));}
 async preview(file,mode){file=path.resolve(file);if(path.resolve(this.config)===file)throw Error('Choose a separate export JSON file.');if(mode==='open'){return {path:file,mode,...await read(file)};}try{await fs.stat(file);throw Error('This file already exists. Use Open Site file to link it without overwriting.');}catch(e){if(e.code!=='ENOENT')throw e;}return {path:file,mode:'create',revision:null};}
 link(plan,sites){return this.run(async()=>{let value;if(plan.mode==='open'){value=await read(plan.path);if(value.revision!==plan.revision)throw Error('Selected file changed. Choose it again to review the latest data.');}else{const text=encode(sites);await fs.writeFile(plan.path,text,{mode:0o600,flag:'wx'});value={sites:validateSites(sites),revision:digest(text)};}await this.preference(plan.path);this.path=plan.path;this.revision=null;return this.adopt(value,'link');});}
 detach(){return this.run(async()=>{await this.preference(null);this.path=null;this.revision=null;this.error='';return this.notify('link');});}
 save(sites,expected){return this.run(async()=>{const clean=validateSites(sites);if(!this.path){this.sites=clean;this.error='';await this.notify('save');return this.info();}
  let current;try{current=await read(this.path);}catch(e){this.error='Site file is unavailable or invalid. Saving is paused. '+e.message;await this.notify();throw Error(this.error);}
  if(current.revision!==this.revision){await this.adopt(current);throw Error('Site file changed on another computer. Latest data loaded. Reopen the editor before saving.');}
  if(!expected||expected!==this.revision)throw Error('Site data changed. Reopen the editor before saving.');
  const file=this.path,text=encode(clean),tmp=file+'.tmp-'+crypto.randomUUID();try{await fs.writeFile(tmp,text,{mode:0o600,flag:'wx'});const latest=await read(file);if(latest.revision!==current.revision){await this.adopt(latest);throw Error('Site file changed while saving. Your update was not written. Reopen the editor.');}await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
  return this.adopt({sites:clean,revision:digest(text)},'save');
 });}
 start(){this.timer=setInterval(()=>this.refresh().catch(()=>{}),2000);this.timer.unref?.();}
 stop(){clearInterval(this.timer);return this.queue;}
}
module.exports={SitesFile,read,encode};
