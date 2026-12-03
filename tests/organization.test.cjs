const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validateSites}=require('../electron/model.cjs');
const fixture=()=>({id:'site',name:'Campus',groups:[{id:'a',name:'Building A'},{id:'b',name:'Library'}],hosts:[{id:'core',name:'Core',address:'10.0.0.1',username:'admin'},{id:'a1',name:'A1',address:'10.0.0.2',groupId:'a'},{id:'b1',name:'B1',address:'10.0.0.3',groupId:'b'},{id:'a2',name:'A2',address:'10.0.0.4',groupId:'a'}]});
test('legacy site migration preserves device order and assigns no building',()=>{
  const old=fixture();delete old.groups;old.hosts.forEach(h=>delete h.groupId);
  const site=validateSites([old])[0];assert.deepEqual(site.groups,[]);assert.deepEqual(site.hosts.map(h=>h.id),['core','a1','b1','a2']);assert.ok(site.hosts.every(h=>h.groupId===''));
});
test('building and device order survive save/export/import validation',()=>{
  const normalized=validateSites([fixture()]);assert.deepEqual(validateSites(JSON.parse(JSON.stringify(normalized))),normalized);assert.equal(normalized[0].hosts[1].groupId,'a');
});
test('invalid groups cannot erase or misassign devices during an import',()=>{
  for(const groups of [null,{},Array(201).fill({id:'a',name:'A'}),[null],[{id:'a',name:''}],[{id:'a',name:'A'},{id:'a',name:'B'}],[{id:'a',name:' A '},{id:'b',name:'a'}]])assert.throws(()=>validateSites([{name:'HQ',groups,hosts:[]} ]));
  const bad=fixture();bad.hosts[0].groupId='other-site-group';assert.throws(()=>validateSites([bad]),/outside its site/);
});
test('device reordering, cross-building movement and keyboard ordering preserve connections',async()=>{
  const {moveDevice,stepDevice}=await import('../src/organization.js');const initial=fixture();
  const reordered=moveDevice(initial,'a2','a','a1');assert.deepEqual(reordered.hosts.filter(h=>h.groupId==='a').map(h=>h.id),['a2','a1']);assert.deepEqual(initial,fixture());
  const moved=moveDevice(reordered,'core','b','b1');assert.deepEqual(moved.hosts.filter(h=>h.groupId==='b').map(h=>h.id),['core','b1']);assert.equal(moved.hosts.find(h=>h.id==='core').address,'10.0.0.1');
  assert.deepEqual(stepDevice(moved,'core',1).hosts.filter(h=>h.groupId==='b').map(h=>h.id),['b1','core']);assert.equal(stepDevice(moved,'core',-1),moved);
  assert.throws(()=>moveDevice(initial,'a1','unknown'));assert.throws(()=>moveDevice(initial,'a1','a','b1'));
});
test('reordering and removing buildings never drops a device',async()=>{
  const {moveGroup,removeGroup}=await import('../src/organization.js');const initial=fixture();
  assert.deepEqual(moveGroup(initial,'b','a').groups.map(g=>g.id),['b','a']);
  const removed=removeGroup(initial,'a');assert.equal(removed.hosts.length,4);assert.deepEqual(removed.hosts.map(h=>h.address),initial.hosts.map(h=>h.address));assert.ok(removed.hosts.filter(h=>['a1','a2'].includes(h.id)).every(h=>h.groupId===''));assert.equal(removed.hosts.find(h=>h.id==='b1').groupId,'b');
});
