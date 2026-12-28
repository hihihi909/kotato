'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const asar=require('@electron/asar');

const all=fs.readdirSync('release',{recursive:true}).map(String);
const files=all.filter(p=>path.basename(p)==='app.asar');
assert.equal(files.length,1,'Expected one packaged application');
const archive=path.join('release',files[0]);
const sources=require('../package.json').build.files.filter(f=>!f.startsWith('!')&&!f.includes('*'));
for (const file of fs.readdirSync('docs/play',{recursive:true}).map(String)) {
  const src=path.join('docs','play',file);
  if (file!=='sw.js' && fs.statSync(src).isFile()) sources.push(src);
}
for (const name of sources) {
  assert.ok(asar.extractFile(archive,name).equals(fs.readFileSync(name)), 'Missing or stale '+name);
}
assert.equal(JSON.parse(asar.extractFile(archive,'package.json').toString()).version,require('../package.json').version);
console.log('Verified',sources.length,'Kotato files from',archive);
