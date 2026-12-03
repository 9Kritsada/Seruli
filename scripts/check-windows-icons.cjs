const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),PE=require('pe-library'),ResEdit=require('resedit');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const ico=ResEdit.Data.IconFile.from(fs.readFileSync('assets/icon.ico'));
const expected=new Set(ico.icons.map(item=>hash(Buffer.from(item.data.bin))));
for(const file of process.argv.slice(2)){
 const exe=PE.NtExecutable.from(fs.readFileSync(file),{ignoreCert:true}),res=PE.NtExecutableResource.from(exe),groups=ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
 assert.ok(groups.length,'No icon group in '+file);
 const first=groups[0],items=first.getIconItemsFromEntries(res.entries);
 const matched=items.filter(item=>item.bin&&expected.has(hash(Buffer.from(item.bin))));
 assert.ok(matched.length,'Primary executable icon does not contain Seruli artwork: '+file);
 assert.ok(items.some(item=>item.width>=32),'Missing useful icon sizes: '+file);
 console.log(`PASS Seruli primary icon: ${file} (${matched.length} matching frames, group ${first.id})`);
}
