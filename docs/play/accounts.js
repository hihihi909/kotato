'use strict';

// Ordinary saves hold progress and a local verifier. Only an explicit device
// session can reopen the account after the app closes.
const kotatoAccount = (() => {
  const records = ['best','level','wave','highestDifficulty','discoveredWave'];
  const totals = ['wins','totalKills','revives','onlineWins','competitiveWins','raidWins'];
  const settings = ['sound','wide','effects','lastRoomResult','username','avatar','badge'];
  const grouped = ['mastery','monsterKills','cosmetics'];
  function snapshot(save) {
    const copy = {...save};
    for (const field of grouped) if (save[field]) copy[field] = {...save[field]};
    return copy;
  }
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
  async function digest(value) {
    return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  }
  async function passwordKey(password,id) {
    const encoder=new TextEncoder();
    const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
    return async salt=>hex(await crypto.subtle.deriveBits({
      name:'PBKDF2',hash:'SHA-256',iterations:600000,
      salt:encoder.encode(`kotato-save-v1:${id}:${salt}`)
    },material,256));
  }
  async function createRecovery(password) {
    const session=active;
    if(!session || session.registration || !await flush() || !session.token)throw new Error('Connect and finish syncing before creating a code.');
    const {id,auth:{salt}}=session;
    const code=hex(crypto.getRandomValues(new Uint8Array(16)));
    const recovery=await digest('kotato-device-recovery:'+id+':'+code);
    const proof=await (await passwordKey(password,id))(salt);
    if(active!==session)throw new Error('Please sign in again.');
    await request('recovery-code',{id,salt,proof,recovery},session.token,false);
    return code.toUpperCase().match(/.{4}/g).join('-');
  }
  async function recover(email,code,password,keep=false) {
    if(active || connecting)throw new Error('Sign out before recovering an account.');
    if(!validEmail(email))throw new Error('Enter your full account email.');
    const clean=code.toLowerCase().replace(/[\s-]/g,'');
    if(!/^[a-f0-9]{32}$/.test(clean))throw new Error('Enter all 32 characters of your recovery code.');
    if(Array.from(password).length<15 || password.length>256)throw new Error('Use 15 to 256 characters for your new password.');
    const id=await digest('kotato-email-v1:'+email.trim().toLowerCase());
    const salt=uuid(),proof=await (await passwordKey(password,id))(salt);
    const recovery=await digest('kotato-device-recovery:'+id+':'+clean);
    await request('recover',{id,salt,proof,recovery},null,false);
    try { return await authenticate('signin',email,password,{},undefined,true,false,keep); }
    catch { throw new Error('Password reset. Return to Sign in and use your new password when connected.'); }
  }
  function report(session, message) {
    session.status = message;
    if (session !== active) return;
    const label = document.getElementById('sync-status');
    if (label) label.textContent = message;
    const retry = document.getElementById('sync-now');
    if (retry) retry.hidden = !needsSync(session);
  }

  function needsSync(session) {
    return Boolean(session && !session.conflict && (!session.token || session.validate || session.outbox.length || session.registration));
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
    const timeout = setTimeout(() => controller.abort(), action==='resume' ? 3500 : token ? 10000 : 6000);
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

  async function authenticate(action, address, password, initial = {}, retrySalt, cloudOnly = false, autoLocal = false, keep = false) {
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
      const proofFor = await passwordKey(password,id);
      const verifyDevice = async proof => hex(await crypto.subtle.digest('SHA-256',encoder.encode('kotato-device-v1:' + proof)));
      const openDraft = async (draft,proof) => {
        const session = openSession(id,draft.current);
        session.registration = {key,draft,proof};
        session.outbox = draft.updates;
        session.status = offlineLabel;
        session.local = snapshot(draft.current);
        active = session;
        if (keep) await keepSession(session,true);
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
          return await openDraft(draft,proof);
        }
        // A different password may belong to a real cloud account. It must
        // authenticate independently and must never import the device save.
      }
      if (signup && cached?.check) throw new Error('This account is already on this device. Choose Sign in.');
      // The cloud salt is stable. A prior successful login lets this device
      // verify the password locally without storing a reusable credential.
      const local = !signup && !cloudOnly && cached?.check && cached.current;
      let salt = signup ? retrySalt || uuid() : local ? cached.salt : (await request('salt',{id})).salt;
      const payload = {id, salt, proof:await proofFor(salt),keep};
      let check = await verifyDevice(payload.proof);
      if (signup) payload.save = changes({}, initial);
      let result;
      try {
        try { result = await request(action,payload); }
        catch(error) {
          // A reset on a second device replaces the salt. Recheck the
          // server before rejecting the new password on an old device.
          if(error.status!==401 || !local)throw error;
          const latest=(await request('salt',{id})).salt;
          if(!latest || latest===salt)throw error;
          payload.salt=salt=latest;
          payload.proof=await proofFor(salt);
          check=await verifyDevice(payload.proof);
          result=await request(action,payload);
        }
      }
      catch (error) {
        if (!error.unavailable) throw error;
        if (signup) {
          if (!autoLocal) { error.retrySalt = salt; throw error; }
          const pending = {salt,check,initial:payload.save,current:{...initial},updates:[]};
          storeDraft(key,pending);
          return await openDraft(pending,payload.proof);
        }
        if (!local) throw error;
        if (check !== cached.check) throw new Error('Check your email and Kotato password.');
        result = {save:cached.current,token:null};
      }
      if (!result.save || (!result.token && result.token !== null)) throw new Error('Could not open your save.');
      const session = openSession(id,result.save,result.token);
      session.auth = {salt,proof:payload.proof,check};
      loadOutbox(session);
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
      session.local = snapshot(session.base);
      if(result.token && cached?.salt && salt!==cached.salt) {
        try {
          const prefix='kotato-local-run-v1-'+id+'-';
          const previous=localStorage.getItem(prefix+cached.salt);
          if(previous && !localStorage.getItem(prefix+salt)){
            localStorage.setItem(prefix+salt,previous);
            localStorage.removeItem(prefix+cached.salt);
          }
        } catch {}
      }
      remember(session);
      if (keep) await keepSession(session,true);
      return session.local;
    } finally {
      connecting = false;
    }
  }

  function loadOutbox(session) {
    try {
      for (let i=0; i<localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(session.prefix)) continue;
        const change = JSON.parse(localStorage.getItem(key));
        if (change?.changeId && key === session.prefix + change.changeId) session.outbox.push(change);
      }
      session.outbox.sort((a,b) => a.time - b.time);
    } catch { /* Cloud saves still work when device storage is restricted. */ }
  }

  async function keepSession(session,first=false) {
    if (!globalThis.kotatoDevice || session!==active || (!first && !session.ticket)) return;
    try {
      if(first) {
        session.ticket=uuid();
        kotatoDevice.begin(session.ticket);
      }
      const pending=session.registration;
      const salt=pending?.draft.salt ?? session.auth.salt;
      const credential=session.token ? {token:session.token} : {proof:pending?.proof ?? session.auth.proof};
      await kotatoDevice.save(session.ticket,{id:session.id,salt,pending:!!pending,...credential});
    } catch {
      kotatoDevice.forget(session.ticket);
      session.ticket=null;
      session.noPersistence=true;
      report(session,'Signed in for this visit · Device storage unavailable');
    }
  }

  async function restore() {
    if(active || connecting || !globalThis.kotatoDevice) return null;
    connecting=true;
    try {
      const saved=await kotatoDevice.load();
      if(!saved)return null;
      const {id,salt,pending,proof,token,ticket}=saved;
      const key=(pending?'kotato-registration-v1-':'kotato-profile-v1-')+id;
      const cached=JSON.parse(localStorage.getItem(key));
      if(!cached?.current || cached.salt!==salt || (!token && !proof)) {
        kotatoDevice.forget(ticket);
        return null;
      }
      const session=openSession(id,cached.current,token);
      session.ticket=ticket;
      session.local=snapshot(cached.current);
      if(pending) {
        session.registration={key,draft:cached,proof};
        session.outbox=cached.updates;
      } else {
        session.auth={salt,check:cached.check,proof};
        session.validate=!!token;
        loadOutbox(session);
      }
      active=session;
      await flush();
      if(session.expired || kotatoDevice.current()!==ticket) {
        clearTimeout(session.retry);
        active=null;
        return null;
      }
      return session.local;
    } catch {
      if(active)clearTimeout(active.retry);
      active=null;
      return null;
    } finally { connecting=false; }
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
    const movies=after.movies?.filter(movie=>!before.movies?.some(previous=>previous.id===movie.id));
    if(movies?.length)result.movies=movies;
    // Send only edited slots. A null slot explicitly deletes a previous build.
    const practice={};
    for(const [slot,entry] of Object.entries(after.practice??{})){
      if(JSON.stringify(entry)!==JSON.stringify(before.practice?.[slot]))practice[slot]=entry;
    }
    if(Object.keys(practice).length)result.practice=practice;
    for (const field of grouped) {
      const changes = {};
      for (const [key,value] of Object.entries(after[field] ?? {})) {
        const previous = before[field]?.[key] ?? 0;
        if (field === 'cosmetics') {
          if (previous !== value) changes[key] = value;
        } else if (value > previous) changes[key] = value - previous;
      }
      if (Object.keys(changes).length) result[field] = changes;
    }
    if ((after.rewardMask|0) !== (before.rewardMask|0)) result.rewardMask = after.rewardMask|0;
    if (after.dailyDay && (after.dailyDay !== before.dailyDay || after.dailyScore !== before.dailyScore)) {
      result.dailyDay = after.dailyDay;
      result.dailyScore = after.dailyScore || 0;
    }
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
    session.base = snapshot(save);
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
    let refresh=false;
    if(session.validate) {
      const result=await request('resume',{id:session.id},session.token,false);
      if(active!==session)return false;
      session.validate=false;
      if(!session.outbox.length)session.base=result.save;
      refresh=true;
    }
    if (!session.token) {
      const pending = session.registration;
      const {salt,proof} = pending ? {salt:pending.draft.salt,proof:pending.proof} : session.auth;
      if(!proof)throw Object.assign(new Error('Please sign in again.'),{status:401});
      const payload = {id:session.id,salt,proof,keep:!!session.ticket};
      if (pending) payload.save = pending.draft.initial;
      const result = await request(pending?'signup':'signin',payload,null,false);
      if (active !== session) {
        void request('signout',{},result.token).catch(()=>{});
        return false;
      }
      if (!result.token || !result.save) throw new Error('Could not sync this save.');
      session.token = result.token;
      refresh=true;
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
        if (session.local) Object.assign(session.local,snapshot(result.save));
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
    if (session.local) Object.assign(session.local,snapshot(session.base));
    remember(session);
    session.backoff = 0;
    session.renewed = false;
    if (refresh) await keepSession(session);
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
      if (session.expired && session.ticket) globalThis.kotatoDevice?.forget(session.ticket);
      if (!session.storageError) report(session,session.expired ? 'Sign in again to sync' : offlineLabel);
      if (!session.expired) schedule(session);
      return false;
    }).finally(() => { session.writing = null; });
    return session.writing;
  }

  async function accountAction(route,body) {
    const session = active;
    if (!session) throw new Error('Sign in to your Kotato account first.');
    if (offline() || !await flush() || !session.token || session !== active) {
      throw new Error('Connect to cloud saves and finish syncing first.');
    }
    const result = await request(route,body,session.token);
    if (active !== session) throw new Error('Profile changed.');
    if (route === 'backups' && result.save && session.outbox.length === 0) {
      session.base = result.save;
      Object.assign(session.local,snapshot(result.save));
      remember(session);
    }
    return result;
  }

  async function signOut() {
    const session = active;
    if (!session) return;
    if(session.ticket)globalThis.kotatoDevice?.forget(session.ticket);
    session.ticket=null;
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
    authenticate, restore, queue, flush, signOut, validEmail, uuid, hasPendingRegistration, createRecovery, recover,
    weekly:(op,body={}) => op==='board'&&!active ? request('weekly',{...body,op}) : accountAction('weekly',{...body,op}),
    social:(action,body={}) => accountAction('social',{...body,action}),
    backups:(op,id) => accountAction('backups',{op,id}),
    get checkpointOwner() { return active ? active.id+'-'+(active.registration?.draft.salt || active.auth?.salt) : 'guest'; },
    get pendingSignup() { return !!active?.registration && !active.conflict; },
    get needsSync() { return needsSync(active); },
    get signedIn() { return Boolean(active); },
    get owner() { return active?.registration ? 'device-' + active.registration.draft.salt : active?.id ?? 'guest'; },
    get status() { return active?.noPersistence ? 'This visit only · Device storage unavailable' : active?.status ?? 'Guest · This device only'; }
  };
})();
