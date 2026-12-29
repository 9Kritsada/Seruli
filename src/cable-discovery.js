import {tr, locale} from './i18n.js';
const capturing=new Set(['starting','opening','permission','listening','collecting','stopping']);
const STEPS=[['link','Cable link','cable'],['switch','Switch port','network'],['ip','IP address','hard-drive'],['gateway','Gateway','waypoints'],['dns','DNS','search'],['internet','Internet','globe']];
const STATE={idle:'Waiting',running:'Testing…',pass:'Pass',warn:'Check',fail:'Fail',skip:'Not tested'};
const MARK={idle:'·',running:'',pass:'✓',warn:'!',fail:'✕',skip:'–'};
export function createCableDiscovery({state,api,esc,icon,refreshIcons,toast}){
  let info=null,selected=localStorage.getItem('seruli-cable-adapter')||'',seconds=90,mode='quick',findSwitch=true;
  let scan={phase:'idle'},result=null,scanError='',revision=-1,copyMessage='';
  let test={steps:{},speed:{phase:'idle'}},testRevision=-1,checking=false,speeding=false,testError='',fetching=false;
  const open=new Set(),painted=new Map();
  let records=[],projects=[],tab='test',project=localStorage.getItem('seruli-cable-project')||'',port='',recordId='',filter='',confirmDelete='',saveMessage='',autoSave=false;
  // LAN-F1-09 is followed by LAN-F1-10; a name without a number is not guessed.
  const nextPort=name=>{const m=name.match(/^(.*?)(\d+)$/);return m?m[1]+String(Number(m[2])+1).padStart(m[2].length,'0'):'';};
  const stored=()=>records.some(r=>r.id===recordId);
  const sameName=()=>stored()&&port.trim()?records.filter(r=>r.id!==recordId&&r.project===project&&r.port.toLowerCase()===port.trim().toLowerCase()):[];
  const visible=()=>state.active==='sites'&&state.view==='cable';
  const listening=()=>capturing.has(scan.phase);
  const busy=()=>checking||speeding||listening();
  const adapter=()=>info?.adapters.find(a=>a.id===selected);

  function acceptScan(value){
    if(!value)return;
    if(Number.isFinite(value.revision)){if(value.revision<=revision)return;revision=value.revision;}
    scan={...value,phase:value.phase||'complete'};
    if(listening()){const owner=info?.adapters.find(a=>a.captureId===value.adapterId);if(owner)selected=owner.id;if(value.seconds)seconds=value.seconds;if(value.mode)mode=value.mode;}
    if(Array.isArray(value.neighbors))result=value;
    if(value.phase==='error')scanError=value.message||'Discovery failed.';
    update();
  }
  function acceptTest(value){
    if(!value||!value.steps)return;
    if(!value.running&&value.adapter&&selected&&value.adapter!==selected)return;
    if(Number.isFinite(value.revision)){if(value.revision<=testRevision)return;testRevision=value.revision;}
    const onlySpeed=speeding&&value.running==='speed';
    test=value;checking=value.running==='check';speeding=value.running==='speed';
    if(value.running&&value.adapter)selected=value.adapter;
    // Speed readings arrive several times a second: repaint only the speed panel.
    if(onlySpeed&&visible()&&document.querySelector('#ct-dial'))paintSpeed();else update();
  }
  api.onDiscovery?.(acceptScan);
  api.onNetTest?.(acceptTest);

  async function refresh(){
    if(fetching)return;fetching=true;update();
    try{
      const [list,scanStatus,testStatus]=await Promise.all([api.netAdapters?api.netAdapters():null,Promise.resolve(api.discoveryStatus?.()).catch(()=>null),Promise.resolve(api.netTestStatus?.()).catch(()=>null)]);
      info=list;testError=list?'':'Cable testing requires the Seruli desktop app.';
      acceptTest(testStatus);acceptScan(scanStatus);
      if(info&&!busy()&&!info.adapters.some(a=>a.id===selected)){
        const up=info.adapters.filter(a=>!a.virtual&&a.link==='connected'),wired=up.filter(a=>!a.wireless);
        selected=wired.length===1?wired[0].id:!wired.length&&up.length===1?up[0].id:'';
      }
    }catch(e){testError=e.message;}
    finally{fetching=false;update();}
  }

  async function startTest(){
    const chosen=adapter();if(!chosen||busy())return;
    testError='';scanError='';copyMessage='';result=null;checking=true;if(stored()){port=nextPort(port.trim());const field=document.getElementById('ct-port');if(field)field.value=port;}recordId=crypto.randomUUID();autoSave=true;saveMessage='';for(const key of [...open])if(key!=='advanced')open.delete(key);
    test={adapter:chosen.id,steps:{link:{state:'running'}},speed:{phase:'idle'}};
    const listen=findSwitch&&info.capture.available&&chosen.captureId&&!chosen.wireless;
    scan={phase:listen?'starting':'idle'};update();
    // The two run side by side: a switch may take a minute to announce itself.
    if(listen)api.startDiscovery({adapter:chosen.captureId,seconds,mode}).then(acceptScan,e=>{scanError=e.message;scan={...scan,phase:'error'};update();});
    try{acceptTest(await api.startNetTest({adapter:chosen.id,kind:'check'}));}
    catch(e){testError=e.message;test={...test,steps:{}};}
    finally{checking=false;update();}
  }
  async function startSpeed(){
    const chosen=adapter();if(!chosen||checking||speeding)return;
    testError='';speeding=true;autoSave=true;test={...test,adapter:chosen.id,speed:{phase:'ping'}};update();
    try{acceptTest(await api.startNetTest({adapter:chosen.id,kind:'speed'}));}
    catch(e){testError=e.message;test={...test,speed:{phase:'idle'}};}
    finally{speeding=false;update();}
  }
  async function stop(){
    // A test cut short is not saved by itself; ending only the switch lookup still is.
    if(checking)autoSave=false;
    try{await Promise.all([checking||speeding?api.stopNetTest():null,listening()?api.stopDiscovery():null]);}
    catch(e){testError=e.message;update();}
  }
  async function importCapture(){
    try{if(!api.importDiscovery)throw Error('Open the desktop app to import PCAP.');const data=await api.importDiscovery();if(data){result=data;scan={phase:'idle'};scanError='';copyMessage='';update();}}
    catch(e){testError=e.message;update();}
  }

  const imported=()=>result?.source==='import';
  const neighbors=()=>result?.neighbors||[];
  // Only a live capture counts as a result of this test.
  const live=()=>imported()?[]:neighbors();
  const phaseText=()=>({starting:tr('Preparing capture'),opening:tr('Opening the Ethernet adapter'),permission:tr('Waiting for macOS permission — confirm in the system dialog'),listening:tr('Listening for LLDP/CDP announcements'),collecting:tr('Device found. Collecting for 5 more seconds'),stopping:tr('Stopping and summarizing')}[scan.phase]||'');
  const vlanText=n=>n.vlans.length?n.vlans.map(v=>v.id+' ('+v.kind+')').join(', '):tr('Not advertised');
  const speedText=mbps=>!mbps?'':mbps>=1000?tr('{n} Gbps',{n:mbps/1000}):tr('{n} Mbps',{n:mbps});

  /** Turns raw step data into a headline, details and advice. */
  function describe(key){
    if(key==='switch')return describeSwitch();
    const step=test.steps[key]||{state:'idle'},view={state:step.state,value:'',rows:[],note:''};
    const row=(label,value)=>{if(value!==''&&value!==undefined&&value!==null)view.rows.push([tr(label),value]);};
    const ms=value=>value===null||value===undefined?'':tr('{n} ms',{n:Math.round(value*10)/10});
    switch(step.code){
      case 'no-link':view.value=tr('No link');view.note=tr('The system reports no cable connection. Check the plug, the cable and the switch port.');break;
      case 'up':case 'slow-link':case 'half-duplex':
        view.value=speedText(step.speedMbps)||tr('Connected');row('Link speed',speedText(step.speedMbps));row('Duplex',step.duplex?tr(step.duplex==='full'?'Full duplex':'Half duplex'):'');
        if(step.code==='slow-link')view.note=tr('Below 1 Gbps. If both ends support gigabit, check the cable or the port.');
        if(step.code==='half-duplex')view.note=tr('Half duplex often means a speed or duplex setting mismatch on the switch port.');break;
      case 'no-address':case 'self-assigned':view.value=step.address||tr('No IP address');view.note=tr('No address from DHCP. Check the port VLAN and the DHCP server.');row('IP address',step.address);break;
      case 'dhcp':case 'static':view.value=step.address;row('Source',step.code==='dhcp'?'DHCP':tr('Set manually'));row('Subnet mask',step.netmask);row('DHCP server',step.server);break;
      case 'unreadable':view.value=tr('Could not read settings');view.note=tr('The system did not return this adapter’s settings.');break;
      case 'no-gateway':view.value=tr('No gateway');view.note=tr('This network gave no default gateway, so other networks cannot be reached.');break;
      case 'reachable':case 'loss':view.value=ms(step.ms);row('Address',step.address);row('Replies',`${step.received}/${step.sent}`);if(step.code==='loss')view.note=tr('Some replies were lost.');break;
      case 'no-reply':view.value=tr('No ping reply');row('Address',step.address);view.note=tr('Some gateways block ping. If Internet passes, the path works.');break;
      case 'resolved':view.value=ms(step.ms);row('Servers',step.servers.join(', '));break;
      case 'no-dns':view.value=tr('No DNS server');break;
      case 'dns-failed':view.value=tr('No answer');row('Servers',step.servers.join(', '));view.note=tr('Names could not be looked up through these servers.');break;
      case 'online':view.value=ms(step.ms);break;
      case 'portal':view.value=tr('Sign-in page');view.note=tr('Something else answered. A sign-in page or web filter may be in the way.');break;
      case 'offline':view.value=tr('Not reachable');view.note=tr('No secure connection to the test server. A firewall or required proxy can also cause this.');break;
      case 'needs-link':view.value='';view.note=tr('Needs a cable link first.');break;
      case 'needs-ip':view.value='';view.note=tr('Needs an IP address first.');break;
    }
    return view;
  }
  function describeSwitch(){
    const view={state:'idle',value:'',rows:[],note:'',extra:''},found=live()[0],chosen=adapter();
    if(found){view.state=listening()?'running':'pass';view.value=found.port;view.note=listening()?phaseText():'';view.rows=[[tr('Switch / Neighbor'),found.name||tr('Not advertised')],[tr('VLAN'),vlanText(found)]];return view;}
    if(listening()){view.state='running';view.value='';view.note=phaseText()+' — '+tr('Switches may announce only every 30–60 seconds. Results appear as soon as they arrive.');return view;}
    if(scan.phase==='error'){view.state='warn';view.value=tr('Could not listen');view.note=tr(scanError);view.extra=tr('Start again to re-request permission, or refresh after checking the driver and adapter.');return view;}
    if(result&&!imported()){view.state='warn';view.value=tr('Not found');view.note=tr('No LLDP/CDP announcement yet')+'. '+tr('This does not mean the cable is faulty or the port is disconnected.');view.extra=[result.invalid?tr('{n} frames could not be decoded. Check the driver, or open a PCAP file to inspect further.',{n:result.invalid}):'',tr('Make sure the switch has LLDP transmit or CDP enabled on that port.'),tr('Try a 120-second full scan, or plug in directly instead of through a dock or phone.')].filter(Boolean).join(' ');return view;}
    if(info&&!info.capture.available){view.state='skip';view.value=tr('Capture not set up');view.note=info.capture.message?tr(info.capture.message):'';view.extra=tr('Windows needs Wireshark and Npcap. macOS uses the built-in tcpdump.');view.setup=true;return view;}
    if(chosen?.wireless){view.state='skip';view.note=tr('Switch port lookup needs a wired LAN adapter.');return view;}
    if(test.steps.link&&!findSwitch){view.state='skip';view.note=tr('Switch port lookup is turned off under Advanced.');}
    return view;
  }

  function summary(){
    const found=live()[0],link=test.steps.link;
    const tile=(label,value,extra='')=>`<div class="ct-tile${value?'':' empty'}"><span>${tr(label)}</span><strong>${value?esc(value):'—'}</strong>${extra?`<small>${esc(extra)}</small>`:''}</div>`;
    return tile('Switch',found?found.name||found.chassis:'',found?found.addresses.join(' · '):'')
      +tile('Port',found?.port,found?.portDescription)
      +tile('VLAN',found?found.vlans.map(v=>v.id).join(', '):'',found&&!found.vlans.length?tr('Not advertised'):'')
      +tile('Link speed',link?speedText(link.speedMbps):'',link?.duplex?tr(link.duplex==='full'?'Full duplex':'Half duplex'):'');
  }
  function verdict(){
    const views=STEPS.map(([key])=>describe(key)),count=value=>views.filter(v=>v.state===value).length;
    if(busy()&&(checking||listening()))return ['running',tr('Testing…')];
    if(!test.steps.link||views.every((v,i)=>STEPS[i][0]==='switch'||v.state==='idle'))return ['idle',tr('Ready to test')];
    if(count('fail'))return ['fail',tr('{n} problem(s) found',{n:count('fail')})];
    if(count('warn'))return ['warn',tr('{n} item(s) to check',{n:count('warn')})];
    if(STEPS.some(([key],i)=>key!=='switch'&&views[i].state==='idle'))return ['warn',tr('Stopped before finishing')];
    if(count('pass')<STEPS.length)return ['idle',tr('{n} passed · {m} not tested',{n:count('pass'),m:STEPS.length-count('pass')})];
    return ['pass',tr('All tests passed')];
  }
  function stepsHtml(){
    return STEPS.map(([key,title,symbol])=>{const v=describe(key);if(key==='link'&&adapter()?.wireless)title='Wi-Fi connection';
      const rows=v.rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
      const setup=v.setup?`<div class="discovery-actions"><button type="button" class="button secondary" data-cable-setup="wireshark">${tr('Wireshark download')}</button><button type="button" class="button secondary" data-cable-setup="npcap">${tr('Npcap download')}</button></div>`:'';
      const body=(rows?`<dl>${rows}</dl>`:'')+(v.note?`<p>${esc(v.note)}</p>`:'')+(v.extra?`<p>${esc(v.extra)}</p>`:'')+setup;
      const expanded=open.has(key)||v.state==='fail'||v.state==='warn'||v.setup||(key==='switch'&&v.state!=='idle');
      return `<li class="ct-step is-${v.state}" data-step="${key}"><span class="ct-mark" aria-hidden="true">${MARK[v.state]}</span><details ${expanded?'open':''}><summary>${icon(symbol)}<span class="ct-title">${tr(title)}</span><span class="ct-value">${esc(v.value)}</span><span class="ct-state">${tr(STATE[v.state])}</span></summary><div class="ct-detail">${body||`<p>${tr('No details yet.')}</p>`}</div></details></li>`;}).join('');
  }
  // The dial is built once and then moved, so it glides between readings.
  let shown=0,target=0,frame=0;
  function drawDial(){
    const dial=document.querySelector('#ct-dial');if(!dial){frame=0;return;}
    shown+=(target-shown)*.14;if(Math.abs(target-shown)<.05||matchMedia('(prefers-reduced-motion: reduce)').matches)shown=target;
    // Logarithmic, so 10 Mbps and 1000 Mbps are both readable on one dial.
    const fraction=Math.min(1,Math.log10(1+shown)/Math.log10(1001)),arc=dial.querySelector('.ct-arc');
    arc.setAttribute('stroke-dasharray',`${(fraction*100).toFixed(2)} 100`);arc.toggleAttribute('hidden',!fraction);
    dial.querySelector('strong').textContent=shown?(shown>=100?Math.round(shown):Math.round(shown*10)/10):'—';
    frame=shown===target?0:requestAnimationFrame(drawDial);
  }
  function paintDial(){
    const dial=document.querySelector('#ct-dial');if(!dial)return;
    const s=test.speed;target=(s.phase==='download'||s.phase==='upload'?s.live:s.download)||0;
    const caption={ping:tr('Measuring response time…'),download:tr('Downloading…'),upload:tr('Uploading…'),done:s.download===null?tr('No result'):tr('Download'),stopped:tr('Stopped'),error:tr('No result')}[s.phase]||tr('Not measured yet');
    dial.querySelector('.ct-arc').setAttribute('class',`ct-arc is-${s.phase}`);
    dial.querySelector('svg').setAttribute('aria-label',`${caption} ${target} Mbps`);
    dial.querySelector('small').textContent=caption;
    dial.classList.toggle('is-pinging',s.phase==='ping');
    if(!frame)drawDial();
  }
  const paintSpeed=()=>{paintDial();set('ct-speed-body',speedHtml());};
  function speedHtml(){
    const s=test.speed,number=(value,unit)=>value===null||value===undefined?'—':`${value}<small>${unit}</small>`;
    const errors={'other-route':'The traffic left through another connection, so no speed is shown. Turn off Wi-Fi or VPN and try again.','rate-limit':'The test server is limiting this network. Try again in about {n} minute(s).',failed:'The speed test did not finish. Check the connection and try again.'};
    return `<dl class="ct-metrics"><div><dt>${tr('Download')}</dt><dd data-metric="download">${number(s.download,'Mbps')}</dd></div><div><dt>${tr('Upload')}</dt><dd data-metric="upload">${number(s.upload,'Mbps')}</dd></div><div><dt>${tr('Ping')}</dt><dd>${number(s.ping,'ms')}</dd></div><div><dt>${tr('Jitter')}</dt><dd>${number(s.jitter,'ms')}</dd></div></dl>
      ${s.phase==='error'||s.phase==='done'&&s.code?`<p class="ct-alert" role="alert">${tr(errors[s.code]||errors.failed,{n:s.retryMinutes||1})}</p>`:''}
      ${s.phase==='done'?`<p class="form-hint">${tr('Used {n} MB of data.',{n:Math.round(s.used/1e6)})}${s.verified===false?' '+tr('Could not confirm which connection carried the traffic.'):''}</p>`:''}`;
  }
  function neighborsHtml(){
    if(!neighbors().length)return imported()?`<section class="ct-panel cable-results"><h2>${tr('No LLDP/CDP announcement yet')}</h2><p class="form-hint">${tr('Imported capture — historical packet data, not a live cable test.')}</p></section>`:'';
    return `<section class="ct-panel cable-results"><h2>${tr('Devices found on this cable')}</h2><p class="form-hint">${imported()?tr('Imported capture — historical packet data, not a live cable test.'):tr('{frames} frames · {n} unique announcements',{frames:result.packets||0,n:neighbors().length})}</p>${neighbors().map(n=>`<article class="cable-neighbor"><div class="ct-neighbor-head"><span class="role-tag">${esc(n.protocol)}</span><h3>${esc(n.name||n.chassis||tr('Name not advertised'))}</h3><span class="cable-age" data-captured="${esc(n.capturedAt)}" data-ttl="${esc(n.ttl)}" data-historical="${imported()}"></span></div><dl class="ct-facts">${[['Port',n.port],['VLAN',vlanText(n)],['Management IP',n.addresses.join(' · ')||tr('Not advertised')],['Port description',n.portDescription||tr('Not advertised')]].map(([label,value])=>`<div><dt>${tr(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><details data-keep="n-${esc(n.sourceMac)}-${esc(n.protocol)}" ${open.has(`n-${n.sourceMac}-${n.protocol}`)?'open':''}><summary>${tr('Announcement details')}</summary><p>${tr('Chassis ID:')} ${esc(n.chassis)}<br>${tr('Source MAC:')} ${esc(n.sourceMac)}<br>${tr('Captured:')} ${esc(new Date(n.capturedAt).toLocaleString(locale()))}<br>${tr('Advertised hold time:')} ${esc(tr('{n} seconds',{n:n.ttl}))}<br>${tr('Platform / capabilities:')} ${esc([n.platform,...(n.capabilities||[])].filter(Boolean).join(' · ')||tr('Not advertised'))}</p><pre>${esc(n.description||tr('No system description advertised.'))}</pre></details></article>`).join('')}<p class="form-hint">${tr('Values are as advertised by the neighbor, which may be an IP phone or AP in between. VLAN shows only the advertised PVID/native VLAN, not every VLAN, and this is not a wire test.')}</p></section>`;
  }
  function report(){
    const lines=['Seruli — '+tr('Cable discovery'),`${tr('Time')}: ${new Date().toLocaleString(locale())}`];
    const s=test.speed;
    if(imported())lines.push(tr('Imported capture — historical packet data, not a live cable test.'));
    else if(test.steps.link&&test.steps.link.state!=='idle'){
      lines.push(`${tr('Network adapter')}: ${info?.adapters.find(a=>a.id===test.adapter)?.name||test.adapter}`,'');
      for(const [key,title] of STEPS){const v=describe(key),name=key==='link'&&info?.adapters.find(a=>a.id===test.adapter)?.wireless?'Wi-Fi connection':title;lines.push(`[${tr(STATE[v.state])}] ${tr(name)}${v.value?': '+v.value:''}`,...v.rows.map(([label,value])=>`    ${label}: ${value}`));}
      if(s.phase==='done')lines.push('',`${tr('Download')}: ${s.download??'—'} Mbps`,`${tr('Upload')}: ${s.upload??'—'} Mbps`,`${tr('Ping')}: ${s.ping} ms · ${tr('Jitter')}: ${s.jitter} ms`);
    }
    for(const n of neighbors())lines.push('',`${n.protocol}: ${n.name||n.chassis}`,`${tr('Port')}: ${n.port}`,`${tr('VLAN')}: ${vlanText(n)}`,`${tr('Management IP')}: ${n.addresses.join(', ')||tr('Not advertised')}`,`${tr('Port description')}: ${n.portDescription||tr('Not advertised')}`,`${tr('Source MAC:')} ${n.sourceMac}`,`${tr('Captured:')} ${n.capturedAt}`);
    return lines.join('\n');
  }

  const finished=()=>!busy()&&!!test.steps.link&&test.steps.link.state!=='idle'&&test.adapter===selected;
  async function loadSaved(){
    if(!api.listCableTests)return;
    try{({records,projects}=await api.listCableTests());if(!projects.includes(project))project='';if(!projects.includes(filter))filter=project||projects[0]||'';update();}catch(e){testError=e.message;update();}
  }
  async function saveResult(){
    if(!finished()||!project)return;
    autoSave=false;recordId||=crypto.randomUUID();
    const found=live()[0],s=test.speed,done=s.phase==='done';
    try{
      const record=await api.saveCableTest({id:recordId,project,port,report:report(),tone:verdict()[0],adapter:adapter()?.name||test.adapter,switchName:found?found.name||found.chassis:'',switchPort:found?.port||'',vlan:found?found.vlans.map(v=>v.id).join(', '):'',ip:test.steps.ip?.address||'',linkMbps:test.steps.link.speedMbps||null,download:done?s.download:null,upload:done?s.upload:null,ping:done?s.ping:null,jitter:done?s.jitter:null});
      filter=record.project;saveMessage=tr('Saved');await loadSaved();
    }catch(e){saveMessage=tr(e.message);update();}
  }
  async function copyText(value){
    try{
      if(api.writeClipboard)await api.writeClipboard(value);else if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);else throw Error('Clipboard unavailable.');
      toast('Report copied');
    }catch(e){toast(e.message);}
  }
  async function createProject(){
    const field=document.getElementById('ct-new-name');
    try{const name=await api.createCableProject(field.value);field.value='';project=filter=name;localStorage.setItem('seruli-cable-project',name);await loadSaved();}
    catch(e){toast(e.message.replace(/^.*Error: /,''));}
  }
  const shownRecords=()=>records.filter(r=>r.project===filter);
  function exportCsv(){
    // Switch names come from the network, so stop spreadsheets from reading a cell as a formula.
    const cell=v=>{const s=String(v??'');return '"'+(/^[=+\-@\t]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"';};
    const head=['Project','LAN port','Time','Result','Switch','Switch port','VLAN','IP address','Link Mbps','Download Mbps','Upload Mbps','Ping ms','Jitter ms','Network adapter'];
    const rows=shownRecords().map(r=>[r.project,r.port,r.savedAt,r.tone,r.switchName,r.switchPort,r.vlan,r.ip,r.linkMbps,r.download,r.upload,r.ping,r.jitter,r.adapter]);
    const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...rows].map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv'}));
    link.download=(filter||'seruli').replace(/[\\/:*?"<>|]/g,'_')+'-cable-tests.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  function paintSaved(){
    if(!document.getElementById('ct-results'))return;
    for(const button of document.querySelectorAll('#content [data-tab]'))button.setAttribute('aria-selected',String(button.dataset.tab===tab));
    document.getElementById('ct-test').hidden=tab!=='test';document.getElementById('ct-results').hidden=tab!=='results';
    set('ct-target',`<option value="">${tr('Don’t save')}</option>${projects.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('')}<option value="+new">${tr('+ New project…')}</option>`);
    const target=document.getElementById('ct-target');target.value=project;
    document.getElementById('ct-save-row').hidden=!project;
    document.getElementById('ct-save').disabled=!finished()||!project;
    const twins=sameName();
    set('ct-save-note',twins.length?`${esc(tr('Saved. This project already has {name}.',{name:port.trim()}))} <button type="button" class="button secondary" id="ct-replace">${tr('Replace the old one')}</button>`:esc(saveMessage));
    const count=name=>records.filter(r=>r.project===name).length;
    set('ct-folders',projects.map(name=>`<button type="button" class="ct-folder" data-folder="${esc(name)}" aria-pressed="${filter===name}">${icon('folder')}<span>${esc(name)}</span><small>${count(name)}</small></button>`).join(''));
    const list=shownRecords(),dash=v=>v===null||v===''?'—':esc(v),tone={pass:'Pass',warn:'Check',fail:'Fail',idle:'Not tested'};
    set('ct-saved',!filter?`<p class="form-hint">${tr('Create a project, then choose it under Save to on the Test tab.')}</p>`:`<div class="ct-saved-head"><h2>${esc(filter)}</h2><button type="button" class="button secondary" id="ct-export" ${list.length?'':'disabled'}>${icon('download')} ${tr('Export CSV')}</button><button type="button" class="button secondary" id="ct-drop">${tr(confirmDelete==='project:'+filter?'Confirm delete':'Delete project')}</button></div>${!list.length?`<p class="form-hint">${tr('Nothing saved in this project yet.')}</p>`:
      `<div class="ct-table"><table><thead><tr>${['LAN port','Result','Switch port','VLAN','Link speed','Download / Upload','Time'].map(h=>`<th>${tr(h)}</th>`).join('')}<th></th></tr></thead><tbody>${list.map(r=>`<tr><td><strong>${dash(r.port)}</strong></td><td class="is-${r.tone}">${tr(tone[r.tone]||'Not tested')}</td><td>${dash(r.switchPort)}<small>${esc(r.switchName)}</small></td><td>${dash(r.vlan)}</td><td>${r.linkMbps?esc(speedText(r.linkMbps)):'—'}</td><td>${dash(r.download)} / ${dash(r.upload)}</td><td>${esc(new Date(r.savedAt).toLocaleString(locale()))}</td><td class="ct-row-actions"><button type="button" class="icon-button" data-record-copy="${esc(r.id)}" title="${tr('Copy report')}" aria-label="${tr('Copy report')}">${icon('copy')}</button><button type="button" class="${confirmDelete===r.id?'button secondary':'icon-button'}" data-record-delete="${esc(r.id)}" title="${tr('Delete')}" aria-label="${tr('Delete')}">${confirmDelete===r.id?tr('Confirm delete'):icon('x')}</button></td></tr>`).join('')}</tbody></table></div>`}`);
  }
  function render(){
    painted.clear();
    document.querySelector('#content').innerHTML=`<div class="ct"><section class="page-heading"><div><h1>${tr('Cable discovery')}</h1></div><div id="ct-heading-actions" class="discovery-actions"></div></section>
      <div class="ct-tabs" role="tablist"><button type="button" role="tab" data-tab="test">${tr('Test')}</button><button type="button" role="tab" data-tab="results">${tr('Results')}</button></div>
      <div class="ct-stack" id="ct-test">
      <section class="ct-bar"><label class="field"><span>${tr('Network adapter')}</span><select id="ct-adapter" aria-label="${tr('Network adapter')}"></select></label><label class="field"><span>${tr('Save to')}</span><select id="ct-target" aria-label="${tr('Save to')}"></select></label><button type="button" class="button secondary ct-refresh" id="cable-refresh" title="${tr('Refresh adapters')}" aria-label="${tr('Refresh adapters')}">${icon('refresh-cw')}</button><span id="ct-action"></span>
        <div id="ct-save-row"><input id="ct-port" maxlength="80" value="${esc(port)}" aria-label="${tr('LAN port name (optional)')}" placeholder="${tr('LAN port name (optional)')} · LAN-F1-01" autocomplete="off"/><button type="button" class="button secondary" id="ct-save">${tr('Save result')}</button><span class="form-hint" id="ct-save-note" role="status"></span></div></section>
      <p class="ct-hint" id="ct-hint"></p><p class="ct-alert" id="ct-error" role="alert"></p>
      <div class="ct-verdict" id="ct-verdict" role="status"></div>
      <section class="ct-summary" id="ct-summary" aria-label="${tr('Summary')}"></section>
      <div class="ct-columns"><section class="ct-panel"><h2>${tr('Test results')}</h2><ol class="ct-steps" id="ct-steps"></ol></section>
      <section class="ct-panel ct-speed"><h2>${tr('Speed test')}</h2><div id="ct-dial"><svg viewBox="0 0 200 116" role="img"><path class="ct-track" d="M16 104a84 84 0 0 1 168 0"/><path class="ct-arc" d="M16 104a84 84 0 0 1 168 0" pathLength="100" stroke-dasharray="0 100" hidden/></svg><div class="ct-reading"><strong>—</strong><span>Mbps</span><small></small></div></div><div id="ct-speed-body"></div><div id="ct-speed-action"></div><p class="form-hint">${tr('Sends test data to speed.cloudflare.com over the selected adapter. It can use several hundred MB.')}</p></section></div>
      <div id="ct-neighbors"></div>
      <details class="ct-panel ct-advanced" data-keep="advanced" ${open.has('advanced')?'open':''}><summary>${tr('Advanced')}</summary>
        <label class="check-row"><input type="checkbox" id="ct-find" ${findSwitch?'checked':''}/> ${tr('Find the switch port (LLDP/CDP)')}</label>
        <div class="form-row"><label class="field">${tr('Scan mode')}<select id="ct-mode" aria-label="${tr('Scan mode')}"><option value="quick" ${mode==='quick'?'selected':''}>${tr('Quick — stop 5 seconds after the first result')}</option><option value="full" ${mode==='full'?'selected':''}>${tr('Full — listen the whole window, LLDP + CDP')}</option></select></label><label class="field">${tr('Listen window')}<select id="ct-seconds" aria-label="${tr('Listen window')}">${[30,60,90,120].map(n=>`<option value="${n}" ${seconds===n?'selected':''}>${tr('{n} seconds',{n})}</option>`).join('')}</select></label></div>
        <button type="button" class="button secondary" id="cable-import">${icon('file-text')} ${tr('Open LLDP/CDP PCAP')}</button>
        <p class="form-hint">${tr('The system may ask for permission to capture packets. Seruli never receives your administrator password, only listens for LLDP/CDP, and changes nothing on the switch.')}</p>
        <p class="form-hint">${tr('A computer LAN port cannot measure PoE, cable length or wiring. Use a cable tester for those.')}</p></details></div>
      <div class="ct-stack" id="ct-results" hidden><form class="ct-new" id="ct-new"><input id="ct-new-name" maxlength="120" aria-label="${tr('New project name')}" placeholder="${tr('New project name')}" autocomplete="off"/><button type="submit" class="button secondary">${icon('plus')} ${tr('Create project')}</button></form><div class="ct-folders" id="ct-folders"></div><section class="ct-panel" id="ct-saved"></section></div></div>`;
    const root=document.querySelector('#content .ct');
    root.addEventListener('click',onClick);
    root.addEventListener('input',e=>{if(e.target.id==='ct-port'){port=e.target.value;saveMessage='';paintSaved();}});
    root.addEventListener('submit',e=>{e.preventDefault();createProject();});
    root.addEventListener('change',e=>{
      if(e.target.id==='ct-adapter'){selected=e.target.value;localStorage.setItem('seruli-cable-adapter',selected);test={steps:{},speed:{phase:'idle'}};result=null;scan={phase:'idle'};scanError='';testError='';recordId='';autoSave=false;saveMessage='';update();}
      // Renaming after the automatic save renames that row.
      if(e.target.id==='ct-port'&&stored())saveResult();
      if(e.target.id==='ct-target'){
        saveMessage='';
        if(e.target.value==='+new'){tab='results';paintSaved();document.getElementById('ct-new-name').focus();return;}
        project=e.target.value;if(project)filter=project;localStorage.setItem('seruli-cable-project',project);paintSaved();
      }
      if(e.target.id==='ct-mode')mode=e.target.value;
      if(e.target.id==='ct-seconds')seconds=Number(e.target.value);
      if(e.target.id==='ct-find'){findSwitch=e.target.checked;update();}
    });
    // Remember what the user opened, because results repaint while a test runs.
    root.addEventListener('toggle',e=>{const key=e.target.dataset?.keep||e.target.closest?.('[data-step]')?.dataset.step;if(key)e.target.open?open.add(key):open.delete(key);},true);
    update();
  }
  async function onClick(event){
    const button=event.target.closest('button');if(!button)return;
    const {recordCopy,recordDelete,folder}=button.dataset;
    if(button.dataset.tab){tab=button.dataset.tab;confirmDelete='';update();}
    else if(folder){filter=folder;confirmDelete='';paintSaved();}
    else if(button.id==='ct-drop'){
      if(confirmDelete!=='project:'+filter){confirmDelete='project:'+filter;paintSaved();return;}
      confirmDelete='';
      try{await api.deleteCableProject(filter);await loadSaved();}catch(e){testError=e.message;update();}
    }
    else if(button.id==='ct-save')saveResult();
    else if(button.id==='ct-replace'){
      try{for(const twin of sameName())await api.deleteCableTest(twin.id);await loadSaved();}catch(e){testError=e.message;update();}
    }
    else if(button.id==='ct-export')exportCsv();
    else if(recordCopy)copyText(records.find(r=>r.id===recordCopy)?.report||'');
    else if(recordDelete){
      if(confirmDelete!==recordDelete){confirmDelete=recordDelete;paintSaved();return;}
      confirmDelete='';if(recordId===recordDelete)recordId='';
      try{await api.deleteCableTest(recordDelete);await loadSaved();}catch(e){testError=e.message;update();}
    }
    else if(button.id==='ct-start')startTest();
    else if(button.id==='ct-stop')stop();
    else if(button.id==='ct-speed-start')startSpeed();
    else if(button.id==='cable-refresh')refresh();
    else if(button.id==='cable-import')importCapture();
    else if(button.dataset.cableSetup)api.discoverySetup?api.discoverySetup(button.dataset.cableSetup):toast('Open wireshark.org/download.html or npcap.com in your browser.');
    else if(button.id==='cable-copy'){try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable.');await navigator.clipboard.writeText(report());copyMessage='Report copied';}catch(e){copyMessage=e.message;}update();}
  }
  /** Replaces only the parts that changed, so focus and open sections survive live updates. */
  function set(id,html){
    const element=document.getElementById(id);if(!element||painted.get(id)===html)return;
    const focused=element.contains(document.activeElement)?document.activeElement:null;
    const marker=focused?(focused.id?'#'+focused.id:focused.tagName==='SUMMARY'?`[data-step="${focused.closest('[data-step]')?.dataset.step}"] summary`:''):'';
    painted.set(id,html);element.innerHTML=html;refreshIcons();
    if(marker)element.querySelector(marker)?.focus({preventScroll:true});
  }
  function update(){
    // With a project chosen, every finished test is kept, even if another page is open.
    if(autoSave&&project&&finished())saveResult();
    if(!visible()||!document.querySelector('#content .ct'))return;
    const chosen=adapter(),running=busy();
    // Read what is open now: the toggle event may not have arrived before this repaint.
    document.querySelectorAll('#content .ct details').forEach(d=>{const key=d.dataset.keep||d.closest('[data-step]')?.dataset.step;if(key)d.open?open.add(key):open.delete(key);});
    const label=a=>a.name+(a.wireless?' · Wi-Fi':a.virtual?' · '+tr('Virtual'):a.link==='connected'?' · '+tr('Connected'):a.link==='disconnected'?' · '+tr('Disconnected'):'');
    set('ct-adapter',`<option value="">${tr('Select a network adapter…')}</option>${(info?.adapters||[]).map(a=>`<option value="${esc(a.id)}" ${selected===a.id?'selected':''}>${esc(label(a))}</option>`).join('')}`);
    const select=document.getElementById('ct-adapter');select.value=chosen?selected:'';select.disabled=running||fetching;
    document.getElementById('cable-refresh').disabled=running||fetching;
    document.getElementById('cable-import').disabled=running;
    for(const id of ['ct-mode','ct-seconds','ct-find'])document.getElementById(id).disabled=running;
    set('ct-action',running?`<button type="button" class="button secondary ct-go" id="ct-stop" ${scan.phase==='stopping'?'disabled':''}>${icon('x')} ${tr('Stop')}</button>`:`<button type="button" class="button primary ct-go" id="ct-start" ${!chosen||fetching?'disabled':''}>${icon('search')} ${tr('Start test')}</button>`);
    set('ct-hint',esc(!info?'':!info.adapters.length?tr('No network adapter found. Plug in a USB LAN adapter, then refresh.'):!chosen?tr('Choose the adapter the cable is plugged into.'):chosen.wireless?tr('This is Wi-Fi. Choose a wired adapter to test a cable.'):chosen.virtual?tr('This is a virtual adapter. Choose the physical one.'):''));
    set('ct-error',testError?esc(tr(testError)):'');
    const [tone,text]=verdict();
    set('ct-verdict',`<span class="is-${tone}">${esc(text)}</span><span class="ct-elapsed" id="ct-elapsed"></span>`);
    set('ct-heading-actions',tab==='test'&&((test.steps.link&&test.steps.link.state!=='idle'&&!checking)||neighbors().length)?`<span class="copy-status" role="status">${esc(copyMessage?tr(copyMessage):'')}</span><button type="button" class="button secondary" id="cable-copy">${icon('file-text')} ${tr('Copy report')}</button>`:'');
    set('ct-summary',live().length||test.steps.link?summary():'');
    set('ct-steps',stepsHtml());
    paintSpeed();
    const ready=chosen&&test.adapter===chosen.id&&test.steps.internet?.state==='pass';
    set('ct-speed-action',speeding?`<button type="button" class="button secondary ct-go" id="ct-stop">${tr('Stop')}</button>`:`<button type="button" class="button primary ct-go" id="ct-speed-start" ${ready&&!checking?'':'disabled'}>${tr(test.speed.phase==='done'?'Test speed again':'Test speed')}</button>${ready?'':`<p class="form-hint">${tr('Available after the Internet test passes.')}</p>`}`);
    set('ct-neighbors',neighborsHtml());
    paintSaved();
    tick();
  }
  function tick(){
    if(!visible())return;
    const elapsed=document.getElementById('ct-elapsed');
    if(elapsed)elapsed.textContent=!listening()?'':scan.startedAt?tr('{elapsed}s elapsed · about {remaining}s left',{elapsed:Math.max(0,Math.floor((Date.now()-scan.startedAt)/1000)),remaining:Math.max(0,Math.ceil(((scan.deadline||scan.startedAt+seconds*1000)-Date.now())/1000))}):tr('Timing starts once the adapter opens');
    document.querySelectorAll('#content [data-captured]').forEach(el=>{
      if(el.dataset.historical==='true'){el.textContent=tr('Historical capture');return;}
      const age=Math.max(0,Math.floor((Date.now()-Date.parse(el.dataset.captured))/1000));
      el.textContent=!Number.isFinite(age)?'':age>=Number(el.dataset.ttl)?tr('Announcement expired — scan again'):tr('Received {n}s ago',{n:age});
    });
  }
  setInterval(tick,1000);
  return {enter(){render();refresh();loadSaved();},render};
}
