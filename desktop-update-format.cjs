'use strict';
// The only remotely updateable content is the sandboxed game. The native
// launcher, preload, IPC handlers, update UI and trust key stay in app.asar.
const { createHash, verify } = require('node:crypto');
const { gunzipSync } = require('node:zlib');

const MAX_GAME = 24 * 1024 * 1024;
const MAX_MANIFEST = 4096;
const LAUNCHER = 1;
const feed = 'https://github.com/hihihi909/kotato/releases/';
const MANIFEST = 'Kotato-update.json';
const PAYLOAD = 'Kotato-game.gz';
const validAsset = name => typeof name === 'string' &&
  /^(?:[a-z0-9][a-z0-9-]{0,70}\.(?:html|css|js|webmanifest|jpg|png)|icons\/[a-z0-9-]+\.png|music\/[a-z0-9-]+\.mp3)$/.test(name) &&
  name!=='sw.js';
const hash = data => createHash('sha256').update(data).digest('hex');
function readManifest(bytes, key) {
  if (bytes.length > MAX_MANIFEST) throw Error('Oversized update manifest');
  const {payload,signature} = JSON.parse(bytes.toString('utf8'));
  if (typeof payload!=='string' || typeof signature!=='string' ||
      !verify(null,Buffer.from(payload),key,Buffer.from(signature,'base64'))) {
    throw Error('Invalid Kotato signature');
  }
  const data=JSON.parse(payload);
  if (data.channel!=='kotato-stable' || data.format!==1 ||
      !Number.isSafeInteger(data.version) || data.version<1 ||
      !Number.isSafeInteger(data.launcher) || data.launcher<1 ||
      !Number.isSafeInteger(data.size) || data.size<1 || data.size>MAX_GAME ||
      typeof data.sha256!=='string' || !/^[a-f0-9]{64}$/.test(data.sha256)) {
    throw Error('Invalid release metadata');
  }
  return data;
}
function unpack(manifest,bytes) {
  if (bytes.length!==manifest.size || hash(bytes)!==manifest.sha256) throw Error('Incomplete or altered game');
  const entries=JSON.parse(gunzipSync(bytes,{maxOutputLength:64*1024*1024}).toString('utf8'));
  if (!Array.isArray(entries) || entries.length>256) throw Error('Invalid game bundle');
  const assets=new Map();
  for (const [name,base64] of entries) {
    if (!validAsset(name) || assets.has(name) || typeof base64!=='string' || !base64) throw Error('Invalid asset');
    // No remote path ever reaches a filesystem call.
    assets.set(name,Buffer.from(base64,'base64'));
  }
  for (const name of ['index.html','game.js','style.css','rooms.js','accounts.js','install.js','check.html','check.js','quarry-floor.jpg','music/battle.mp3','music/boss.mp3']) {
    if (!assets.get(name)?.length) throw Error('Missing asset '+name);
  }
  for (const page of ['index.html','check.html']) {
    const html=assets.get(page).toString();
    for (const [,name] of html.matchAll(/(?:src|href)="(?:\.\/)?([a-z0-9-]+(?:\/[a-z0-9-]+)?\.[a-z0-9]+)(?:\?[^"]*)?"/g)) {
      if (!assets.has(name)) throw Error('Missing '+name);
    }
  }
  const html=assets.get('index.html').toString();
  if (!html.includes('src="game.js?v='+manifest.version+'"') ||
      !html.includes('src="install.js?v='+manifest.version+'"') ||
      !/^  const server = .+;$/m.test(assets.get('rooms.js').toString())) throw Error('Incompatible game shell');
  return assets;
}
module.exports={MAX_GAME,MAX_MANIFEST,LAUNCHER,MANIFEST,PAYLOAD,feed,validAsset,hash,readManifest,unpack};
