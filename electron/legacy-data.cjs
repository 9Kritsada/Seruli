// One-time compatibility for 0.12.0's whole-workspace folder option.
// Preserve both copies before bringing non-inventory data back to this computer.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
async function restoreLegacyData(local){const config=path.join(local,'data-location.json');let raw;try{raw=JSON.parse(await fs.readFile(config,'utf8'));}catch(e){if(e.code==='ENOENT')return;throw e;}
 const {DataLocation,MANAGED}=require('./data-location.cjs');const location=new DataLocation(local);await location.init();
 if(path.resolve(location.root)!==path.resolve(local)){
  const stage=await fs.mkdtemp(path.join(local,'legacy-restore-')),backup=path.join(local,'before-sites-file-'+crypto.randomUUID());await fs.mkdir(backup);
  try{for(const item of MANAGED){try{await fs.cp(path.join(location.root,item),path.join(stage,item),{recursive:true,errorOnExist:true,force:false});}catch(e){if(e.code!=='ENOENT')throw e;}}await location.inspect(stage);
   for(const item of MANAGED){try{await fs.access(path.join(stage,item));}catch(e){if(e.code==='ENOENT')continue;throw e;}try{await fs.rename(path.join(local,item),path.join(backup,item));}catch(e){if(e.code!=='ENOENT')throw e;}await fs.rename(path.join(stage,item),path.join(local,item));}
  }finally{await fs.rm(stage,{recursive:true,force:true});}
 }
 await fs.rename(config,config+'.legacy-'+Date.now());
}
module.exports={restoreLegacyData};
