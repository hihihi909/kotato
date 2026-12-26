'use strict';

// A device remembers one revocable cloud session. A pending offline sign-up
// needs its own credential only until the server issues the first session.
globalThis.kotatoDevice = (() => {
  const marker = 'kotato-remember-v1';
  const lifetime = 30 * 86400000;
  const database = 'kotato-device-v1';
  function useStore(mode, operation) {
    return new Promise((resolve,reject) => {
      const request = indexedDB.open(database,1);
      const timeout = setTimeout(()=>reject(new Error('Device storage timed out')),4000);
      request.onupgradeneeded = () => request.result.createObjectStore('sessions');
      request.onerror = request.onblocked = () => { clearTimeout(timeout); reject(new Error('Storage unavailable')); };
      request.onsuccess = () => {
        const db=request.result;
        try {
          const tx=db.transaction('sessions',mode);
          const result=operation(tx.objectStore('sessions'));
          tx.oncomplete=()=>{clearTimeout(timeout);resolve(result?.result);};
          tx.onabort=()=>{clearTimeout(timeout);reject(new Error('Session unavailable'));};
        } catch (error) { clearTimeout(timeout);reject(error); }
        finally { db.close(); }
      };
    });
  }
  function current() {
    try { return localStorage.getItem(marker); } catch { return null; }
  }
  function forget(id=current()) {
    if (!id || id!==current()) return;
    try { localStorage.removeItem(marker); } catch {}
    void useStore('readwrite',s=>s.delete(id)).catch(()=>{});
  }
  async function save(id, data) {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const input=new TextEncoder().encode(JSON.stringify({...data,expires:Date.now()+lifetime}));
    const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,input);
    if (current()!==id) return;
    await useStore('readwrite',s=>s.put({iv,key,bytes},id));
  }
  function begin(id) {
    forget();
    localStorage.setItem(marker,id);
  }
  async function load() {
    const id=current();
    if(!id)return null;
    // A busy database on launch does not invalidate the saved session.
    // Retry once, then leave the marker intact for a later launch.
    const read=()=>useStore('readonly',s=>s.get(id));
    let record;
    try { record=await read(); }
    catch {
      await new Promise(resolve=>setTimeout(resolve,150));
      if(id!==current())return null;
      try { record=await read(); }
      catch { return null; }
    }
    try {
      if(!record)throw new Error('Missing session');
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv},record.key,record.bytes);
      const data=JSON.parse(new TextDecoder().decode(plain));
      if(data.expires<=Date.now())throw new Error('Expired session');
      return id===current()?{...data,ticket:id}:null;
    } catch { forget(id);return null; }
  }
  return {current,begin,save,load,forget};
})();
