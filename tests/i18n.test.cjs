const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const thai=require('../shared/locales/th.json');
const {Preferences}=require('../electron/preferences.cjs');
const {DataLocation}=require('../electron/data-location.cjs');
const root=path.join(__dirname,'..');
const placeholders=text=>[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
test('every literal tr() key has a Thai translation with the same placeholders',async()=>{
 const files=['src/main.js','src/topology.js','src/cable-discovery.js','src/release-notes.js','src/ssh-prompt.js','shared/topology-svg.mjs','electron/ssh-hosts.cjs','src/sites-file.js','src/setup.js','src/settings.js','src/update.js','electron/main.cjs','src/cable-discovery.js','shared/topology-svg.mjs'];const missing=[];
 for(const file of files){const source=await fs.readFile(path.join(root,file),'utf8');for(const match of source.matchAll(/\btr\('((?:[^'\\\n]|\\.)*)'/g)){const key=match[1].replace(/\\(.)/g,'$1');if(!Object.hasOwn(thai,key))missing.push(file+': '+key);}}
 for(const snippet of require('../shared/workflows.json').snippets.filter(s=>s.id.startsWith('builtin-')))if(!Object.hasOwn(thai,snippet.description))missing.push('shared/workflows.json: '+snippet.description);
 for(const type of (await import('../shared/topology.mjs')).deviceTypes)if(!Object.hasOwn(thai,type.label))missing.push('deviceTypes: '+type.label);
 assert.deepEqual(missing,[]);
 for(const [key,value] of Object.entries(thai)){assert.ok(value.trim(),key);assert.deepEqual(placeholders(value),placeholders(key),key);}
});
async function folder(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-prefs-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir;}
test('a fresh install needs Setup and follows the system language until it completes',async t=>{
 const dir=await folder(t),first=new Preferences(dir);assert.deepEqual(await first.init('th-TH'),{version:1,language:'th',setupComplete:false});
 await fs.writeFile(path.join(dir,'workspace.json'),'{"sites":[]}');
 assert.equal((await new Preferences(dir).init('en-US')).setupComplete,false,'quitting during Setup shows it again');
 await first.save({language:'en',setupComplete:true});assert.deepEqual(await new Preferences(dir).init('th'),{version:1,language:'en',setupComplete:true});
 await assert.rejects(first.save({language:'fr'}),/language/);
});
test('an upgrade skips Setup and stays in English',async t=>{
 const dir=await folder(t);await fs.writeFile(path.join(dir,'workspace.json'),'{"sites":[]}');
 assert.deepEqual(await new Preferences(dir).init('th-TH'),{version:1,language:'en',setupComplete:true});
});
test('the chosen data folder has its own pointer and survives restarts without falling back',async t=>{
 const base=await folder(t),local=path.join(base,'local'),target=path.join(base,'chosen');await fs.mkdir(local);await fs.mkdir(target);await fs.writeFile(path.join(local,'workspace.json'),'{"sites":[]}');
 const location=new DataLocation(local,'storage-location.json');await location.init();const plan=await location.choose(target);await location.apply(plan);
 await assert.rejects(fs.stat(path.join(local,'data-location.json')),{code:'ENOENT'});
 for(let i=0;i<2;i++){const next=new DataLocation(local,'storage-location.json');await next.init();assert.equal(next.root,plan.target);}
 await fs.rm(plan.target,{recursive:true});await assert.rejects(new DataLocation(local,'storage-location.json').init(),/unavailable/);
});
