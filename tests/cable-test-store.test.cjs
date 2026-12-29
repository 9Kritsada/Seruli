const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {CableTestStore}=require('../electron/cable-test-store.cjs');
test('results are saved per project, updated in place, deleted and reloaded',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-cable-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'cable-tests.json'),store=new CableTestStore(file);await store.init();assert.deepEqual(store.list(),{projects:[],records:[]});
  await store.createProject('Prem');await assert.rejects(store.createProject('prem'),/already exists/);
  await assert.rejects(store.save({project:'  '}),/project/);
  const first=await store.save({project:'Prem',tone:'pass',linkMbps:1000,download:NaN});
  assert.equal(first.port,'');assert.equal(first.download,null);
  await store.save({...first,port:'LAN-F1-01',download:940});
  const again=new CableTestStore(file);await again.init();
  const [only,...rest]=again.list().records;assert.equal(rest.length,0);assert.equal(only.port,'LAN-F1-01');assert.equal(only.download,940);assert.equal(only.savedAt,first.savedAt);
  await again.remove(first.id);assert.deepEqual(again.list(),{projects:['Prem'],records:[]});
  await again.save({project:'Prem'});await again.removeProject('Prem');assert.deepEqual(again.list(),{projects:[],records:[]});
});
