'use strict';

// Keep this check independent of the player's session, form fields and saves.
// The salt lookup exercises the account database without registering a player.
(() => {
  const get = id => document.getElementById(id);
  const messages = {
    ok: ['Accounts connected', 'The account server answered this browser. Open Kotato and try again. If you already saved on this device, sign in there and tap Sync now.'],
    offline: ['You’re offline', 'Reconnect to the internet, then run the check again.'],
    game: ['Game site unavailable', 'This browser couldn’t reach the game site. Check your connection and try again.'],
    accounts: ['Cloud saves offline', 'You can sign up and play on this device. Keep using the same app or browser. Progress will sync when the account server reconnects.'],
    busy: ['Try again later', 'The account server answered but is limiting requests. Wait 10 minutes before trying again.'],
    server: ['Cloud saves unavailable', 'The account server reported a temporary problem. Keep your device save and try again later.'],
    browser: ['Browser update needed', 'Open this link in an up-to-date browser over HTTPS. Kotato needs built-in browser security features to sign in.']
  };
  function show(result) {
    document.body.dataset.result = result;
    const [title,details] = messages[result];
    get('title').textContent = title;
    get('details').textContent = details;
    get('again').disabled = false;
    get('direct').hidden = result !== 'accounts' || !quarryRooms.server;
  }
  function mark(id,good) {
    get(id).textContent = good ? 'Connected' : 'Unavailable';
    get(id).dataset.state = good ? 'good' : 'bad';
  }
  async function probe(url,options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(),10000);
    try {
      const response = await fetch(url,{...options,credentials:quarryRooms.server?'omit':'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
      if (!response.ok) return {status:response.status};
      return {status:response.status,data:await response.json()};
    } catch { return {}; }
    finally { clearTimeout(timeout); }
  }
  async function check() {
    if (get('again').disabled) return;
    get('again').disabled = true;
    document.body.dataset.result = 'checking';
    get('title').textContent = 'Checking connection…';
    get('details').textContent = 'Testing the game site and cloud saves from this browser.';
    get('direct').hidden = true;
    for (const id of ['game','accounts']) {
      get(id).textContent = 'Waiting';
      get(id).dataset.state = '';
    }
    if (navigator.onLine === false) return show('offline');
    if (!globalThis.crypto?.subtle || !crypto.getRandomValues || typeof AbortController === 'undefined' || typeof TextEncoder === 'undefined') return show('browser');
    get('game').textContent = 'Checking…';
    const game = await probe('./manifest.webmanifest?check=' + Date.now());
    const reachable = game.data?.short_name === 'Kotato';
    mark('game',reachable);
    if (!reachable) return show('game');
    get('accounts').textContent = 'Checking…';
    const id = Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    const account = await probe(quarryRooms.server + '/api/account/salt',{
      method:'POST',headers:{'Content-Type':quarryRooms.server ? 'text/plain;charset=UTF-8' : 'application/json'},
      body:JSON.stringify({id})
    });
    const ready = typeof account.data?.salt === 'string' && account.data.salt.length === 36;
    mark('accounts',ready);
    if (account.status === 429) return show('busy');
    if (account.status >= 500) return show('server');
    show(ready ? 'ok' : 'accounts');
  }
  get('direct').href = quarryRooms.server + '/';
  get('again').addEventListener('click',check);
  void check();
})();
