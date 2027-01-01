const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {Updater,newer}=require('../electron/updater.cjs');
const body=Buffer.from('installer bytes'),digest=crypto.createHash('sha256').update(body).digest('hex');
const release=(extra={})=>({tag_name:'v0.14.0',assets:[{name:'Seruli-0.14.0-arm64.dmg',size:body.length,digest:'sha256:'+digest,browser_download_url:'https://github.com/9Kritsada/Seruli/releases/download/v0.14.0/Seruli-0.14.0-arm64.dmg',...extra}]});
const fake=(info,download=body)=>async url=>url.includes('api.github.com')?new Response(JSON.stringify(info)):new Response(download);
async function make(t,info,download){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-update-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return new Updater({current:'0.13.3',dir:path.join(dir,'updates'),platform:'darwin',arch:'arm64',fetch:fake(info,download)});}
test('only a higher version counts',()=>{
  assert.ok(newer('0.13.10','0.13.9'));assert.ok(newer('v1.0.0','0.99.99'));
  assert.ok(!newer('0.13.3','0.13.3'));assert.ok(!newer('0.13.2','0.13.3'));assert.ok(!newer('latest','0.13.3'));
});
test('a newer release is downloaded and verified against its checksum',async t=>{
  const updater=await make(t,release());
  assert.deepEqual(await updater.check(),{available:true,current:'0.13.3',version:'0.14.0',installable:true});
  const seen=[],file=await updater.download(p=>seen.push(p));
  assert.deepEqual(await fs.readFile(file),body);assert.equal(seen.at(-1),100);
});
test('a tampered download is deleted, and unverifiable or foreign files are never downloaded',async t=>{
  const tampered=await make(t,release(),Buffer.from('installer bytez'));await tampered.check();
  await assert.rejects(tampered.download(),/does not match/);assert.deepEqual(await fs.readdir(tampered.dir),[]);
  for(const extra of [{digest:null},{browser_download_url:'https://example.com/Seruli.dmg'}]){
    const updater=await make(t,release(extra));assert.equal((await updater.check()).installable,false);await assert.rejects(updater.download(),/No update/);
  }
});
test('a stalled or cancelled download stops and leaves no file',async t=>{
  const quiet=()=>new ReadableStream({start(c){c.enqueue(body.subarray(0,3));}});
  for(const [stallMs,cancel,message] of [[40,false,/stalled/],[5000,true,/cancelled/]]){
    const updater=await make(t,release());updater.stallMs=stallMs;updater.fetch=async url=>url.includes('api.github.com')?new Response(JSON.stringify(release())):new Response(quiet());
    await updater.check();const running=updater.download(()=>{if(cancel)updater.cancel();});
    await assert.rejects(running,message);assert.deepEqual(await fs.readdir(updater.dir),[]);
  }
});
test('Intel macOS selects x64 installers and ignores arm64 builds',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-update-x64-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const info={tag_name:'v0.14.0',assets:[
    {name:'Seruli-0.14.0-arm64.dmg',size:body.length,digest:'sha256:'+digest,browser_download_url:'https://github.com/9Kritsada/Seruli/releases/download/v0.14.0/Seruli-0.14.0-arm64.dmg'},
    {name:'Seruli-0.14.0.dmg',size:body.length,digest:'sha256:'+digest,browser_download_url:'https://github.com/9Kritsada/Seruli/releases/download/v0.14.0/Seruli-0.14.0.dmg'},
  ]};
  const updater=new Updater({current:'0.13.3',dir:path.join(dir,'updates'),platform:'darwin',arch:'x64',fetch:fake(info)});
  assert.deepEqual(await updater.check(),{available:true,current:'0.13.3',version:'0.14.0',installable:true});
  assert.equal(updater.found.asset.name,'Seruli-0.14.0.dmg');
});
