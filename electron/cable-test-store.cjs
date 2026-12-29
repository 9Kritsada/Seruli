// Saved cable test results, grouped by project. Lives in the data folder next to the other workspace files.
const fs=require('node:fs/promises'),crypto=require('node:crypto');
const LIMIT=5000;
const text=(value,max)=>String(value??'').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').trim().slice(0,max);
const number=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
function clean(input){
  const project=text(input?.project,120);
  if(!project)throw Error('Enter a project name.');
  const record={project,port:text(input.port,80),report:text(input.report,20000),tone:['pass','warn','fail','idle'].includes(input.tone)?input.tone:'idle'};
  for(const key of ['adapter','switchName','switchPort','vlan','ip'])record[key]=text(input[key],200);
  for(const key of ['linkMbps','download','upload','ping','jitter'])record[key]=number(input[key]);
  return record;
}
class CableTestStore{
  constructor(file){this.file=file;this.records=[];this.projects=[];this.queue=Promise.resolve();}
  async init(){
    try{const data=JSON.parse(await fs.readFile(this.file,'utf8'));if(data.version!==1||!Array.isArray(data.records))throw Error('Saved cable tests are not in a supported format.');this.records=data.records;this.projects=[...new Set([...(Array.isArray(data.projects)?data.projects:[]),...data.records.map(r=>r.project)])];}
    catch(error){if(error.code!=='ENOENT')throw error;}
  }
  list(){return structuredClone({projects:this.projects,records:this.records});}
  write(change){
    const operation=this.queue.then(async()=>{
      const next=change({projects:this.projects,records:this.records});
      await fs.writeFile(this.file+'.tmp',JSON.stringify({version:1,...next},null,2),{mode:0o600});
      await fs.rename(this.file+'.tmp',this.file);this.records=next.records;this.projects=next.projects;
    });
    this.queue=operation.catch(()=>{});return operation;
  }
  async createProject(input){
    const name=text(input,120);if(!name)throw Error('Enter a project name.');
    await this.write(({projects,records})=>{
      if(projects.some(p=>p.toLowerCase()===name.toLowerCase()))throw Error('A project with this name already exists.');
      return {projects:[...projects,name],records};
    });
    return name;
  }
  /** Removes the project together with everything saved in it. */
  removeProject(name){return this.write(({projects,records})=>({projects:projects.filter(p=>p!==name),records:records.filter(r=>r.project!==name)}));}
  /** Saving the same id again replaces that record, so a speed test run later is added to it. */
  async save(input){
    const fields=clean(input),id=text(input.id,64)||crypto.randomUUID();let record;
    await this.write(({projects,records})=>{
      const old=records.find(r=>r.id===id);
      if(!old&&records.length>=LIMIT)throw Error('Saved results are full. Delete some first.');
      record={id,savedAt:old?.savedAt||new Date().toISOString(),...fields};
      return {projects:projects.includes(record.project)?projects:[...projects,record.project],records:old?records.map(r=>r.id===id?record:r):[record,...records]};
    });
    return record;
  }
  remove(id){return this.write(({projects,records})=>({projects,records:records.filter(r=>r.id!==id)}));}
  flush(){return this.queue;}
}
module.exports={CableTestStore};
