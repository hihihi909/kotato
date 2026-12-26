'use strict';

// Keep this check independent of the player's session, form fields and saves.
// The salt lookup exercises the account database without registering a player.
(() => {
  const get = id => document.getElementById(id);
  const messages = {
    ok: ['Accounts connected', 'Open Kotato and try signing in again. If you’re already signed in and see Sync now, tap it to send your saved progress.'],
    offline: ['You’re offline', 'Reconnect to the internet, then tap Check again. Keep your app installed to preserve local progress.'],
    game: ['Game site unavailable', 'Check your internet connection, then tap Check again. Keep your existing app installed.'],
    accounts: ['Can’t reach cloud saves', 'The game is online, but the account service didn’t respond to this browser. Your saved progress stays on the device where you played.'],
    blocked: ['Access denied', 'The connection was refused before sign-in. Ask your network administrator or Kotato support for help. Keep your local save.'],
    timeout: ['Connection timed out', 'Kotato tried twice. Wait for a steadier connection, then tap Check again. Keep playing on the same device to preserve your local save.'],
    invalid: ['Unexpected response', 'This connection didn’t return the expected Kotato data. Check whether your Wi-Fi needs you to sign in, then tap Check again.'],
    busy: ['Too many requests', 'Wait 10 minutes before trying again. Keep using the app with your saved progress.'],
    server: ['Service temporarily unavailable', 'The server reported a problem. Keep your device save and try again in a few minutes.'],
    rejected: ['Connection check declined', 'Reopen Kotato, check for an update and try again. If this continues, contact Kotato support.'],
    browser: ['Browser update needed', 'Open this link in an up-to-date browser over HTTPS. Kotato needs built-in browser security features to sign in.']
  };
  const labels = {ok:'Connected',offline:'Offline',timeout:'Timed out',invalid:'Unexpected reply',
    blocked:'Access denied',busy:'Try later',server:'Server error',rejected:'Declined',unreachable:'Unreachable'};
  function show(result) {
    document.body.dataset.result = result;
    const [title,details] = messages[result];
    get('title').textContent = title;
    get('details').textContent = details;
    get('again').disabled = false;
    get('direct').hidden = !['accounts','blocked','invalid'].includes(result);
  }
  function mark(id,result) {
    get(id).textContent = labels[result];
    get(id).dataset.state = result === 'ok' ? 'good' : 'bad';
  }
  async function attempt(url,options,valid,ms) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(),ms);
    try {
      const response = await fetch(url,{...options,credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
      if (response.status === 429) return 'busy';
      if ([401,403,451].includes(response.status)) return 'blocked';
      if (response.status >= 500) return 'server';
      if (!response.ok) return 'rejected';
      return valid(await response.json()) ? 'ok' : 'invalid';
    } catch (error) {
      if (navigator.onLine === false) return 'offline';
      if (controller.signal.aborted) return 'timeout';
      return error?.name === 'SyntaxError' ? 'invalid' : 'unreachable';
    }
    finally { clearTimeout(timeout); }
  }
  async function probe(id,url,valid,options = {}) {
    get(id).textContent = 'Checking…';
    let result = await attempt(url,options,valid,7000);
    if (['timeout','unreachable','server'].includes(result)) {
      get(id).textContent = 'Retrying…';
      await new Promise(resolve => setTimeout(resolve,600));
      result = navigator.onLine === false ? 'offline' : await attempt(url,options,valid,11000);
    }
    mark(id,result);
    return result;
  }
  async function check() {
    if (get('again').disabled) return;
    get('again').disabled = true;
    document.body.dataset.result = 'checking';
    get('title').textContent = 'Checking connection…';
    get('details').textContent = 'Testing the game site and cloud saves from this browser.';
    get('direct').hidden = true;
    for (const id of ['game','accounts']) {
      get(id).textContent = navigator.onLine === false ? 'Offline' : 'Not checked';
      get(id).dataset.state = '';
    }
    if (navigator.onLine === false) return show('offline');
    if (!globalThis.crypto?.subtle || !crypto.getRandomValues || typeof AbortController === 'undefined' || typeof TextEncoder === 'undefined') return show('browser');
    const id = Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    // A failed manifest request alone doesn't tell us whether accounts work.
    const [game,account] = await Promise.all([
      probe('game','./manifest.webmanifest?check=' + Date.now(),data => data?.short_name === 'Kotato'),
      probe('accounts',quarryRooms.server + '/api/account/salt',
        data => typeof data?.salt === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(data.salt), {
          method:'POST',headers:{'Content-Type':quarryRooms.server ? 'text/plain;charset=UTF-8' : 'application/json'},
          body:JSON.stringify({id})
        })
    ]);
    if (game === 'offline' || account === 'offline') return show('offline');
    if (game === 'ok' && account === 'unreachable') return show('accounts');
    const issue = game === 'ok' ? account : game;
    show(issue === 'unreachable' ? 'game' : issue);
  }
  get('again').addEventListener('click',check);
  void check();
})();
