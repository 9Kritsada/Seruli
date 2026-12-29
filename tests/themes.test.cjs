const test=require('node:test'),assert=require('node:assert/strict');
const palettes=require('../shared/palettes.json'),appearance=require('../shared/appearance.json');
const luminance=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[0.2126,0.7152,0.0722][i],0);
const contrast=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((m,n)=>n-m);return (x+0.05)/(y+0.05);};

test('every theme is registered once and stays readable',()=>{
  assert.deepEqual(appearance.themes,palettes.map(p=>p[0]));
  assert.equal(new Set(palettes.map(p=>p[0])).size,palettes.length);
  assert.equal(new Set(palettes.map(p=>p[1])).size,palettes.length);
  for(const [id,,bg,fg,...rest] of palettes){
    const light=rest[8]===true,[accent,ip,green,red,yellow,blue,,muted]=rest;
    assert(contrast(fg,bg)>=5,id+' text');
    for(const [name,colour] of Object.entries({accent,ip,green,red,yellow,blue,muted}))assert(contrast(colour,bg)>=4.4,id+' '+name);
    assert.equal(luminance(bg)>0.5,light,id+' light flag');
  }
});
