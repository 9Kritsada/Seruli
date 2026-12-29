import {tr} from './i18n.js';
// The update offer: a button beside the version number, and a dialog that installs it.
export function createUpdates({state,api,openModal,modalHead,esc,toast}){
  let found=null,installing=false,percent=0,error='';
  const button=()=>document.querySelector('#update-button');
  api.onUpdateProgress?.(value=>{percent=value;const line=document.querySelector('#update-status');if(line)line.textContent=tr('Downloading… {n}%',{n:value});});
  async function check(asked=false){
    if(!api.checkUpdate){if(asked)toast('Updates are available in the Seruli desktop app.');return;}
    try{
      const result=await api.checkUpdate();found=result.available?result:null;
      button().hidden=!found;if(found)button().textContent=tr('Update {version}',{version:found.version});
      // Say so straight away, unless something else is already on screen.
      if(found){if(asked||!document.querySelector('#modal').open)show();else toast(tr('Version {version} is available.',{version:found.version}));}
      else if(asked)toast('You have the latest version.');
    }catch{if(asked)toast('Could not check for updates.',true);}
  }
  function show(){
    if(!found)return;
    const open=state.sessions.size;
    const modal=openModal(`${modalHead('download',tr('Update {version}',{version:esc(found.version)}),tr('You have version {version}.',{version:esc(found.current)}))}
      <p>${tr(found.installable?'Seruli downloads the update, checks it, then restarts.':'This update cannot be installed from the app. Download it from the website.')}</p>
      ${found.installable&&open?`<p class="ct-alert">${tr('{n} open session(s) will be disconnected.',{n:open})}</p>`:''}
      <p class="form-hint" id="update-status" role="status">${installing?tr('Downloading… {n}%',{n:percent}):esc(error?tr(error):'')}</p>
      <div class="modal-actions">${installing?`<button type="button" class="button secondary" id="update-cancel">${tr('Cancel')}</button>`:''}<button type="button" class="button secondary" id="update-page">${tr('Open website')}</button>${found.installable?`<button type="button" class="button primary" id="update-install" ${installing?'disabled':''}>${tr('Update and restart')}</button>`:''}</div>`);
    modal.querySelector('#update-page').onclick=()=>api.openReleases();
    const cancel=modal.querySelector('#update-cancel');if(cancel)cancel.onclick=()=>api.cancelUpdate?.();
    const install=modal.querySelector('#update-install');
    if(install)install.onclick=async()=>{
      installing=true;percent=0;error='';show();
      try{await api.installUpdate();}
      catch(e){error=e.message.replace(/^.*?Error: /,'');installing=false;show();}
    };
  }
  return {check,show};
}
