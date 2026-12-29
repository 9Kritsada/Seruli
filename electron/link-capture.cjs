const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net'),crypto=require('node:crypto');
const {constants}=require('node:fs'),{spawn,execFile}=require('node:child_process'),{promisify}=require('node:util');
const {PcapReader}=require('./link-discovery.cjs');
const exec=promisify(execFile);
const FILTER='(ether proto 0x88cc or ether dst 01:00:0c:cc:cc:cc or ((ether proto 0x8100 or ether proto 0x88a8) and (ether[16:2] = 0x88cc or ((ether[16:2] = 0x8100 or ether[16:2] = 0x88a8) and ether[20:2] = 0x88cc))))';
const isVirtual=value=>/virtual|vethernet|hyper-v|vmware|virtualbox|\bVPN\b|\btap[- ]|\btun\d|bridge/i.test(value);
const quote=s=>"'"+String(s).replace(/'/g,"'\\''")+"'";
function parseInterfaces(output){return output.split(/\r?\n/).flatMap(line=>{const m=line.match(/^\d+\.\s*([^\s]+)(?:\s+\((.*?)\))?(.*)$/);if(!m||/loopback|^lo\d|^utun\d|^pktap|^any$|^awdl|^llw|^gif|^stf|^nan/i.test(m[1]+' '+m[2]+' '+m[3]))return [];const status=m[3].trim();return [{id:m[1],name:m[2]||m[1],status,wireless:/wireless/i.test(status),virtual:isVirtual(m[1]+' '+(m[2]||'')),link:/\bdisconnected\b/i.test(status)?'disconnected':/\bconnected\b/i.test(status)?'connected':'unknown'}];});}
function enrichAdapters(adapters,platform,metadata){
  let records=[];if(platform==='darwin'){records=metadata.split(/\r?\n\s*\r?\n/).flatMap(block=>{const id=block.match(/^Device:\s*(.+)$/m)?.[1]?.trim(),name=block.match(/^Hardware Port:\s*(.+)$/m)?.[1]?.trim();return id&&name?[{id,name}]:[];});}
  if(platform==='win32'){try{const data=JSON.parse(metadata);records=Array.isArray(data)?data:data?[data]:[];}catch{}}
  const normal=id=>String(id).replace(/^.*NPF_/i,'').replace(/[{}]/g,'').toLowerCase();
  return adapters.flatMap(a=>{const m=records.find(r=>normal(r.id||r.Id)===normal(a.id));if(!m)return [a];if(platform==='darwin')return [{...a,name:m.name+' ('+a.id+')',virtual:a.virtual||isVirtual(m.name),wireless:a.wireless||/wi-fi|wireless|airport/i.test(m.name)}];const type=Number(m.NetworkInterfaceType);if([23,24,131].includes(type))return [];return [{...a,name:m.Name||a.name,description:m.Description||'',virtual:a.virtual||isVirtual((m.Name||'')+' '+(m.Description||'')),wireless:type===71,link:Number(m.OperationalStatus)===1?'connected':Number(m.OperationalStatus)===2?'disconnected':'unknown',speedMbps:Math.max(0,Math.round(Number(m.Speed||0)/1e6))}];}).sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name));
}
function rank(a){return (a.wireless?10:0)+(a.virtual?12:0)+(a.link==='connected'?0:a.link==='unknown'?2:4);}
function captureFilter(){const local=[...new Set(Object.values(os.networkInterfaces()).flat().map(a=>a?.mac).filter(m=>/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i.test(m)&&m!=='00:00:00:00:00:00'))];return FILTER+local.map(m=>' and not ether src '+m).join('');}
function macAdminCommand(adapter,seconds,stopFile,filter,transport){
  if(!transport||!Number.isInteger(transport.port)||transport.port<1||transport.port>65535||!/^[a-f0-9]{64}$/.test(transport.token))throw Error('Invalid local capture transport.');
  const args=['-n','-U','-s','2048','-c','128','-i',adapter,'-w','-',filter].map(quote).join(' ');
  // The helper only reads a cancellation marker. It never writes a root-owned packet
  // file into a user-controlled path. Packets stream to one authenticated loopback socket.
  const body=`/usr/bin/printf '%s\\n' ${quote(transport.token)}; if [ -e ${quote(stopFile)} ]; then exit 0; fi; /usr/sbin/tcpdump ${args} & capture=$!; ( for (( tick=0; tick<${seconds}; tick++ )); do /bin/kill -0 "$capture" 2>/dev/null || exit 0; if [ -e ${quote(stopFile)} ]; then /bin/kill -INT "$capture" 2>/dev/null; exit 0; fi; /bin/sleep 1; done; /bin/kill -INT "$capture" 2>/dev/null ) & watcher=$!; wait "$capture"; status=$?; /bin/kill "$watcher" 2>/dev/null || true; wait "$watcher" 2>/dev/null || true; exit "$status"`;
  return '/bin/bash -o pipefail -c '+quote('('+body+') | /usr/bin/nc -G 5 127.0.0.1 '+transport.port);
}
function captureError(message){if(/canceled|cancelled|-128/i.test(message))return 'macOS capture permission was cancelled. Start again and approve the system dialog.';if(/permission|permitted|denied|access/i.test(message))return 'Capture access denied. Check macOS capture permission or Windows Npcap permissions.';if(/no such device|does not exist|not found|not up|network is down/i.test(message))return 'The adapter is unavailable. Reconnect the Ethernet adapter and refresh the list.';return 'Capture failed. Refresh the adapter list and check the LAN connection and capture driver.';}
class LinkCapture{
  constructor({platform=process.platform,run=exec,launch=spawn,onUpdate=()=>{},settleMs=5000,needsAdmin}={}){this.platform=platform;this.run=run;this.launch=launch;this.onUpdate=onUpdate;this.settleMs=settleMs;this.needsAdmin=needsAdmin;this.adapters=[];this.job=null;this.last=null;this.revision=0;}
  get busy(){return Boolean(this.job);}
  snapshot(j){return {revision:++this.revision,id:j.id,phase:j.phase,mode:j.mode,seconds:j.seconds,adapter:j.adapter.name,adapterId:j.adapter.id,startedAt:j.startedAt||null,deadline:j.deadline||null,neighbors:j.reader.neighbors,packets:j.reader.packets,invalid:j.reader.invalid,stopped:j.stopped,source:'live',message:j.message||''};}
  update(j,phase){if(phase)j.phase=phase;const value=this.snapshot(j);this.last=value;try{this.onUpdate(value);}catch{}return value;}
  status(){return this.job?this.snapshot(this.job):this.last||{revision:this.revision,phase:'idle'};}
  async adminRequired(){if(this.needsAdmin)return this.needsAdmin();if(this.platform!=='darwin')return false;try{await fs.access('/dev/bpf0',constants.R_OK|constants.W_OK);return false;}catch{return true;}}
  async tool(){if(this.platform==='darwin')return '/usr/sbin/tcpdump';if(this.platform==='win32'){for(const base of [...new Set([process.env.ProgramW6432,process.env.ProgramFiles,process.env['ProgramFiles(x86)'],'C:\\Program Files'].filter(Boolean))]){const candidate=path.win32.join(base,'Wireshark','dumpcap.exe');try{await fs.access(candidate);return candidate;}catch{}}throw Error('Install Wireshark with Npcap to enable direct LAN discovery on Windows.');}throw Error('Direct cable discovery is supported on macOS and Windows.');}
  async list(){try{const tool=await this.tool(),{stdout}=await this.run(tool,['-D'],{timeout:10000,maxBuffer:128*1024,windowsHide:true});let metadata='';try{if(this.platform==='darwin')metadata=(await this.run('/usr/sbin/networksetup',['-listallhardwareports'],{timeout:5000,maxBuffer:128*1024})).stdout;else if(this.platform==='win32')metadata=(await this.run('powershell.exe',['-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;[System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Select-Object Name,Description,Id,OperationalStatus,NetworkInterfaceType,Speed | ConvertTo-Json -Compress'],{timeout:7000,maxBuffer:256*1024,windowsHide:true})).stdout;}catch{}
    this.adapters=enrichAdapters(parseInterfaces(stdout),this.platform,metadata);return {available:true,platform:this.platform,needsAdmin:await this.adminRequired(),adapters:this.adapters};}catch(e){this.adapters=[];return {available:false,platform:this.platform,adapters:[],message:e.message};}}
  async openTransport(j,feed){
    const token=crypto.randomBytes(32).toString('hex');j.sockets=new Set();let attempts=0;
    const server=net.createServer(socket=>{if(++attempts>32){socket.destroy();return;}j.sockets.add(socket);socket.on('error',()=>{});socket.on('close',()=>j.sockets.delete(socket));let auth=Buffer.alloc(0),accepted=false;socket.setTimeout(3000,()=>{if(!accepted)socket.destroy();});socket.on('data',data=>{if(accepted){feed(data);return;}auth=Buffer.concat([auth,data]);const end=auth.indexOf(10);if(end<0){if(auth.length>128)socket.destroy();return;}const candidate=auth.subarray(0,end);if(candidate.length!==64||!crypto.timingSafeEqual(candidate,Buffer.from(token))||j.authenticated){socket.destroy();return;}accepted=true;j.authenticated=true;socket.setTimeout(0);const bytes=auth.subarray(end+1);auth=null;if(bytes.length)feed(bytes);});});
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});j.server=server;return {token,port:server.address().port};
  }
  async start(input){
    if(this.job)throw Error('A cable discovery is already running.');if(!input||![30,60,90,120].includes(input.seconds)||!['quick','full',undefined].includes(input.mode))throw Error('Choose a 30–120 second listen window and a supported scan mode.');const adapter=this.adapters.find(a=>a.id===input.adapter);if(!adapter)throw Error('Refresh and choose a capture adapter first.');
    const j={id:crypto.randomUUID(),adapter,seconds:input.seconds,mode:input.mode||'quick',phase:'starting',reader:new PcapReader(),stopped:false,child:null,stopFile:null};this.job=j;this.update(j);let dir,problem=null,diagnostic='',settle;
    const requestStop=()=>this.stop(false).catch(e=>{problem=e;j.child?.kill();});
    const feed=data=>{try{const first=!j.reader.header,found=j.reader.push(data);if(first&&j.reader.header&&!j.startedAt){j.startedAt=Date.now();j.deadline=j.startedAt+j.seconds*1000;if(!j.ending){j.timer=setTimeout(requestStop,j.seconds*1000);this.update(j,'listening');}}
      if(found.length&&!j.ending&&j.mode==='quick'&&!settle){j.deadline=Math.min(j.deadline||Infinity,Date.now()+this.settleMs);settle=setTimeout(requestStop,this.settleMs);this.update(j,'collecting');}else if(found.length||j.reader.packets!==j.lastCount)this.update(j);j.lastCount=j.reader.packets;
    }catch(e){problem=e;requestStop();}};
    try{const tool=await this.tool(),admin=await this.adminRequired();if(j.stopped)return this.update(j,'complete');const filter=captureFilter();let binary=tool,args=this.platform==='win32'?['-q','-P','-i',adapter.id,'-s','2048','-c','128','-a','duration:'+j.seconds,'-f',filter,'-w','-']:['-n','-U','-i',adapter.id,'-s','2048','-c','128','-w','-',filter];
      if(admin){dir=await fs.mkdtemp(path.join(os.tmpdir(),'seruli-discovery-'));j.stopFile=path.join(dir,'stop');const transport=await this.openTransport(j,feed);const command=macAdminCommand(adapter.id,j.seconds,j.stopFile,filter,transport);binary='/usr/bin/osascript';args=['-e','do shell script '+JSON.stringify(command)+' with administrator privileges with prompt "Seruli needs permission to receive LLDP/CDP on your selected LAN adapter."'];}
      if(j.stopped)return this.update(j,'complete');this.update(j,admin?'permission':'opening');
      await new Promise((resolve,reject)=>{const child=this.launch(binary,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});j.child=child;
        j.safety=setTimeout(()=>{j.message='Timed out waiting for capture or system permission.';requestStop();},(j.seconds+(admin?180:10))*1000);j.safety.unref?.();
        child.stdout.on('data',data=>{if(!admin)feed(data);});child.stderr.on('data',b=>diagnostic=(diagnostic+b.toString()).slice(-8000));child.once('error',reject);child.once('close',code=>{if(problem)return reject(problem);if(code!==0&&!j.reader.neighbors.length&&!j.stopped&&!j.ending)return reject(Error(captureError(diagnostic)));resolve();});
      });
      if(j.reader.header)j.reader.finish();else if(!j.stopped)throw Error(j.message||captureError(diagnostic));return this.update(j,'complete');
    }catch(e){j.message=e.message;this.update(j,'error');throw e;}
    finally{clearTimeout(j.timer);clearTimeout(j.safety);clearTimeout(j.forceTimer);clearTimeout(settle);j.sockets?.forEach(s=>s.destroy());j.server?.close();if(dir&&!j.forced)await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});if(this.job===j)this.job=null;}
  }
  async stop(user=true){const j=this.job;if(!j)return;if(user)j.stopped=true;if(j.ending)return;j.ending=true;this.update(j,'stopping');if(j.stopFile)await fs.writeFile(j.stopFile,'stop');else j.child?.kill('SIGINT');j.forceTimer=setTimeout(()=>{j.forced=true;j.sockets?.forEach(s=>s.destroy());j.child?.kill();},3000);j.forceTimer.unref?.();}
  async shutdown(){const j=this.job;if(!j)return;j.forced=true;await this.stop();j.sockets?.forEach(s=>s.destroy());j.child?.kill();}
}
module.exports={LinkCapture,parseInterfaces,enrichAdapters,macAdminCommand,FILTER};
