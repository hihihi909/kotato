import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const root=dirname(fileURLToPath(import.meta.url));
const input=resolve(root,'../docs/play');
const local=f=>readFileSync(join(root,f),'utf8').replaceAll('\r','');
const game=f=>readFileSync(join(input,f),'utf8').replaceAll('\r','');
const data=(f,mime)=>'data:'+mime+';base64,'+readFileSync(join(input,f)).toString('base64');
const server='https://kotato-online.smilingether32.chatgpt.site/';
const floor=data('quarry-floor.jpg','image/jpeg');
const music={boss:data('music/boss.mp3','audio/mpeg'),battle:data('music/battle.mp3','audio/mpeg')};
let html=game('index.html');
const scripts=[],styles=[];
const replace=(s,match,output)=>{
  const replaced=s.replace(match,()=>output);
  if(s===replaced)throw Error('Web integration point changed: '+match);
  return replaced;
};

function adapt(name,source){
  let s=source;
  const swap=(match,output)=>s=replace(s,match,output);
  if(name==='install.js')return ''; // The App Store updates the signed bundle.
  if(name==='rooms.js')swap(/  const server = .+;/,"  const server = '"+server.slice(0,-1)+"';");
  if(name==='accounts.js'){
    swap('  async function signOut() {',local('Bridge/erase.js')+'\n  async function signOut() {');
    swap('authenticate, restore, queue, flush, signOut,','authenticate, restore, queue, flush, signOut, erase,');
  }
  if(name==='replay18.js'){
    swap('return {capture,finish,screen,mount,setting,toggle,personalBest,eraseBests};',`async function eraseClips(ids){
      await Promise.allSettled(ids.map(id=>pending.get(id)));
      // Apply the same expiry path as Movie rotation, including separately
      // keyed boss highlights, temporary clips and pre-v25 final waves.
      await associate([],null,ids);
    }
    return {capture,finish,screen,mount,setting,toggle,personalBest,eraseBests,eraseClips};`);
  }
  if(name==='online16.js'){
    // Use fixed character labels and friend-code aliases on Apple devices.
    swap(/  const clean=s=>[^\n]+/,"  const clean=()=>'';");
    swap(/  const readName=[\s\S]*?(?=  const guest=)/,"  const readName=()=>save.username||'';\n  const nameField=()=>'';\n");
  }
  if(name==='prefs16.js'){
    swap(/      <button data-pref="full"[^\n]+\n/,'');
    swap(/      <p>On iPhone,[^<]*<\/p>/,'');
  }
  if(name==='game.js'){
    swap('async function submitRecord(won){','async function submitRecord(won){\n  return; // Only explicitly entered competitions post scores in this app.');
    swap('${safe(r.label)}','Player ${i+1}');
    swap(/\$\{\/iPhone\|iPad\/\.test\(.+?Install on iPhone<\/button>`:""\}/,'');
    swap('<p>On iPhone, open this link in Safari and choose Share → Add to Home Screen.</p>','<p>Friends can open this link in their browser.</p>');
    swap('  if (navigator.share) {',"  if(kotatoNative.share(input.value))return;\n  if (navigator.share) {");
    swap('  if (navigator.share && (navigator.standalone',"  if(kotatoNative.share(input.value))return;\n  if (navigator.share && (navigator.standalone");
    // The app already has the entire image locally. Avoid painting the
    // 2400 × 1720 floor twice before the first interactive screen.
    swap("paintFloor();\nstone.addEventListener('load', paintFloor);",
      "stone.addEventListener('error', paintFloor);\nstone.addEventListener('load', paintFloor);");
    swap("stone.src = 'quarry-floor.jpg';",'stone.src = '+JSON.stringify(floor)+';');
    swap('soundtrack.src=`./music/${target}.mp3`','soundtrack.src=kotatoTracks[target]');
    swap('  globalThis.refreshUpdateNotice?.();','  kotatoNative.screen(mode);');
    swap('  mode = next;','  mode = next;\n  if(next==="won" || next==="lost")kotatoNative.pulse();');
    swap('  const { command, upgrade,','  if(kotatoNative.handle(control))return;\n  const { command, upgrade,');
  }
  return s;
}
html=html.replace(/<link rel="stylesheet" href="([a-z0-9.-]+\.css)\?v=\d+">/g,(_,file)=>{
  styles.push(game(file).replaceAll('url(quarry-floor.jpg)','url('+floor+')'));return '';
}).replace(/<script defer src="([a-z0-9.-]+\.js)\?v=\d+"><\/script>/g,(_,file)=>{
  if(file==='game.js')scripts.push('const kotatoTracks='+JSON.stringify(music)+';',local('Bridge/native.js'));
  const source=adapt(file,game(file));
  if(source)scripts.push(source);
  return '';
}).replace(/<link [^>]*>/g,'').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'');
if(!scripts.some(s=>s.includes('function freshRun('))||scripts.length<15||styles.length<8)throw Error('Incomplete game');
const hashes=scripts.map(s=>{
  new vm.Script(s);
  if(/<\/script/i.test(s))throw Error('Inline script termination');
  return "'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
});
const policy="default-src 'none'; script-src "+hashes.join(' ')+"; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src "+server+"; object-src 'none'; base-uri 'none'; form-action 'none'";
html=html.replace('<head>','<head>\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
  .replace('</head>',()=>'<style>'+styles.join('\n')+'\n'+local('Bridge/app.css')+'</style></head>')
  .replace('</body>',()=>scripts.map(s=>'<script>'+s+'</script>').join('\n')+'\n</body>');
const output=join(root,'Kotato/Game.html');
mkdirSync(dirname(output),{recursive:true});
if(!existsSync(output)||readFileSync(output,'utf8')!==html)writeFileSync(output,html);
console.log('Bundled',scripts.length,'scripts and',styles.length,'styles into',Buffer.byteLength(html),'bytes.');
