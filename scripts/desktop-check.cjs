'use strict';
// The check uses only a new nonpersistent partition. No API request leaves it.
module.exports = async function check(win, game, url, testUpdate) {
  const assert = require('node:assert/strict');
  const view = win.webContents;
  view.setBackgroundThrottling(false);
  game.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_event,done)=>done({cancel:true}));
  view.on('console-message',(_event,info)=>{if(info.level==='error')console.error(info.message.slice(0,200));});
  await win.loadURL(url);
  const report = await view.executeJavaScript('('+exercise.toString()+')('+JSON.stringify(testUpdate)+')');
  assert.equal(report.origin,'kotato://game');
  assert.equal(report.release,Number(require('../package.json').version.split('.')[2]));
  assert.equal(report.canPlay,true);
  assert.equal(report.media,true);
  assert.equal(report.storage,true);
  assert.equal(report.crypto,true);
  assert.equal(report.host,'https://kotato-online.smilingether32.chatgpt.site');
  console.log('PASS packaged account signup, sign-out, offline sign-in and battle, game assets, isolated storage and account origin',report);
};

async function exercise(testUpdate){
  const waitFor=async condition=>{
    const end=Date.now()+12000;
    while(!condition()){
      if(Date.now()>end)throw Error('Timed out waiting for '+condition);
      await new Promise(resolve=>setTimeout(resolve,80));
    }
  };
  const find=s=>document.querySelector(s);
  await waitFor(()=>find('[data-command="signup"]') && find('[data-command="signin"]'));
  if(!find('[data-command="google"]'))throw Error('Missing Google sign-in');
  find('[data-command="google"]').click();
  await waitFor(()=>find('#google-login'));
  find('[data-command="welcome"]').click();
  if(find('[data-command="guest"]')) throw Error('Unauthenticated play is still available');
  const release=Number(find('.connection-check').textContent.match(/v(\d+)/)[1]);
  if(find('#offline-ready').textContent!=='Offline ready')throw Error('Missing offline label');
  localStorage.setItem('check','temporary');
  const storage=localStorage.getItem('check')==='temporary';
  const audio=await fetch('/music/battle.mp3',{headers:{Range:'bytes=0-9'}});
  const media=audio.status===206 && (await audio.arrayBuffer()).byteLength===10;
  const image=new Image(); image.src='/quarry-floor.jpg'; await image.decode();
  const password=crypto.randomUUID();
  async function login(action){
    find('[data-command="'+action+'"]').click();
    const form=find('#kotato-login');
    form.elements.email.value='isolated-device@example.test';
    form.elements.password.value=password;
    form.elements.keepSignedIn.checked=false;
    form.requestSubmit();
    await waitFor(()=>find('[data-command="signout"]') && kotatoAccount.signedIn);
  }
  await login('signup');
  if(!kotatoAccount.pendingSignup)throw Error('Expected local account');
  find('[data-command="signout"]').click();
  await waitFor(()=>find('[data-command="signin"]') && !kotatoAccount.signedIn);
  await login('signin');
  await waitFor(()=>find('[data-command="settings"]'));
  find('[data-command="settings"]').click();
  await waitFor(()=>find('#desktop-updates b')?.textContent==='v'+release);
  const status=await window.kotatoUpdates.status();
  if (status.version!==release || status.state!==(testUpdate?'current':'idle'))throw Error('Unexpected desktop update status');
  if (typeof window.require!=='undefined')throw Error('Node must stay isolated');
  if(release>=27){
    find('[data-command="controls"]').click();
    find('[data-choice="Rose"]').click();
    find('[data-choice="Large"]').click();
    if(kotatoPrefs.sight().color!=='#ff79a6'||kotatoPrefs.sight().scale!==1.52)throw Error('Sight preview mismatch');
    find('[data-command="settings"]').click();
  }
  find('[data-command="title"]').click();
  await waitFor(()=>find('[data-command="weekly"]'));
  find('[data-command="weekly"]').click();
  await waitFor(()=>find('[data-cup="practice"]'));
  find('[data-cup="practice"]').click();
  await waitFor(()=>mode==='play' && run.enemies.some(enemy=>enemy.hp>0));
  const start=run.time;
  await waitFor(()=>run.time<start-0.2);
  if(release>=26){
    // Test the actual screen transform and input listener in this isolated run.
    const canvas=find('#field'),rect=canvas.getBoundingClientRect();
    const p=run.team[0];
    spawnSlime({type:'hive',x:p.x+125,y:p.y});
    const boss=run.enemies.at(-1);
    const tap=()=>canvas.dispatchEvent(new PointerEvent('pointerdown',{
      pointerType:'touch',button:0,bubbles:true,
      clientX:rect.left+(boss.x-view.x)*view.scale+view.shakeX,
      clientY:rect.top+(boss.y-view.y)*view.scale+view.shakeY
    }));
    tap();
    if(p.focusId!==boss.id)throw Error('Could not lock on to boss');
    drawFocus(performance.now());
    if(!/Locked|Out of range/.test(find('#focus-help').textContent))throw Error('Missing sight feedback');
    tap();
    if(p.focusId)throw Error('Could not release boss target');
    if(release>=27){
      damageSlime(boss,12,false,p,0);
      if(!run.bossBoard?.current?.seats[0]?.[0])throw Error('Missing boss score');
      const test={x:0,y:0,dx:800,dy:0,assistLeft:.18};
      for(let i=0;i<30;i++)assistShot(test,{x:100,y:300},.01);
      if(Math.atan2(test.dy,test.dx)>.226||test.assistLeft>0)throw Error('Excessive tracking');
    }
  }
  return {origin:location.origin,release,media,storage,crypto:!!crypto.subtle,host:quarryRooms.server,canPlay:mode==='play'};
}
