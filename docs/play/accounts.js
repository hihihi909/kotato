'use strict';

// Ordinary saves hold progress and a local verifier. Only an explicit device
// session can reopen the account after the app closes.
const kotatoAccount = (() => {
  const records = ['best','level','wave','highestDifficulty','discoveredWave'];
  const totals = ['wins','totalKills','revives','onlineWins','competitiveWins','raidWins'];
  const settings = ['sound','wide','effects','lastRoomResult','username','avatar','badge'];
  const grouped = ['mastery','monsterKills','cosmetics'];
  const validBossTime=(key,ms)=>/^[cehar][0-4][1-4][0-3]$/.test(key)&&Number.isSafeInteger(ms)&&ms>=1&&ms<=86400000;
  function validSplit(key,pair,times){
    return Array.isArray(pair)&&pair.length===2&&validBossTime(key,pair[0])&&pair[0]===times?.[key]&&
      (pair[1]===null||(Number.isSafeInteger(pair[1])&&pair[1]>=0&&pair[1]<=pair[0]));
  }
  function snapshot(save) {
    const copy = {...save};
    if(save.bossTimes)copy.bossTimes={...save.bossTimes};
    if(save.bossSplits)copy.bossSplits={...save.bossSplits};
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
  // A travel copy moves a small offline snapshot between the player's devices.
  // It carries no bearer token, password, password verifier or pending writes.
  function portableStats(source) {
    const next = {level:1,sound:true,effects:true,wide:true};
    for (const field of [...records,...totals,'avatar','badge','rewardMask','dailyDay','dailyScore']) {
      const n=source[field];
      if (Number.isSafeInteger(n) && n>=0 && n<=1e12) next[field]=n;
    }
    if(typeof source.username==='string'&&/^[A-Za-z0-9 _-]{0,14}$/.test(source.username))next.username=source.username;
    if(typeof source.boardId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(source.boardId))next.boardId=source.boardId;
    next.level=Math.max(1,next.level);
    next.wave=Math.min(20,next.wave||0);
    next.discoveredWave=Math.min(20,next.discoveredWave??next.wave);
    next.highestDifficulty=Math.min(4,next.highestDifficulty||0);
    next.rewardMask=(next.rewardMask||0)&112;
    if (next.avatar>37) delete next.avatar;
    if (next.badge>10) delete next.badge;
    for (const key of ['sound','wide','effects']) if(typeof source[key]==='boolean')next[key]=source[key];
    for (const key of grouped) {
      const values={};
      for(const [k,v] of Object.entries(source[key]||{})){
        if(key==='monsterKills' ? (!/^[a-z][a-zA-Z0-9_-]{0,23}$/.test(k) || k in Object.prototype) : !/^(?:[0-9]|[12][0-9]|3[0-7])$/.test(k)) continue;
        if(Number.isSafeInteger(v) && v>=0 && v<=(key==='cosmetics'?10:1e10)) values[k]=v;
        if(Object.keys(values).length>=64)break;
      }
      next[key]=values;
    }
    if(source.bossTimes)next.bossTimes=Object.fromEntries(
      Object.entries(source.bossTimes).filter(([key,ms])=>validBossTime(key,ms)));
    if(source.bossSplits)next.bossSplits=Object.fromEntries(
      Object.entries(source.bossSplits).filter(([key,pair])=>validSplit(key,pair,next.bossTimes)));
    return next;
  }

  async function fileKey(password,id,salt,iv) {
    const enc = new TextEncoder();
    const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({
      name:'PBKDF2',hash:'SHA-256',iterations:600000,
      salt:enc.encode('kotato-file-v1:'+id+':'+salt+':'+hex(iv))
    },key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }

  async function exportCopy(password) {
    const session=active;
    if(!session?.auth || session.registration || session.expired || session.outbox.length)
      throw new Error('Finish syncing your profile before saving an offline copy.');
    const {id,auth:{salt,check}}=session;
    const proof=await (await passwordKey(password,id))(salt);
    if(!password)throw new Error('Enter your Kotato password.');
    const candidate=await digest('kotato-device-v1:'+proof);
    if(!check){
      // Google can restore a cloud profile on a device that has never seen its password.
      if(!session.token || offline())throw new Error('Connect once to confirm your Kotato password on this device.');
      const verified=await request('confirm-copy',{id,salt,proof},session.token,false);
      if(!verified.ok || active!==session || session.expired)throw new Error('Please sign in again.');
      session.auth.check=candidate;
      remember(session);
    }else if(candidate!==check)throw new Error('Check your Kotato password.');
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const key=await fileKey(password,id,salt,iv);
    const plain=new TextEncoder().encode(JSON.stringify(portableStats(session.base)));
    const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
    if(active!==session || session.expired || session.outbox.length)throw new Error('Your profile changed. Please try again.');
    return JSON.stringify({format:'kotato-1',salt,iv:hex(iv),data:hex(bytes)});
  }

  async function importCopy(text,address,password,keep=false) {
    if(active || connecting) throw new Error('A sign-in is already active.');
    const email=address.trim().toLowerCase();
    if(!validEmail(email)||!password||password.length>256)throw new Error('Enter your email and Kotato password.');
    if(typeof text!=='string'||text.length>40000)throw new Error('Choose your Kotato offline file.');
    connecting=true;
    try {
      const id=await digest('kotato-email-v1:'+email);
      const key='kotato-profile-v1-'+id;
      const hasProfile=()=>localStorage.getItem(key)!==null || localStorage.getItem('kotato-registration-v1-'+id)!==null;
      if(hasProfile())throw new Error('This profile is already saved here. Use Sign in to keep the current save.');
      let salt,stats;
      try {
        const file=JSON.parse(text);
        if(file.format!=='kotato-1' || typeof file.salt!=='string' ||
          !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(file.salt) ||
          typeof file.iv!=='string' || !/^[a-f0-9]{24}$/.test(file.iv) ||
          typeof file.data!=='string'||!/^[a-f0-9]+$/.test(file.data)||file.data.length%2)throw new Error();
        salt=file.salt;
        const bytes=value=>Uint8Array.from(value.match(/../g),v=>parseInt(v,16));
        const iv=bytes(file.iv);
        const fileSecret=await fileKey(password,id,salt,iv);
        const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},fileSecret,bytes(file.data));
        stats=portableStats(JSON.parse(new TextDecoder().decode(plain)));
      } catch { throw new Error('Couldn’t open this copy. Check the file, email and Kotato password.'); }
      const proof=await (await passwordKey(password,id))(salt);
      const check=await digest('kotato-device-v1:'+proof);
      const session=openSession(id,stats,null);
      session.auth={salt,proof,check};
      session.local=snapshot(stats);
      loadOutbox(session);
      if(hasProfile()||session.outbox.length||active)throw new Error('This device has saved progress. Use Sign in instead.');
      try { localStorage.setItem(key,JSON.stringify({salt,check,current:stats})); }
      catch { throw new Error('Couldn’t save on this device. Check available storage and try again.'); }
      active=session;
      report(session,offlineLabel);
      if(keep)await keepSession(session,true);
      else globalThis.kotatoDevice?.forget();
      // The imported totals are a baseline. Only new changes enter the queue.
      // Cloud access still requires successful authentication on the server.
      if(!offline())void flush();
      return session.local;
    } finally { connecting=false; }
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
    if (label) label.textContent = session.noPersistence ? 'This visit only · Device storage unavailable' : message;
    const retry = document.getElementById('sync-now');
    if (retry) retry.hidden = !needsSync(session) || session.expired;
    refreshProfile();
  }

  function refreshProfile() {
    const session=active, box=document.getElementById('profile-sync');
    if (!session || !box) return;
    const count=session.outbox.length;
    const pending=needsSync(session);
    const when=session.syncedAt;
    const date=when ? new Date(when).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}) : '';
    const state=session.storageError || session.expired || session.conflict ? 'attention' :
      pending || session.status==='Saving…' ? 'pending' : 'saved';
    box.dataset.state=state;
    const title=document.getElementById('profile-save-state');
    title.textContent=session.status;
    document.getElementById('profile-sync-time').textContent=date ? 'Last cloud sync · '+date : 'No confirmed cloud sync on this device yet';
    const note=document.getElementById('profile-sync-note');
    note.textContent=[
      session.registration && !session.conflict ? 'Sign-up pending.' : '',
      count ? count+' '+(count===1?'change':'changes')+' waiting to sync.' : '',
      session.expired ? 'Sign out and back in on this device.' :
      session.conflict ? 'Keep this device save. The cloud account uses a different password.' :
      session.storageError ? 'Keep the game open.' :
      session.noPersistence ? 'You’ll need to sign in again next time.' :
      pending && offline() ? 'Reopen Kotato when connected.' : ''
    ].filter(Boolean).join(' ');
    note.hidden=!note.textContent;
    const button=document.getElementById('profile-sync-now');
    button.hidden=!pending || session.expired;
    button.disabled=session.status==='Saving…';
    const copy=document.getElementById('profile-copy');
    copy.disabled=!!session.registration || !!session.expired || !!count;
  }

  function needsSync(session) {
    return Boolean(session && !session.conflict && (!session.token || session.validate || session.outbox.length || session.registration));
  }

  function unavailable(reason='network') {
    return Object.assign(new Error('Cloud saves are offline.'),{unavailable:true,reason});
  }

  async function request(action, body, token, retry = !token) {
    if (offline()) throw unavailable('offline');
    const login = ['salt','signin','signup'].includes(action);
    // Only replay a login once, with the identical salt and proof. Never replay
    // a password reset, account deletion, or other authenticated write here.
    const attempts = retry && login ? 2 : 1;
    const remote = quarryRooms.server;
    const encoded = JSON.stringify(token ? {...body,token} : body);
    for (let i=0; i<attempts; i++) {
      if (i) {
        await new Promise(resolve=>setTimeout(resolve,500));
        if (offline()) throw unavailable('offline');
      }
      const controller = new AbortController();
      const ms = action==='resume' ? 4000 : login ? (i ? 11000 : 7000) : 10000;
      const timeout = setTimeout(() => controller.abort(),ms);
      try {
        const response = await fetch(remote+'/api/account/'+action, {
          method:'POST', headers:{'Content-Type':remote ? 'text/plain;charset=UTF-8' : 'application/json'},
          body:encoded, credentials:remote ? 'omit' : 'same-origin',
          redirect:'error', cache:'no-store', keepalive:Boolean(token) && ['save','signout'].includes(action), signal:controller.signal
        });
        // A host's access-denied page is HTML, not a rejected Kotato password.
        if ([403,451].includes(response.status) && !(action==='moderation' && response.status===403)) throw unavailable('blocked');
        if (response.status===429) throw Object.assign(new Error('Too many attempts. Try again in 10 minutes.'),{status:429});
        if (response.status>=500) throw unavailable('server');
        let data;
        try { data=await response.json(); }
        catch(error) {
          if (controller.signal.aborted || error?.name!=='SyntaxError') throw error;
          throw unavailable('invalid');
        }
        if (!response.ok) {
          const message=typeof data?.error==='string' ? data.error : 'Kotato could not complete this request.';
          throw Object.assign(new Error(message),{status:response.status});
        }
        if (!data || (action==='salt' && (typeof data.salt!=='string'||data.salt.length!==36))) throw unavailable('invalid');
        return data;
      } catch (error) {
        if (error.status) throw error;
        const problem=error.unavailable ? error : unavailable(offline()?'offline':controller.signal.aborted?'timeout':'network');
        if (i+1===attempts || !['network','timeout','server'].includes(problem.reason)) throw problem;
      } finally {
        clearTimeout(timeout);
      }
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
        else globalThis.kotatoDevice?.forget();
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
      session.syncedAt = result.token && !session.outbox.length ? Date.now() : savedTime(cached);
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
        for(const key of ['kotato-local-run-v1-','kotato-hero-','kotato-ghost-v1-','kotato-nohit-v1-'])try {
          const prefix=key+id+'-';
          const previous=localStorage.getItem(prefix+cached.salt);
          if(previous && !localStorage.getItem(prefix+salt)){
            localStorage.setItem(prefix+salt,previous);
            localStorage.removeItem(prefix+cached.salt);
          }
        } catch {}
      }
      remember(session);
      if (keep) await keepSession(session,true);
      else globalThis.kotatoDevice?.forget();
      return session.local;
    } finally {
      connecting = false;
    }
  }

  async function prepareGoogle(code){
    if(active||connecting)throw new Error('A sign-in is already active.');
    const result=await request('google-prepare',{code},null,false);
    if(!['setup','link','signin'].includes(result.mode)||!/^[a-f0-9]{64}$/.test(result.id)||!result.salt)
      throw new Error('Unable to start Google sign-in.');
    if(localStorage.getItem('kotato-registration-v1-'+result.id))
      throw new Error('This device has an unfinished sign-up. Sign in with your Kotato password and sync your save first.');
    return {...result,code};
  }

  async function googleSignIn({id,mode,salt,code},password,keep,initial) {
    if(active||connecting)throw new Error('A sign-in is already active.');
    connecting=true;
    try{
      const data={mode,salt,code,keep};
      let check;
      if(mode!=='signin'){
        if(!password || password.length>256 || (mode==='setup'&&Array.from(password).length<15))
          throw new Error(mode==='setup'?'Choose a Kotato password of at least 15 characters.':'Enter the Kotato password for this save.');
        data.proof=await (await passwordKey(password,id))(salt);
        check=await digest('kotato-device-v1:'+data.proof);
        if(mode==='setup')data.save=changes({},initial);
      }else{
        try{
          const cached=JSON.parse(localStorage.getItem('kotato-profile-v1-'+id));
          if(cached?.salt===salt)check=cached.check;
        }catch{}
      }
      const result=await request('google-login',data,null,false);
      if(!result.token||!result.save)throw new Error('Could not open your save.');
      const session=openSession(id,result.save,result.token);
      session.auth={salt,check};
      loadOutbox(session);
      session.syncedAt=session.outbox.length?0:Date.now();
      active=session;
      if(session.outbox.length && !await flush()){
        clearTimeout(session.retry);
        active=null;
        void request('signout',{},session.token).catch(()=>{});
        throw new Error('Earlier changes are still on this device. Reconnect and sign in again to finish syncing.');
      }
      session.local=snapshot(session.base);
      remember(session);
      if(keep)await keepSession(session,true);
      else globalThis.kotatoDevice?.forget();
      return session.local;
    }finally{connecting=false;}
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
      if(!pending)session.syncedAt=savedTime(cached);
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

  // A local write, reconnect event or imported file isn't a cloud receipt.
  function savedTime(cached) {
    const value=cached?.syncedAt;
    return Number.isSafeInteger(value) && value>0 && value<=8640000000000000 ? value : 0;
  }

  function storeDraft(key,draft) {
    try { localStorage.setItem(key,JSON.stringify(draft)); }
    catch { throw new Error('This device can’t store the save. Check available space and browser storage.'); }
  }

  function remember(session) {
    const {salt,check} = session.auth;
    try {
      localStorage.setItem('kotato-profile-v1-'+session.id,JSON.stringify({salt,check,current:session.base,syncedAt:session.syncedAt||0}));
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
    const faster={};
    for(const [key,ms] of Object.entries(after.bossTimes??{})){
      if(validBossTime(key,ms)&&ms<(before.bossTimes?.[key]??Infinity))faster[key]=ms;
    }
    if(Object.keys(faster).length)result.bossTimes=faster;
    const splits={};
    for(const [key,pair] of Object.entries(after.bossSplits??{})){
      if(validSplit(key,pair,after.bossTimes)&&!validSplit(key,before.bossSplits?.[key],after.bossTimes))splits[key]=pair;
    }
    if(Object.keys(splits).length)result.bossSplits=splits;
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
      try { storeDraft(key,draft); session.storageError = false; refreshProfile(); }
      catch (error) { session.storageError = true; report(session,error.message); }
      return;
    }
    remember(session);
    try { localStorage.setItem(session.prefix+update.changeId, JSON.stringify(update)); }
    catch { session.storageError = true; report(session,'Device storage full · Keep the game open'); }
    if (session.writing) refreshProfile();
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
      refreshProfile();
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
    session.syncedAt=Date.now();
    remember(session);
    session.backoff = 0;
    session.renewed = false;
    if (refresh) await keepSession(session);
    if (active!==session) return false;
    // A run can finish while IndexedDB is committing the refreshed login.
    // queue() joined this in-flight write, so drain its changes before reporting success.
    if (session.outbox.length) return drain(session);
    if (!session.storageError) report(session,'Cloud saved');
    return true;
  }

  function flush() {
    const session = active;
    if (!session) return Promise.resolve(true);
    if (session.conflict) return Promise.resolve(false);
    if (offline()) {
      if (!session.storageError && !session.expired) report(session,needsSync(session) ? offlineLabel : 'Offline · All changes synced');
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
      if(error.status===423){
        session.expired=true;
        if(session.ticket)globalThis.kotatoDevice?.forget(session.ticket);
        report(session,error.message);
        return false;
      }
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
      session.syncedAt=Date.now();
      remember(session);
      refreshProfile();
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
    prepareGoogle, googleSignIn, authenticate, restore, queue, flush, signOut, validEmail, uuid, hasPendingRegistration, createRecovery, recover, exportCopy, importCopy,
    refreshProfile,
    get syncedAt() { return active?.syncedAt || 0; },
    get pendingCount() { return active?.outbox.length ?? 0; },
    weekly:(op,body={}) => op==='board'&&!active ? request('weekly',{...body,op}) : accountAction('weekly',{...body,op}),
    get roomToken(){ return active && !active.expired && !active.registration ? active.token || '' : ''; },
    moderation:body=>accountAction('moderation',body),
    social:(action,body={}) => accountAction('social',{...body,action}),
    backups:(op,id,revision) => accountAction('backups',op==='create'?{op,replaceId:id}:{op,id,revision}),
    get checkpointOwner() { return active ? active.id+'-'+(active.registration?.draft.salt || active.auth?.salt) : 'guest'; },
    get pendingSignup() { return !!active?.registration && !active.conflict; },
    get needsSync() { return needsSync(active); },
    get canRetry() { return needsSync(active) && !active.expired; },
    get signedIn() { return Boolean(active); },
    get owner() { return active?.registration ? 'device-' + active.registration.draft.salt : active?.id ?? 'guest'; },
    get status() { return active?.noPersistence ? 'This visit only · Device storage unavailable' : active?.status ?? 'Signed out'; }
  };
})();
