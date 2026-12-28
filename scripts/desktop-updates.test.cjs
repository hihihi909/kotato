'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {generateKeyPairSync}=require('node:crypto');
const {gunzipSync,gzipSync}=require('node:zlib');
const {createUpdater,download}=require('../desktop-updater.cjs');
const {feed,hash,readManifest,unpack,MAX_MANIFEST,MAX_GAME,MANIFEST,PAYLOAD}=require('../desktop-update-format.cjs');
const build=require('./build-game-update.cjs');
const root=path.join(__dirname,'../docs/play');
const version=Number(require('../package.json').version.split('.')[2]);
const {publicKey:key,privateKey}=generateKeyPairSync('ed25519');
const release=build(root,version,privateKey);
const meta=readManifest(release.manifest,key);
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kotato-update-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const directory=path.join(dir,'game-updates');
  const save=path.join(dir,'progress.txt');
  fs.writeFileSync(save,'wave 11');
  const requests=[],events=[];
  let data=release;
  const get=async(url,limit,progress)=>{
    requests.push(url);
    if(!data)throw Error('offline');
    if(!progress){
      assert.equal(url,feed+'latest/download/'+MANIFEST);
      assert.equal(limit,MAX_MANIFEST);
      return data.manifest;
    }
    const expected=readManifest(data.manifest,key);
    assert.equal(limit,expected.size);
    assert.equal(url,feed+'download/v1.0.'+expected.version+'/'+PAYLOAD);
    progress(46);
    return data.bytes;
  };
  function launch(bundled=version-1,options={}){
    const app=createUpdater({directory,bundled,key,get,notify:s=>events.push(s),...options});
    app.boot();
    return app;
  }
  return {dir,directory,launch,events,requests,save,serve:update=>{data=update;}};
}
test('a complete update stays staged during a run and boots offline on the next launch',async t=>{
  const f=fixture(t),app=f.launch();
  const checks=await Promise.all([app.check(),app.check()]);
  assert.ok(checks.every(s=>s.state==='ready' && s.available===version));
  assert.deepEqual(f.events.map(s=>s.state),['idle','checking','downloading','downloading','ready']);
  assert.equal(f.requests.length,2);
  assert.equal(app.assets,null);
  assert.equal(app.status.version,version-1);
  f.serve(null);
  const next=f.launch();
  assert.ok(next.trial);
  assert.equal(next.status.version,version);
  assert.ok(next.assets.get('game.js').equals(fs.readFileSync(path.join(root,'game.js'))));
  assert.equal(next.assets.has('sw.js'),false);
  assert.ok(next.confirm());
  const offline=f.launch();
  assert.equal(offline.status.version,version);
  assert.equal((await offline.check()).state,'failed');
  assert.ok(offline.assets.has('music/battle.mp3'));
  f.serve(release);
  assert.equal((await offline.check()).state,'current');
  assert.equal(fs.readFileSync(f.save,'utf8'),'wave 11');
});
test('interrupted trial preserves the previous installed version and a failed update stays rejected',async t=>{
  const f=fixture(t),app=f.launch();
  await app.check();
  assert.ok(app.apply()&&app.confirm());
  const game=path.join(f.dir,'game');
  fs.cpSync(root,game,{recursive:true});
  const index=path.join(game,'index.html');
  fs.writeFileSync(index,fs.readFileSync(index,'utf8').replaceAll('?v='+version,'?v='+(version+1)));
  f.serve(build(game,version+1,privateKey));
  assert.equal((await app.check()).state,'ready');
  assert.equal(f.launch().status.version,version+1); // close before confirmation
  const afterCrash=f.launch();
  assert.equal(afterCrash.status.version,version);
  assert.ok(afterCrash.assets.has('game.js'));
  assert.equal((await afterCrash.check()).state,'failed');
  assert.equal(fs.readFileSync(f.save,'utf8'),'wave 11');
});
test('watchdog rollback returns to bundled copy and ignores damaged cache',async t=>{
  const f=fixture(t),app=f.launch();
  await app.check();
  assert.ok(app.apply() && app.trial);
  assert.ok(app.rollback());
  assert.equal(app.status.version,version-1);
  assert.equal(app.assets,null);
  for(const file of ['staged.kup','trial.kup','installed.kup','downloading.kup']){
    fs.writeFileSync(path.join(f.directory,file),'truncated');
  }
  assert.equal(f.launch().status.version,version-1);
});
test('incomplete and altered downloads, wrong keys and broken signatures never replace the game',async t=>{
  const f=fixture(t),app=f.launch();
  assert.throws(()=>readManifest(release.manifest,generateKeyPairSync('ed25519').publicKey));
  assert.throws(()=>readManifest(Buffer.alloc(MAX_MANIFEST+1),key));
  for(const data of [null,{...release,manifest:Buffer.from('{}')},
    {...release,bytes:release.bytes.subarray(0,20)},{...release,bytes:Buffer.alloc(meta.size)}]){
    f.serve(data);
    assert.equal((await app.check()).state,'failed');
    assert.equal(app.apply(),false);
    assert.equal(f.launch().status.version,version-1);
  }
  f.serve(release);
  assert.equal((await app.check()).state,'ready');
  fs.writeFileSync(path.join(f.directory,'staged.kup'),'damaged');
  assert.equal(app.apply(),false);
  assert.equal(app.status.version,version-1);
});
test('rejects downgrades, shows required launcher upgrades and avoids unnecessary downloads',async t=>{
  const f=fixture(t);
  assert.equal((await f.launch(version).check()).state,'current');
  assert.equal((await f.launch(version+1).check()).state,'failed');
  f.serve(build(root,version,privateKey,99));
  assert.equal((await f.launch().check()).state,'manual');
  assert.equal(f.requests.length,3);
});
test('refuses invalid, missing, duplicate or executable assets',()=>{
  const entries=JSON.parse(gunzipSync(release.bytes));
  for(const items of [entries.slice(0,5),entries.concat([entries[0]]),[['../game.js','AA==']],
    [['desktop.cjs','AA==']],[['sw.js','AA==']]]){
    const bytes=gzipSync(JSON.stringify(items));
    assert.throws(()=>unpack({...meta,sha256:hash(bytes),size:bytes.length},bytes));
  }
  assert.ok(release.bytes.length<MAX_GAME);
});
test('public downloads allow only the release and HTTPS GitHub assets and enforce streaming limits',async()=>{
  const uri=feed+'latest/download/'+MANIFEST;
  let calls=0;
  const redirect=target=>async()=>{calls++;return new Response(null,{status:302,headers:{location:target}});};
  for(const dest of ['http://github.com/hihihi909/kotato/releases/x','https://example.com/x',
    'https://github.com/other/repo','https://release-assets.githubusercontent.com.example.com/x']){
    await assert.rejects(download(uri,10,null,redirect(dest)),/Untrusted/);
  }
  assert.equal(calls,4);
  await assert.rejects(download(uri,3,null,async()=>new Response('oversize')),/exceeds/);
  const bytes=await download(uri,10,null,async(url,options)=>{
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'manual');
    return url===uri?redirect('https://release-assets.githubusercontent.com/x')():new Response('ok');
  });
  assert.equal(bytes.toString(),'ok');
});
