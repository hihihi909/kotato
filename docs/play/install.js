'use strict';

(() => {
  const service = navigator.serviceWorker;
  let status = 'Preparing offline play…';
  let retry = false;
  let ready = false;
  let timer;
  const version = 32;
  let available = version, dismissed = version;
  const notice = document.getElementById('game-update');
  function refreshUpdateNotice() {
    if (!notice?.querySelector) return;
    const safe = ['welcome','title','settings','won','lost'].includes(mode) && !online;
    notice.hidden = !safe || available <= dismissed;
    if (!notice.hidden) notice.querySelector('strong').textContent = 'Kotato v'+available+' is ready';
  }
  globalThis.refreshUpdateNotice = refreshUpdateNotice;
  function announce(next) {
    if (!Number.isSafeInteger(next) || next<=available) return;
    available=next;
    refreshUpdateNotice();
  }
  if (notice?.querySelector) {
    document.getElementById('update-later').addEventListener('click',()=>{
      dismissed=available;
      refreshUpdateNotice();
    });
    document.getElementById('update-now').addEventListener('click',()=>{
      refreshUpdateNotice();
      if(notice.hidden)return;
      const target = new URL(location.href);
      target.searchParams.set('update',String(available));
      location.replace(target.href);
    });
    let lastCheck=0;
    async function checkRelease() {
      if (document.hidden || navigator.onLine===false || Date.now()-lastCheck<60000) return;
      lastCheck=Date.now();
      try {
        const response=await fetch('./index.html?check-version='+lastCheck,{cache:'no-store',credentials:'omit',redirect:'error'});
        if(!response.ok)return;
        const next=Number((await response.text()).match(/game\.js\?v=(\d+)"/)?.[1]);
        if (next>version) {
          announce(next);
          if (service) await (await service.ready).update();
        }
      } catch { /* Offline sessions can continue on the installed build. */ }
    }
    document.addEventListener('visibilitychange',checkRelease);
    addEventListener('online',checkRelease);
    addEventListener('pageshow',checkRelease);
    setInterval(checkRelease,15*60000);
  }

  function refreshOfflineStatus() {
    const label = document.getElementById('offline-ready');
    if (label) label.textContent = status;
    const button = document.getElementById('offline-retry');
    if (button) button.hidden = !retry;
  }
  function display(message,canRetry = false) {
    status = message;
    retry = canRetry;
    refreshOfflineStatus();
  }
  function unavailable() {
    clearTimeout(timer);
    display(ready ? 'Offline ready · Music pending' : 'Connect to finish offline setup',true);
  }
  function waitForWorker() {
    clearTimeout(timer);
    timer = setTimeout(unavailable,20000);
  }
  function verify(download = false) {
    if (!service.controller) return;
    waitForWorker();
    service.controller.postMessage({type:'kotato-offline',download});
  }
  async function install() {
    if (!service || !globalThis.isSecureContext) {
      display('Offline play needs a supported browser and HTTPS');
      return;
    }
    if (!ready) display('Preparing offline play…');
    waitForWorker();
    // An existing worker can verify its cache even when registration or
    // the update check cannot contact the network.
    verify(navigator.onLine !== false);
    try {
      const registration = await service.register('./sw.js',{updateViaCache:'none'});
      if (new URL(location.href).searchParams.has('update') && registration.active && !registration.installing) {
        await registration.update();
      }
      await service.ready;
      verify(navigator.onLine !== false);
    } catch {
      if (!service.controller) unavailable();
    }
  }

  globalThis.refreshOfflineStatus = refreshOfflineStatus;
  globalThis.retryOfflineInstall = install;
  if (service) {
    service.addEventListener('message', event => {
      const value = event.data;
      if (event.source !== service.controller || value?.type !== 'kotato-offline') return;
      announce(value.version);
      if (value.version < version) return;
      clearTimeout(timer);
      ready = value.ready;
      if (value.working) waitForWorker();
      if (ready) display(value.music ? 'Offline ready' : 'Offline ready · Music pending',!value.music && !value.working);
      else if (value.working) display('Preparing offline play…');
      else unavailable();
    });
    service.addEventListener('controllerchange',() => verify(navigator.onLine !== false));
    addEventListener('online',() => { if (!ready || retry) void install(); });
    addEventListener('pageshow',event => { if (event.persisted) verify(); });
  }
  void install();
})();

// Scrap Games: Settings connectivity readout. Measures the host, not game-room latency.
(() => {
  'use strict';
  const panel = document.getElementById('panel');
  if (!panel) return;
  let status = 'Checking…', lastProbe = -Infinity, pending = null;
  const paint = () => {
    const el = panel.querySelector('[data-scrap-ping]');
    if (el && el.textContent !== status) el.textContent = status;
  };
  const set = value => { status = value; paint(); };
  const settingsOpen = () => document.visibilityState !== 'hidden' &&
    panel.querySelector('[data-scrap-ping]')?.getClientRects().length > 0;
  function mount() {
    const heading = panel.querySelector('h2');
    if (!heading || heading.textContent.trim() !== 'Settings' || panel.querySelector('[data-scrap-ping]')) return;
    // The game recreates this panel when a preference is changed. Reinsert only the readout.
    const row = document.createElement('div');
    row.setAttribute('data-scrap-connectivity','');
    row.setAttribute('role','group');
    row.setAttribute('aria-label','Connectivity');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;text-align:left;gap:12px;padding:12px;margin-block:8px;border:1px solid currentColor;border-radius:10px;box-sizing:border-box';
    const label = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = 'Connectivity';
    title.style.display = 'block';
    const note = document.createElement('small');
    note.textContent = 'Game host response time · not multiplayer ping';
    note.style.cssText = 'display:block;font-weight:400;font-size:.78rem;line-height:1.42;opacity:.82;margin-top:3px';
    label.append(title,note);
    const value = document.createElement('b');
    value.setAttribute('data-scrap-ping','');
    value.setAttribute('aria-live','polite');
    value.style.cssText = 'white-space:nowrap;text-align:right;font:700 .94rem system-ui,sans-serif';
    value.textContent = status;
    row.append(label,value);
    heading.after(row);
  }
  async function probe() {
    if (pending || !settingsOpen()) return;
    if (navigator.onLine === false) { set('Offline'); return; }
    if (!/^https?:$/.test(location.protocol)) { set('Unavailable'); return; }
    lastProbe = performance.now();
    const controller = new AbortController();
    pending = controller;
    const timer = setTimeout(() => controller.abort(),5000);
    const start = performance.now();
    try {
      const url = new URL('./',location.href);
      url.searchParams.set('scrap_probe',Math.random().toString(36).slice(2));
      const response = await fetch(url.href,{method:'HEAD',cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
      if (!response.ok || response.redirected) throw new Error('No valid host response');
      set(navigator.onLine === false ? 'Offline' : Math.max(1,Math.round(performance.now()-start))+' ms');
    } catch {
      set(navigator.onLine === false ? 'Offline' : 'Unavailable');
    } finally {
      clearTimeout(timer);
      pending = null;
    }
  }
  function tick() {
    mount();
    if (navigator.onLine === false) { set('Offline'); return; }
    if (!settingsOpen()) return;
    if (status === 'Offline') { status = 'Checking…'; lastProbe = -Infinity; }
    paint();
    if (performance.now()-lastProbe >= 10000) void probe();
  }
  new MutationObserver(tick).observe(panel,{childList:true});
  addEventListener('offline',() => { pending?.abort(); set('Offline'); });
  addEventListener('online',() => { lastProbe = -Infinity; set('Checking…'); tick(); });
  document.addEventListener('visibilitychange',tick);
  setInterval(tick,500);
  tick();
})();
