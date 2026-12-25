'use strict';

(() => {
  const service = navigator.serviceWorker;
  let status = 'Preparing offline play…';
  let retry = false;
  let ready = false;
  let timer;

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
      if (event.source !== service.controller || value?.type !== 'kotato-offline' || value.version !== 14) return;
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
