'use strict';

// Only a short-lived cloud-save key lives in memory. Offline edits contain game
// deltas only and can be replayed after the same player signs back in.
const kotatoAccount = (() => {
  const records = ['best','level','wave','highestDifficulty'];
  const totals = ['wins','totalKills','revives','onlineWins','competitiveWins','raidWins'];
  const settings = ['sound','wide','effects','lastRoomResult'];
  let active = null;
  let connecting = false;

  const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
  function report(session, message) {
    session.status = message;
    if (session !== active) return;
    const label = document.getElementById('sync-status');
    if (label) label.textContent = message;
  }

  async function request(action, body, token) {
    const headers = {'Content-Type':'application/json'};
    if (token) headers['X-Kotato-Save'] = token;
    const response = await fetch(`${quarryRooms.server}/api/account/${action}`, {
      method:'POST', headers, body:JSON.stringify(body), credentials:'omit',
      redirect:'error', cache:'no-store', keepalive:Boolean(token), signal:AbortSignal.timeout(12000)
    }).catch(() => {
      throw new Error('Cannot reach Kotato accounts. Check your connection or play as a guest.');
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      const error = new Error(data?.error || 'Kotato accounts are unavailable on this connection. You can still play as a guest.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function authenticate(action, address, password, initial = {}) {
    if (active || connecting) throw new Error('A sign-in is already active.');
    const email = address.trim().toLowerCase();
    if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.');
    if (!password || password.length > 256 || (action === 'signup' && Array.from(password).length < 15)) {
      throw new Error('Use a Kotato password with 15 to 256 characters.');
    }
    if (!globalThis.crypto?.subtle || !crypto.randomUUID) throw new Error('Open Kotato on a secure connection to sign in.');
    connecting = true;
    try {
      const encoder = new TextEncoder();
      const id = hex(await crypto.subtle.digest('SHA-256', encoder.encode('kotato-email-v1:' + email)));
      const signup = action === 'signup';
      const salt = signup ? crypto.randomUUID() : (await request('salt',{id})).salt;
      const material = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
      const bits = await crypto.subtle.deriveBits({
        name:'PBKDF2', hash:'SHA-256', iterations:600000,
        salt:encoder.encode(`kotato-save-v1:${id}:${salt}`)
      },material,256);
      const payload = {id, salt, proof:hex(bits)};
      if (signup) payload.save = changes({}, initial);
      const result = await request(action,payload);
      if (!result.save || !result.token) throw new Error('Could not open your save.');
      const session = {
        id, token:result.token, base:result.save, status:'Cloud saved', outbox:[],
        prefix:'kotato-pending-v1-' + id + '-', retry:null, writing:null, expired:false
      };
      // Recover edits from an interrupted upload, including a closed Home Screen app.
      try {
        for (let i=0; i<localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key?.startsWith(session.prefix)) continue;
          const change = JSON.parse(localStorage.getItem(key));
          if (change?.changeId && key === session.prefix + change.changeId) session.outbox.push(change);
        }
        session.outbox.sort((a,b) => a.time - b.time);
      } catch { /* Cloud saves also work when device storage is restricted. */ }
      active = session;
      if (session.outbox.length && !await flush()) {
        active = null;
        clearTimeout(session.retry);
        void request('signout',{},session.token).catch(()=>{});
        throw new Error('Could not finish syncing earlier progress. Please sign in again.');
      }
      return {...session.base};
    } finally {
      connecting = false;
    }
  }

  function changes(before, after) {
    const result = {};
    for (const key of records) {
      if (after[key] > (before[key] ?? 0)) result[key] = after[key];
    }
    for (const key of totals) {
      const delta = (after[key] ?? 0) - (before[key] ?? 0);
      if (delta > 0) result[key] = delta;
    }
    for (const key of settings) {
      if (after[key] !== undefined && after[key] !== before[key]) result[key] = after[key];
    }
    return result;
  }

  function queue(save) {
    const session = active;
    if (!session) return;
    const change = changes(session.base,save);
    if (!Object.keys(change).length) return;
    session.base = {...save};
    session.local = save;
    const update = {changeId:crypto.randomUUID(), time:Date.now(), change};
    session.outbox.push(update);
    try { localStorage.setItem(session.prefix+update.changeId, JSON.stringify(update)); }
    catch { /* Still try immediate upload. */ }
    void flush();
  }

  async function drain(session) {
    report(session,'Saving…');
    while (session.outbox.length && active === session) {
      const update = session.outbox[0];
      const result = await request('save',update,session.token);
      if (active !== session) return false;
      session.outbox.shift();
      try { localStorage.removeItem(session.prefix+update.changeId); } catch {}
      if (!session.outbox.length) {
        session.base = result.save;
        if (session.local) Object.assign(session.local,result.save);
      }
    }
    report(session,'Cloud saved');
    return true;
  }

  function flush() {
    const session = active;
    if (!session || !session.outbox.length) return Promise.resolve(true);
    if (session.expired) return Promise.resolve(false);
    if (session.writing) return session.writing;
    clearTimeout(session.retry);
    session.writing = drain(session).catch(error => {
      if (active !== session) return false;
      session.expired = error.status === 401;
      report(session,session.expired ? 'Sign in again to sync' : 'Sync pending · Retrying');
      if (!session.expired) session.retry = setTimeout(flush,15000);
      return false;
    }).finally(() => { session.writing = null; });
    return session.writing;
  }

  async function signOut() {
    const session = active;
    if (!session) return;
    await flush();
    clearTimeout(session.retry);
    active = null;
    await request('signout',{},session.token).catch(()=>{});
  }

  addEventListener('online',flush);
  addEventListener('pagehide',flush);
  return {
    authenticate, queue, flush, signOut,
    get signedIn() { return Boolean(active); },
    get owner() { return active?.id ?? 'guest'; },
    get status() { return active?.status ?? 'Guest · This device only'; }
  };
})();
