const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {Preferences}=require('../electron/preferences.cjs'),pkg=require('../package.json');
test('release notes start at the packaged version, descend, and are written in both languages',async()=>{
  const {releaseNotes}=await import('../shared/release-notes.mjs');assert.equal(releaseNotes[0].version,pkg.version);
  const numbers=releaseNotes.map(r=>r.version.split(/[^\d]+/).slice(0,3).map(Number));for(let i=1;i<numbers.length;i++)assert(numbers[i-1].join('.').localeCompare(numbers[i].join('.'),undefined,{numeric:true})>0,releaseNotes[i].version);
  for(const release of releaseNotes)for(const item of release.items){assert(['new','improved','fixed','note'].includes(item.type));assert(item.en&&item.th);}
});
test('the last seen version survives a restart and a language change',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-notes-'));
  try{const first=new Preferences(dir);await first.init('en-US');await first.save({lastSeenVersion:'1.0.0'});await first.save({language:'th'});const again=new Preferences(dir);await again.init('en-US');assert.equal(again.value.lastSeenVersion,'1.0.0');assert.equal(again.value.language,'th');}
  finally{await fs.rm(dir,{recursive:true,force:true});}
});
