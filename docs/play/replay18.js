'use strict';

// Only the rendered battlefield is captured. No microphone, device screen,
// account data, network packets, music or video bytes go into a cloud save.
globalThis.kotatoReplay=(()=>{
  const pref='kotato-record-v18', MB=1024*1024;
  const pending=new Map(), volatile=new Map();
  let enabled=true, live=null, dismiss=null, generation=0;
  try{enabled=localStorage.getItem(pref)!=='off'}catch{}
  function toggle(){
    enabled=!enabled;
    try{localStorage.setItem(pref,enabled?'on':'off')}catch{}
    if(!enabled)discard();
  }
  const setting=()=>`<button data-pref="record" aria-pressed="${enabled}">Final-wave replays <b>${enabled?'On':'Off'}</b></button>
    <p>Watch your last wave in Movie. Silent clips use storage on this device. Turning recording off keeps existing clips.</p>`;

  // Keep clips out of the small profile and service worker cache. The randomly
  // assigned Movie ID survives sign-in, sync, offline registration and restores.
  async function transaction(mode,work){
    if(!globalThis.indexedDB)throw Error('Storage unavailable');
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('kotato-replays-v1',1);
      req.onupgradeneeded=()=>{
        req.result.createObjectStore('clips');
        req.result.createObjectStore('index');
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=req.onblocked=()=>reject(Error('Storage unavailable'));
    });
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(['clips','index'],mode);
        const result=work(tx.objectStore('clips'),tx.objectStore('index'));
        tx.oncomplete=()=>resolve(result?.result);
        tx.onabort=tx.onerror=()=>reject(Error('Could not store replay'));
      });
    }finally{db.close()}
  }
  async function store(id,clip,oldIds){
    try{
      await transaction('readwrite',(clips,index)=>{
        const meta={id,at:Date.now(),size:clip.data.size};
        // The index is tiny. Never read every video into memory to evict one.
        const list=index.getAll();
        list.onsuccess=()=>{
          const old=new Set(oldIds);
          let bytes=meta.size;
          for(const row of list.result.sort((a,b)=>b.at-a.at)){
            if(row.id===id)continue;
            if(old.has(row.id)||bytes+row.size>128*MB){
              clips.delete(row.id);index.delete(row.id);
            }else bytes+=row.size;
          }
        };
        clips.put(clip,id);index.put(meta,id);
      });
    }catch{
      volatile.set(id,{...clip,temporary:true});
      while(volatile.size>3)volatile.delete(volatile.keys().next().value);
    }
  }
  async function read(id){
    await pending.get(id);
    if(volatile.has(id))return volatile.get(id);
    try{return await transaction('readonly',clips=>clips.get(id))}catch{return null}
  }

  function release(s){
    for(const track of s.stream?.getTracks()??[])track.stop();
    s.stream=null;
  }
  function stop(s){
    try{if(s.recorder&&s.recorder.state!=='inactive')s.recorder.stop()}catch{}
    release(s);
  }
  function discard(){
    if(!live)return;
    live.cancelled=true;
    stop(live);
    live=null;
  }
  function recorder(s){
    if(!s.canvas.captureStream||!globalThis.MediaRecorder)return;
    try{
      const type=['video/webm;codecs=vp8','video/mp4','video/webm'].find(mime=>
        MediaRecorder.isTypeSupported(mime)&&document.createElement('video').canPlayType(mime));
      if(!type)return;
      s.stream=s.canvas.captureStream(s.rate);
      const r=new MediaRecorder(s.stream,{mimeType:type,videoBitsPerSecond:s.rate===24?1250000:700000});
      const chunks=[];
      s.done=new Promise(resolve=>{
        r.ondataavailable=e=>{
          if(s.cancelled||!e.data?.size)return;
          chunks.push(e.data);
          s.bytes+=e.data.size;
          if(s.bytes>24*MB&&r.state==='recording')r.stop();
        };
        r.onstop=()=>{
          release(s);
          if(s.cancelled||!chunks.length){resolve(null);return;}
          const data=new Blob(chunks,{type:r.mimeType||type});
          resolve({data,ms:s.ms});
        };
        r.onerror=()=>{release(s);resolve(null);};
      });
      r.start(1500);
      s.recorder=r;
    }catch{release(s)}
  }
  function begin(wave){
    const low=globalThis.kotatoPrefs?.low()===true;
    const canvas=document.createElement('canvas');
    const native=!!(canvas.captureStream&&globalThis.MediaRecorder);
    const ratio=Math.min(1,(native?(low?640:960):560)/Math.max(field.width,field.height));
    canvas.width=Math.max(2,Math.round(field.width*ratio/2)*2);
    canvas.height=Math.max(2,Math.round(field.height*ratio/2)*2);
    const s={wave,canvas,ctx:canvas.getContext('2d',{alpha:false}),rate:low?15:24,
      ms:0,last:null,stamp:null,bytes:0,frames:[],cancelled:false};
    recorder(s);
    if(!s.recorder)s.rate=low?6:10;
    return s;
  }

  // A timed sequence of JPEG frames is the fallback when the browser cannot
  // encode video. Only one encode runs at a time, including on older iPads.
  function snapshot(s){
    if(s.busy||!s.canvas.toBlob)return;
    s.busy=true;
    const at=s.ms;
    s.writing=new Promise(resolve=>{
      s.canvas.toBlob(blob=>{
        if(blob&&!s.cancelled){
          s.frames.push({at,blob});s.bytes+=blob.size;
          while(s.bytes>18*MB&&s.frames.length>1)s.bytes-=s.frames.shift().blob.size;
        }
        s.busy=false;resolve();
      },'image/jpeg',.67);
    });
  }
  function pause(){
    if(!live)return;
    live.last=null;
    try{if(live.recorder?.state==='recording')live.recorder.pause()}catch{}
  }
  function capture(now){
    if(!enabled||isPractice()||!field.width||!field.height)return;
    if(document.hidden||online?.waiting||online?.failures){pause();return;}
    try{
      if(live?.wave!==run.wave){discard();live=begin(run.wave);}
      const s=live;
      if(s.recorder?.state==='inactive')return;
      if(s.recorder?.state==='paused')s.recorder.resume();
      if(s.last!==null)s.ms+=Math.max(0,now-s.last);
      s.last=now;
      if(s.stamp!==null&&s.ms-s.stamp<1000/s.rate-2)return;
      s.stamp=s.ms;
      const {width:w,height:h}=s.canvas;
      const scale=Math.min(w/field.width,h/field.height);
      const x=field.width*scale,y=field.height*scale;
      s.ctx.fillStyle='#10120f';s.ctx.fillRect(0,0,w,h);
      s.ctx.drawImage(field,(w-x)/2,(h-y)/2,x,y);
      if(!s.recorder)snapshot(s);
    }catch{discard()}
  }
  async function encode(s){
    if(s.recorder){
      stop(s);
      let timer;
      try{return await Promise.race([s.done,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),5500)})]);}
      finally{clearTimeout(timer)}
    }
    await s.writing;
    if(!s.frames.length)return null;
    const frames=[],start=s.frames[0].at;
    let offset=0;
    for(const {at,blob} of s.frames){
      frames.push([at-start,offset,offset+blob.size]);offset+=blob.size;
    }
    return {data:new Blob(s.frames.map(frame=>frame.blob),{type:'image/jpeg'}),frames,ms:s.ms-start};
  }
  function finish(movie,oldIds=[]){
    if(!live||movie.wave!==live.wave+1){discard();return;}
    const s=live;
    live=null;
    const id=movie.id;
    pending.set(id,encode(s).then(clip=>clip?.data?.size?store(id,clip,oldIds):null)
      .catch(()=>{}).finally(()=>pending.delete(id)));
  }

  // Replay has its own clock and media. No simulation or save is restored.
  const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
  function close(){
    generation++;
    dismiss?.();dismiss=null;
  }
  function screen(next){
    if(next!=='movie')close();
    if(next==='play')return;
    if(['market','pause','upgrade'].includes(next))pause();
    else discard();
  }
  function player(box,clip){
    const strip=!!clip.frames, duration=Math.max(100,clip.ms);
    box.innerHTML=`<div class="clip-stage">${strip?'<img alt="Final wave replay">':'<video muted playsinline preload="metadata" aria-label="Final wave replay"></video>'}</div>
      <div class="clip-controls"><button class="primary" data-play>Pause</button><output>0:00</output>
        <input type="range" min="0" max="${Math.ceil(duration)}" value="0" step="50" aria-label="Replay position">
        <button data-rate aria-label="Playback speed">1×</button><button data-hide>Close</button></div>
      <small role="status">${clip.temporary?'Temporary clip · Device storage unavailable':'Final wave · Saved on this device'}</small>`;
    const media=box.querySelector(strip?'img':'video'),button=box.querySelector('[data-play]');
    const rate=box.querySelector('[data-rate]'),seek=box.querySelector('input'),clock=box.querySelector('output');
    const status=box.querySelector('[role="status"]');
    let speed=1,pos=0,last=0,playing=false,frame=-1,raf,url,closed=false;
    function releaseUrl(){if(url)URL.revokeObjectURL(url);url=null;}
    function paint(){
      clock.textContent=time(pos)+' / '+time(duration);
      seek.value=String(Math.floor(pos));
      if(!strip)return;
      const frames=clip.frames;
      let i=Math.max(0,frame);
      while(i&&frames[i][0]>pos)i--;
      while(i<frames.length-1&&frames[i+1][0]<=pos)i++;
      if(frame===i)return;
      frame=i;
      const [,a,b]=frames[i];releaseUrl();
      url=URL.createObjectURL(clip.data.slice(a,b,'image/jpeg'));
      media.src=url;
    }
    function pausePlayback(done=false){
      playing=false;cancelAnimationFrame(raf);
      if(!strip)media.pause();
      if(done)pos=duration;
      button.textContent=done?'Replay':'Play';
      paint();
    }
    function step(now){
      if(!playing||closed)return;
      if(strip)pos+=(now-last)*speed;
      else pos=Math.min(duration,media.currentTime*1000);
      last=now;
      if(strip&&pos>=duration)return pausePlayback(true);
      paint();raf=requestAnimationFrame(step);
    }
    function start(){
      if(closed)return;
      if(pos>=duration-1){
        pos=0;if(!strip)media.currentTime=0;
      }
      playing=true;last=performance.now();button.textContent='Pause';
      if(!strip){
        media.playbackRate=speed;
        media.play().catch(()=>{if(!closed&&playing&&media.paused)pausePlayback()});
      }
      paint();raf=requestAnimationFrame(step);
    }
    dismiss=()=>{
      closed=true;playing=false;cancelAnimationFrame(raf);
      if(!strip){media.onended=media.onerror=null;media.pause();}
      media.removeAttribute('src');releaseUrl();
    };
    if(!strip){
      media.muted=true;media.playsInline=true;
      media.onended=()=>pausePlayback(true);
      media.onerror=()=>{pausePlayback();status.textContent='This browser cannot play the saved recording.'};
      url=URL.createObjectURL(clip.data);media.src=url;
    }
    button.onclick=()=>playing?pausePlayback():start();
    rate.onclick=()=>{
      speed=speed===1?.5:speed===.5?2:1;
      rate.textContent=speed+'×';if(!strip)media.playbackRate=speed;
    };
    seek.oninput=()=>{
      pos=Number(seek.value);last=performance.now();
      if(!strip&&media.readyState)media.currentTime=pos/1000;
      if(!playing)button.textContent='Play';
      paint();
    };
    box.querySelector('[data-hide]').onclick=()=>{close();offer(box,clip)};
    start();
  }
  function offer(box,clip){
    box.innerHTML=`<div class="clip-banner"><div><small>Final wave · ${time(clip.ms)}</small>
      <b>${clip.temporary?'Saved for this visit':'On this device'}</b></div><button class="primary" data-watch>Watch replay</button></div>`;
    box.querySelector('[data-watch]').onclick=()=>player(box,clip);
  }
  async function mount(movie){
    close();
    const n=generation,box=panel.querySelector?.('.movie-clip');
    if(!box?.querySelector)return;
    box.textContent=pending.has(movie.id)?'Finishing replay…':'Checking for a replay…';
    const clip=await read(movie.id);
    if(n!==generation||mode!=='movie')return;
    if(clip)offer(box,clip);
    else box.textContent='No clip on this device. Replays stay in the app or browser where you played.';
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  return {capture,finish,screen,mount,setting,toggle};
})();
