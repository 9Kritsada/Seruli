import {CLI_REJECTED} from './cli-errors.mjs';
export const topologyProfiles=[
 {id:'ios',name:'Cisco IOS / IOS XE',paging:'terminal length 0',protocols:{LLDP:'show lldp neighbors detail',CDP:'show cdp neighbors detail'}},
 {id:'nxos',name:'Cisco NX-OS',paging:'terminal length 0',protocols:{LLDP:'show lldp neighbors detail',CDP:'show cdp neighbors detail'}},
 {id:'cbs',name:'Cisco CBS / SG (LLDP summary)',paging:'terminal datadump',protocols:{LLDP:'show lldp neighbors'}},
 {id:'cx',name:'Aruba AOS-CX (LLDP summary)',paging:'no page',protocols:{LLDP:'show lldp neighbor-info'}},
 {id:'vrp',name:'Huawei VRP (LLDP)',paging:'screen-length 0 temporary',protocols:{LLDP:'display lldp neighbor'}},
 {id:'comware',name:'H3C / HPE Comware (LLDP)',paging:'screen-length disable',protocols:{LLDP:'display lldp neighbor-information verbose'}},
 {id:'mikrotik',name:'MikroTik RouterOS (MNDP/LLDP/CDP)',paging:'',protocols:{LLDP:'/ip neighbor print detail without-paging'}},
 {id:'ruijie',name:'Ruijie RGOS (experimental)',paging:'terminal length 0',protocols:{LLDP:'show lldp neighbors detail'}},
];
export const clean=(v,n=200)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,n):'';
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PORT_NAMES=[['twentyfivegigabitethernet','twe'],['twentyfivegige','twe'],['hundredgigabitethernet','hu'],['hundredgige','hu'],['fortygigabitethernet','fo'],['fivegigabitethernet','fi'],['twogigabitethernet','tw'],['ten-gigabitethernet','te'],['tengigabitethernet','te'],['xgigabitethernet','xge'],['gigabitethernet','gi'],['fastethernet','fa'],['port-channel','po'],['bridge-aggregation','bagg'],['eth-trunk','trunk'],['ethernet','eth']];
export function portKey(v){const s=clean(v).toLowerCase().replace(/\s+/g,''),long=PORT_NAMES.find(([name])=>s.startsWith(name));return long?long[1]+s.slice(long[0].length):s;}
/** Short interface name as switches write it: Twe1/0/1, Te1/1/1, Po1. */
export function portLabel(v){const key=portKey(v);return /^(twe|hu|fo|fi|tw|te|xge|gi|fa|po|bagg|trunk|eth)\d/.test(key)?key[0].toUpperCase()+key.slice(1):clean(v);}
export function validPort(v){const s=clean(v,100);if(!s||!/[\da-z]/i.test(s)||!/^[\w ./:()-]+$/.test(s))throw Error('Enter a valid interface / port ID.');return s;}
const mac=v=>{const s=clean(v).toLowerCase().replace(/[.:-]/g,'');return /^[a-f0-9]{12}$/.test(s)?s.match(/../g).join(':'):null;};
export const identity=n=>mac(n.chassis)?'mac:'+mac(n.chassis):n.addresses?.length?'ip:'+n.addresses.map(a=>a.toLowerCase()).sort().join(','):n.name?'name:'+n.name.toLowerCase():n.chassis?'chassis:'+n.chassis.toLowerCase():'';
const field=(text,pattern)=>clean(text.match(pattern)?.[1]||'');
function ips(text){return [...new Set([...text.matchAll(/(?:IPv[46](?:\s+address)?|IP(?:\s+address)?|Management(?:\s+address(?:\s+value)?)?)[ \t]*:[ \t]*([\da-f:.]+)/gi)].map(m=>m[1]).filter(v=>/^\d{1,3}(\.\d{1,3}){3}$/.test(v)?v.split('.').every(x=>Number(x)<=255):v.includes(':')&&/^[a-f\d:]+$/i.test(v)))].slice(0,8);}
function validIp(v){return /^\d{1,3}(\.\d{1,3}){3}$/.test(v)?v.split('.').every(x=>Number(x)<=255):v.includes(':')&&/^[a-f\d:]+$/i.test(v);}
export function parseNeighbors(input,protocol,profile='ios'){
 if(typeof input!=='string'||input.length>512*1024||!['LLDP','CDP'].includes(protocol))throw Error('Use LLDP/CDP output up to 512 KiB.');
 const text=input.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/\r\n?/g,'\n');if(CLI_REJECTED.test(text))throw Error('The CLI rejected this command. Previous topology was kept.');
 const zero=/Total (?:Neighbor Entries|(?:cdp )?entries displayed)[ \t]*:[ \t]*0\b/i.test(text)||/\bno (?:lldp |cdp )?neighbors(?: found| present)?\b/i.test(text)||((profile==='vrp'||profile==='comware')&&/\bhas 0 neighbor/i.test(text))||(profile==='mikrotik'&&!/^\s*\d+\s+/m.test(text)&&(/^\s*Flags:/im.test(text)||!text.trim()));let rows=[],blocks=0;
 if(protocol==='LLDP'&&profile==='cbs'){
  if(/Port\s+Device ID\s+Port ID\s+System Name/i.test(text))for(const line of text.split('\n')){const m=line.trim().match(/^(\S+)\s+([a-f\d:.-]{12,})\s+(\S+)\s+(\S+)\s+([A-Za-z,]+)\s+(\d+)\s*$/i);if(m){rows.push({localPort:m[1],chassis:m[2],remotePort:m[3],name:m[4],addresses:[],platform:'',evidence:line.trim()});blocks++;}}
 }else if(protocol==='LLDP'&&profile==='cx'){
  if(/LOCAL-PORT\s+CHASSIS-ID\s+PORT-ID/i.test(text))for(const line of text.split('\n')){const m=line.trim().match(/^(\S+)\s+([a-f\d:.-]{12,})\s+(\S+)\s+(.+?)\s+(\d+)\s+(.+)$/i);if(m){rows.push({localPort:m[1],chassis:m[2],remotePort:m[3],name:clean(m[6]),addresses:[],platform:'',evidence:line.trim()});blocks++;}}
 }else if(protocol==='LLDP'&&(profile==='vrp'||profile==='comware')){
  const portHeader=profile==='vrp'?/^(\S+)\s+has\s+(\d+)\s+neighbor\(s\)\s*:/i:/^LLDP neighbor-information of port\s+\d+\[([^\]]+)\]\s*:/i;
  const itemStart=/^(?:LLDP\s+)?Neighbor\s+index\s*:/i;
  let currentPort='',buffer=[];
  const flush=()=>{if(!buffer.length||!currentPort){buffer=[];return;}const block=buffer.map(line=>line.trim()).join('\n');buffer=[];blocks++;
   const n={localPort:currentPort,chassis:field(block,/^Chassis\s+ID[ \t]*:[ \t]*(.+)$/im),remotePort:field(block,/^Port\s+ID[ \t]*:[ \t]*(.+)$/im),name:field(block,/^System\s+name[ \t]*:[ \t]*(.+)$/im),platform:field(block,/^System\s+description[ \t]*:[ \t]*(.+)$/im)};
   if(n.localPort&&n.remotePort&&(n.name||n.chassis))rows.push({...n,addresses:ips(block),evidence:block.slice(0,2500)});
  };
  for(const line of text.split('\n')){const trimmed=line.trim(),head=trimmed.match(portHeader);if(head){flush();currentPort=clean(head[1],100);continue;}if(!currentPort)continue;if(itemStart.test(trimmed)){flush();buffer.push(line);}else if(buffer.length||/^Chassis\s+(?:type|ID)\s*:/i.test(trimmed))buffer.push(line);}flush();
 }else if(protocol==='LLDP'&&profile==='mikrotik'){
  let buffer=[];
  const flush=()=>{if(!buffer.length)return;const block=buffer.join('\n');buffer=[];
   const kv={};for(const m of block.matchAll(/([a-z0-9-]+)=("([^"]*)"|(\S+))/gi))kv[m[1].toLowerCase()]=clean(m[3]??m[4]??'');
   const localPort=clean((kv.interface||'').split(',')[0]),remotePort=clean(kv['interface-name']||kv['port-id']||''),chassis=clean(kv['mac-address']||''),name=clean(kv.identity||'');
   const addresses=[...new Set([kv.address4,kv.address,kv.address6].filter(v=>v&&validIp(v)))].slice(0,8);
   const platform=clean([kv.platform,kv.board].filter(Boolean).join(' '));
   // Phones and cameras often announce no port name; leave them out instead of rejecting the whole table.
   if(!remotePort)return;blocks++;
   if(localPort&&(name||chassis))rows.push({localPort,chassis,remotePort,name,addresses,platform,evidence:block.slice(0,2500)});
  };
  for(const line of text.split('\n')){if(/^\s*\d+\s+(?:[A-Z]+\s+)?[a-z0-9-]+=/.test(line)){flush();buffer.push(line);}else if(buffer.length&&line.trim())buffer.push(line);}flush();
 }else{
  const localStart=/^(?:Local (?:Intf|Interface|Port)(?: id)?|Interface)\s*:/i,chassisStart=/^Chassis (?:id|ID)\s*:/i;const localAt=text.search(/^(?:Local (?:Intf|Interface|Port)(?: id)?|Interface)\s*:/im),chassisAt=text.search(/^Chassis (?:id|ID)\s*:/im);const starts=protocol==='CDP'?/^Device[- ]ID\s*:/i:chassisAt>=0&&(localAt<0||chassisAt<localAt)?chassisStart:localStart;
  let buffer=[];const flush=()=>{if(!buffer.length)return;const block=buffer.join('\n');buffer=[];blocks++;let n;
   if(protocol==='CDP'){const local=block.match(/^(?:Interface|Local Interface|Local Intf)[ \t]*:[ \t]*([^,\n]+)/im);n={name:field(block,/^Device[- ]ID[ \t]*:[ \t]*(.+)$/im),chassis:'',localPort:clean(local?.[1]),remotePort:field(block,/(?:Port ID \(outgoing port\)|Port ID|Port id)[ \t]*:[ \t]*([^\n,]+)/i),platform:field(block,/^Platform[ \t]*:[ \t]*([^,\n]+)/im)};}
   else n={name:field(block,/^System Name[ \t]*:[ \t]*(.+)$/im),chassis:field(block,/^Chassis (?:id|ID)[ \t]*:[ \t]*(.+)$/im),localPort:field(block,/^(?:Local (?:Intf|Interface|Port)(?: id)?|Interface)[ \t]*:[ \t]*([^,\n]+)/im),remotePort:field(block,/^Port (?:id|ID)[ \t]*:[ \t]*(.+)$/im),platform:field(block,/^System Description[ \t]*:[ \t]*(.+)$/im)};
   if(n.localPort&&n.remotePort&&(n.name||n.chassis))rows.push({...n,addresses:ips(block),evidence:block.slice(0,2500)});
  };
  for(const line of text.split('\n')){if(starts.test(line.trim()))flush();if(buffer.length||starts.test(line.trim()))buffer.push(line);}flush();
 }
 const total=text.match(/Total (?:Neighbor Entries|(?:cdp )?entries displayed)[ \t]*:[ \t]*(\d+)\b/i),expected=total?Number(total[1]):null;
 if(rows.length>1000)throw Error('Maximum 1,000 neighbors per capture.');
 if(!rows.length&&!zero)throw Error('Unrecognized or incomplete neighbor output. Local and remote port IDs are required; previous topology was kept.');
 if(blocks>rows.length||(expected!==null&&expected!==rows.length&&!(profile==='cbs'&&rows.length>0)))throw Error('Some neighbor entries could not be parsed. Previous topology was kept.');
 const seen=new Set();rows=rows.map(n=>({...n,name:clean(n.name),chassis:clean(n.chassis),localPort:validPort(n.localPort),remotePort:validPort(n.remotePort),protocol})).filter(n=>{const key=[n.localPort,n.remotePort,identity(n)].join('|');if(seen.has(key))return false;seen.add(key);return true;});
 return {protocol,neighbors:rows,empty:rows.length===0};
}
export const deviceTypes=[{id:'switch',label:'Switches'},{id:'poe',label:'PoE switches'},{id:'router',label:'Routers'},{id:'firewall',label:'Firewalls'},{id:'camera',label:'Cameras / CCTV'},{id:'ap',label:'Access points'},{id:'server',label:'Servers'},{id:'endpoint',label:'Endpoints'},{id:'other',label:'Other / unclassified'},{id:'cloud',label:'Internet / WAN'}];
export function validDeviceType(v){if(!deviceTypes.some(t=>t.id===v))throw Error('Choose a device category.');return v;}
export function defaultDeviceType(role,fallback='other'){const v=clean(role).toLowerCase();return /poe/.test(v)&&!/camera|กล้อง/.test(v)?'poe':/switch|backbone/.test(v)?'switch':/camera|cctv|กล้อง/.test(v)?'camera':/router/.test(v)?'router':/firewall/.test(v)?'firewall':/internet|cloud|^wan$/.test(v)?'cloud':/access point|^ap$/.test(v)?'ap':/server|nvr/.test(v)?'server':/endpoint|computer|printer|phone|pc$/.test(v)?'endpoint':fallback;}
export function emptyTopology(siteId){return {siteId,visits:[],captures:[],positions:[],bindings:[],manualLinks:[],endpoints:[],nodeSettings:[],view:{hiddenTypes:[],hiddenNodes:[]},rootId:''};}
function deviceEndpoint(site,doc,id){if(typeof id==='string'&&id.startsWith('endpoint:')){const e=doc.endpoints?.find(e=>'endpoint:'+e.id===id);if(!e)throw Error('Endpoint is not in this Site.');return {...e,id,address:e.address};}return hostEndpoint(site,id);}
function nodeExists(site,doc,id){return typeof id==='string'&&(id.startsWith('host:')?site.hosts.some(h=>'host:'+h.id===id):id.startsWith('endpoint:')?(doc.endpoints||[]).some(e=>'endpoint:'+e.id===id):graphForSite(site,doc,true,{unfiltered:true}).nodes.some(n=>n.id===id));}
export function portMapForNode(graph,id,{portCount=0,portPrefix='Gi1/0/'}={}){
 const ports=new Map();for(let i=1;i<=Math.min(128,Math.max(0,portCount));i++){const name=portPrefix+i;ports.set(portKey(name),{name,connections:[],modeled:true});}
 for(const e of graph.edges){if(e.a!==id&&e.b!==id)continue;const fromA=e.a===id,name=fromA?e.portA:e.portB,key=portKey(name);if(!ports.has(key))ports.set(key,{name,connections:[],modeled:false});const peer=graph.nodes.find(n=>n.id===(fromA?e.b:e.a));ports.get(key).connections.push({edgeId:e.id,peerId:peer?.id,peerName:peer?.name||'Unknown',peerPort:fromA?e.portB:e.portA,protocols:e.protocols,bothEnds:e.bothEnds,speed:e.speed});}
 return [...ports.values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
}

export function validSpeed(v){if(!['','100M','1G','10G','25G','40G','100G'].includes(v))throw Error('Unsupported link speed.');return v;}
function hostEndpoint(site,id){const h=site.hosts.find(h=>h.id===id);if(!h)throw Error('Device is not in this Site.');return h;}
export function applyTopologyChange(doc,site,change){
 const next=structuredClone(doc||emptyTopology(site.id));if(next.siteId!==site.id)throw Error('Topology belongs to another Site.');
 next.endpoints??=[];next.nodeSettings??=[];next.view??={hiddenTypes:[],hiddenNodes:[]};
 if(change.type==='endpoint'){const id=clean(change.id)||crypto.randomUUID(),existing=next.endpoints.find(e=>e.id===id),name=clean(change.name),address=clean(change.address,253);if(!name)throw Error('Enter an endpoint name.');if(address&&/\s/.test(address))throw Error('Enter an IP address or hostname without spaces.');const item={id,name,address,deviceType:validDeviceType(change.deviceType),note:clean(change.note,1000)};if(!existing&&next.endpoints.length>=1000)throw Error('Maximum 1,000 endpoints per Site.');next.endpoints=next.endpoints.filter(e=>e.id!==id);next.endpoints.push(item);if(existing){const nodeId='endpoint:'+id;for(const link of next.manualLinks){if(link.a===nodeId&&link.addressA===existing.address)link.addressA=address;if(link.b===nodeId&&link.addressB===existing.address)link.addressB=address;}for(const setting of next.nodeSettings)if(setting.id===nodeId&&setting.address===existing.address){setting.address=address;setting.deviceType=item.deviceType;}}}
 else if(change.type==='delete-endpoint'){const id=clean(change.id),nodeId='endpoint:'+id;next.endpoints=next.endpoints.filter(e=>e.id!==id);next.manualLinks=next.manualLinks.filter(l=>l.a!==nodeId&&l.b!==nodeId);next.nodeSettings=next.nodeSettings.filter(n=>n.id!==nodeId);next.positions=next.positions.filter(p=>p.id!==nodeId);next.view.hiddenNodes=next.view.hiddenNodes.filter(n=>n!==nodeId);}
 else if(change.type==='node-settings'){if(!nodeExists(site,next,change.id))throw Error('Device is not in this Site.');const count=Number(change.portCount||0),prefix=clean(change.portPrefix||'Gi1/0/',80);if(!Number.isInteger(count)||count<0||count>128)throw Error('Port count must be 0–128.');validPort(prefix+'1');const node=graphForSite(site,next,true,{unfiltered:true}).nodes.find(n=>n.id===change.id);next.nodeSettings=next.nodeSettings.filter(n=>n.id!==change.id);if(next.nodeSettings.length>=5000)throw Error('Maximum 5,000 device views.');next.nodeSettings.push({id:change.id,address:node.address,deviceType:validDeviceType(change.deviceType),portCount:count,portPrefix:prefix});const endpoint=next.endpoints.find(e=>'endpoint:'+e.id===change.id);if(endpoint)endpoint.deviceType=change.deviceType;}
 else if(change.type==='view'){if(!Array.isArray(change.hiddenTypes)||!Array.isArray(change.hiddenNodes)||change.hiddenTypes.length>deviceTypes.length||change.hiddenNodes.length>5000)throw Error('Invalid topology visibility.');next.view={hiddenTypes:[...new Set(change.hiddenTypes.map(validDeviceType))],hiddenNodes:[...new Set(change.hiddenNodes.map(v=>{if(typeof v!=='string'||!v||v.length>1000)throw Error('Invalid hidden device.');return v;}))]};}
 else if(change.type==='layout'){if(!Array.isArray(change.positions)||change.positions.length>3000)throw Error('Invalid topology layout.');next.positions=change.positions.map(p=>{if(!clean(p.id,1000)||![p.x,p.y].every(v=>Number.isFinite(v)&&v>=0&&v<=100000))throw Error('Invalid diagram position.');return {id:clean(p.id,1000),x:Math.round(p.x),y:Math.round(p.y)};});next.rootId=clean(change.rootId,1000);next.layoutVersion=2;}
 else if(change.type==='bind'){const h=hostEndpoint(site,change.hostId),key=clean(change.key,1000);if(!key)throw Error('Neighbor identity is required.');next.bindings=next.bindings.filter(b=>b.key!==key);next.bindings.push({key,hostId:h.id,address:h.address});}
 else if(change.type==='manual'){const a=deviceEndpoint(site,next,change.a),b=deviceEndpoint(site,next,change.b);if(a.id===b.id)throw Error('Choose two different devices.');const item={id:clean(change.id)||crypto.randomUUID(),a:a.id,b:b.id,addressA:a.address,addressB:b.address,portA:validPort(change.portA),portB:validPort(change.portB),speed:validSpeed(change.speed||''),note:clean(change.note,1000),updatedAt:new Date().toISOString()};next.manualLinks=next.manualLinks.filter(l=>l.id!==item.id);if(next.manualLinks.length>=2000)throw Error('Maximum 2,000 manual links per Site.');next.manualLinks.push(item);}
 else if(change.type==='delete-manual')next.manualLinks=next.manualLinks.filter(l=>l.id!==change.id);
 else throw Error('Unsupported topology change.');return next;
}
export function applyCapture(doc,site,capture){const h=hostEndpoint(site,capture.hostId);if(h.address!==capture.address)throw Error('Device address changed. Collect again.');if(!['LLDP','CDP'].includes(capture.protocol)||!Array.isArray(capture.neighbors)||capture.neighbors.length>1000)throw Error('Invalid topology capture.');const next=structuredClone(doc||emptyTopology(site.id));const old=next.captures.find(c=>c.hostId===h.id&&c.protocol===capture.protocol);if(old&&old.capturedAt>capture.capturedAt)throw Error('A newer collection is already saved.');next.captures=next.captures.filter(c=>c.hostId!==h.id||c.protocol!==capture.protocol);next.captures.push(capture);return next;}
const ipv4=a=>/^\d{1,3}(\.\d{1,3}){3}$/.test(a)&&a!=='0.0.0.0'&&!a.startsWith('127.')&&!a.startsWith('169.254.');
const macName=v=>/^([0-9a-f]{12}|([0-9a-f]{4}\.){2}[0-9a-f]{4}|([0-9a-f]{2}[:-]){5}[0-9a-f]{2})$/i.test(v||'');
const platformName=v=>clean(v,80).replace(/\s*\(PID:.*$/i,'').replace(/^cisco\s+/i,'');
function platformType(model){const v=String(model||'').toUpperCase();return /AIR-|AXI|AXE|C91\d\d|CW91|RG-AP|\bUAP|\bU[67]-/.test(v)?'ap':/\b(ISR|ASR|CCR)\d|\bRB\d/.test(v)?'router':/\b(ASA|FPR|FGT)\d?|FORTIGATE/.test(v)?'firewall':/C[1-9]\d{3}|WS-C|\bN[1-9]K|\bCBS\d|\bSG\d|\bCRS\d|RG-S\d|HUAWEI|COMWARE|H3C/.test(v)?'switch':'';}
/** LLDP and CDP describe one neighbor differently (MAC versus IP), so join their records before drawing. */
function neighborGroups(captures){
  const records=captures.flatMap(c=>c.neighbors.filter(identity).map(n=>({c,n}))),parent=records.map((_,i)=>i),macs=records.map(({n})=>new Set(mac(n.chassis)?[mac(n.chassis)]:[]));
  const find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;};
  const join=(a,b)=>{const x=find(a),y=find(b);if(x===y||(macs[x].size&&macs[y].size&&![...macs[x]].some(m=>macs[y].has(m))))return;parent[y]=x;for(const m of macs[y])macs[x].add(m);};
  const byKey=new Map(),bySlot=new Map();
  records.forEach(({c,n},i)=>{
    for(const key of [mac(n.chassis),...(n.addresses||[]).filter(ipv4)].filter(Boolean)){if(byKey.has(key))join(byKey.get(key),i);else byKey.set(key,i);}
    // The same device port seeing the same remote port through both protocols is one neighbor.
    const slot=[c.hostId,portKey(n.localPort),portKey(n.remotePort)].join('|'),others=bySlot.get(slot)||[];
    for(const other of others)if(records[other].c.protocol!==c.protocol)join(other,i);
    bySlot.set(slot,[...others,i]);
  });
  const groups=new Map();records.forEach((record,i)=>{const root=find(i);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(record);});
  return [...groups.values()];
}
export function graphForSite(site,doc=emptyTopology(site.id),includeAll=false,{unfiltered=false}={}){
 const hosts=site.hosts,known=new Map(hosts.map(h=>[h.id,h])),captures=doc.captures.filter(c=>known.get(c.hostId)?.address===c.address),visits=doc.visits.filter(v=>known.get(v.hostId)?.address===v.address),nodes=new Map(),edges=new Map(),warnings=[];
 const nodeFor=h=>{const id='host:'+h.id;if(!nodes.has(id))nodes.set(id,{id,hostId:h.id,name:h.name,address:h.address,group:site.groups?.find(g=>g.id===h.groupId)?.name||'',groupOrder:site.groups?.findIndex(g=>g.id===h.groupId)??-1,model:clean(h.role,60),visited:visits.some(v=>v.hostId===h.id),collected:captures.some(c=>c.hostId===h.id),key:'',kind:'known'});return id;};
 const resolve=records=>{
  const list=records.map(r=>r.n),identities=[...new Set(list.map(identity))].sort((a,b)=>Number(b.startsWith('mac:'))-Number(a.startsWith('mac:'))||a.localeCompare(b));
  const binding=doc.bindings.find(b=>identities.includes(b.key)&&known.get(b.hostId)?.address===b.address);if(binding)return nodeFor(known.get(binding.hostId));
  const addresses=[...new Set(list.flatMap(n=>n.addresses||[]))].sort((a,b)=>Number(ipv4(b))-Number(ipv4(a))),names=[...new Set(list.map(n=>clean(n.name)).filter(Boolean))].sort((a,b)=>Number(macName(a))-Number(macName(b)));
  const byIP=hosts.filter(h=>addresses.some(a=>a.toLowerCase()===h.address.toLowerCase()));if(byIP.length===1)return nodeFor(byIP[0]);
  const wanted=[...names,...list.map(n=>clean(n.chassis))].map(v=>v.toLowerCase()).filter(Boolean),byName=hosts.filter(h=>wanted.includes(h.name.toLowerCase())||captures.some(c=>c.hostId===h.id&&c.hostname&&wanted.includes(c.hostname.toLowerCase())));
  if(!byIP.length&&byName.length===1)return nodeFor(byName[0]);
  const key=identities[0],id='neighbor:'+key,label=names[0]||list.find(n=>n.chassis)?.chassis||'Unknown neighbor';
  if(!nodes.has(id))nodes.set(id,{id,key,name:label,address:addresses.filter(ipv4).join(', ')||addresses[0]||'',group:'',visited:false,collected:false,kind:'neighbor',
   // Settings saved before records were joined may use any of the older IDs and address strings.
   aliases:identities.map(v=>'neighbor:'+v),addressAliases:list.map(n=>(n.addresses||[]).join(', '))});
  if(byIP.length>1||byName.length>1)warnings.push('Ambiguous neighbor: '+label);return id;
 };
 const add=(a,b,pa,pb,source)=>{if(a===b){warnings.push('Self-neighbor skipped. Verify device identity: '+a);return;}let aa=a,bb=b,paa=pa,pbb=pb;if([a,portKey(pa)].join('|')>[b,portKey(pb)].join('|')){[aa,bb]=[b,a];[paa,pbb]=[pb,pa];}const id=JSON.stringify([aa,portKey(paa),bb,portKey(pbb)]);if(!edges.has(id))edges.set(id,{id,a:aa,b:bb,portA:paa,portB:pbb,evidence:[],speed:'',manualIds:[]});const edge=edges.get(id);edge.evidence.push(source);if(source.manual){edge.manualIds.push(source.manual.id);if(source.manual.speed)edge.speed=source.manual.speed;}};
 if(includeAll)hosts.forEach(nodeFor);visits.forEach(v=>nodeFor(known.get(v.hostId)));
 for(const c of captures)nodeFor(known.get(c.hostId));
 for(const records of neighborGroups(captures)){const to=resolve(records),node=nodes.get(to),platform=records.map(r=>platformName(r.n.platform)).find(v=>v&&v.length<=40);if(platform)node.model=platform;
  for(const {c,n} of records)add(nodeFor(known.get(c.hostId)),to,n.localPort,n.remotePort,{protocol:c.protocol,sourceHostId:c.hostId,capturedAt:c.capturedAt,source:c.source,evidence:n.evidence});}
 const endpointNodes=new Map((doc.endpoints||[]).map(e=>['endpoint:'+e.id,{id:'endpoint:'+e.id,endpointId:e.id,name:e.name,address:e.address,group:'',visited:false,collected:false,kind:'endpoint',deviceType:e.deviceType,note:e.note}]));
 for(const [id,n] of endpointNodes)nodes.set(id,n);
 const linkNode=id=>endpointNodes.has(id)?endpointNodes.get(id):known.has(id)?{id:'host:'+id,address:known.get(id).address}:null;
 for(const l of doc.manualLinks){const a=linkNode(l.a),b=linkNode(l.b);if(!a||!b||a.address!==l.addressA||b.address!==l.addressB)continue;if(known.has(l.a))nodeFor(known.get(l.a));if(known.has(l.b))nodeFor(known.get(l.b));add(a.id,b.id,l.portA,l.portB,{protocol:'Manual',capturedAt:l.updatedAt,manual:l});}
 for(const n of nodes.values()){
  const ids=[n.id,...(n.aliases||[])],settings=(doc.nodeSettings||[]).find(v=>ids.includes(v.id)&&(v.address===n.address||n.addressAliases?.includes(v.address)));
  const role=known.get(n.hostId)?.role,fallback=platformType(n.model)||(n.kind==='known'?(/poe/i.test(n.name)?'poe':'switch'):'other');
  n.deviceType=settings?.deviceType||n.deviceType||(fallback==='switch'&&/poe/i.test(n.name)?'poe':defaultDeviceType(role,fallback));n.portCount=settings?.portCount||0;n.portPrefix=settings?.portPrefix||'Gi1/0/';
 }
 const hidden=doc.view?.hiddenNodes||[];
 const visibleNodes=[...nodes.values()].filter(n=>unfiltered||(!(doc.view?.hiddenTypes||[]).includes(n.deviceType)&&![n.id,...(n.aliases||[])].some(id=>hidden.includes(id)))),visibleIds=new Set(visibleNodes.map(n=>n.id));
 return {siteId:site.id,name:site.name,location:site.location||'',nodes:visibleNodes,totalNodes:nodes.size,filtered:visibleNodes.length<nodes.size,edges:[...edges.values()].filter(e=>visibleIds.has(e.a)&&visibleIds.has(e.b)).map(e=>({...e,protocols:[...new Set(e.evidence.map(r=>r.protocol))],bothEnds:new Set(e.evidence.map(r=>r.sourceHostId).filter(Boolean)).size>1})),warnings:[...new Set(warnings)],captures,visits};
}
