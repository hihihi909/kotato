'use strict';
const kotatoNative=(()=>{
  const send=(action,value='')=>{
    const host=window.webkit?.messageHandlers?.kotato;
    if(!host)return false;
    host.postMessage({action,value});return true;
  };
  globalThis.kotatoFileSave=text=>send('copy',text);
  let haptics=true, busy=false;
  try{haptics=localStorage.getItem('kotato-haptics')!=='off'}catch{}
  const pulse=()=>{if(haptics)send('pulse')};
  const links=`<div class="ios-links"><button data-apple="privacy/">Privacy</button><button data-apple="support/">Support</button></div>`;
  function screen(next){
    if(next==='settings'){
      panel.querySelector('.settings')?.insertAdjacentHTML('beforeend',`
        <button data-apple="haptic" aria-pressed="${haptics}">Haptics <b>${haptics?'On':'Off'}</b></button>
        <button data-apple="erase" class="erase-link">${kotatoAccount.signedIn?'Delete account':'Erase guest data'}</button>`);
      panel.insertAdjacentHTML('beforeend',links);
    }else if(['welcome','signup'].includes(next))panel.insertAdjacentHTML('beforeend',links);
    const status=document.getElementById('offline-ready');
    if(status)status.textContent='Offline ready';
  }
  function promptErase(){
    const account=kotatoAccount.signedIn;
    show('apple-erase');
    panel.innerHTML=`<h2>${account?'Delete account?':'Erase guest data?'}</h2>
      <p>${account?'Permanently delete your Kotato account, cloud progress, backups, friend connections, tournament results and saved session. Other devices may still have local copies.':'Permanently erase guest progress, saved runs and guest replays from this app. Signed-in accounts are unaffected.'} This cannot be undone.</p>
      <form class="account-form" id="erase-form">
        ${account?'<label>Current Kotato password<input type="password" maxlength="256" autocomplete="current-password" name="password" required></label>':''}
        <label class="import-progress"><input type="checkbox" required> I understand this is permanent.</label>
        <p role="status" class="account-status" id="erase-status"></p>
        <button type="submit" class="erase-link">${account?'Permanently delete account':'Permanently erase guest data'}</button>
        <button type="button" data-command="settings">Cancel</button>
      </form>`;
    const form=$('erase-form');
    form.addEventListener('submit',async event=>{
      event.preventDefault();event.stopPropagation();
      if(busy||!form.checkValidity())return;
      const owner=kotatoAccount.owner;
      if(kotatoAccount.signedIn!==account)return;
      const ids=(save.movies||[]).map(m=>m.id);
      const password=form.elements.namedItem('password')?.value;
      busy=true;
      form.querySelectorAll('input, button').forEach(el=>el.disabled=true);
      $('erase-status').textContent=account?'Confirming with the server…':'Erasing guest data…';
      try{
        if(account)await kotatoAccount.erase(password);
        else {
          for(const k of ['potato-quarry-best','kotato-quarry-v2','kotato-local-run-v1-guest','kotato-hero-guest'])localStorage.removeItem(k);
          unsavedGuest=null;
        }
        try{
          if(JSON.parse(sessionStorage.getItem('kotato-room'))?.owner===owner)sessionStorage.removeItem('kotato-room');
        }catch{}
        const protectedIds=new Set();
        try{
          for(let i=0;i<localStorage.length;i++){
            const k=localStorage.key(i);
            if(k==='kotato-quarry-v2'||k.startsWith('kotato-profile-v1-')){
              const profile=JSON.parse(localStorage.getItem(k));
              for(const m of (profile?.current??profile)?.movies??[])protectedIds.add(m.id);
            }
          }
        }catch{}
        await globalThis.kotatoReplay?.eraseClips(ids.filter(id=>!protectedIds.has(id)));
        loadouts=[];save=progress();run=freshRun();
        show('welcome');
        panel.insertAdjacentHTML('afterbegin','<p role="status">'+(account?'Account deleted.':'Guest data erased.')+'</p>');
      }catch(error){
        form.querySelectorAll('input, button').forEach(el=>el.disabled=false);
        if(account)form.elements.namedItem('password').value='';
        $('erase-status').textContent=error.status===401?'Check your Kotato password or sign in again.':error.message;
      }finally{busy=false}
    });
  }
  function handle(button){
    const action=button.dataset.apple;
    if(!action)return false;
    if(action==='erase')promptErase();
    else if(action==='haptic'){
      haptics=!haptics;
      try{localStorage.setItem('kotato-haptics',haptics?'on':'off')}catch{}
      show('settings');
    }else send('page',action);
    return true;
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('button'))pulse();
    const link=e.target.closest('a.connection-check');
    if(link){e.preventDefault();send('page','play/check.html');}
  },true);
  document.addEventListener('DOMContentLoaded',async()=>{
    try{
      await crypto.subtle.digest('SHA-256',new Uint8Array(1));
      if(location.origin==='https://kotato-online.smilingether32.chatgpt.site'){
        requestAnimationFrame(()=>requestAnimationFrame(()=>send('ready')));
      }
    }catch{}
  });
  function background(){if(mode==='play'&&!online)show('pause')}
  return {screen,handle,background,pulse,share:url=>send('share',url)};
})();
