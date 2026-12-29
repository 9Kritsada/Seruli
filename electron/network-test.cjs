// Per-adapter connection checks and speed test. Nothing here runs until the user presses a button.
const os=require('node:os'),https=require('node:https'),dns=require('node:dns'),net=require('node:net');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const exec=promisify(execFile);
const SERVER='https://speed.cloudflare.com';
const MB=1e6;
const LIMITS={download:{ms:8000,bytes:250*MB,streams:4},upload:{ms:8000,bytes:100*MB,streams:4}};
const STEPS=['link','ip','gateway','dns','internet'];
const virtual=value=>/virtual|vethernet|hyper-v|vmware|virtualbox|\bVPN\b|\btap[- ]|\btun\d|bridge/i.test(value);
const isIPv4=value=>net.isIPv4(String(value||''));

function parseHardwarePorts(output){
  return output.split(/\r?\n\s*\r?\n/).flatMap(block=>{
    const id=block.match(/^Device:\s*(.+)$/m)?.[1]?.trim(),name=block.match(/^Hardware Port:\s*(.+)$/m)?.[1]?.trim();
    // Thunderbolt ports and the bridge are computer-to-computer links, not LAN ports.
    return id&&name&&!/^thunderbolt (\d|bridge)/i.test(name)?[{id,name:name.includes(`(${id})`)?name:`${name} (${id})`,wireless:/wi-fi|airport/i.test(name),virtual:virtual(name)}]:[];
  });
}
function parseIfconfig(output){
  const status=output.match(/^\s*status:\s*(\S+)/m)?.[1],media=output.match(/^\s*media:\s*(.+)$/m)?.[1]||'';
  const rate=media.match(/(\d+(?:\.\d+)?)\s*(G)?base/i);
  return {link:status==='active'?'connected':status==='inactive'?'disconnected':'unknown',speedMbps:rate?Math.round(Number(rate[1])*(rate[2]?1000:1)):0,duplex:/full-duplex/i.test(media)?'full':/half-duplex/i.test(media)?'half':''};
}
function parseDhcpPacket(output){
  const value=key=>output.match(new RegExp('^'+key+' \\([^)]*\\):\\s*(.+)$','m'))?.[1]?.trim()||'';
  const list=key=>value(key).replace(/[{}]/g,'').split(',').map(v=>v.trim()).filter(isIPv4);
  return {server:value('server_identifier'),gateway:list('router')[0]||'',dns:list('domain_name_server')};
}
function parseWindowsConfig(output){
  const data=JSON.parse(output||'{}'),list=v=>[].concat(v||[]).filter(isIPv4);
  return {dhcp:data.dhcp===true,server:data.server||'',gateway:list(data.gateway)[0]||'',dns:list(data.dns)};
}
function parsePing(output){
  const counts=output.match(/(\d+) packets transmitted, (\d+) (?:packets )?received/),times=output.match(/=\s*[\d.]+\/([\d.]+)\//);
  return {sent:counts?Number(counts[1]):0,received:counts?Number(counts[2]):0,ms:times?Number(times[1]):null};
}
function parseNetstat(output){
  const row=output.split(/\r?\n/).find(line=>line.includes('<Link#'));if(!row)return null;
  const parts=row.trim().split(/\s+/),rx=Number(parts.at(-5)),tx=Number(parts.at(-2));
  return Number.isFinite(rx)&&Number.isFinite(tx)?{rx,tx}:null;
}

const WINDOWS_CONFIG=`$n=$env:SERULI_ADAPTER;$c=Get-NetIPConfiguration -InterfaceAlias $n;$i=Get-NetIPInterface -InterfaceAlias $n -AddressFamily IPv4;$w=Get-CimInstance Win32_NetworkAdapterConfiguration|Where-Object{$_.InterfaceIndex -eq $c.InterfaceIndex};@{dhcp=($i.Dhcp -eq 'Enabled');server=$w.DHCPServer;gateway=@($c.IPv4DefaultGateway.NextHop);dns=@($c.DNSServer|Where-Object{$_.AddressFamily -eq 2}|ForEach-Object{$_.ServerAddresses})}|ConvertTo-Json -Compress`;
const WINDOWS_PING=`$p=New-Object System.Net.NetworkInformation.Ping;$t=@();1..4|ForEach-Object{try{$r=$p.Send($env:SERULI_TARGET,1000);if($r.Status -eq 'Success'){$t+=$r.RoundtripTime}}catch{}};@{sent=4;received=$t.Count;ms=$(if($t.Count){($t|Measure-Object -Average).Average}else{$null})}|ConvertTo-Json -Compress`;
const WINDOWS_LIST=`[System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()|Select-Object Name,Description,OperationalStatus,NetworkInterfaceType,Speed|ConvertTo-Json -Compress`;
const WINDOWS_COUNTERS=`Get-NetAdapterStatistics -Name $env:SERULI_ADAPTER|Select-Object ReceivedBytes,SentBytes|ConvertTo-Json -Compress`;

class NetworkTest{
  constructor({platform=process.platform,run=exec,request=https.request,interfaces=os.networkInterfaces,server=SERVER,limits=LIMITS,resolver=()=>new dns.promises.Resolver({timeout:3000,tries:1}),onUpdate=()=>{}}={}){
    Object.assign(this,{platform,run,request,interfaces,server,limits,resolver,onUpdate});
    this.adapters=[];this.job=null;this.revision=0;this.state={adapter:'',steps:this.blank(),speed:{phase:'idle'}};
  }
  blank(){return Object.fromEntries(STEPS.map(key=>[key,{state:'idle'}]));}
  snapshot(){return {...this.state,revision:++this.revision,running:this.job?.kind||''};}
  status(){return this.snapshot();}
  emit(){const value=this.snapshot();try{this.onUpdate(value);}catch{}return value;}
  command(file,args,env){return this.run(file,args,{timeout:12000,maxBuffer:512*1024,windowsHide:true,signal:this.job?.abort.signal,...(env?{env:{...process.env,...env}}:{})}).then(r=>r.stdout);}
  powershell(script,env){return this.command('powershell.exe',['-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;'+script],env);}
  async list(){
    let adapters=[];
    try{
      if(this.platform==='darwin'){
        adapters=parseHardwarePorts((await this.run('/usr/sbin/networksetup',['-listallhardwareports'],{timeout:5000,maxBuffer:128*1024})).stdout);
        adapters=await Promise.all(adapters.map(async a=>{try{return {...a,...parseIfconfig((await this.run('/sbin/ifconfig',[a.id],{timeout:5000,maxBuffer:64*1024})).stdout)};}catch{return {...a,link:'unknown',speedMbps:0};}}));
      }else if(this.platform==='win32'){
        const data=[].concat(JSON.parse(await this.powershell(WINDOWS_LIST)));
        adapters=data.filter(a=>![23,24,131].includes(Number(a.NetworkInterfaceType))).map(a=>({id:a.Name,name:a.Name,wireless:Number(a.NetworkInterfaceType)===71,virtual:virtual(a.Name+' '+a.Description),link:Number(a.OperationalStatus)===1?'connected':Number(a.OperationalStatus)===2?'disconnected':'unknown',speedMbps:Number(a.Speed)>0?Math.round(Number(a.Speed)/MB):0,duplex:''}));
      }
    }catch{adapters=[];}
    if(!adapters.length)adapters=Object.entries(this.interfaces()).filter(([,list])=>list.some(a=>!a.internal)).map(([name])=>({id:name,name,wireless:false,virtual:virtual(name),link:'unknown',speedMbps:0}));
    const rank=a=>(a.link==='connected'?0:2)+(a.virtual?4:0)+(a.wireless?1:0);
    this.adapters=adapters.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name));
    return {platform:this.platform,adapters:this.adapters};
  }
  async counters(id){
    try{
      if(this.platform==='darwin')return parseNetstat(await this.command('/usr/sbin/netstat',['-ibn','-I',id]));
      if(this.platform==='win32'){const d=JSON.parse(await this.powershell(WINDOWS_COUNTERS,{SERULI_ADAPTER:id}));return {rx:Number(d.ReceivedBytes),tx:Number(d.SentBytes)};}
    }catch{}
    return null;
  }
  address(id){return (this.interfaces()[id]||[]).find(a=>!a.internal&&(a.family==='IPv4'||a.family===4));}
  set(key,value){this.state.steps[key]=value;this.emit();}

  async start(input){
    if(this.job)throw Error('A network test is already running.');
    const adapter=this.adapters.find(a=>a.id===input?.adapter);
    if(!adapter||!['check','speed'].includes(input.kind))throw Error('Refresh and choose a network adapter first.');
    const job=this.job={kind:input.kind,adapter,abort:new AbortController()};
    if(this.state.adapter!==adapter.id||input.kind==='check')this.state={adapter:adapter.id,steps:this.blank(),speed:{phase:'idle'}};
    try{if(job.kind==='check')await this.check(job);else await this.speed(job);}
    catch(error){if(!job.abort.signal.aborted)throw error;}
    finally{
      if(job.abort.signal.aborted){
        for(const key of STEPS)if(this.state.steps[key].state==='running')this.state.steps[key]={state:'idle'};
        if(job.kind==='speed')this.state.speed={phase:'stopped'};
      }
      this.job=null;this.emit();
    }
    return this.snapshot();
  }
  stop(){this.job?.abort.abort();}
  alive(job){if(job.abort.signal.aborted)throw Error('cancelled');}

  async check(job){
    const {adapter}=job;for(const key of STEPS)this.state.steps[key]={state:'running'};this.emit();
    let link=adapter;
    try{
      if(this.platform==='darwin')link={...adapter,...parseIfconfig(await this.command('/sbin/ifconfig',[adapter.id]))};
      else{await this.list();link=this.adapters.find(a=>a.id===adapter.id)||{...adapter,link:'disconnected'};}
    }catch{}
    this.alive(job);
    const address=this.address(adapter.id);
    if(link.link==='disconnected'){
      this.set('link',{state:'fail',code:'no-link'});
      for(const key of STEPS.slice(1))this.set(key,{state:'skip',code:'needs-link'});
      return;
    }
    const slow=!adapter.wireless&&link.speedMbps>0&&link.speedMbps<1000;
    this.set('link',{state:slow||link.duplex==='half'?'warn':'pass',code:slow?'slow-link':link.duplex==='half'?'half-duplex':'up',speedMbps:link.speedMbps||0,duplex:link.duplex||''});

    let config={server:'',gateway:'',dns:[],dhcp:false},unreadable=false;
    try{
      if(this.platform==='darwin'){
        try{config={...parseDhcpPacket(await this.command('/usr/sbin/ipconfig',['getpacket',adapter.id])),dhcp:true};}catch{}
        if(!config.gateway)try{config.gateway=(await this.command('/sbin/route',['-n','get','-ifscope',adapter.id,'default'])).match(/gateway:\s*(\S+)/)?.[1]||'';}catch{}
        if(!config.dns.length)config.dns=dns.getServers().filter(isIPv4);
      }else if(this.platform==='win32')config=parseWindowsConfig(await this.powershell(WINDOWS_CONFIG,{SERULI_ADAPTER:adapter.id}));
    }catch{unreadable=true;}
    this.alive(job);
    if(!address||address.address.startsWith('169.254.')){
      this.set('ip',{state:'fail',code:address?'self-assigned':'no-address',address:address?.address||''});
      for(const key of ['gateway','dns','internet'])this.set(key,{state:'skip',code:'needs-ip'});
      return;
    }
    this.set('ip',{state:'pass',code:config.dhcp?'dhcp':'static',address:address.address,netmask:address.netmask,server:config.server});

    let ping=null;
    if(config.gateway&&isIPv4(config.gateway)){
      try{
        if(this.platform==='win32')ping=JSON.parse(await this.powershell(WINDOWS_PING,{SERULI_TARGET:config.gateway}));
        else ping=parsePing(await this.command('/sbin/ping',['-n','-c','4','-i','0.2','-W','1000',...(this.platform==='darwin'?['-b',adapter.id]:['-I',adapter.id]),config.gateway]));
      }catch(error){ping=parsePing(String(error.stdout||''));}
    }
    this.alive(job);
    const gateway=unreadable?{state:'warn',code:'unreadable'}
      :!config.gateway?{state:'fail',code:'no-gateway'}
      :ping?.received?{state:ping.received<ping.sent?'warn':'pass',code:ping.received<ping.sent?'loss':'reachable',address:config.gateway,ms:ping.ms,sent:ping.sent,received:ping.received}
      :{state:'warn',code:'no-reply',address:config.gateway};
    this.set('gateway',gateway);

    if(unreadable)this.set('dns',{state:'warn',code:'unreadable'});
    await Promise.all([unreadable?null:this.checkDns(job,config.dns,address.address),this.checkInternet(job,address.address)]);
  }
  async checkDns(job,servers,local){
    if(!servers.length){this.set('dns',{state:'fail',code:'no-dns'});return;}
    const resolver=this.resolver(),cancel=()=>resolver.cancel();job.abort.signal.addEventListener('abort',cancel,{once:true});
    try{
      resolver.setServers(servers);resolver.setLocalAddress(local);
      const started=Date.now();await resolver.resolve4(new URL(this.server).hostname);
      this.alive(job);this.set('dns',{state:'pass',code:'resolved',servers,ms:Date.now()-started});
    }catch{this.alive(job);this.set('dns',{state:'fail',code:'dns-failed',servers});}
    finally{job.abort.signal.removeEventListener('abort',cancel);}
  }
  async checkInternet(job,local){
    try{
      const started=Date.now();let text='';
      await this.fetch(job,'/cdn-cgi/trace',{local,onData:chunk=>{if(text.length<4096)text+=chunk;}});
      // A captive portal answers with its own page instead of this one.
      if(!text.includes('h='+new URL(this.server).hostname))throw Error('unexpected');
      this.set('internet',{state:'pass',code:'online',ms:Date.now()-started});
    }catch(error){this.alive(job);this.set('internet',{state:'fail',code:error.message==='unexpected'?'portal':'offline'});}
  }

  /** One request bound to the chosen adapter's address. */
  fetch(job,path,{local,body,onData,signal=job.abort.signal,agent,timeout=8000}={}){
    return new Promise((resolve,reject)=>{
      const url=new URL(path,this.server);
      const req=this.request(url,{method:body?'POST':'GET',localAddress:local,family:4,signal,agent,headers:body?{'content-type':'application/octet-stream','content-length':body.length}:{}},res=>{
        res.on('data',chunk=>onData?.(chunk));res.on('error',reject);
        res.on('end',()=>res.statusCode===200?resolve():reject(Object.assign(Error(res.statusCode===429?'rate-limit':'http '+res.statusCode),{retryAfter:Number(res.headers?.['retry-after'])||0})));
      });
      req.setTimeout(timeout,()=>req.destroy(Error('timeout')));req.on('error',reject);req.end(body);
    });
  }
  async speed(job){
    const {adapter}=job,local=this.address(adapter.id)?.address;
    if(!local)throw Error('This adapter has no IP address.');
    const speed=this.state.speed={phase:'ping',ping:null,jitter:null,download:null,upload:null,used:0};this.emit();
    const Agent=this.server.startsWith('https')?https.Agent:require('node:http').Agent,agent=new Agent({keepAlive:true,maxSockets:8});
    try{
      const times=[];
      for(let i=0;i<9;i++){const started=performance.now();await this.fetch(job,'/__down?bytes=0',{local,agent});this.alive(job);if(i)times.push(performance.now()-started);} // the first request opens the connection
      const sorted=[...times].sort((a,b)=>a-b);
      speed.ping=Math.round(sorted[Math.floor(sorted.length/2)]);
      speed.jitter=Math.round(times.slice(1).reduce((sum,v,i)=>sum+Math.abs(v-times[i]),0)/(times.length-1)*10)/10;
      for(const direction of ['download','upload']){
        speed.phase=direction;speed.live=0;speed.progress=0;this.emit();
        const before=await this.counters(adapter.id);let result;
        // One direction being limited must not throw away the other.
        try{result=await this.transfer(job,direction,local,agent);}
        catch(error){if(error.message!=='rate-limit')throw error;speed.code='rate-limit';speed.retryMinutes=Math.ceil((error.retryAfter||60)/60);continue;}
        const after=await this.counters(adapter.id);
        this.alive(job);speed.used+=result.bytes;
        const moved=before&&after?(direction==='download'?after.rx-before.rx:after.tx-before.tx):null;
        // If the adapter's own counters did not move, the traffic left through another connection.
        if(moved!==null&&moved<result.bytes*0.8){Object.assign(speed,{phase:'error',code:'other-route',download:null,upload:null});return;}
        speed.verified=moved!==null&&speed.verified!==false;
        speed[direction]=result.mbps;
      }
      speed.phase=speed.download===null&&speed.upload===null?'error':'done';
    }catch(error){
      this.alive(job);speed.phase='error';speed.code=error.message==='rate-limit'?'rate-limit':'failed';
      if(error.retryAfter)speed.retryMinutes=Math.ceil(error.retryAfter/60);
    }finally{agent.destroy();delete speed.live;delete speed.progress;}
  }
  async transfer(job,direction,local,agent){
    const limit=this.limits[direction],speed=this.state.speed,stop=new AbortController(),signal=AbortSignal.any([job.abort.signal,stop.signal]);
    const warmup=Math.min(1500,limit.ms/4),started=performance.now();
    let bytes=0,requested=0,mark=null,last=started,failure=null,emitted=0;
    const count=size=>{
      bytes+=size;last=performance.now();
      if(!mark&&last-started>=warmup)mark={bytes,time:last};
      if(last-emitted>200){emitted=last;speed.live=rate();speed.progress=Math.min(1,Math.max((last-started)/limit.ms,bytes/limit.bytes));this.emit();}
    };
    // Skip the ramp-up, unless the data cap ended the run before it was over.
    const rate=()=>{const from=mark&&last-mark.time>500?mark:{bytes:0,time:started};return Math.round((bytes-from.bytes)*8/Math.max(1,last-from.time)/10)/100;};
    const timer=setTimeout(()=>stop.abort(),limit.ms);
    const worker=async()=>{
      let size=direction==='download'?25*MB:256*1024;
      while(!signal.aborted&&requested<limit.bytes){
        const chunk=Math.min(size,limit.bytes-requested);requested+=chunk;const sent=performance.now();
        try{
          if(direction==='download')await this.fetch(job,'/__down?bytes='+chunk,{local,agent,signal,onData:data=>count(data.length),timeout:limit.ms});
          else{
            // Upload counts only finished requests: bytes handed to the socket may still be queued.
            await this.fetch(job,'/__up',{local,agent,signal,body:Buffer.alloc(chunk),timeout:limit.ms+5000});count(chunk);
            if(performance.now()-sent<1000)size=Math.min(size*2,8*MB);
          }
        }catch(error){if(!signal.aborted){failure=error;stop.abort();}return;}
      }
    };
    try{await Promise.all(Array.from({length:limit.streams},worker));}finally{clearTimeout(timer);}
    this.alive(job);
    // A limit or error late in the run still leaves a usable sample.
    if(failure&&bytes<Math.min(5*MB,limit.bytes/2))throw failure;
    if(!bytes)throw Error('failed');
    return {bytes,mbps:rate()};
  }
}
module.exports={NetworkTest,parseHardwarePorts,parseIfconfig,parseDhcpPacket,parseWindowsConfig,parsePing,parseNetstat,SERVER,LIMITS};
