'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { sign, createPrivateKey } = require('node:crypto');
const {validAsset,hash,MANIFEST,PAYLOAD,LAUNCHER,readManifest,unpack} = require('../desktop-update-format.cjs');

function build(root,version,key,launcher=LAUNCHER) {
  const entries=[];
  for(const directory of ['', 'icons', 'music']) {
    for (const name of fs.readdirSync(path.join(root,directory)).sort()) {
      const rel=directory?directory+'/'+name:name;
      if (!validAsset(rel)) continue;
      const full=path.join(root,rel);
      if (!fs.lstatSync(full).isFile()) throw Error('Not an asset: '+rel);
      entries.push([rel,fs.readFileSync(full).toString('base64')]);
    }
  }
  const bytes=gzipSync(JSON.stringify(entries),{level:9});
  const payload=JSON.stringify({channel:'kotato-stable',format:1,version,launcher,size:bytes.length,sha256:hash(bytes)});
  const signature=sign(null,Buffer.from(payload),key).toString('base64');
  return {manifest:Buffer.from(JSON.stringify({payload,signature})),bytes};
}
module.exports=build;
if (require.main===module) {
  const tag=process.argv[2],dest=process.argv[3];
  const release=require('../package.json').version;
  if (tag!=='v'+release || !/^1\.0\.\d+$/.test(release) || !dest) throw Error('Invalid stable release');
  const version=Number(release.split('.')[2]);
  const secret=process.env.KOTATO_UPDATE_KEY;
  if (!secret) throw Error('Missing Kotato release signing key');
  const key=createPrivateKey({key:Buffer.from(secret,'base64'),format:'der',type:'pkcs8'});
  const {manifest,bytes}=build(path.join(__dirname,'../docs/play'),version,key);
  const publicKey=fs.readFileSync(path.join(__dirname,'../desktop-update.pub'));
  const metadata=readManifest(manifest,publicKey);
  const assets=unpack(metadata,bytes);
  fs.mkdirSync(dest,{recursive:true});
  fs.writeFileSync(path.join(dest,MANIFEST),manifest);
  fs.writeFileSync(path.join(dest,PAYLOAD),bytes);
  console.log('Signed and verified Kotato v'+version,assets.size,'game assets,',bytes.length,'compressed bytes.');
}
