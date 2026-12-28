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
  console.log('PASS packaged offline battle, game assets, isolated storage and account origin',report);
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
  await waitFor(()=>find('[data-command="guest"]'));
  const release=Number(find('.connection-check').textContent.match(/v(\d+)/)[1]);
  if(find('#offline-ready').textContent!=='Offline ready')throw Error('Missing offline label');
  localStorage.setItem('check','temporary');
  const storage=localStorage.getItem('check')==='temporary';
  const audio=await fetch('/music/battle.mp3',{headers:{Range:'bytes=0-9'}});
  const media=audio.status===206 && (await audio.arrayBuffer()).byteLength===10;
  const image=new Image(); image.src='/quarry-floor.jpg'; await image.decode();
  find('[data-command="guest"]').click();
  await waitFor(()=>find('[data-command="settings"]'));
  find('[data-command="settings"]').click();
  await waitFor(()=>find('#desktop-updates b')?.textContent==='v'+release);
  const status=await window.kotatoUpdates.status();
  if (status.version!==release || status.state!==(testUpdate?'current':'idle'))throw Error('Unexpected desktop update status');
  if (typeof window.require!=='undefined')throw Error('Node must stay isolated');
  find('[data-command="title"]').click();
  await waitFor(()=>find('[data-command="weekly"]'));
  find('[data-command="weekly"]').click();
  await waitFor(()=>find('[data-cup="practice"]'));
  find('[data-cup="practice"]').click();
  await waitFor(()=>mode==='play' && run.enemies.some(enemy=>enemy.hp>0));
  const start=run.time;
  await waitFor(()=>run.time<start-0.2);
  return {origin:location.origin,release,media,storage,crypto:!!crypto.subtle,host:quarryRooms.server,canPlay:mode==='play'};
}
