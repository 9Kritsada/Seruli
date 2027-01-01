import {tr} from './i18n.js';

/** SSH approvals shown inside the app. The main process keeps the key being approved; the page only answers yes or no. */
export function sshPrompts({api,esc,icon,refreshIcons,copy,focusSession}){
  const queue=[];let current=null,dialog=null;
  const key=(label,type,fingerprint,index)=>`<div class="ssh-key"><div><span>${label}${type&&type!=='unknown'?' · '+esc(type):''}</span><code>${esc(fingerprint)}</code></div><button type="button" class="icon-button" data-copy="${index}" aria-label="${tr('Copy')}">${icon('copy')}</button></div>`;
  function content(p){
    const values={endpoint:p.endpoint},keys=[...(p.saved||[]).map(k=>[tr('Saved fingerprint'),k.type,k.fingerprint]),...(p.presented?[[tr('Presented fingerprint'),p.keyType,p.presented]]:[])];
    const [title,confirm]={
      trust:[tr('Trust SSH host {endpoint}?',values),tr('Trust and connect')],
      add:[tr('New SSH key type for {endpoint}',values),tr('Add and connect')],
      replace:[tr('SSH host key changed for {endpoint}',values),tr('Replace and connect')],
      match:[tr('Use legacy SSH for {endpoint}?',values),tr('Allow once and connect')],
      legacy:[tr('Use legacy SSH {label} for {host}?',{label:tr(p.label),host:p.endpoint}),tr('Retry with legacy SSH')],
      kbdint:[tr('SSH authentication for {endpoint}',values),tr('Continue')],
    }[p.action];
    const danger=p.action==='replace';
    const body=p.action==='kbdint'
      ? `${p.name?`<p><strong>${esc(p.name)}</strong></p>`:''}${p.instructions?`<p class="form-hint">${esc(p.instructions)}</p>`:''}${(p.prompts||[]).map((item,i)=>`<label class="field">${esc(item.prompt||tr('Response'))}<input name="kbdint-${i}" type="${item.echo?'text':'password'}" autocomplete="off"/></label>`).join('')}`
      : p.action==='legacy'
        ? `<p>${esc(tr('The usual settings could not negotiate {label}. Older algorithms can offer weaker protection. Continue only if you trust this device and expect its SSH setup to require compatibility.',{label:tr(p.label)}))}</p><code class="ssh-algorithms">${p.algorithms.map(esc).join('<br>')}</code>
        <label class="check-field"><input type="checkbox" name="remember"/> ${tr('Remember this setting for this device after login')}</label>`
        : keys.map((k,i)=>key(k[0],k[1],k[2],i)).join('')+`<p class="form-hint">${tr('Verify the presented fingerprint with the device administrator or console before continuing. Cancel if unsure.')}</p>`;
    return {keys,html:`<form method="dialog" class="ssh-card ${danger?'ssh-danger':''}">
      <header><span class="ssh-mark">${icon(p.action==='kbdint'?'key-round':'shield-check')}</span><div><h2 id="ssh-prompt-title">${esc(title)}</h2><p>${esc([tr(p.site),p.device].filter(Boolean).join(' · '))}</p></div></header>
      ${danger?`<p class="ssh-warning">${tr('This may be a different device or an intercepted connection.')}</p>`:''}
      ${p.warning?`<p class="ssh-warning">${esc(tr(p.warning))}</p>`:''}
      ${body}
      <div class="modal-footer"><button type="button" class="button secondary" data-answer="no">${tr('Cancel')}</button><button type="${p.action==='kbdint'?'submit':'button'}" class="button ${danger?'danger-button':'primary'}" data-answer="yes">${esc(confirm)}</button></div></form>`};
  }
  function answer(accepted){
    if(!current)return;const prompt=current,remember=dialog.querySelector('[name="remember"]')?.checked===true;
    const payload={promptId:prompt.promptId,accepted,remember};
    if(prompt.action==='kbdint'){
      payload.responses=(prompt.prompts||[]).map((_,i)=>{const el=dialog.querySelector(`[name="kbdint-${i}"]`);const val=el?.value??'';if(el)el.value='';return val;});
    }
    finish();api.answerSshPrompt(payload).catch(()=>{});
  }
  function finish(){const done=current;current=null;const closing=dialog;dialog=null;closing.close();closing.remove();if(done)focusSession(done.sessionId);next();}
  function next(){
    if(current||!queue.length)return;current=queue.shift();
    // A separate dialog, so a form the user is filling in underneath is never replaced.
    if(!dialog){dialog=document.createElement('dialog');dialog.id='ssh-prompt';dialog.setAttribute('aria-labelledby','ssh-prompt-title');document.body.append(dialog);const own=dialog;dialog.addEventListener('cancel',e=>{e.preventDefault();answer(false);});dialog.addEventListener('close',()=>{if(own===dialog&&current&&!own.open)answer(false);});}
    const {html,keys}=content(current);dialog.innerHTML=html;
    dialog.querySelector('[data-answer="no"]').onclick=()=>answer(false);dialog.querySelector('[data-answer="yes"]').onclick=()=>answer(true);
    dialog.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>copy(keys[b.dataset.copy][2]));
    dialog.querySelector('form').onsubmit=e=>{e.preventDefault();if(current?.action==='kbdint')answer(true);};
    if(!dialog.open)dialog.showModal();refreshIcons();
    ((current.action==='kbdint'&&dialog.querySelector('input'))||dialog.querySelector('[data-answer="no"]')).focus();
  }
  api.onSshPrompt?.(message=>{
    if(message.dismiss){const at=queue.findIndex(p=>p.promptId===message.dismiss);if(at>=0)queue.splice(at,1);else if(current?.promptId===message.dismiss)finish();return;}
    queue.push(message);next();
  });
}
