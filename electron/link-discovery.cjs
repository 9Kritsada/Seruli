const net=require('node:net');
const text=b=>b.toString('utf8').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,1000);
const mac=b=>[...b].map(n=>n.toString(16).padStart(2,'0')).join(':');
function address(family,b){if(family===1&&b.length===4)return [...b].join('.');if(family===2&&b.length===16)return Array.from({length:8},(_,i)=>b.readUInt16BE(i*2).toString(16)).join(':');return null;}
function idValue(b,macType,networkType){if(b.length<2)return '';if(b[0]===macType&&b.length===7)return mac(b.subarray(1));if(b[0]===networkType)return address(b[1],b.subarray(2))||b.subarray(1).toString('hex');return text(b.subarray(1));}
function lldp(data){
  let at=0,index=0,end=false;const fields={protocol:'LLDP',addresses:[],vlans:[]};
  while(at+2<=data.length){const header=data.readUInt16BE(at),type=header>>>9,len=header&511;at+=2;if(at+len>data.length)return null;const b=data.subarray(at,at+len);at+=len;
    if(type===0){if(len!==0)return null;end=true;break;}if(index<3&&type!==index+1)return null;index++;if(index>3&&type<=3)return null;
    if(type===1){if(len<2||b[0]<1||b[0]>7)return null;fields.chassis=idValue(b,4,5);}
    if(type===2){if(len<2||b[0]<1||b[0]>7)return null;fields.port=idValue(b,3,4);}
    if(type===3){if(len!==2||b.readUInt16BE(0)===0)return null;fields.ttl=b.readUInt16BE(0);}
    if(type===4)fields.portDescription=text(b);if(type===5)fields.name=text(b);if(type===6)fields.description=text(b);
    if(type===7&&len===4){const cap=b.readUInt16BE(2);fields.capabilities=[cap&4?'Bridge / switch':'',cap&16?'Router':'',cap&32?'Telephone':'',cap&8?'Wireless AP':''].filter(Boolean);}
    if(type===8&&len>=2){const n=b[0];if(n>=2&&len>=n+7){const value=address(b[1],b.subarray(2,n+1));if(value)fields.addresses.push(value);}}
    if(type===127&&len===6&&b.subarray(0,4).equals(Buffer.from([0,128,194,1]))){const vlan=b.readUInt16BE(4);if(vlan>0&&vlan<4095)fields.vlans.push({kind:'Port VLAN ID (PVID)',id:vlan});}
  }
  return end&&index>=3&&fields.chassis&&fields.port&&fields.ttl?fields:null;
}
function cdpAddresses(b){const out=[];if(b.length<4)return out;let at=4;const count=b.readUInt32BE(0);if(count>256)return out;for(let i=0;i<count;i++){if(at+2>b.length)return [];const kind=b[at++],length=b[at++];if(at+length+2>b.length)return [];const protocol=b.subarray(at,at+length);at+=length;const n=b.readUInt16BE(at);at+=2;if(at+n>b.length)return [];let value;if(kind===1&&protocol.equals(Buffer.from([204])))value=address(1,b.subarray(at,at+n));else if(kind===2&&protocol.length===8&&protocol.subarray(-2).equals(Buffer.from([134,221])))value=address(2,b.subarray(at,at+n));if(value&&net.isIP(value))out.push(value);at+=n;}return out;}
function cdp(data){
  if(data.length<4||![1,2].includes(data[0])||data[1]===0)return null;
  const f={protocol:'CDP',ttl:data[1],addresses:[],vlans:[]};let at=4;
  while(at+4<=data.length){const type=data.readUInt16BE(at),length=data.readUInt16BE(at+2);if(length<4||at+length>data.length)return null;const b=data.subarray(at+4,at+length);at+=length;
    if(type===1)f.chassis=text(b);if(type===3)f.port=text(b);if(type===6)f.platform=text(b);if(type===20)f.name=text(b);if(type===5)f.description=text(b);
    if(type===2||type===22)f.addresses.push(...cdpAddresses(b));
    if(type===4&&b.length===4){const cap=b.readUInt32BE(0);f.capabilities=[cap&8?'Bridge / switch':'',cap&1?'Router':'',cap&16?'Host':''].filter(Boolean);}
    if(type===10&&b.length===2){const vlan=b.readUInt16BE(0);if(vlan>0&&vlan<4095)f.vlans.push({kind:'Native VLAN',id:vlan});}
  }
  return f.chassis&&f.port?{...f,name:f.name||f.chassis,addresses:[...new Set(f.addresses)]}:null;
}
function decodeFrame(frame){
  if(frame.length<14)return null;const sourceMac=mac(frame.subarray(6,12));let type=frame.readUInt16BE(12),at=14,tags=0;
  while([0x8100,0x88a8].includes(type)){if(frame.length<at+4||++tags>2)return null;type=frame.readUInt16BE(at+2);at+=4;}
  let result;if(type===0x88cc)result=lldp(frame.subarray(at));else if(type<=1500&&frame.length>=at+12&&frame.subarray(at,at+8).equals(Buffer.from('aaaa0300000c2000','hex'))){if(frame.length<at+type)return null;result=cdp(frame.subarray(at+8,at+type));}
  return result?{...result,sourceMac}:null;
}
class PcapReader{
  constructor(){this.buffer=Buffer.alloc(0);this.header=false;this.total=0;this.packets=0;this.neighbors=[];this.invalid=0;}
  push(chunk){this.total+=chunk.length;if(this.total>2*1024*1024)throw Error('Capture exceeds 2 MiB.');this.buffer=Buffer.concat([this.buffer,chunk]);const results=[];
    if(!this.header){if(this.buffer.length<24)return results;const magic=this.buffer.subarray(0,4).toString('hex');if(!['d4c3b2a1','a1b2c3d4','4d3cb2a1','a1b23c4d'].includes(magic))throw Error('Use classic Ethernet PCAP. For PCAPNG, export as pcap in Wireshark first.');this.little=['d4c3b2a1','4d3cb2a1'].includes(magic);this.nano=['4d3cb2a1','a1b23c4d'].includes(magic);if(this.u32(20)!==1)throw Error('Capture must use Ethernet link type (DLT_EN10MB).');this.snaplen=this.u32(16);if(this.snaplen<14||this.snaplen>16*1024*1024)throw Error('Invalid capture snapshot length.');this.buffer=this.buffer.subarray(24);this.header=true;}
    while(this.buffer.length>=16){const size=this.u32(8),original=this.u32(12),sec=this.u32(0),fraction=this.u32(4);if(size>65535||size>this.snaplen||size>original||fraction>=(this.nano?1e9:1e6))throw Error('Invalid PCAP packet record.');if(this.buffer.length<16+size)break;const frame=this.buffer.subarray(16,16+size);this.buffer=this.buffer.subarray(16+size);if(++this.packets>4096)throw Error('Too many capture packets.');const value=size===original?decodeFrame(frame):null;if(value){const neighbor={...value,capturedAt:new Date(sec*1000+fraction/(this.nano?1e6:1e3)).toISOString()};results.push(neighbor);const key=n=>n.protocol+'|'+n.chassis+'|'+n.port;const i=this.neighbors.findIndex(n=>key(n)===key(neighbor));if(i<0)this.neighbors.push(neighbor);else this.neighbors[i]=neighbor;}else this.invalid++;}
    return results;
  }
  u32(at){return this.little?this.buffer.readUInt32LE(at):this.buffer.readUInt32BE(at);}
  finish(){if(!this.header)throw Error('Capture did not return a PCAP header. Check capture permissions and the adapter.');if(this.buffer.length)throw Error('Capture file is truncated.');return this.neighbors;}
}
module.exports={decodeFrame,PcapReader};
