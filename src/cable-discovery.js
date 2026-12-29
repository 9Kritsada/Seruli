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
    test=value;checking=value.running==='check';speeding=value.running==='speed';
    if(value.running&&value.adapter)selected=value.adapter;
    update();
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
    testError='';scanError='';copyMessage='';result=null;checking=true;for(const key of [...open])if(key!=='advanced')open.delete(key);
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
    testError='';speeding=true;test={...test,adapter:chosen.id,speed:{phase:'ping'}};update();
    try{acceptTest(await api.startNetTest({adapter:chosen.id,kind:'speed'}));}
    catch(e){testError=e.message;test={...test,speed:{phase:'idle'}};}
    finally{speeding=false;update();}
  }
  async function stop(){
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
  function gauge(){
    const s=test.speed,value=s.phase==='download'||s.phase==='upload'?s.live||0:s.download||0;
    // Logarithmic, so 10 Mbps and 1000 Mbps are both readable on one dial.
    const fraction=Math.min(1,Math.log10(1+value)/Math.log10(1001));
    const caption={ping:tr('Measuring response time…'),download:tr('Downloading…'),upload:tr('Uploading…'),done:s.download===null?tr('No result'):tr('Download'),stopped:tr('Stopped'),error:tr('No result')}[s.phase]||tr('Not measured yet');
    return `<svg viewBox="0 0 200 116" role="img" aria-label="${esc(caption)} ${value} Mbps"><path class="ct-track" d="M16 104a84 84 0 0 1 168 0"/><path class="ct-arc is-${s.phase}" d="M16 104a84 84 0 0 1 168 0" pathLength="100" stroke-dasharray="${(fraction*100).toFixed(1)} 100" ${fraction?'':'hidden'}/></svg><div class="ct-reading"><strong>${value?Math.round(value*10)/10:'—'}</strong><span>Mbps</span><small>${caption}</small></div>`;
  }
  function speedHtml(){
    const s=test.speed,number=(value,unit)=>value===null||value===undefined?'—':`${value}<small>${unit}</small>`;
    const errors={'other-route':'The traffic left through another connection, so no speed is shown. Turn off Wi-Fi or VPN and try again.','rate-limit':'The test server is limiting this network. Try again in about {n} minute(s).',failed:'The speed test did not finish. Check the connection and try again.'};
    return `${gauge()}<dl class="ct-metrics"><div><dt>${tr('Download')}</dt><dd data-metric="download">${number(s.download,'Mbps')}</dd></div><div><dt>${tr('Upload')}</dt><dd data-metric="upload">${number(s.upload,'Mbps')}</dd></div><div><dt>${tr('Ping')}</dt><dd>${number(s.ping,'ms')}</dd></div><div><dt>${tr('Jitter')}</dt><dd>${number(s.jitter,'ms')}</dd></div></dl>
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

  function render(){
    painted.clear();
    document.querySelector('#content').innerHTML=`<div class="ct"><section class="page-heading"><div><h1>${tr('Cable discovery')}</h1><p>${tr('Plug in the cable, press Start, and read the result from top to bottom.')}</p></div><div id="ct-heading-actions" class="discovery-actions"></div></section>
      <section class="ct-bar"><label class="field"><span>${tr('Network adapter')}</span><select id="ct-adapter" aria-label="${tr('Network adapter')}"></select></label><button type="button" class="button secondary ct-refresh" id="cable-refresh" title="${tr('Refresh adapters')}" aria-label="${tr('Refresh adapters')}">${icon('refresh-cw')}</button><span id="ct-action"></span></section>
      <p class="ct-hint" id="ct-hint"></p><p class="ct-alert" id="ct-error" role="alert"></p>
      <div class="ct-verdict" id="ct-verdict" role="status"></div>
      <section class="ct-summary" id="ct-summary" aria-label="${tr('Summary')}"></section>
      <div class="ct-columns"><section class="ct-panel"><h2>${tr('Test results')}</h2><ol class="ct-steps" id="ct-steps"></ol></section>
      <section class="ct-panel ct-speed"><h2>${tr('Speed test')}</h2><div id="ct-speed-body"></div><div id="ct-speed-action"></div><p class="form-hint">${tr('Sends test data to speed.cloudflare.com over the selected adapter. It can use several hundred MB.')}</p></section></div>
      <div id="ct-neighbors"></div>
      <details class="ct-panel ct-advanced" data-keep="advanced" ${open.has('advanced')?'open':''}><summary>${tr('Advanced')}</summary>
        <label class="check-row"><input type="checkbox" id="ct-find" ${findSwitch?'checked':''}/> ${tr('Find the switch port (LLDP/CDP)')}</label>
        <div class="form-row"><label class="field">${tr('Scan mode')}<select id="ct-mode" aria-label="${tr('Scan mode')}"><option value="quick" ${mode==='quick'?'selected':''}>${tr('Quick — stop 5 seconds after the first result')}</option><option value="full" ${mode==='full'?'selected':''}>${tr('Full — listen the whole window, LLDP + CDP')}</option></select></label><label class="field">${tr('Listen window')}<select id="ct-seconds" aria-label="${tr('Listen window')}">${[30,60,90,120].map(n=>`<option value="${n}" ${seconds===n?'selected':''}>${tr('{n} seconds',{n})}</option>`).join('')}</select></label></div>
        <button type="button" class="button secondary" id="cable-import">${icon('file-text')} ${tr('Open LLDP/CDP PCAP')}</button>
        <p class="form-hint">${tr('The system may ask for permission to capture packets. Seruli never receives your administrator password, only listens for LLDP/CDP, and changes nothing on the switch.')}</p>
        <p class="form-hint">${tr('A computer LAN port cannot measure PoE, cable length or wiring. Use a cable tester for those.')}</p></details></div>`;
    const root=document.querySelector('#content .ct');
    root.addEventListener('click',onClick);
    root.addEventListener('change',e=>{
      if(e.target.id==='ct-adapter'){selected=e.target.value;localStorage.setItem('seruli-cable-adapter',selected);test={steps:{},speed:{phase:'idle'}};result=null;scan={phase:'idle'};scanError='';testError='';update();}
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
    if(button.id==='ct-start')startTest();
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
    set('ct-heading-actions',(test.steps.link&&test.steps.link.state!=='idle'&&!checking)||neighbors().length?`<span class="copy-status" role="status">${esc(copyMessage?tr(copyMessage):'')}</span><button type="button" class="button secondary" id="cable-copy">${icon('file-text')} ${tr('Copy report')}</button>`:'');
    set('ct-summary',summary());
    set('ct-steps',stepsHtml());
    set('ct-speed-body',speedHtml());
    const ready=chosen&&test.adapter===chosen.id&&test.steps.internet?.state==='pass';
    set('ct-speed-action',speeding?`<button type="button" class="button secondary ct-go" id="ct-stop">${tr('Stop')}</button>`:`<button type="button" class="button primary ct-go" id="ct-speed-start" ${ready&&!checking?'':'disabled'}>${tr(test.speed.phase==='done'?'Test speed again':'Test speed')}</button>${ready?'':`<p class="form-hint">${tr('Available after the Internet test passes.')}</p>`}`);
    set('ct-neighbors',neighborsHtml());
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
  return {enter(){render();refresh();},render};
}
