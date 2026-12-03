// Analyze rendered text only; never add escape sequences to device output or logs.
export function networkTokens(text) {
  const found=[];
  function add(regex,kind,valid=()=>true){for(const match of text.matchAll(regex)){if(valid(match[0]))found.push({start:match.index,end:match.index+match[0].length,kind,text:match[0]});}}
  add(/(?<![\w.:])(?:\d{1,3}\.){3}\d{1,3}(?:\/(?:\d{1,3}))?(?![\w.])/g,'ip',value=>{const [ip,prefix]=value.split('/');return ip.split('.').every(octet=>Number(octet)<=255)&&(prefix===undefined||Number(prefix)<=32);});
  add(/(?<![\w:])(?:[\da-f]{2}:){5}[\da-f]{2}(?![\w:])|(?<![\w.])(?:[\da-f]{4}\.){2}[\da-f]{4}(?![\w.])/gi,'mac');
  add(/(?<![\w:])(?:[\da-f]{0,4}:){2,}[\da-f:.]*(?:%[\w.-]+)?(?:\/\d{1,3})?(?![\w:])/gi,'ip',value=>{
    const [ip,prefix]=value.split('/');if(prefix!==undefined&&Number(prefix)>128)return false;
    try{return Boolean(new URL(`http://[${ip.split('%')[0]}]/`).hostname);}catch{return false;}
  });
  add(/\b(?:TenGigabitEthernet|TwentyFiveGigE|FortyGigabitEthernet|HundredGigE|GigabitEthernet|FastEthernet|Ethernet|Port-channel|Loopback|Vlan|Te|Gi|Fa|Eth|Po)\d+(?:[/.:-]\d+)*\b/gi,'interface');
  add(/\b(?:administratively down|down|failed|failure|error|denied|unreachable|invalid|shutdown)\b/gi,'error');
  add(/\b(?:up|connected|success|enabled|established)\b/gi,'success');
  // Prefer MAC over IPv6 when an address could be read as both.
  return found.sort((a,b)=>a.start-b.start||(a.kind==='mac'?-1:b.kind==='mac'?1:b.end-a.end)).filter((token,index,list)=>!list.slice(0,index).some(prev=>prev.start<=token.start&&prev.end>token.start));
}

export function attachHighlights(term,getSettings,getTheme) {
  let pending=0,disposed=false,decorations=[];
  const clear=()=>{for(const {decoration,marker} of decorations){decoration.dispose();marker.dispose();}decorations=[];};
  function paint(){
    pending=0;clear();
    if(disposed||!getSettings().highlight||!term.element||term.element.closest('[hidden]'))return;
    const buffer=term.buffer.active;
    if(buffer.type!=='normal')return;
    const colors=getTheme().semantic;
    const start=Math.max(0,buffer.viewportY-1),end=Math.min(buffer.length,buffer.viewportY+term.rows+1);
    for(let row=start;row<end;row++){
      const line=buffer.getLine(row);if(!line)continue;
      let text='',cells=[];
      for(let x=0;x<line.length;x++){
        const cell=line.getCell(x);if(!cell||cell.getWidth()===0)continue;
        const chars=cell.getChars()||' ';
        for(let j=0;j<chars.length;j++)cells.push(x);
        text+=chars;
      }
      for(const token of networkTokens(text)){
        const x=cells[token.start],last=cells[token.end-1];if(x===undefined||last===undefined||x>=term.cols)continue;
        const marker=term.registerMarker(row-buffer.baseY-buffer.cursorY);if(!marker)continue;
        const decoration=term.registerDecoration({marker,x,width:Math.min(term.cols-x,last-x+1),foregroundColor:colors[token.kind],layer:'top'});
        if(!decoration){marker.dispose();continue;}
        decoration.onRender(element=>{element.dataset.networkToken=token.kind;element.title=token.text;});
        decorations.push({decoration,marker});
      }
    }
  }
  function refresh(){if(!pending&&!disposed)pending=requestAnimationFrame(paint);}
  const listeners=[term.onWriteParsed(refresh),term.onScroll(refresh),term.onResize(refresh)];
  return {refresh,dispose(){disposed=true;cancelAnimationFrame(pending);listeners.forEach(l=>l.dispose());clear();}};
}
