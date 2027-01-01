const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {Archive}=require('../electron/archive.cjs');
const {CommandRunner,validateCommands,promptAtEnd,cleanOutput}=require('../electron/command-runner.cjs');
const {validateSnippets}=require('../electron/model.cjs');
test('auto log preserves split UTF-8 and all output on disk, excludes input by construction, survives reopen',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-log-test-'));const archive=new Archive(root);await archive.init();
  const log=await archive.startLog({siteName:'Site / CON',siteId:'../../escape',deviceName:'ตึก A / Switch',address:'10.0.0.1'});const bytes=Buffer.from('ภาษาไทย\r\n10.0.0.1\r\n');log.append(bytes.subarray(0,2));log.append(bytes.subarray(2));log.append(Buffer.from('x'.repeat(2100000)));await log.finish();
  const raw=await fs.readFile(archive.absolute(archive.find(log.id).file));assert.equal(raw.length,bytes.length+2100000);assert.ok(raw.subarray(0,bytes.length).equals(bytes));assert.ok(archive.absolute(archive.find(log.id).file).startsWith(root+path.sep));
  const reopened=new Archive(root);await reopened.init();assert.equal((await reopened.list())[0].status,'complete');assert.equal((await reopened.read(log.id)).previewTruncated,true);await fs.rm(root,{recursive:true,force:true});
});
test('archives keep snapshots exact, reject traversal IDs and mark interrupted sessions on restart',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-backup-test-'));const archive=new Archive(root);await archive.init();
  const backup=await archive.saveBackup({context:{siteName:'HQ',deviceName:'Switch'},label:'Before',content:'interface Gi1/0/1\n description <text>\nend\n'});assert.equal((await archive.read(backup.id)).content,'interface Gi1/0/1\n description <text>\nend\n');assert.throws(()=>archive.find('../../secret'));assert.throws(()=>archive.absolute('../secret'));
  const log=await archive.startLog({siteName:'HQ',deviceName:'SW'});log.append(Buffer.from('output'));await log.queue;await log.handle.close();const restarted=new Archive(root);await restarted.init();assert.equal((await restarted.list()).find(e=>e.id===log.id).status,'interrupted');await fs.rm(root,{recursive:true,force:true});
});
test('capture waits for complete prompts and returns only the last command output',async()=>{
  assert.equal(cleanOutput('show config\r\n  indented config  \r\nSW#','show config','SW#'),'  indented config  ');assert.equal(cleanOutput('show config\r\n\x1b[32mhostname SXX\b\bW1\x1b[0m\r\n description old\r\x1b[2K description camera\r\nSW#','show config','SW#'),'hostname SW1\n description camera');
  const written=[];const runner=new CommandRunner({commands:'terminal length 0\nshow running-config',prompt:'SW#',mode:'capture',write:data=>written.push(data)});const promise=runner.start();await Promise.resolve();assert.deepEqual(written,['terminal length 0\r']);runner.feed('terminal length 0\r\nSW');assert.equal(written.length,1);runner.feed('#');await Promise.resolve();assert.equal(written[1],'show running-config\r');runner.feed('show running-config\r\n! config\r\ninterface Gi1/0/1\r\n end\r\nS');runner.feed('W#');const result=await promise;assert.equal(result.content,'! config\ninterface Gi1/0/1\n end');
});
test('pagination, command rejection, timeout and cancellation reject partial captures',async()=>{
  for(const output of ['show running-config\r\n--More--','show running-config\r\n% Invalid input\r\nSW#','show running-config\r\nset system login ACCESS-DENIED\r\nSW#']){const r=new CommandRunner({commands:'show running-config',prompt:'SW#',write:()=>{},mode:'capture'});const p=r.start();r.feed(output);await assert.rejects(p);}
  const timeout=new CommandRunner({commands:'show config',prompt:'SW#',write:()=>{},timeout:15});await assert.rejects(timeout.start(),/Timed out/);
  const cancelled=new CommandRunner({commands:'show config',prompt:'SW#',write:()=>{}});const p=cancelled.start();cancelled.cancel();await assert.rejects(p,/cancelled/);
  assert.throws(()=>new CommandRunner({commands:'show config',prompt:null,write:()=>{}}),/device prompt/);
});
test('snippets validate controls and permit sequential configuration-mode prompt changes',async()=>{
  assert.throws(()=>validateCommands('show config\x1b[2J'));assert.throws(()=>validateSnippets([{id:'builtin-custom',name:'test',commands:'show version'}]));assert.equal(validateSnippets([{name:'VLAN',commands:'show vlan\r\nshow version'}])[0].commands,'show vlan\nshow version');assert.equal(promptAtEnd('output\r\nSW(config)#'),'SW(config)#');
  const r=new CommandRunner({commands:'configure terminal\nend',prompt:'SW#',write:()=>{}});const p=r.start();r.feed('configure terminal\r\nSW(config)#');r.feed('end\r\nSW#');assert.equal((await p).outputs.length,2);
});
test('config diff retains indentation, additions/deletions and reconstructs both sides for large blocks',async()=>{
  const {diffConfig}=await import('../src/config-diff.js');for(const [a,b] of [['a\n b\nc','a\n  b\nd'],['same','same'],['','new'],[Array(1200).fill('old').join('\n'),Array(1200).fill('new').join('\n')]]){const d=diffConfig(a,b);assert.equal(d.rows.filter(r=>r.type!=='add').map(r=>r.text).join('\n'),a);assert.equal(d.rows.filter(r=>r.type!=='remove').map(r=>r.text).join('\n'),b);}
});
test('archives can delete saved backups and completed logs, but refuse active logs',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-archive-del-'));const archive=new Archive(root);await archive.init();
  const backup=await archive.saveBackup({context:{siteName:'HQ',deviceName:'SW1'},label:'Temp',content:'hostname SW1\n'});
  const backupFile=archive.absolute(archive.find(backup.id).file);
  assert.equal(await archive.remove(backup.id),true);
  await assert.rejects(fs.stat(backupFile),{code:'ENOENT'});
  assert.equal((await archive.list()).length,0);
  const log=await archive.startLog({siteName:'HQ',deviceName:'SW1'});
  await assert.rejects(archive.remove(log.id),/Disconnect/);
  await log.finish();
  assert.equal(await archive.remove(log.id),true);
  const reopened=new Archive(root);await reopened.init();assert.equal((await reopened.list()).length,0);
  await fs.rm(root,{recursive:true,force:true});
});
test('vendor error messages are never saved as a config capture',async()=>{
  for(const error of ["% Unrecognized command found at '^' position.",'% Wrong parameter found','bad command name export (line 1 column 2)','command parse error before \'x\'','Command fail. Return code -1','Unknown action 0']){
    let task;task=new CommandRunner({commands:'show',prompt:'dev#',mode:'capture',write:async()=>{setImmediate(()=>task.feed('show\r\n'+error+'\r\ndev#'));}});
    await assert.rejects(task.start(),/rejected/,error);
  }
});
