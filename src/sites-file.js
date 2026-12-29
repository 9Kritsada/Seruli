import {tr} from './i18n.js';

/** Shows the folder without the user name or cloud account, which are noise here. */
export function shortFolder(file){
 const parts=String(file).replaceAll('\\','/').split('/').filter(Boolean);parts.pop();
 const cloud=parts.findIndex(part=>/^(GoogleDrive|OneDrive|Dropbox)/.test(part));
 if(cloud>=0)return [parts[cloud].replace(/-.*$/,'').replace('GoogleDrive','Google Drive'),...parts.slice(cloud+1)].join(' › ');
 return parts.slice(-3).join(' › ');
}

export async function siteFileModal({api,openModal,modalHead,esc,icon,refreshIcons,onApplied}){
 if(!api.inventoryInfo){openModal(`${modalHead('file-json',tr('Site data file'),tr('Available in the Seruli desktop app.'))}<p class="form-hint">${tr('Link a Seruli Export JSON file in your Google Drive folder on Windows and macOS.')}</p><div class="modal-footer"><button class="button primary close-modal">${tr('Close')}</button></div>`);return;}
 let info=await api.inventoryInfo(),plan=null,busy=false,done='',changing=false;
 const modal=openModal(`<div id="site-file-dialog">${modalHead('file-json',tr('Site data file'),tr('Use the same sites on two computers.'))}<div id="site-file-body"></div><div id="site-file-preview" role="status"></div><div class="form-error" role="alert"></div><div class="modal-footer"><button type="button" class="button secondary close-modal">${tr('Close')}</button></div></div>`);
 const get=s=>modal.querySelector(s),error=get('.form-error');
 const name=file=>String(file).replaceAll('\\','/').split('/').pop();
 const file=path=>`<div class="file-chip" title="${esc(path)}">${icon('file-json')}<div><strong id="site-file-current">${esc(name(path))}</strong><small>${esc(shortFolder(path))}</small></div></div>`;
 const choice=(id,symbol,title,text)=>`<button type="button" class="choice-card" id="${id}" aria-label="${title}">${icon(symbol)}<span><strong>${title}</strong><small>${text}</small></span></button>`;
 const choices=()=>`<div class="choice-cards">${choice('site-file-create','upload',tr('Create Site file'),tr('First computer: save your sites to a new file in Google Drive.'))}${choice('site-file-open','download',tr('Open Site file'),tr('Other computer: pick the file you created on the first one.'))}</div>`;
 const about=`<details class="set-details"><summary>${tr('What is shared?')}</summary><ul><li>${tr('Shared: sites, building groups, device addresses, usernames and notes.')}</li><li>${tr('Not shared: passwords, logs, config backups, topology and themes.')}</li><li>${tr('Let Google Drive finish syncing before you switch computers, and edit on one at a time.')}</li></ul></details>`;
 function draw(){
  let body;
  if(plan){
   body=`<p class="step-note">${plan.mode==='create'?tr('A new file will be made from your current sites. Existing files are never overwritten.'):tr('Opens {sites} Sites and {devices} devices. This replaces the displayed Site list; data is not merged. Export a copy first if needed.',{sites:plan.sites,devices:plan.devices})}</p>${file(plan.path)}<div class="storage-buttons"><button type="button" class="button secondary" id="site-file-cancel">${tr('Back')}</button><button type="button" class="button primary" id="site-file-use">${tr('Use this file')}</button></div>`;
  }else if(info.linked){
   body=`<p class="sync-state ${info.error?'failed':''}"><i class="status-dot"></i> ${info.error?tr('Sync is paused'):tr('Syncing. Changes save automatically.')}</p>${file(info.path)}<div class="storage-buttons"><button type="button" class="button secondary" id="site-file-refresh">${tr('Refresh')}</button><button type="button" class="button secondary" id="site-file-folder">${tr('Show in folder')}</button><button type="button" class="button secondary" id="site-file-change">${tr('Use a different file')}</button><button type="button" class="button secondary" id="site-file-local">${tr('Stop syncing')}</button></div>${changing?choices():''}${about}`;
  }else{
   body=`<p class="step-note">${tr('Your sites are saved on this computer only. To share them, pick one:')}</p>${choices()}${about}`;
  }
  get('#site-file-body').innerHTML=body;
  get('#site-file-preview').textContent=done;
  error.textContent=info.error?tr(info.error):'';
  const on=(id,fn)=>{const button=get(id);if(button)button.onclick=fn;};
  const choose=mode=>run(async()=>{const next=await api.chooseSitesFile(mode);if(next){plan=next;done='';}});
  on('#site-file-create',()=>choose('create'));on('#site-file-open',()=>choose('open'));
  on('#site-file-cancel',()=>{plan=null;draw();});
  on('#site-file-change',()=>{changing=!changing;draw();});
  on('#site-file-use',()=>run(async()=>{info=await api.useSitesFile(plan.token);plan=null;changing=false;done=tr('Linked. Site changes will save automatically.');onApplied(info);}));
  on('#site-file-refresh',()=>run(async()=>{info=await api.refreshInventory();onApplied(info);}));
  on('#site-file-local',()=>run(async()=>{info=await api.useLocalSites();plan=null;done=tr('Using the latest Site list locally. The linked file is preserved.');onApplied(info);}));
  on('#site-file-folder',()=>run(()=>api.openSitesFolder()));
  refreshIcons();
 }
 async function run(fn){
  if(busy)return;busy=true;modal.querySelectorAll('button').forEach(b=>b.disabled=true);error.textContent='';let failure='';
  try{await fn();}catch(e){failure=tr(e.message);}
  busy=false;modal.querySelectorAll('button').forEach(b=>b.disabled=false);
  if(!modal.querySelector('#site-file-dialog'))return;
  draw();if(failure)error.textContent=failure;
 }
 const prevent=e=>{if(busy){e.preventDefault();if(e.type==='click'&&e.target===modal)e.stopImmediatePropagation();}};modal.addEventListener('cancel',prevent);modal.addEventListener('click',prevent,true);modal.addEventListener('close',()=>{modal.removeEventListener('cancel',prevent);modal.removeEventListener('click',prevent,true);},{once:true});
 draw();
}
