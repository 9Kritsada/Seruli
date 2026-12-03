const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
function clean(value,max=200){return typeof value==='string'?value.trim().slice(0,max):'';}
class CredentialVault{
  constructor(file,storage){this.file=file;this.storage=storage;this.records=[];this.queue=Promise.resolve();}
  available(){return Boolean(this.storage.isEncryptionAvailable())&&!(process.platform==='linux'&&this.storage.getSelectedStorageBackend?.()==='basic_text');}
  async init(){try{const data=JSON.parse(await fs.readFile(this.file,'utf8'));if(!Array.isArray(data.profiles)||data.profiles.length>500)throw new Error('Invalid credentials file.');this.records=data.profiles;}catch(error){if(error.code!=='ENOENT')throw error;}}
  public(record){return {id:record.id,name:record.name,username:record.username,auth:record.auth,keyPath:record.keyPath||'',hasSecret:Boolean(record.encryptedSecret)};}
  list(){return this.records.map(record=>this.public(record));}
  transact(change){const op=this.queue.then(async()=>{const next=await change(this.records);await fs.mkdir(path.dirname(this.file),{recursive:true,mode:0o700});await fs.writeFile(this.file+'.tmp',JSON.stringify({version:1,profiles:next},null,2),{mode:0o600});await fs.rename(this.file+'.tmp',this.file);this.records=next;});this.queue=op.catch(()=>{});return op;}
  async save(input){
    if(!this.available())throw new Error('OS-protected credential storage is unavailable. No password was saved.');
    if(!input||typeof input!=='object')throw new Error('Invalid credential profile.');
    const name=clean(input.name),username=clean(input.username),auth=input.auth;
    if(!name||!username||!['password','key'].includes(auth))throw new Error('Profile name, username and authentication type are required.');
    if(input.secret!==undefined&&(typeof input.secret!=='string'||input.secret.length>4096))throw new Error('Credential secret is too large.');
    const id=input.id||crypto.randomUUID();
    await this.transact(async records=>{
      const old=records.find(r=>r.id===id);if(input.id&&!old)throw new Error('Credential profile not found.');if(!old&&records.length>=500)throw new Error('Maximum 500 credential profiles.');
      let encryptedSecret=old?.auth===auth?old.encryptedSecret:null;
      if(input.secret){const encrypt=this.storage.encryptStringAsync?.bind(this.storage)||this.storage.encryptString.bind(this.storage);encryptedSecret=(await encrypt(input.secret)).toString('base64');}
      if(auth==='password'&&!encryptedSecret)throw new Error('Enter a password for this profile.');
      const keyPath=auth==='key'?clean(input.keyPath,4000):'';if(auth==='key'&&!keyPath)throw new Error('Choose an SSH private key.');
      const next={id,name,username,auth,keyPath,encryptedSecret};return old?records.map(r=>r.id===id?next:r):[...records,next];
    });return this.list();
  }
  async resolve(id){await this.queue;const record=this.records.find(r=>r.id===id);if(!record)throw new Error('Credential profile no longer exists. Choose another profile or manual login.');if(!this.available())throw new Error('OS-protected credential storage is unavailable.');
    let secret='';if(record.encryptedSecret){try{const buffer=Buffer.from(record.encryptedSecret,'base64');secret=this.storage.decryptStringAsync?(await this.storage.decryptStringAsync(buffer)).result:this.storage.decryptString(buffer);}catch{throw new Error('The OS could not unlock this credential profile. Re-enter its secret on this computer.');}}
    return {username:record.username,password:secret,keyPath:record.keyPath,auth:record.auth};
  }
  async remove(id){await this.transact(records=>{if(!records.some(r=>r.id===id))throw new Error('Credential profile not found.');return records.filter(r=>r.id!==id);});return this.list();}
}
module.exports={CredentialVault};
