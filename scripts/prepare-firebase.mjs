// Prepare a clean Firebase Hosting release. Never copy user data, credentials,
// .git, deployment logs or backend code into the public site.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const docs = fileURLToPath(new URL('../docs/',import.meta.url));
if (!process.argv[2]) throw Error('Specify an empty output directory');
const dest = resolve(process.argv[2]), publicDir = join(dest, 'public');
if (existsSync(dest) && readdirSync(dest).length) throw Error('Choose an empty output directory');
const get = file => readFileSync(join(docs,file),'utf8');
const files = new Map();
const add = (to, data) => {
  if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)?\.(?:png|jpg|mp3|mp4|webmanifest|html|css|js)$/.test(to))
    throw Error('Invalid public asset '+to);
  files.set(to,data);
};

// Derive the game files from the release's offline inventory.
const sw = get('play/sw.js');
const base = 'https://demo-kotato.web.app/';
const pref = sw.slice(0,sw.indexOf('async function cacheCore'));
const inventory = vm.runInNewContext(pref+'\n;[...core,...music]', {URL,self:{location:{href:base+'sw.js'}}});
for (const url of inventory) {
  const item = new URL(url);
  assert.equal(item.origin,base.slice(0,-1));
  const name = item.pathname.slice(1)||'index.html';
  add(name,readFileSync(join(docs,'play',name)));
}
add('sw.js',sw);
for(const file of ['index.html','portal.css','portal.js'])add('google/'+file,
  readFileSync(new URL('./firebase-google/'+file,import.meta.url)));

// Always share the Firebase origin the player opened. The existing D1 worker
// remains authoritative for rooms and accounts on the allowed production hosts.
const roomSource = get('play/rooms.js');
const rooms = roomSource.replace(/^  const shareURL = .*;$/m,"  const shareURL = location.origin + '/';");
assert.ok(rooms.includes("const shareURL = location.origin + '/'"));
assert.ok(rooms.includes("https://kotato-online.smilingether32.chatgpt.site"));
add('rooms.js',rooms);
add('check.html',get('play/check.html').replaceAll('https://hihihi909.github.io/kotato/support/','./support/'));
for(const dir of ['support','privacy']) {
  const name=dir+'/index.html';
  let page=get(name).replaceAll('../play/','../');
  if(dir==='privacy') {
    page=page.replace('GitHub Pages hosts the website, support and privacy pages.',
      'Google Firebase Hosting serves this copy of the game and its support and privacy pages. The original site is available through GitHub Pages. See the <a href="https://policies.google.com/privacy">Google privacy policy</a>.');
    assert.ok(page.includes('Firebase Hosting'));
  }
  add(name,page);
}
const downloads=get('index.html').replaceAll('./play/','../')
  .replaceAll('./support/','../support/').replaceAll('./privacy/','../privacy/')
  .replaceAll('./graphics/','../graphics/');
add('download/index.html',downloads);
for(const [,name] of downloads.matchAll(/\.\.\/(graphics\/[\w-]+\.(?:mp4|jpg|png))/g)) {
  add(name,readFileSync(join(docs,name)));
}
for (const [name,content] of files) {
  if (!name.endsWith('.html')) continue;
  for (const match of content.toString().matchAll(/(?:src=|href=|poster=|url\()["']([^"']+)["']/g)){
    const url = new URL(match[1], new URL(name,base));
    if (url.origin !== new URL(base).origin) continue;
    const target = url.pathname.slice(1)+(url.pathname.endsWith('/')?'index.html':'');
    assert.ok(files.has(target),name+' references missing '+target);
  }
}
for(const hostname of ['demo-kotato.web.app','demo-kotato.firebaseapp.com']){
  const origin='https://'+hostname;
  const api=vm.runInNewContext(rooms+'\n;quarryRooms',{URL,location:{origin}});
  assert.equal(api.server,'https://kotato-online.smilingether32.chatgpt.site');
  const invite = api.invite('123456abcdef');
  assert.equal(invite,origin+'/?room=123456abcdef');
  assert.equal(api.codeFrom(invite),'123456abcdef');
}
for (const [file,data] of files) {
  mkdirSync(join(publicDir,dirname(file)),{recursive:true});
  writeFileSync(join(publicDir,file),data);
}
const hosting = {
  public:'public',ignore:['firebase.json','**/.*','**/node_modules/**'],
  headers:[
    {source:'**',headers:[
      {key:'Cache-Control',value:'no-cache'},
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Content-Type-Options',value:'nosniff'}
    ]},
    {source:'/google/**',headers:[{key:'X-Frame-Options',value:'DENY'},{key:'Content-Security-Policy',value:"frame-ancestors 'none'; base-uri 'none'; object-src 'none'; script-src 'self' https://www.gstatic.com https://apis.google.com https://accounts.google.com"}]},
    {source:'/manifest.webmanifest',headers:[{key:'Content-Type',value:'application/manifest+json'}]}
  ]
};
writeFileSync(join(dest,'firebase.json'),JSON.stringify({hosting},null,2)+'\n');
console.log('Verified',files.size,'public files, all local links, room invitations and API routing on both Firebase domains.');
