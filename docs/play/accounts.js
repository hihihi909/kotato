'use strict';

// Cloud credentials are memory-only. Pending registrations keep a separate
// device verifier and game progress, never the password, proof or session key.
const kotatoAccount = (() => {
  const records = ['best','level','wave','highestDifficulty','discoveredWave'];
  const totals = ['wins','totalKills','revives','onlineWins','competitiveWins','raidWins'];
  const settings = ['sound','wide','effects','lastRoomResult'];
  let active = null;
  let connecting = false;
  const offline = () => globalThis.navigator?.onLine === false;
  const offlineLabel = 'Saved on this device · Sync pending';

  const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const value = hex(bytes);
    return [value.slice(0,8),value.slice(8,12),value.slice(12,16),value.slice(16,20),value.slice(20)].join('-');
  }

  const validEmail = email => email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  function report(session, message) {
    session.status = message;
    if (session !== active) return;
    const label = document.getElementById('sync-status');
    if (label) label.textContent = message;
    const retry = document.getElementById('sync-now');
    if (retry) retry.hidden = !needsSync(session);
  }

  function needsSync(session) {
    return Boolean(session && !session.conflict && (!session.token || session.outbox.length || session.registration));
  }

  function unavailable() {
    return Object.assign(new Error('Cloud saves are offline.'),{unavailable:true});
  }

  async function request(action, body, token, retry = !token) {
    if (offline()) throw unavailable();
    // Pages uses a simple CORS POST. Keep secrets in the HTTPS body and
    // avoid depending on a separate OPTIONS request on mobile networks.
    const remote = quarryRooms.server;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), token ? 10000 : 6000);
    try {
      const response = await fetch(`${remote}/api/account/${action}`, {
        method:'POST', headers:{'Content-Type':remote ? 'text/plain;charset=UTF-8' : 'application/json'},
        body:JSON.stringify(token ? {...body,token} : body), credentials:remote ? 'omit' : 'same-origin',
        redirect:'error', cache:'no-store', keepalive:Boolean(token), signal:controller.signal
      });
      const data = await response.json();
      if (!response.ok && data?.error) {
        const error = new Error(data.error);
        error.status = response.status;
        if (response.status >= 500) error.unavailable = true;
        throw error;
      }
      if (!response.ok || !data) throw new Error();
      return data;
    } catch (error) {
      if (error.status) throw error;
      if (retry && !controller.signal.aborted && globalThis.navigator?.onLine !== false) return request(action,body,token,false);
      throw unavailable();
    } finally {
      clearTimeout(timeout);
    }
  }

  function hasPendingRegistration() {
    try {
      for (let i=0; i<localStorage.length; i++) {
        if (localStorage.key(i)?.startsWith('kotato-registration-v1-')) return true;
      }
    } catch {}
    return false;
  }

  async function authenticate(action, address, password, initial = {}, retrySalt, cloudOnly = false, autoLocal = false) {
    if (active || connecting) throw new Error('A sign-in is already active.');
    const email = address.trim().toLowerCase();
    if (!validEmail(email)) throw new Error('Enter a full email address, like you@gmail.com.');
    if (!password || password.length > 256 || (action !== 'signin' && Array.from(password).length < 15)) {
      throw new Error('Use a Kotato password with 15 to 256 characters.');
    }
    if (!globalThis.crypto?.subtle || !crypto.getRandomValues) throw new Error('Open Kotato on a secure connection to sign in.');
    connecting = true;
    try {
      const encoder = new TextEncoder();
      const id = hex(await crypto.subtle.digest('SHA-256', encoder.encode('kotato-email-v1:' + email)));
      const key = 'kotato-registration-v1-' + id;
      const cacheKey = 'kotato-profile-v1-' + id;
      let cached;
      try { cached = JSON.parse(localStorage.getItem(cacheKey)); } catch {}
      let draft;
      if (action !== 'signin' || !cloudOnly) {
        try { draft = JSON.parse(localStorage.getItem(key)); } catch {}
      }
      const signup = action !== 'signin';
      if (signup && draft) throw new Error('This email already has a save on this device. Choose Sign in.');
      const material = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
      const proofFor = async salt => hex(await crypto.subtle.deriveBits({
        name:'PBKDF2', hash:'SHA-256', iterations:600000,
        salt:encoder.encode(`kotato-save-v1:${id}:${salt}`)
      },material,256));
      const verifyDevice = async proof => hex(await crypto.subtle.digest('SHA-256',encoder.encode('kotato-device-v1:' + proof)));
      const openDraft = (draft,proof) => {
        const session = openSession(id,draft.current);
        session.registration = {key,draft,proof};
        session.outbox = draft.updates;
        session.status = offlineLabel;
        session.local = {...draft.current};
        active = session;
        if (!offline()) {
          if (action === 'signin') void flush();
          else session.retry = setTimeout(flush,15000);
        }
        return session.local;
      };
      if (draft || action === 'device') {
        const salt = draft?.salt || retrySalt || uuid();
        const proof = await proofFor(salt);
        const check = await verifyDevice(proof);
        if (!draft || check === draft.check) {
          if (!draft) {
            draft = {salt,check,initial:changes({},initial),current:{...initial},updates:[]};
            storeDraft(key,draft);
          }
          return openDraft(draft,proof);
        }
        // A different password may belong to a real cloud account. It must
        // authenticate independently and must never import the device save.
      }
      if (signup && cached?.check) throw new Error('This account is already on this device. Choose Sign in.');
      // The cloud salt is stable. A prior successful login lets this device
      // verify the password locally without storing a reusable credential.
      const local = !signup && !cloudOnly && cached?.check && cached.current;
      const salt = signup ? retrySalt || uuid() : local ? cached.salt : (await request('salt',{id})).salt;
      const payload = {id, salt, proof:await proofFor(salt)};
      const check = await verifyDevice(payload.proof);
      if (signup) payload.save = changes({}, initial);
      let result;
      try { result = await request(action,payload); }
      catch (error) {
        if (!error.unavailable) throw error;
        if (signup) {
          if (!autoLocal) { error.retrySalt = salt; throw error; }
          const pending = {salt,check,initial:payload.save,current:{...initial},updates:[]};
          storeDraft(key,pending);
          return openDraft(pending,payload.proof);
        }
        if (!local) throw error;
        if (check !== cached.check) throw new Error('Check your email and Kotato password.');
        result = {save:cached.current,token:null};
      }
      if (!result.save || (!result.token && result.token !== null)) throw new Error('Could not open your save.');
      const session = openSession(id,result.save,result.token);
      session.auth = {salt,proof:payload.proof,check};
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
      if (!session.token) {
        report(session,offlineLabel);
        schedule(session);
      } else if (session.outbox.length && !await flush()) {
        // The snapshot already includes these changes. Never add them to an
        // unconfirmed server result a second time after a lost response.
        if (local && check === cached.check) session.base = cached.current;
        else {
          active = null;
          clearTimeout(session.retry);
          void request('signout',{},session.token).catch(()=>{});
          throw new Error('Could not finish syncing earlier progress. Please sign in again.');
        }
      }
      session.local = {...session.base};
      remember(session);
      return session.local;
    } finally {
      connecting = false;
    }
  }

  function openSession(id,base,token) {
    return {id,token,base,status:'Cloud saved',outbox:[],prefix:'kotato-pending-v1-' + id + '-',
      retry:null,writing:null,expired:false};
  }

  function storeDraft(key,draft) {
    try { localStorage.setItem(key,JSON.stringify(draft)); }
    catch { throw new Error('This device can’t store the save. Check available space and browser storage.'); }
  }

  function remember(session) {
    const {salt,check} = session.auth;
    try {
      localStorage.setItem('kotato-profile-v1-'+session.id,JSON.stringify({salt,check,current:session.base}));
      session.storageError = false;
    } catch {
      session.storageError = true;
      report(session,'Device storage unavailable · Keep the game open');
    }
  }

  function schedule(session) {
    clearTimeout(session.retry);
    if (offline() || session.conflict || active !== session) return;
    session.backoff = Math.min(180000,(session.backoff || 5000)*2);
    session.retry = setTimeout(flush,session.backoff);
  }

  function changes(before, after) {
    const result = {};
    if (before.discoveredWave === undefined && after.discoveredWave === 0) result.discoveredWave = 0;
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
    const update = {changeId:uuid(), time:Date.now(), change};
    session.outbox.push(update);
    if (session.registration) {
      const {key,draft} = session.registration;
      draft.current = session.base;
      try { storeDraft(key,draft); session.storageError = false; }
      catch (error) { session.storageError = true; report(session,error.message); }
      return;
    }
    remember(session);
    try { localStorage.setItem(session.prefix+update.changeId, JSON.stringify(update)); }
    catch { session.storageError = true; report(session,'Device storage full · Keep the game open'); }
    void flush();
  }

  async function drain(session) {
    report(session,'Saving…');
    if (!session.token) {
      const pending = session.registration;
      const {salt,proof} = pending ? {salt:pending.draft.salt,proof:pending.proof} : session.auth;
      const payload = {id:session.id,salt,proof};
      if (pending) payload.save = pending.draft.initial;
      const result = await request(pending?'signup':'signin',payload,null,false);
      if (active !== session) {
        void request('signout',{},result.token).catch(()=>{});
        return false;
      }
      if (!result.token || !result.save) throw new Error('Could not sync this save.');
      session.token = result.token;
      if (!session.outbox.length) session.base = result.save;
    }
    while (session.outbox.length && active === session) {
      const update = session.outbox[0];
      let result;
      try { result = await request('save',update,session.token); }
      catch (error) {
        if (error.status !== 401 || active !== session || session.renewed) throw error;
        // A player may have been offline longer than the cloud session lasts.
        session.token = null;
        session.renewed = true;
        return drain(session);
      }
      if (active !== session) return false;
      session.outbox.shift();
      // Keep the whole draft until every update is acknowledged. Replaying
      // its original change IDs after an interruption is safe.
      if (!session.registration) {
        try { localStorage.removeItem(session.prefix+update.changeId); } catch {}
      }
      if (!session.outbox.length) {
        session.base = result.save;
        if (session.local) Object.assign(session.local,result.save);
      }
    }
    if (session.registration) {
      const {key,draft,proof} = session.registration;
      session.auth = {salt:draft.salt,proof,check:draft.check};
      remember(session);
      if (session.storageError) throw new Error('Device storage unavailable.');
      localStorage.removeItem(key);
      session.registration = null;
    }
    if (session.local) Object.assign(session.local,session.base);
    remember(session);
    session.backoff = 0;
    session.renewed = false;
    if (!session.storageError) report(session,'Cloud saved');
    return true;
  }

  function flush() {
    const session = active;
    if (!session) return Promise.resolve(true);
    if (session.conflict) return Promise.resolve(false);
    if (offline()) {
      if (!session.storageError) report(session,offlineLabel);
      return Promise.resolve(false);
    }
    if (!needsSync(session)) {
      if (!session.storageError) report(session,'Cloud saved');
      return Promise.resolve(true);
    }
    if (session.expired) return Promise.resolve(false);
    if (session.writing) return session.writing;
    clearTimeout(session.retry);
    session.writing = drain(session).catch(error => {
      if (active !== session) return false;
      if (session.registration) {
        session.conflict = error.status === 409;
        if (error.status === 401) session.token = null;
        if (error.unavailable || error.status===429) schedule(session);
        if (!session.storageError) report(session,session.conflict ? 'Email already taken · This device only' : offlineLabel);
        return false;
      }
      session.expired = error.status === 401;
      if (!session.storageError) report(session,session.expired ? 'Sign in again to sync' : offlineLabel);
      if (!session.expired) schedule(session);
      return false;
    }).finally(() => { session.writing = null; });
    return session.writing;
  }

  async function signOut() {
    const session = active;
    if (!session) return;
    if (session.token && !offline() && !session.registration) await flush();
    clearTimeout(session.retry);
    active = null;
    if (session.token) await request('signout',{},session.token).catch(()=>{});
  }

  addEventListener('online',flush);
  addEventListener('offline',flush);
  addEventListener('pageshow',flush);
  addEventListener('focus',flush);
  addEventListener('pagehide',() => { if (!active?.registration) void flush(); });
  return {
    authenticate, queue, flush, signOut, validEmail, uuid, hasPendingRegistration,
    get pendingSignup() { return !!active?.registration && !active.conflict; },
    get needsSync() { return needsSync(active); },
    get signedIn() { return Boolean(active); },
    get owner() { return active?.registration ? 'device-' + active.registration.draft.salt : active?.id ?? 'guest'; },
    get status() { return active?.status ?? 'Guest · This device only'; }
  };
})();
