// Top-down network diagram used by both the screen and the SVG/PNG exports.
import {esc,portKey,portLabel,deviceTypes} from './topology.mjs';

export const NODE_W=170,NODE_H=116;
const GAP_X=28,GAP_Y=88,HEAD=128,MARGIN=44,GRID_GAP=26,GRID_AFTER=5,ICON_MID=26;
const plain=key=>key,LEAF_WRAP=12;
const END_DEVICES=['ap','camera','endpoint','server','other'],HALF={router:30,camera:40,ap:40,server:34,endpoint:30,cloud:46,other:36};
/** Numeric order of interface names: 1/0/2 comes before 1/0/10. */
const portNumbers=v=>(portKey(v).match(/\d+/g)||[]).map(Number);
const comparePorts=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){const d=(a[i]??-1)-(b[i]??-1);if(d)return d;}return 0;};
/** How likely a device is to sit high up: chassis and aggregation models, core names, and not using its uplink module. */
function coreScore(n,edges,byId){
  const model=String(n.model||'').toUpperCase();let score=/C9[456]\d\d|C6[58]\d\d|\bN7K/.test(model)?40:/C9300X-(12|24)Y|\bN9K/.test(model)?20:0;
  score+=/core/i.test(n.name)?10:/dist|gateway|(^|[-_ ])gw([-_ ]|$)/i.test(n.name)?6:/(^|[-_ ])(as|acc|access|poe)([-_ ]|\d|$)/i.test(n.name)?-10:0;
  const uplink=v=>/^(te|gi|twe|hu|fo|fi|tw)\d+\/1\/\d+$/.test(portKey(v)),switches=new Set();let below=false;
  for(const e of edges){const mine=e.a===n.id?e.portA:e.b===n.id?e.portB:null;if(mine===null)continue;const otherId=e.a===n.id?e.b:e.a,theirs=e.a===n.id?e.portB:e.portA;if(!isSwitch(byId.get(otherId)?.deviceType)&&!['router','firewall'].includes(byId.get(otherId)?.deviceType))continue;switches.add(otherId);if(uplink(mine)&&!uplink(theirs))below=true;}
  return score-(below?15:0)+Math.min(9,switches.size);
}

/** Every word drawn on the diagram, so the screen and both exports can be translated alike. */
export function diagramLabels(tr=plain,locale){
  return {
    locale,
    title:tr('Network diagram'),note:tr('Saved snapshots, not live link status'),manual:tr('Added manually'),allManual:tr('All links added by hand'),unknown:tr('Speed not recorded'),recorded:tr('{speed} (entered by hand)'),parallel:tr('Parallel links'),aggregation:tr('Port channel'),
    filtered:tr('Filtered view'),unlinked:tr('Not connected yet'),counts:tr('{devices} devices · {links} links'),latest:tr('Latest collection: {time}'),none:tr('No neighbor capture'),noIp:tr('IP not recorded'),
    types:Object.fromEntries(deviceTypes.map(t=>[t.id,tr(t.label)])),
  };
}

const byName=(a,b)=>(a.groupOrder??-1)-(b.groupOrder??-1)||(a.group||'').localeCompare(b.group||'',undefined,{numeric:true})||a.name.localeCompare(b.name,undefined,{numeric:true})||a.id.localeCompare(b.id);
const TIER={cloud:0,router:1,firewall:2};
const isSwitch=type=>type==='switch'||type==='poe';

