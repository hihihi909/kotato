const el=id=>document.getElementById(id);
const status=message=>el('status').textContent=message;
const allowed=['https://hihihi909.github.io','https://kotato-game.web.app','https://kotato-game.firebaseapp.com','https://kotato-online.smilingether32.chatgpt.site'];
let finished=false;
function clear(){
  el('ticket').value='';
  el('transfer').hidden=true;
}
function deliver(code){
  el('title').textContent='Return to Kotato';
  el('intro').textContent='If your game hasn’t continued automatically, copy the code back to the game.';
  el('login').hidden=true;
  el('ticket').value=code;
  el('transfer').hidden=false;
  status('');
  if(window.opener){
    for(const target of allowed)window.opener.postMessage({type:'kotato-google-code',code},target);
  }
  setTimeout(()=>{
    clear();
    if(!finished){status('This code expired. Open Google sign-in from Kotato again.');el('intro').hidden=true;}
  },180000);
}
window.addEventListener('message',event=>{
  if(!window.opener||event.source!==window.opener||!allowed.includes(event.origin)||
     event.data?.type!=='kotato-google-received'||!el('ticket').value)return;
  finished=true;
  clear();
  el('intro').textContent='Continue in your game. You may close this window.';
  window.close();
});
el('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(el('ticket').value);status('Copied. Return to your game and paste the code.');}
  catch{el('ticket').focus();el('ticket').select();status('Choose Copy, then paste the code into Kotato.');}
};
try{
  const [{initializeApp},sdk,config]=await Promise.all([
    import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'),
    fetch('/__/firebase/init.json',{cache:'no-store'}).then(r=>r.json())
  ]);
  if(config.projectId!=='kotato-game'||location.origin!=='https://kotato-game.web.app')throw Error();
  const auth=sdk.initializeAuth(initializeApp(config),{persistence:sdk.inMemoryPersistence,popupRedirectResolver:sdk.browserPopupRedirectResolver});
  const provider=new sdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  status('');
  el('login').disabled=false;
  el('login').onclick=async()=>{
    el('login').disabled=true;
    status('Waiting for Google…');
    try{
      const user=(await sdk.signInWithPopup(auth,provider)).user;
      status('Opening your Kotato profile…');
      const idToken=await user.getIdToken();
      const result=await fetch('https://kotato-online.smilingether32.chatgpt.site/api/account/google-ticket',{
        method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({idToken}),
        credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000)
      });
      const data=await result.json();
      if(result.ok&&/^[a-f0-9]{32}$/.test(data.code))deliver(data.code);
      else status(data.error||'Google verified you, but Kotato couldn’t open a session. Try again.');
    }catch(error){
      status(error.code==='auth/popup-blocked'?'Allow the Google window to open and try again.':
        ['auth/cancelled-popup-request','auth/popup-closed-by-user'].includes(error.code)?'Google sign-in was canceled.':
        'Can’t reach Google or Kotato accounts. Check your connection or sign in with a saved Kotato password in the game.');
    }finally{await sdk.signOut(auth).catch(()=>{});el('login').disabled=false;}
  };
}catch{status('Can’t load Google sign-in. Check your connection and reopen this page.');}
