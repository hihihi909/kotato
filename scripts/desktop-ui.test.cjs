'use strict';

// No real network, browser, clipboard or account. Run with node --test.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../desktop-ui.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function setup({bridge=true,empty=false}={}){
  const nodes=new Map(),calls=[];
  function node(id){
    const children=new Map();
    return {
      id,childElementCount:empty?0:1,hidden:false,dataset:{},classList:{toggle(){}},
      append(){},setAttribute(){},removeAttribute(name){delete this[name];},
      after(el){nodes.set(el.id,el);},
      addEventListener(name,fn){this[name]=()=>fn({stopPropagation(){}});},
      querySelector(key){
        if(!children.has(key))children.set(key,node(key));
        return children.get(key);
      }
    };
  }
  for(const id of ['offline-ready','game-update','update-now','update-later','panel','settings'])nodes.set(id,node(id));
  const get=k=>nodes.get(k);
  const document=Object.assign(node('document'),{
    getElementById:get,createElement:node,head:node('head'),querySelector:()=>get('settings')
  });
  const api={
    status:async()=>({state:'idle',version:22}),
    onChange(fn){this.notify=fn;},
    loaded(){calls.push('loaded');},
    async check(){calls.push('check');return {state:'current',version:22};},
    async apply(){calls.push('apply');},
    async downloads(){calls.push('downloads');}
  };
  const w={
    document,mode:'welcome',online:null,joining:'',unsavedGuest:null,
    kotatoAccount:{},kotatoUpdates:bridge?api:undefined,navigator:{onLine:true},
    addEventListener(name,listener){this['on'+name]=listener;},clearTimeout(){},setTimeout(fn){w.timer=fn;}
  };
  w.window=w;
  vm.runInNewContext(source,w);
  document.DOMContentLoaded?.();
  const show=mode=>{w.mode=mode;w.refreshUpdateNotice();};
  const push=(state,extra={})=>api.notify({state,version:22,available:23,...extra});
  return {get,w,calls,api,show,push};
}

test('offline startup confirms only an initialized game, even with missing bridge',()=>{
  for(const options of [{bridge:false},{empty:true},{}]){
    const {get,calls}=setup(options);
    assert.equal(get('offline-ready').textContent,'Offline ready');
    assert.deepEqual(calls,options.empty||options.bridge===false?[]:['loaded']);
  }
});

test('a ready update waits for Home and an explicit request, never interrupts a run, room or save',async()=>{
  const {get,w,calls,show,push}=setup();
  const notice=get('game-update'),now=get('update-now');
  push('ready');
  await tick(); // initial status response predates the ready event
  assert.equal(notice.hidden,false);
  for(const mode of ['play','pause','market','upgrade','lost','won','signin','signup','lobby','profile','guest-transfer']){
    show(mode);
    assert.equal(notice.hidden,true);
    now.click();
  }
  for(const blocked of [{online:{}},{joining:'room'},{unsavedGuest:{}},{kotatoAccount:{needsSync:true}},
    {kotatoAccount:{pendingCount:2}},{kotatoAccount:{status:'Saving…'}}]){
    Object.assign(w,blocked);show('title');
    assert.equal(notice.hidden,true);
    now.click();
    Object.assign(w,{online:null,joining:'',unsavedGuest:null,kotatoAccount:{}});
  }
  w.timer();
  assert.equal(notice.hidden,false);
  assert.deepEqual(calls,['loaded']);
  get('update-later').click();
  show('title');assert.equal(notice.hidden,true);
  push('ready',{available:24});
  assert.equal(notice.hidden,false);
  now.click();now.click();
  assert.deepEqual(calls,['loaded','apply']);
});

test('Settings shows progress and retry, offers manual downloads and respects pending saves',async()=>{
  const {get,w,api,calls,show,push}=setup();
  show('settings');
  const card=get('desktop-updates'),button=card.querySelector('button');
  const text=card.querySelector('small'),meter=card.querySelector('progress');
  assert.equal(button.textContent,'Check for updates');
  button.click();await tick();
  assert.match(text.textContent,/up to date/);
  api.check=async()=>{throw Error('network');};
  button.click();await tick();
  assert.equal(button.textContent,'Try again');
  w.navigator.onLine=false;show('settings');
  assert.match(text.textContent,/Offline/);
  w.navigator.onLine=true;
  push('downloading',{percent:65.4});
  assert.equal(meter.value,65);
  assert.equal(button.disabled,true);
  push('manual');button.click();await tick();
  assert.deepEqual(calls,['loaded','check','downloads']);
  w.kotatoAccount.needsSync=true;push('ready');
  assert.equal(meter.hidden,true);
  assert.equal(button.disabled,true);
  assert.equal(get('game-update').hidden,true);
  button.click();assert.equal(calls.includes('apply'),false);
  w.kotatoAccount.needsSync=false;w.timer();
  assert.equal(button.disabled,false);
  button.click();await tick();
  assert.equal(calls.at(-1),'apply');
});

test('reconnecting triggers a new background check during gameplay',async()=>{
  const {get,w,calls,show,push}=setup();
  show('play');push('failed');
  w.ononline();await tick();
  assert.deepEqual(calls,['loaded','check']);
  assert.equal(get('game-update').hidden,true);
});