export function layoutGraph(graph,rootId,positions=[]){
  const nodes=[...graph.nodes].sort(byName),byId=new Map(nodes.map(n=>[n.id,n])),adj=new Map(nodes.map(n=>[n.id,new Set()]));
  for(const e of graph.edges){if(byId.has(e.a)&&byId.has(e.b)&&e.a!==e.b){adj.get(e.a).add(e.b);adj.get(e.b).add(e.a);}}
  const degree=n=>adj.get(n.id).size;
  // The top device: the chosen one, then Internet, router or firewall, then the most core-like switch.
  const scores=new Map(nodes.map(n=>[n.id,coreScore(n,graph.edges,byId)]));
  const rank=n=>[n.id===rootId?0:1,TIER[n.deviceType]??(isSwitch(n.deviceType)?3:4),-scores.get(n.id)];
  const candidates=nodes.filter(degree).sort((a,b)=>{const x=rank(a),y=rank(b);return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]||byName(a,b);});
  const portTo=(from,to)=>graph.edges.filter(e=>(e.a===from&&e.b===to)||(e.b===from&&e.a===to)).map(e=>portNumbers(e.a===from?e.portA:e.portB)).sort(comparePorts)[0]||[];
  const parent=new Map(),depth=new Map(),children=new Map(),roots=[];
  for(const root of candidates){
    if(depth.has(root.id))continue;roots.push(root.id);depth.set(root.id,0);const queue=[root.id];
    for(let i=0;i<queue.length;i++){const id=queue[i];children.set(id,[]);for(const other of [...adj.get(id)].map(v=>byId.get(v)).sort((a,b)=>comparePorts(portTo(id,a.id),portTo(id,b.id))||byName(a,b)))if(!depth.has(other.id)){depth.set(other.id,depth.get(id)+1);parent.set(other.id,id);children.get(id).push(other.id);queue.push(other.id);}}
  }
  // Switches stay in one row in the parent's port order; its APs, cameras and endpoints stack in a column.
  const blocks=new Map(),side=new Set();
  const blocksFor=id=>{
    if(blocks.has(id))return blocks.get(id);
    const floors=new Map();for(const k of children.get(id)||[]){const group=byId.get(k).group||'';if(!floors.has(group))floors.set(group,[]);floors.get(group).push(k);}
    const list=[],stackOf=(kids,columns)=>{kids.forEach(k=>side.add(k));list.push({stack:kids,columns,width:columns*(NODE_W+GRID_GAP)});};
    for(const kids of floors.values()){
      const leaf=k=>!children.get(k).length&&degree(byId.get(k))===1,ends=kids.filter(k=>leaf(k)&&END_DEVICES.includes(byId.get(k).deviceType)),leaves=kids.filter(k=>leaf(k)&&!ends.includes(k));
      const wrap=leaves.length>LEAF_WRAP,stacked=ends.length>1;
      list.push(...kids.filter(k=>!(wrap&&leaves.includes(k))&&!(stacked&&ends.includes(k))).map(k=>({id:k,width:widthOf(k)})));
      if(wrap)stackOf(leaves,Math.min(8,Math.ceil(Math.sqrt(leaves.length))+1));
      if(stacked)stackOf(ends,Math.ceil(ends.length/8));
    }
    blocks.set(id,list);return list;
  };
  const widths=new Map();
  const widthOf=id=>{if(!widths.has(id))widths.set(id,Math.max(NODE_W,blocksFor(id).reduce((sum,b)=>sum+b.width,0)+GAP_X*Math.max(0,blocksFor(id).length-1)));return widths.get(id);};
  // Deepest first, so very long chains do not recurse deeply.
  for(const id of [...depth.keys()].sort((a,b)=>depth.get(b)-depth.get(a)))widthOf(id);
  const natural=new Map(),yOf=d=>HEAD+d*(NODE_H+GAP_Y);
  let left=MARGIN,bottom=HEAD;
  for(const root of roots){
    const stack=[[root,left]];
    while(stack.length){
      const [id,at]=stack.pop(),list=blocksFor(id),total=widthOf(id),inner=list.reduce((sum,b)=>sum+b.width,0)+GAP_X*Math.max(0,list.length-1);
      let x=at+(total-inner)/2;const centres=[],solid=list.some(b=>!b.stack);
      for(const block of list){
        if(block.stack){
          const start=yOf(depth.get(id)+1);
          block.stack.forEach((k,i)=>{const column=i%block.columns,row=Math.floor(i/block.columns);natural.set(k,{id:k,x:Math.round(x+GRID_GAP+column*(NODE_W+GRID_GAP)),y:start+row*(NODE_H+24)});});
          if(!solid)centres.push(x+block.width/2);
        }
        else{stack.push([block.id,x]);centres.push(x+block.width/2);}
        x+=block.width+GAP_X;
      }
      const centre=centres.length?(centres[0]+centres.at(-1))/2:at+total/2;
      natural.set(id,{id,x:Math.round(centre-NODE_W/2),y:yOf(depth.get(id))});
    }
    left+=widthOf(root)+GAP_X*3;
  }
  for(const p of natural.values())bottom=Math.max(bottom,p.y+NODE_H);
  const unlinked=nodes.filter(n=>!degree(n));
  let unlinkedY=0;
  if(unlinked.length){
    const columns=Math.max(4,Math.floor((Math.max(left,900)-MARGIN*2)/(NODE_W+GAP_X)));unlinkedY=roots.length?bottom+66:HEAD+24;
    unlinked.forEach((n,i)=>natural.set(n.id,{id:n.id,x:MARGIN+(i%columns)*(NODE_W+GAP_X),y:unlinkedY+Math.floor(i/columns)*(NODE_H+22)}));
  }
  // Centre a small diagram under the title instead of leaving it against the left edge.
  if(natural.size){const xs=[...natural.values()].map(p=>p.x),shift=Math.round((940-(Math.max(...xs)+NODE_W-Math.min(...xs)))/2-Math.min(...xs));if(shift>0)for(const p of natural.values())p.x+=shift;}
  const saved=new Map(positions.filter(p=>typeof p.id==='string'&&[p.x,p.y].every(v=>Number.isFinite(v)&&v>=0&&v<=100000)).map(p=>[p.id,p]));
  const taken=nodes.map(n=>saved.get(n.id)).filter(Boolean),hits=(a,b)=>Math.abs(a.x-b.x)<NODE_W&&Math.abs(a.y-b.y)<NODE_H;
  const points=nodes.map(n=>{
    if(saved.has(n.id))return saved.get(n.id);const point={...natural.get(n.id)};
    if(saved.size){while(taken.some(other=>hits(point,other)))point.x+=NODE_W+GAP_X;taken.push(point);}
    return point;
  });
  return {positions:points,types:new Map(nodes.map(n=>[n.id,n.deviceType])),rootId:roots[0]||'',parents:parent,side,unlinked:new Set(unlinked.map(n=>n.id)),unlinkedY,width:Math.max(940,...points.map(p=>p.x+NODE_W+MARGIN)),height:Math.max(460,...points.map(p=>p.y+NODE_H+70))};
}

