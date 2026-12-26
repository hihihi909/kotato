// Produce a self-contained Xcode project from tracked sources only.
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
if (!process.argv[2]) throw new Error('Specify a new output folder');
const dest = resolve(process.argv[2]);
execFileSync(process.execPath, ['ios/prepare.mjs'], {cwd:root, stdio:'inherit'});
mkdirSync(dest);
const tracked = execFileSync('git', ['ls-files','-z','--','ios/Kotato','ios/Kotato.xcodeproj','ios/KotatoUITests','ios/Store'],{cwd:root, encoding:'utf8'});
const files = tracked.split('\0').filter(Boolean);
if (!files.includes('ios/Kotato/Kotato.swift')) throw new Error('Missing iOS sources');
for (const name of [...files,'ios/Kotato/Game.html']) {
  if (!/\.(swift|pbxproj|xcscheme|png|json|plist|xcprivacy|md|html)$/.test(name)) throw new Error('Review new Xcode file '+name);
  const out=join(dest,name.slice(4));
  mkdirSync(dirname(out), {recursive:true});
  copyFileSync(join(root,name),out);
}
const project=join(dest,'Kotato.xcodeproj/project.pbxproj');
const text=readFileSync(project,'utf8').replaceAll('\r','')
  .replace(/\/\* Begin PBXShellScriptBuildPhase section \*\/[\s\S]*?\/\* End PBXShellScriptBuildPhase section \*\//,'')
  .replace(/^[ \t]*A18000000000000000000012 .*Bundle offline game.*$/m,'');
if (/ShellScriptBuildPhase|Bundle offline game|A18000000000000000000012/.test(text)||!text.includes('Game.html in Resources')) throw new Error('Check app build phases');
writeFileSync(project,text);
for (const file of ['Archive Kotato.command','START HERE.txt']) {
  writeFileSync(join(dest,file),readFileSync(join(root,'scripts/apple',file),'utf8').replaceAll('\r',''));
}
chmodSync(join(dest,'Archive Kotato.command'),0o755);
