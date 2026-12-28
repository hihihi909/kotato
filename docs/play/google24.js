'use strict';
// Google sign-in runs in the system browser, outside the offline game.
// Only the Firebase portal we opened may hand a ticket back to this window.
globalThis.kotatoGoogle=(()=>{
  const origin='https://kotato-game.web.app',url=origin+'/google/';
  let popup=null;
  function open(){
    if(mode!=='google'||kotatoAccount.signedIn)return;
    if(navigator.onLine===false){$('google-message').textContent='Connect to use Google, or go back and sign in with a saved Kotato password.';return;}
    if(globalThis.kotatoOpenGoogle?.())return;
    if(location.protocol==='kotato:'){
      if(window.kotatoUpdates?.google){void window.kotatoUpdates.google();return;}
      $('google-message').textContent='Open the link below in a browser. Copy the sign-in code back here.';
      $('google-address').hidden=false;
      return;
    }
    popup=window.open(url,'_blank');
    if(!popup){$('google-message').textContent='Open the sign-in address below in a browser and copy your code here.';$('google-address').hidden=false;}
  }
  function render(){
    popup=null;
    panel.innerHTML=`<div class="account-hero"><h1>KOTATO</h1></div>
      <h2>Sign in with Google</h2>
      <form class="account-form google-login" id="google-login" novalidate>
        <div id="google-step">
          <p>Choose your Google account in the browser. If you get a sign-in code, paste it below. Keep the code private.</p>
          <button type="button" class="google-choice" id="google-open">Open Google sign-in</button>
          <label id="google-address" hidden>Sign-in address<input readonly value="${url}"></label>
          <label>Sign-in code<input name="ticket" type="text" autocomplete="off" spellcheck="false" autocapitalize="none" maxlength="45" placeholder="Paste code from Kotato"></label>
        </div>
        <label class="import-progress keep-login"><input type="checkbox" name="keep" checked>Keep me signed in on this device</label>
        <small>Uncheck on a shared device.</small>
        <p id="google-message" role="status"></p>
        <button class="primary" type="submit">Continue</button>
        <button type="button" data-command="welcome">Back</button>
      </form>`;
    const form=$('google-login'),step=$('google-step'),message=$('google-message');
    const submit=form.querySelector('[type="submit"]');
    let grant=null,busy=false;
    $('google-open').onclick=open;
    const present=()=>mode==='google' && $('google-login')===form;
    async function complete(){
      if(!present()||busy)return;
      busy=true;
      message.textContent='Checking your sign-in…';
      for(const input of form.elements)input.disabled=true;
      try{
        if(!grant){
          const code=form.elements.ticket.value.replace(/[\s-]+/g,'').toLowerCase();
          if(!/^[a-f0-9]{32}$/.test(code))throw Error('Paste the full code from your Kotato sign-in page.');
          grant=await kotatoAccount.prepareGoogle(code);
          if(!present())return;
          if(grant.mode!=='signin'){
            const fresh=grant.mode==='setup';
            step.innerHTML=`<p>${fresh?'Set a separate Kotato password for offline sign-in and recovery. Use at least 15 characters.':'An existing Kotato save uses this email. Confirm its Kotato password once to link Google without replacing your progress.'}</p>
              <label>${fresh?'New Kotato password':'Existing Kotato password'}<input type="password" autocomplete="${fresh?'new':'current'}-password" name="password" maxlength="256"></label>
              <small>Never enter your Google password here.</small>
              ${fresh&&(save.wave||save.level>1||save.best||save.totalKills)?'<label class="import-progress"><input type="checkbox" name="importSave" checked>Include previous records on this device</label>':''}`;
            message.textContent='';
            submit.textContent=fresh?'Create profile':'Link my save';
            return;
          }
        }
        const password=form.elements.password?.value??'';
        const profile=await kotatoAccount.googleSignIn(grant,password,form.elements.keep.checked,form.elements.importSave?.checked?save:progress(false));
        grant=null;
        if(present())startProfile(profile);
      }catch(error){
        if(!present())return;
        if(form.elements.password)form.elements.password.value='';
        if(error.status===401&&(!grant||grant.mode!=='link'||/expired/.test(error.message))){
          render();$('google-message').textContent='Code expired or already used. Open Google sign-in again.';return;
        }
        message.textContent=error.unavailable?'Cannot reach Kotato accounts. Retry when connected, or go back to sign in with a saved Kotato password.':error.message;
      }finally{
        busy=false;
        for(const input of form.elements)input.disabled=false;
      }
    }
    form.onsubmit=event=>{event.preventDefault();void complete();};
    form.receive=code=>{if(!busy && !grant && present()){form.elements.ticket.value=code;void complete();}};
  }
  addEventListener('message',event=>{
    if(!popup||event.source!==popup||event.origin!==origin||mode!=='google'||kotatoAccount.signedIn)return;
    if(event.data?.type==='kotato-google-code'&&/^[a-f0-9]{32}$/.test(event.data.code)){
      popup.postMessage({type:'kotato-google-received'},origin);
      popup=null;
      $('google-login')?.receive(event.data.code);
    }
  });
  return {open,render};
})();