/** Saved positions from the old left-to-right diagram would scramble this one. */
export const savedPositions=doc=>doc?.layoutVersion===2?doc.positions||[]:[];

const shorten=(text,max)=>{const value=String(text??'');if(value.length<=max)return value;const tail=Math.ceil(max*.55);return value.slice(0,max-tail-1)+'…'+value.slice(-tail);};
const ACCENT={switch:'#1a73e8',poe:'#00838f',router:'#475569',firewall:'#c2410c',camera:'#15803d',ap:'#0e7490',server:'#6d28d9',endpoint:'#334155',cloud:'#1f2937',other:'#64748b'};
// XML exports reject a repeated attribute, so the corner radius is its own argument.
const rect=(x,y,w,h,fill,radius=2,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" ${extra}/>`;
const chassis=accent=>rect(0,4,128,44,'#1f2328',7,'stroke="#0b0d10"')+rect(0,4,7,44,accent);
/** Original device drawings on a 128 × 52 canvas. */
function deviceIcon(type,name=''){
  // Switches named for CCTV are tinted green so the camera network stands out; the type is unchanged.
  const accent=isSwitch(type)&&/cctv/i.test(name)?ACCENT.camera:ACCENT[type]||ACCENT.other;
  if(type==='poe'){let ports='';for(let row=0;row<2;row++)for(let i=0;i<8;i++)ports+=rect(16+i*9+(i>3?5:0),15+row*13,7,9,'#e8eaed');return chassis(accent)+ports+rect(97,13,25,27,accent,5)+'<path d="M111 16l-8 12h6l-2 9 8-12h-6z" fill="#fff"/>';}
  if(type==='switch'){let ports='';for(let row=0;row<2;row++)for(let i=0;i<8;i++)ports+=rect(16+i*9+(i>3?5:0),15+row*13,7,9,'#e8eaed');return chassis(accent)+ports+`<path d="M99 19h7l10 14h6M99 33h7l10-14h6m-4-4 4 4-4 4m0 6 4 4-4 4" fill="none" stroke="${accent===ACCENT.camera?'#81c995':'#8ab4f8'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;}
  if(type==='router')return `<path d="M34 16v20c0 8 13 14 30 14s30-6 30-14V16" fill="#3c4043" stroke="#111" stroke-width="1.5"/><ellipse cx="64" cy="16" rx="30" ry="13" fill="#5f6368" stroke="#111" stroke-width="1.5"/><path d="M46 16h12m-4-4 4 4-4 4M82 16H70m4-4-4 4 4 4M64 6v6m-3-3 3 3 3-3M64 27v-6m-3 3 3-3 3 3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="52" cy="40" r="2.5" fill="#81c995"/><circle cx="62" cy="42" r="2.5" fill="#8ab4f8"/>`;
  if(type==='firewall')return chassis(accent)+rect(18,12,56,28,'#c2410c')+'<path d="M18 21h56M18 31h56M36 12v9m20-9v9M27 21v10m20-10v10m20-10v10M36 31v9m20-9v9" stroke="#fed7aa" stroke-width="1.5"/><path d="M98 12l14 5v9c0 8-6 13-14 16-8-3-14-8-14-16v-9z" fill="none" stroke="#fdba74" stroke-width="2.2"/>';
  if(type==='camera')return `<rect x="24" y="8" width="62" height="28" rx="7" fill="#f8fafc" stroke="${accent}" stroke-width="2.5"/><path d="M86 14l20-7v30l-20-7z" fill="#dcfce7" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="46" cy="22" r="8" fill="#14532d"/><circle cx="49" cy="19" r="2.5" fill="#bbf7d0"/><path d="M52 36v10H32" fill="none" stroke="${accent}" stroke-width="3"/>`;
  if(type==='ap')return `<ellipse cx="64" cy="36" rx="40" ry="12" fill="#f8fafc" stroke="${accent}" stroke-width="2.5"/><circle cx="64" cy="36" r="3.5" fill="${accent}"/><path d="M50 18q14-14 28 0M56 23q8-8 16 0M43 12q21-21 42 0" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='server'){let units='';for(let i=0;i<3;i++)units+=rect(30,3+i*16,68,14,'#1f2328',3)+rect(36,8+i*16,24,4,'#c4b5fd')+`<circle cx="88" cy="${10+i*16}" r="2.5" fill="#81c995"/>`;return units;}
  if(type==='endpoint')return `<rect x="34" y="3" width="60" height="38" rx="4" fill="#f1f5f9" stroke="${accent}" stroke-width="2.5"/><path d="M64 41v8m-16 0h32" stroke="${accent}" stroke-width="3" stroke-linecap="round"/><path d="M44 14h40M44 23h26" stroke="#94a3b8" stroke-width="3" stroke-linecap="round"/>`;
  if(type==='cloud')return `<path d="M36 46C18 46 18 24 35 23 36 9 55 5 63 15 73 3 97 9 96 25 112 26 110 46 94 46Z" fill="#fff" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/>`;
  return rect(28,8,72,36,'#e2e8f0',7,`stroke="${accent}" stroke-width="2.5"`)+`<text x="64" y="34" text-anchor="middle" font-size="22" font-weight="700" fill="${accent}">?</text>`;
}

const SPEED={'100M':'#b45309','1G':'#1a73e8','10G':'#e37400','25G':'#e37400','40G':'#e37400','100G':'#e37400'};
const UNKNOWN='#3c4043';
const aggregated=port=>/^po\d/.test(portKey(port));
const fill=(text,values)=>text.replace(/\{(\w+)\}/g,(m,key)=>key in values?values[key]:m);

/** Orthogonal routes worked out from positions alone, so they follow a dragged device. */
function routeEdges(graph,layout,at){
  const pairs=new Map(),routes=[];let lane=0;
  for(const edge of graph.edges){const key=[edge.a,edge.b].sort().join('\n');if(!pairs.has(key))pairs.set(key,[]);pairs.get(key).push(edge);}
  for(const list of pairs.values())list.forEach((edge,index)=>{
    let a=at.get(edge.a),b=at.get(edge.b),portA=edge.portA,portB=edge.portB;if(!a||!b)return;
    const treeChild=layout.parents?.get(edge.b)===edge.a?edge.b:layout.parents?.get(edge.a)===edge.b?edge.a:'';
    if(treeChild?edge.a===treeChild:a.y>b.y||(a.y===b.y&&a.x>b.x)){[a,b]=[b,a];[portA,portB]=[portB,portA];}
    const offset=(index-(list.length-1)/2)*9,ax=a.x+NODE_W/2+offset,bx=b.x+NODE_W/2+offset,below=b.y>=a.y+NODE_H;
    let path,label;
    if(treeChild&&layout.side?.has(b.id)&&below){
      const bus=a.y+NODE_H+26,trunk=b.x-GRID_GAP/2+offset,mid=b.y+ICON_MID+offset;
      path=`M${ax} ${a.y+NODE_H}V${bus}H${trunk}V${mid}H${b.x+NODE_W/2-(HALF[layout.types?.get(b.id)]||64)}`;label={x:b.x+NODE_W/2,y:b.y-8-index*13};
    }else if(treeChild&&below){
      const bus=a.y+NODE_H+26;
      path=`M${ax} ${a.y+NODE_H}V${bus}H${bx}V${b.y}`;label={x:b.x+NODE_W/2,y:b.y-9-index*13};
    }else if(Math.abs(a.y-b.y)<NODE_H/2){
      const [l,r]=a.x<=b.x?[a,b]:[b,a],between=[...at.values()].some(p=>p.id!==l.id&&p.id!==r.id&&Math.abs(p.y-l.y)<NODE_H/2&&p.x>l.x&&p.x<r.x);
      if(between||r.x-l.x-NODE_W<110){const track=Math.max(a.y,b.y)+NODE_H+16+(lane++%5)*14;path=`M${ax} ${a.y+NODE_H}V${track}H${bx}V${b.y+NODE_H}`;label={x:(ax+bx)/2,y:track-4};}
      else{path=`M${l.x+NODE_W/2+64} ${l.y+ICON_MID+offset}L${r.x+NODE_W/2-64} ${r.y+ICON_MID+offset}`;label={x:(l.x+r.x+NODE_W)/2,y:(l.y+r.y)/2+ICON_MID-6-index*13};}
    }else{
      // An extra (redundant) link: run it through the gap beside the lower device.
      const track=a.y+NODE_H+46+(lane++%5)*7,gap=b.x-10-(lane%4)*5,into=b.y-14-(lane%3)*6;
      path=`M${ax} ${a.y+NODE_H}V${track}H${gap}V${into}H${bx}V${b.y}`;label={x:(ax+gap)/2,y:track-4};
    }
    routes.push({edge,path,label,portA,portB,index,count:list.length,a,b,start:{x:ax,y:a.y+NODE_H}});
  });
  return routes;
}

export function topologySvg(graph,layout,{interactive=false,labels=diagramLabels(),portLabels=true}={}){
  const byId=new Map(graph.nodes.map(n=>[n.id,n])),at=new Map(layout.positions.map(p=>[p.id,p])),routes=routeEdges(graph,layout,at);

  // Buildings / floors: draw a band only when no other group's device sits inside it.
  const groupOf=id=>{for(let n=id,i=0;n&&i<2000;n=layout.parents?.get(n),i++){const node=byId.get(n);if(node?.group)return node.group;if(node?.kind!=='endpoint'&&node?.kind!=='neighbor')break;}return '';};
  // A group that hangs under several parents (data and CCTV on one floor) gets a column under each.
  const members=new Map();
  for(const n of graph.nodes){
    const group=groupOf(n.id);if(!group||!at.has(n.id))continue;
    let top=n.id;for(let i=0;i<2000&&layout.parents?.has(top)&&groupOf(layout.parents.get(top))===group;i++)top=layout.parents.get(top);
    const key=group+'\n'+(layout.parents?.get(top)||'');if(!members.has(key))members.set(key,{group,ids:[]});members.get(key).ids.push(n.id);
  }
  const bands=[],banded=new Set();
  for(const {group,ids} of members.values()){
    const own=ids.map(id=>at.get(id)),box={x1:Math.min(...own.map(p=>p.x))-12,y1:Math.min(...own.map(p=>p.y))-48,x2:Math.max(...own.map(p=>p.x))+NODE_W+12,y2:Math.max(...own.map(p=>p.y))+NODE_H+10};
    const intruder=layout.positions.some(p=>!ids.includes(p.id)&&p.x+NODE_W>box.x1&&p.x<box.x2&&p.y+NODE_H>box.y1&&p.y<box.y2)||bands.some(o=>o.x2>box.x1&&o.x1<box.x2&&o.y2>box.y1&&o.y1<box.y2);
    if(!intruder){bands.push({...box,group});ids.forEach(id=>banded.add(id));}
  }
  // Columns that start on the same row end together.
  for(const band of bands)band.y2=Math.max(...bands.filter(o=>o.y1===band.y1).map(o=>o.y2));
  const bandSvg=bands.map(b=>`<g class="topo-band"><rect x="${b.x1}" y="${b.y1}" width="${b.x2-b.x1}" height="${b.y2-b.y1}" rx="10" fill="#f8f9fa" stroke="#dadce0"/><text x="${b.x1+12}" y="${b.y1+19}" font-size="12" font-weight="700" fill="#5f6368">${esc(shorten(b.group,Math.floor((b.x2-b.x1)/8)))}</text></g>`).join('');

  const byHand=e=>e.protocols.every(v=>v==='Manual'),allByHand=routes.length>0&&routes.every(r=>byHand(r.edge));
  const tags=[];
  const links=routes.map(r=>{
    const e=r.edge,color=SPEED[e.speed]||UNKNOWN,manual=!allByHand&&byHand(e);
    const text=[portLabels?portLabel(r.portA)+' ↔ '+portLabel(r.portB):'',e.speed?e.speed+'*':'',r.count>1&&r.index===0?'×'+r.count:''].filter(Boolean).join(' · ');
    const width=text.length*5.9+10;
    const channel=aggregated(r.portA)||aggregated(r.portB),drop=layout.parents?.has(r.b.id)&&!layout.side?.has(r.b.id)&&r.b.y>=r.a.y+NODE_H;
    const ring=channel&&r.index===0?`<ellipse cx="${drop?r.b.x+NODE_W/2:r.label.x}" cy="${drop?r.b.y-13-r.count*13:r.label.y+11}" rx="${r.count*5+7}" ry="6" fill="none" stroke="#202124" stroke-width="1.6"/>`:'';
    if(text)tags.push(`<rect x="${r.label.x-width/2}" y="${r.label.y-9}" width="${width}" height="12" rx="3" fill="#fff" opacity=".94"/><text x="${r.label.x}" y="${r.label.y}" text-anchor="middle" font-size="10" fill="#3c4043" font-family="Menlo, Consolas, monospace">${esc(text)}</text>`);
    return `<g ${interactive?`data-topo-edge="${esc(e.id)}" class="topo-edge" role="button" tabindex="0" aria-label="${esc(byId.get(e.a)?.name+' '+e.portA+' to '+byId.get(e.b)?.name+' '+e.portB)}"`:''}><title>${esc(e.protocols.join(' + '))} · ${esc(portLabel(r.portA))} ↔ ${esc(portLabel(r.portB))}</title>${interactive?`<path class="topo-hit" d="${r.path}" fill="none" stroke="transparent" stroke-width="12"/>`:''}<path class="topo-line" d="${r.path}" fill="none" stroke="${color}" stroke-width="${channel?6:2.2}" stroke-linejoin="round" ${manual?'stroke-dasharray="7 4"':''}/>${channel?`<path d="${r.path}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>`:''}<circle cx="${r.start.x}" cy="${r.start.y}" r="3" fill="${color}"/>${ring}</g>`;
  }).join('');

  const nodes=graph.nodes.map(n=>{
    const v=at.get(n.id);if(!v)return '';
    const kind=labels.types[n.deviceType]||labels.types.other,detail=[n.model||kind,banded.has(n.id)?'':groupOf(n.id)].filter(Boolean).join(' · ');
    return `<g transform="translate(${v.x} ${v.y})" data-type="${esc(n.deviceType)}" ${interactive?`data-topo-node="${esc(n.id)}" class="topo-node${n.id===layout.rootId?' is-root':''}" tabindex="0" role="button" aria-label="${esc(n.name)}"`:''}><title>${esc(n.name+' · '+(n.address||labels.noIp)+' · '+kind)}</title><rect class="topo-frame" x="3" y="-4" width="${NODE_W-6}" height="${NODE_H}" rx="10" fill="#fff" fill-opacity="0" stroke="${n.kind==='neighbor'?'#9aa0a6':'none'}" ${n.kind==='neighbor'?'stroke-dasharray="5 4"':''}/><g transform="translate(${(NODE_W-128)/2} 0)">${deviceIcon(n.deviceType,n.name)}</g><text x="${NODE_W/2}" y="70" text-anchor="middle" font-size="12" font-weight="700" fill="#202124" font-family="Menlo, Consolas, monospace">${esc(shorten(n.name,25))}</text><text x="${NODE_W/2}" y="87" text-anchor="middle" font-size="11" fill="#5f6368">${esc(shorten(detail,30))}</text><text x="${NODE_W/2}" y="104" text-anchor="middle" font-size="11" font-weight="700" fill="#1a73e8" font-family="Menlo, Consolas, monospace">${esc(shorten(n.address||(n.deviceType==='cloud'?'':labels.noIp),28))}</text></g>`;
  }).join('');

  // The legend lists only what this diagram actually shows.
  const legend=[],seen=new Set();
  for(const {edge,count,portA,portB} of routes){
    const speed=SPEED[edge.speed]?edge.speed:'';
    if(!seen.has('s'+(SPEED[speed]||''))){seen.add('s'+(SPEED[speed]||''));legend.push({color:SPEED[speed]||UNKNOWN,text:speed?fill(labels.recorded,{speed:['10G','25G','40G','100G'].includes(speed)?'10G+':speed}):labels.unknown});}
    if(!allByHand&&byHand(edge)&&!seen.has('manual')){seen.add('manual');legend.push({color:UNKNOWN,text:labels.manual,dash:true});}
    const channel=aggregated(portA)||aggregated(portB),kind=channel?'channel':count>1?'parallel':'';
    if(kind&&!seen.has(kind)){seen.add(kind);legend.push({color:UNKNOWN,text:channel?labels.aggregation:labels.parallel,double:true});}
  }
  let legendX=MARGIN;
  const legendSvg=legend.map(item=>{const x=legendX;legendX+=item.text.length*6.6+62;return `<g transform="translate(${x} 90)"><path d="${item.double?'M0-3H26M0 3H26':'M0 0H26'}" stroke="${item.color}" stroke-width="2.4" ${item.dash?'stroke-dasharray="6 3"':''}/><text x="34" y="4" font-size="11" fill="#3c4043">${esc(item.text)}</text></g>`;}).join('');

  const unlinked=layout.unlinked?.size&&layout.parents?.size?`<g><path d="M${MARGIN} ${layout.unlinkedY-30}H${layout.width-MARGIN}" stroke="#dadce0" stroke-dasharray="6 5"/><text x="${MARGIN}" y="${layout.unlinkedY-12}" font-size="12" font-weight="700" fill="#5f6368">${esc(labels.unlinked)}</text></g>`:'';
  const width=Math.max(layout.width,legendX+MARGIN);
  const latest=graph.captures.map(c=>c.capturedAt).sort().at(-1);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${layout.height}" viewBox="0 0 ${width} ${layout.height}" font-family="Arial, Helvetica, sans-serif" ${interactive?'class="topology-svg" aria-label="Network topology graph"':''}><rect width="100%" height="100%" fill="#fff"/>${graph.location?`<text x="${MARGIN}" y="26" font-size="11" font-weight="700" letter-spacing="1" fill="#80868b">${esc(shorten(graph.location,80))}</text>`:''}<text x="${MARGIN}" y="52" font-size="22" font-weight="700" fill="#202124">${esc(shorten(graph.name,48))} — ${esc(labels.title)}</text><path d="M${MARGIN} 64h120" stroke="#1a73e8" stroke-width="4" stroke-linecap="round"/><text x="${width-MARGIN}" y="52" text-anchor="end" font-size="11" fill="#80868b">${esc((allByHand?labels.allManual+' · ':'')+labels.note)}${graph.filtered?' · '+esc(labels.filtered):''}</text>${legendSvg}${bandSvg}${unlinked}${links}<g pointer-events="none">${tags.join('')}</g>${nodes}<text x="${MARGIN}" y="${layout.height-20}" font-size="10" fill="#80868b">Seruli · ${esc(fill(labels.counts,{devices:graph.nodes.length,links:graph.edges.length}))} · ${esc(latest?fill(labels.latest,{time:new Date(latest).toLocaleString(labels.locale)}):labels.none)}</text></svg>`;
}
