// Inserted inside the existing account module, retaining its session boundary.
async function erase(password){
  const session=active;
  if(!session||offline()||!await flush()||active!==session||session.registration||!session.token)
    throw new Error('Connect to cloud saves and finish syncing. If needed, sign out and sign in again.');
  const {id,auth:{salt}}=session;
  const proof=await (await passwordKey(password,id))(salt);
  if(active!==session)throw new Error('Sign in again.');
  const result=await request('delete',{id,salt,proof,confirm:true},session.token,false);
  if(!result.ok)throw new Error('Deletion was not confirmed. Check your connection.');
  clearTimeout(session.retry);
  if(session.ticket)globalThis.kotatoDevice?.forget(session.ticket);
  if(active===session)active=null;
  try { await globalThis.kotatoReplay?.eraseBests?.(id+'-'+salt); } catch {}
  try{
    const draftKey='kotato-registration-v1-'+id;
    if(JSON.parse(localStorage.getItem(draftKey))?.salt===salt)localStorage.removeItem(draftKey);
  }catch{}
  try{
    const prefix=session.prefix;
    for(let i=localStorage.length-1;i>=0;i--){
      const k=localStorage.key(i);
      if(k?.startsWith(prefix)||k==='kotato-profile-v1-'+id||k==='kotato-cup-pending-v1-'+id||
         k.startsWith('kotato-local-run-v1-'+id+'-')||k.startsWith('kotato-hero-'+id+'-')||
         k.startsWith('kotato-ghost-v1-'+id+'-')||k.startsWith('kotato-nohit-v1-'+id+'-'))localStorage.removeItem(k);
    }
  }catch{}
}
