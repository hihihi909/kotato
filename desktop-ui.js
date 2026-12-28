'use strict';

// Desktop serves this file in place of install.js. The main process handles
// downloads and activation. Opening a menu must never apply a pending update.
(() => {
  const byId=id=>document.getElementById(id);
  function offlineReady(){
    const label=byId('offline-ready');
    if(label)label.textContent='Offline ready';
  }
  globalThis.refreshOfflineStatus=offlineReady;
  offlineReady();

  const api=window.kotatoUpdates;
  if(!api||typeof api.onChange!=='function'||typeof api.status!=='function')return;
  const notice=byId('game-update');
  const later=byId('update-later');
  const now=byId('update-now');
  if(!notice||!later||!now)return;

  const style=document.createElement('style');
  style.textContent=`
    #desktop-updates {
      display:grid; gap:9px; margin:0 0 16px; padding:14px;
      background:linear-gradient(140deg,#171e14,#20281c);
      border:1px solid #536046; border-radius:8px;
    }
    #desktop-updates header { display:flex; justify-content:space-between; align-items:center; gap:8px }
    #desktop-updates strong { color:var(--sand); font-size:16px }
    #desktop-updates b { color:var(--amber); font:700 14px Consolas,monospace }
    #desktop-updates small { font-size:14px; color:#d4d4bf; line-height:1.4 }
    #desktop-updates[data-state=ready] small,#desktop-updates[data-state=current] small { color:var(--green) }
    #desktop-updates[data-state=failed] small { color:var(--amber) }
    #desktop-updates progress { width:100%; accent-color:var(--amber); height:10px }
    #desktop-updates button { min-height:42px; font-size:15px }
    #game-update { width:min(460px,96vw) }
    #game-update strong { line-height:1.2 }
    #game-update small { display:block; font-weight:500; color:var(--faded); margin-top:3px }
    body:has(#game-update:not([hidden])) .shell { min-height:0; height:calc(100dvh - 90px) }
  `;
  document.head.append(style);

  let latest={state:'idle'}, dismissed=0, applying=false, checking=false;
  let revision=0, refreshTimer, problem='';
  function savePending(){
    return (typeof unsavedGuest!=='undefined'&&unsavedGuest) ||
      kotatoAccount.needsSync || kotatoAccount.pendingCount || kotatoAccount.pendingSignup ||
      /Saving|storage|keep the game open/i.test(kotatoAccount.status);
  }
  function safeScreen(){
    return typeof mode==='string'&&['welcome','title','settings'].includes(mode) && !online && !joining;
  }
  function settingsCard(){
    let card=byId('desktop-updates');
    if(card)return card;
    card=document.createElement('section');
    card.id='desktop-updates';
    card.setAttribute('aria-label','Desktop updates');
    card.innerHTML=`<header><strong>Desktop updates</strong><b></b></header>
      <small role="status"></small>
      <progress max="100" aria-label="Game update download" hidden></progress>
      <button type="button">Check for updates</button>`;
    card.querySelector('button').addEventListener('click',event=>{
      event.stopPropagation();
      if(mode!=='settings')return;
      if(latest.state==='ready')void apply();
      else if(latest.state==='manual')void openDownloads();
      else void check();
    });
    document.querySelector('#panel .settings').after(card);
    return card;
  }
  function refresh(){
    clearTimeout(refreshTimer);
    notice.hidden=true;
    if(!safeScreen())return;
    const {state,available,version,percent}=latest;
    const ready=state==='ready'&&available>version;
    const pending=ready&&savePending();
    if(pending)refreshTimer=setTimeout(refresh,1500);
    if(mode!=='settings'){
      if(ready&&!pending&&available>dismissed){
        const heading=notice.querySelector('strong'), detail=document.createElement('small');
        heading.textContent='Kotato v'+available+' is ready';
        detail.textContent=problem?'Restart Kotato to finish.':'Opens automatically next launch.';
        heading.append(detail);
        now.disabled=later.disabled=applying;
        now.textContent=applying?'Updating…':'Update now';
        notice.hidden=false;
      }
      return;
    }
    const card=settingsCard(), button=card.querySelector('button');
    const meter=card.querySelector('progress');
    card.dataset.state=state;
    card.querySelector('b').textContent=version?'v'+version:'';
    meter.hidden=state!=='downloading';
    const known=Number.isFinite(percent);
    if(known)meter.value=Math.max(0,Math.min(100,Math.round(percent)));
    else meter.removeAttribute('value');
    const offline=navigator.onLine===false;
    let label='Check for updates', text='Game updates download automatically and start next launch.';
    if(ready){
      label=applying?'Updating…':'Update now';
      text='v'+available+' is ready. '+(pending?'Finish saving before restarting.':'It opens automatically next launch.');
    }else if(state==='manual'){
      label='Open downloads';
      text='This update needs a newer desktop app. Download it from Kotato’s GitHub releases.';
    }else if(state==='downloading'){
      label='Downloading…';
      text='Downloading '+(available?'v'+available:'the update')+(known?' · '+meter.value+'%':'')+'. You can keep playing.';
    }else if(state==='checking'||checking){
      label='Checking…';
      text='Looking for a new version of Kotato…';
    }else if(offline){
      text='Offline. Reconnect to check for updates. You can still play.';
    }else if(state==='failed'){
      label='Try again';
      text='Couldn’t get the update. Your current game is still available.';
    }else if(state==='current'){
      text='You’re up to date. Future updates open automatically next launch.';
    }
    card.querySelector('small').textContent=problem||text;
    button.disabled=Boolean(applying||pending||checking||state==='checking'||state==='downloading');
    button.classList.toggle('primary',ready||state==='manual');
    button.textContent=label;
  }
  function receive(next){
    if(!next||!next.state)return;
    revision++;
    latest=next;
    problem='';
    refresh();
  }
  async function check(){
    if(checking||['checking','downloading'].includes(latest.state))return;
    problem='';checking=true;refresh();
    try{
      const result=await api.check();
      if(latest.state!=='ready'||result?.state==='ready')receive(result);
    }
    catch{if(latest.state!=='ready')latest={...latest,state:'failed'};}
    finally{checking=false;refresh();}
  }
  async function openDownloads(){
    try{await api.downloads();}
    catch{problem='Open Kotato’s GitHub releases in your browser to download the desktop app.';refresh();}
  }
  async function apply(){
    if(applying||latest.state!=='ready'||!safeScreen()||savePending()){refresh();return;}
    applying=true;
    problem='';
    refresh();
    try{receive(await api.apply());}
    catch{problem='Couldn’t restart Kotato. Close the app and open it again.';}
    finally{applying=false;refresh();}
  }
  later.textContent='Later';
  later.addEventListener('click',()=>{dismissed=latest.available;refresh();});
  now.addEventListener('click',()=>{if(!notice.hidden)void apply();});
  globalThis.refreshUpdateNotice=refresh;
  window.addEventListener('online',()=>{refresh();void check();});
  window.addEventListener('offline',refresh);
  api.onChange(receive);
  // A push in flight may already have superseded the initial snapshot.
  const initial=revision;
  Promise.resolve(api.status()).then(value=>{if(initial===revision)receive(value);})
    .catch(()=>{if(initial===revision)receive({state:'failed'});});

  async function loaded(){
    if(typeof mode!=='string'||!byId('panel')?.childElementCount)return;
    try{await api.loaded?.();}
    catch{ /* Leave the trial unconfirmed so the app can roll back. */ }
  }
  if(document.readyState==='complete')loaded();
  else document.addEventListener('DOMContentLoaded',loaded,{once:true});
})();
