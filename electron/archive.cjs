const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {createReadStream}=require('node:fs');
const {StringDecoder}=require('node:string_decoder');
const MAX_CONFIG=4*1024*1024;
function safeName(value){return String(value||'item').replace(/[^\p{L}\p{N}._-]+/gu,'-').replace(/^[.-]+|[.-]+$/g,'').slice(0,65)||'item';}
function bucket(prefix,name,id){return `${prefix}-${safeName(name)}-${crypto.createHash('sha256').update(String(id||name||'quick')).digest('hex').slice(0,10)}`;}
function localDate(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function validateContent(content){if(typeof content!=='string'||!content.trim())throw new Error('Configuration content is required.');if(Buffer.byteLength(content)>MAX_CONFIG)throw new Error('Configuration is larger than 4 MiB.');return content;}
class Archive {
  constructor(root){this.root=root;this.entries=[];this.saving=Promise.resolve();}
  async init(){
    this.text=await import('../shared/terminal-text.mjs');
    await fs.mkdir(this.root,{recursive:true,mode:0o700});
    try{const data=JSON.parse(await fs.readFile(path.join(this.root,'index.json'),'utf8'));if(!Array.isArray(data.entries))throw new Error('Invalid archive index.');this.entries=data.entries;}
    catch(error){if(error.code!=='ENOENT')throw error;}
    let changed=false;for(const e of this.entries)if(e.kind==='log'&&e.status==='active'){e.status='interrupted';changed=true;}if(changed)await this.persist();
  }
  absolute(relative){const full=path.resolve(this.root,relative);if(!full.startsWith(path.resolve(this.root)+path.sep))throw new Error('Invalid archive path.');return full;}
  persist(){const data=JSON.stringify({version:1,entries:this.entries},null,2);const op=this.saving.then(async()=>{const file=path.join(this.root,'index.json');await fs.writeFile(file+'.tmp',data,{mode:0o600});await fs.rename(file+'.tmp',file);});this.saving=op.catch(()=>{});return op;}
  location(kind,context,id,ext){const date=new Date();return path.join(kind==='log'?'logs':'backups',bucket('site',context.siteName,context.siteId),bucket('device',context.deviceName,context.hostId||context.address),localDate(date),`${date.toISOString().replace(/[:.]/g,'-')}-${id}.${ext}`);}
  metadata(entry){const {file,...rest}=entry;return {...rest,context:{...entry.context}};}
  async list(){await this.saving;return this.entries.map(e=>this.metadata(e)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
  find(id){const entry=this.entries.find(e=>e.id===id);if(!entry)throw new Error('Archive item not found.');return entry;}
  async startLog(context,onError){
    const id=crypto.randomUUID(),file=this.location('log',context,id,'log');await fs.mkdir(path.dirname(this.absolute(file)),{recursive:true,mode:0o700});
    const handle=await fs.open(this.absolute(file),'wx',0o600),entry={id,kind:'log',file,context:{...context},createdAt:new Date().toISOString(),endedAt:null,status:'active',bytes:0};
    this.entries.push(entry);try{await this.persist();}catch(error){this.entries=this.entries.filter(e=>e!==entry);await handle.close();await fs.unlink(this.absolute(file)).catch(()=>{});throw error;}
    const log={id,entry,handle,queue:Promise.resolve(),closing:false,error:null};
    log.append=data=>{
      if(log.closing||log.error)return;
      const copy=Buffer.from(data);
      log.queue=log.queue.then(async()=>{if(log.error)return;await handle.writeFile(copy);entry.bytes+=copy.length;}).catch(error=>{log.error=error.message;entry.status='failed';onError?.(error);});
    };
    log.finish=()=>{
      if(log.finishing)return log.finishing;log.closing=true;
      log.finishing=(async()=>{await log.queue;try{await handle.sync();}catch(error){log.error ||= error.message;}finally{await handle.close();}entry.endedAt=new Date().toISOString();entry.status=log.error?'failed':'complete';if(log.error)entry.error=log.error;await this.persist();})();
      return log.finishing;
    };
    return log;
  }
  async saveBackup(input){
    const content=validateContent(input.content),id=crypto.randomUUID(),file=this.location('backup',input.context,id,'txt');await fs.mkdir(path.dirname(this.absolute(file)),{recursive:true,mode:0o700});await fs.writeFile(this.absolute(file),content,{flag:'wx',mode:0o600});
    const entry={id,kind:'backup',file,context:{...input.context},label:String(input.label||'Configuration snapshot').trim().slice(0,200),profile:String(input.profile||'Manual').slice(0,100),commands:String(input.commands||'').slice(0,16000),source:input.source==='capture'?'capture':'manual',createdAt:new Date().toISOString(),bytes:Buffer.byteLength(content)};
    this.entries.push(entry);try{await this.persist();}catch(error){this.entries=this.entries.filter(e=>e!==entry);throw error;}return this.metadata(entry);
  }
  async exportText(id,target,{raw=false,append=false}={}){
    const entry=this.find(id),source=this.absolute(entry.file),stat=await fs.stat(source);
    if(path.resolve(target).startsWith(path.resolve(this.root)+path.sep))throw new Error('Choose a different location from the original archive.');
    if(entry.kind==='backup'&&stat.size>MAX_CONFIG)throw new Error('Backup is too large to export.');
    const handle=await fs.open(target,append?'a':'w',0o600);try{if(append&&!raw)await handle.writeFile('\n');
      if(!stat.size)return;
      if(entry.kind==='backup'&&!raw){const bytes=await fs.readFile(source);await handle.writeFile(this.text.readableTerminalText(bytes.toString('utf8')));return;}
      const input=createReadStream(source,{start:0,end:stat.size-1});
      if(raw){for await(const chunk of input)await handle.writeFile(chunk);return;}
      const chunks=[],parser=new this.text.TerminalText(text=>chunks.push(text)),decoder=new StringDecoder('utf8');
      const flush=async()=>{if(chunks.length)await handle.writeFile(chunks.splice(0).join(''));};
      for await(const chunk of input){parser.write(decoder.write(chunk));await flush();}if(entry.status!=='active')parser.write(decoder.end());parser.finish();await flush();
    }finally{await handle.close();}
  }
  async read(id){
    const entry=this.find(id),file=this.absolute(entry.file),stat=await fs.stat(file),limit=entry.kind==='log'?2*1024*1024:MAX_CONFIG;
    if(entry.kind==='backup'&&stat.size>MAX_CONFIG)throw new Error('Backup is too large to open.');
    const handle=await fs.open(file,'r');let text;try{const buffer=Buffer.alloc(Math.min(stat.size,limit));const {bytesRead}=await handle.read(buffer,0,buffer.length,0);const decoder=new StringDecoder('utf8');text=decoder.write(buffer.subarray(0,bytesRead));if(stat.size<=limit&&entry.status!=='active')text+=decoder.end();}finally{await handle.close();}
    return {...this.metadata(entry),content:this.text.readableTerminalText(text),previewTruncated:stat.size>limit,totalBytes:stat.size};
  }
  async remove(id){
    const entry=this.find(id);
    if(entry.kind==='log'&&entry.status==='active')throw new Error('Disconnect this session before deleting its active log.');
    try{await fs.unlink(this.absolute(entry.file));}catch(error){if(error.code!=='ENOENT')throw error;}
    this.entries=this.entries.filter(e=>e.id!==id);
    await this.persist();
    return true;
  }
}
module.exports={Archive,MAX_CONFIG,validateContent,safeName};
