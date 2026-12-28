'use strict';
// Exercise the signed release with a simulated older launcher. Only used in
// the isolated self-test, with the same pinned key as a normal update.
const {createUpdater}=require('../desktop-updater.cjs');
const {MANIFEST,PAYLOAD,feed}=require('../desktop-update-format.cjs');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
async function stagedLaunch(bundled,key){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'kotato-signed-check-'));
  try {
    const get=async url=>{
      const name=url===feed+'latest/download/'+MANIFEST?MANIFEST:PAYLOAD;
      return fs.readFileSync(path.join('signed-update',name));
    };
    const opts={directory,key,get,bundled:bundled-1};
    const old=createUpdater(opts);
    old.boot();
    assert.equal((await old.check()).state,'ready');
    assert.equal(old.status.version,bundled-1);
    const next=createUpdater({...opts,get:async()=>{throw Error('offline');}});
    next.boot();
    assert.equal(next.status.version,bundled);
    assert.ok(next.trial);
    assert.ok(next.assets.has('game.js'));
    assert.ok(next.confirm());
    console.log('Verified signed offline update to v'+bundled);
    return next;
  } finally {
    fs.rmSync(directory,{recursive:true,force:true});
  }
}
module.exports=stagedLaunch;
if (require.main===module) {
  stagedLaunch(Number(require('../package.json').version.split('.')[2]),fs.readFileSync('desktop-update.pub'))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
