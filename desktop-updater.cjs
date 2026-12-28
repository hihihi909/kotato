'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {MAX_GAME,MAX_MANIFEST,LAUNCHER,MANIFEST,PAYLOAD,feed,readManifest,unpack}=require('./desktop-update-format.cjs');

// The renderer never supplies a URL or a filesystem path. Fetch public assets
// without cookies or authorization, with an absolute deadline across redirects.
async function download(url,limit,progress,request=fetch) {
  const signal=AbortSignal.timeout(progress?90000:15000);
  const cdn=new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com']);
  for(let i=0;i<5;i++){
    const target=new URL(url);
    if(target.protocol!=='https:' || target.port || target.username || target.password ||
       !(target.href.startsWith(feed) || cdn.has(target.hostname)))throw Error('Untrusted update URL');
    const response=await request(target.href,{credentials:'omit',redirect:'manual',signal,
      headers:{'User-Agent':'Kotato-Desktop-Updates','Cache-Control':'no-cache'}});
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get('location');
      await response.body?.cancel();
      if(!location)throw Error('Missing redirect');
      url=new URL(location,target).href;
      continue;
    }
    if(response.status!==200 || !response.body || Number(response.headers.get('content-length'))>limit){
      await response.body?.cancel();
      throw Error('Update unavailable');
    }
    const chunks=[];
    let total=0,last=-1;
    for await(const chunk of response.body){
      total+=chunk.length;
      if(total>limit)throw Error('Update exceeds size limit');
      chunks.push(chunk);
      const percent=Math.min(99,Math.floor(total*100/limit));
      if(progress && percent!==last){progress(percent);last=percent;}
    }
    return Buffer.concat(chunks,total);
  }
  throw Error('Too many redirects');
}

function createUpdater({directory,bundled,key,notify=()=>{},get=download}){
  // Keep the known-good copy while the next one boots. An interrupted trial
  // is never auto-applied again. None of these files are saved games.
  const file=name=>path.join(directory,name+'.kup');
  let current={version:bundled,assets:null},previous=null,waiting=0;
  let busy=null,disabled=false;
  let status={state:'idle',version:bundled,available:null};
  function announce(state,available=null,percent){
    status={state,version:current.version,available,percent};
    notify(status);
    return status;
  }
  function read(name){
    try{
      const source=file(name);
      if(fs.statSync(source).size>MAX_GAME+MAX_MANIFEST+4)return null;
      const data=fs.readFileSync(source);
      const length=data.readUInt32BE(0);
      if(length>MAX_MANIFEST)return null;
      const meta=readManifest(data.subarray(4,4+length),key);
      if(meta.launcher>LAUNCHER || meta.version<=bundled)return null;
      return {version:meta.version,assets:unpack(meta,data.subarray(4+length))};
    }catch{return null;}
  }
  function stage(manifest,bytes){
    const length=Buffer.alloc(4);
    length.writeUInt32BE(manifest.length);
    const temp=file('downloading');
    try{
      fs.rmSync(temp,{force:true});
      fs.writeFileSync(temp,Buffer.concat([length,manifest,bytes]),{flag:'wx',mode:0o600,flush:true});
      fs.renameSync(temp,file('staged'));
    }finally{try{fs.rmSync(temp,{force:true});}catch{}}
  }
  function begin(){
    if(previous)return false;
    const update=read('staged');
    if(!update || update.version<=current.version){
      if(waiting)announce('failed');
      waiting=0;
      return false;
    }
    try{fs.renameSync(file('staged'),file('trial'));}
    catch{waiting=0;announce('failed');return false;}
    previous=current;
    current=update;
    waiting=0;
    announce('idle');
    return true;
  }
  function boot(){
    try{
      fs.mkdirSync(directory,{recursive:true,mode:0o700});
      current=read('installed')||current;
      if(fs.existsSync(file('trial')))fs.renameSync(file('trial'),file('rejected'));
      if(!begin())announce('idle');
    }catch{
      disabled=true;
      announce('failed');
    }
  }
  function rollback(){
    if(!previous)return false;
    current=previous;
    previous=null;
    try{fs.renameSync(file('trial'),file('rejected'));}catch{disabled=true;}
    announce('failed');
    return true;
  }
  function confirm(){
    if(!previous)return true;
    try{fs.renameSync(file('trial'),file('installed'));}
    catch{rollback();return false;}
    previous=null;
    announce('current');
    return true;
  }
  async function refresh(){
    announce('checking');
    const manifest=await get(feed+'latest/download/'+MANIFEST,MAX_MANIFEST);
    const meta=readManifest(manifest,key);
    if(meta.version<current.version)throw Error('Outdated update feed');
    if(meta.version===current.version)return announce('current');
    if(meta.launcher>LAUNCHER)return announce('manual',meta.version);
    if((read('rejected')?.version||0)>=meta.version)throw Error('Waiting for a newer working version');
    announce('downloading',meta.version,0);
    const bytes=await get(feed+'download/v1.0.'+meta.version+'/'+PAYLOAD,meta.size,
      percent=>announce('downloading',meta.version,percent));
    unpack(meta,bytes);
    stage(manifest,bytes);
    waiting=meta.version;
    return announce('ready',waiting);
  }
  function check(){
    if(busy)return busy;
    if(disabled || waiting || previous)return Promise.resolve(status);
    busy=refresh().catch(()=>announce('failed')).finally(()=>{busy=null;});
    return busy;
  }
  return {
    boot,check,confirm,rollback,
    apply:()=>!!waiting && begin(),
    get trial(){return !!previous;},
    get status(){return status;},
    get assets(){return current.assets;}
  };
}
module.exports={createUpdater,download};
