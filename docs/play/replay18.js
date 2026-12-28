'use strict';

// Only the rendered battlefield is captured. No microphone, device screen,
// account data, network packets, music or video bytes go into a cloud save.
globalThis.kotatoReplay=(()=>{
  const pref='kotato-record-v18', MB=1024*1024;
  const pending=new Map(), volatile=new Map(), staged=[];
  let enabled=true, live=null, dismiss=null, generation=0;
  try{enabled=localStorage.getItem(pref)!=='off'}catch{}
  function toggle(){
    enabled=!enabled;
    try{localStorage.setItem(pref,enabled?'on':'off')}catch{}
    if(!enabled)abandon();
  }
  const setting=()=>`<button data-pref="record" aria-pressed="${enabled}">Boss & final-wave replays <b>${enabled?'On':'Off'}</b></button>
    <p>Movie keeps the last wave and up to four boss fights per finished run. Silent clips share 128 MB on this device. Turning recording off keeps saved clips.</p>`;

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
  async function store(id,clip,movie){
    try{
      await transaction('readwrite',(clips,index)=>{
        const meta={id,movie,at:Date.now(),size:clip.data.size,boss:clip.boss};
        // The index is tiny. Never read every video into memory to evict one.
        const list=index.getAll();
        list.onsuccess=()=>{
          let bytes=meta.size;
          for(const row of list.result.sort((a,b)=>b.at-a.at)){
            if(row.id===id)continue;
            // Orphaned, unlinked footage can survive an interrupted run.
            // A pre-v25 final wave has no movie field, distinct from null.
            if((row.movie===null&&meta.at-row.at>86400000)||bytes+row.size>128*MB){
              clips.delete(row.id);index.delete(row.id);
            }else bytes+=row.size;
          }
        };
        clips.put(clip,id);index.put(meta,id);
      });
    }catch{
      volatile.set(id,{...clip,movie,temporary:true});
      while(volatile.size>3)volatile.delete(volatile.keys().next().value);
    }
  }
  async function read(id){
    await pending.get(id);
    if(volatile.has(id))return volatile.get(id);
    try{return await transaction('readonly',clips=>clips.get(id))}catch{return null}
  }

  // A boss wave is encoded once, as soon as the next wave starts. Its
  // private storage key is associated with the Movie only when a run ends.
  // Reassigning the tiny index entries avoids copying any video bytes.
  async function associate(keys,movie,expired=[]){
    if(!keys.length&&!expired.length)return;
    const drop=row=>expired.includes(row.movie??row.id)||(!movie&&keys.includes(row.id));
    for(const [id,row] of volatile){
      if(drop({id,movie:row.movie}))volatile.delete(id);
      else if(keys.includes(id))row.movie=movie;
    }
    try{
      await transaction('readwrite',(clips,index)=>{
        const entries=index.getAll();
        entries.onsuccess=()=>{
          for(const row of entries.result){
            if(drop(row)){clips.delete(row.id);index.delete(row.id);}
            else if(keys.includes(row.id))index.put({...row,movie},row.id);
          }
        };
      });
    }catch{ /* The device may only have temporary storage. */ }
  }
  async function chapters(){
    let rows=[];
    try{rows=await transaction('readonly',(_,index)=>index.getAll?.())??[];}catch{}
    for(const [id,clip] of volatile)rows.push({id,movie:clip.movie,boss:clip.boss,temporary:true});
    return rows.filter(row=>row.movie&&row.boss).sort((a,b)=>a.boss.wave-b.boss.wave);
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
  function forget(entries){
    if(entries.length)void Promise.all(entries.map(e=>e.done)).then(()=>associate(entries.map(e=>e.id),null));
  }
  function abandon(){
    discard();
    forget(staged.splice(0));
  }
  function recorder(s){
    if(!s.canvas.captureStream||!globalThis.MediaRecorder)return;
    try{
      const type=['video/webm;codecs=vp8','video/mp4','video/webm'].find(mime=>
        MediaRecorder.isTypeSupported(mime)&&document.createElement('video').canPlayType(mime));
      if(!type)return;
      // capture() already limits painting to the target rate. A second,
      // independent sampling clock can skip draws in the frame index.
      s.stream=s.canvas.captureStream();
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
          resolve({data,ms:s.ms,times:s.frames});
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
  // Use the actual enemies in each rendered frame, including host snapshots
  // on a guest device. A scheduled spawn or a warning isn't a boss fight.
  function markBoss(s){
    if(!Number.isSafeInteger(s.wave)||s.wave<0)return;
    for(const enemy of run.enemies){
      if(!enemy.boss||!(enemy.hp>0))continue;
      const type=bossTypes[enemy.bossIndex]??enemy.type;
      if(!bossTypes.includes(type))continue;
      const b=s.boss??={wave:s.wave+1,start:s.ms,types:[]};
      if(!b.types.includes(type))b.types.push(type);
      b.end=s.ms;
      if(enemy.phaseTwo)b.phase??=s.ms;
    }
  }
  function interval(s,clip){
    const b=s.boss;
    if(!b)return;
    // The JPEG fallback can shed its oldest frames to stay within budget.
    // Align both endpoints with retained frames and keep a brief lead-in.
    const frames=clip.times??clip.frames.map(row=>row[0]);
    const shift=clip.frames?s.frames[0].at:0;
    if(!frames.length||b.end<shift||b.start>shift+clip.ms)return;
    const start=frames.findIndex(at=>at>=b.start-shift-1200);
    let end=frames.length-1;
    while(end>=0&&frames[end]>b.end-shift+900)end--;
    if(start<0||end<start)return;
    const from=frames[start],to=frames[end],phase=b.phase-shift;
    return {wave:b.wave,types:b.types,start,end,from,to,
      phase:phase>from&&phase<to?phase-from:null};
  }
  function saveClip(s,id,movie){
    return encode(s).then(clip=>{
      if(!clip?.data?.size)return;
      clip.boss=interval(s,clip);
      if(movie||clip.boss)return store(id,clip,movie);
    }).catch(()=>{});
  }
  function advanceWave(wave){
    if(!live)return;
    if(!live.boss||wave<=live.wave){discard();return;}
    const id=kotatoAccount.uuid();
    staged.push({id,done:saveClip(live,id,null)});
    live=null;
    if(staged.length>4)forget(staged.splice(0,staged.length-4));
  }
  function capture(now){
    if(!enabled||isPractice()||!field.width||!field.height)return;
    if(document.hidden||online?.waiting||online?.failures){pause();return;}
    try{
      if(live?.wave!==run.wave){advanceWave(run.wave);live=begin(run.wave);}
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
      // Keep the capture timeline with the local recording. A busy battlefield
      // can skip draws, and battery saver uses a different recording rate.
      if(s.recorder||!s.busy)markBoss(s);
      if(s.recorder)s.frames.push(s.ms);
      else snapshot(s);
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
    if(live&&movie.wave!==live.wave+1)advanceWave(movie.wave-1);
    const s=live,id=movie.id;
    live=null;
    if(s?.boss&&staged.length===4)forget(staged.splice(0,1));
    const saved=staged.splice(0);
    const final=s?saveClip(s,id,id):null;
    pending.set(id,Promise.all([final,...saved.map(e=>e.done)])
      .then(()=>associate(saved.map(e=>e.id),id,oldIds)).catch(()=>{}).finally(()=>pending.delete(id)));
  }

  // Replay has its own clock and media. No simulation or save is restored.
  const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
  const preciseTime=ms=>time(ms)+'.'+String(Math.floor(ms/10)%100).padStart(2,'0');
  function close(){
    generation++;
    dismiss?.();dismiss=null;
  }
  function screen(next){
    if(next!=='movie')close();
    if(next==='play')return;
    if(['market','pause','upgrade'].includes(next))pause();
    else abandon();
  }
  const bossName=b=>b.types.map(type=>waveIntroductions.find(e=>e.type===type)?.name??'Boss').join(' + ');
  function player(box,clip,boss,back){
    const strip=!!clip.frames, offset=boss?.from??0, first=boss?.start??0;
    const duration=Math.max(100,boss?boss.to-offset:clip.ms);
    const recorded=strip?clip.frames.map(f=>f[0]):clip.times;
    const times=boss?recorded.slice(first,boss.end+1).map(ms=>ms-offset):recorded;
    // Older native clips have no capture timeline. Use the original target
    // rate and label the estimates rather than inventing exact frame numbers.
    const count=times?.length||Math.ceil(duration*24/1000);
    const at=i=>times?.[i]??i*1000/24;
    const stepIcon='<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M4 4v16l12-8zM17 4h3v16h-3z"/></svg>';
    const title=boss?`${bossName(boss)} · Wave ${boss.wave}`:'Final wave';
    box.innerHTML=`${boss?`<div class="boss-clip-head"><b>${title}</b>
      ${boss.phase!==null?`<button data-phase>Jump to phase 2</button>`:''}</div>`:''}
      <div class="clip-stage">${strip?`<img alt="${title} replay">`:`<video muted playsinline preload="metadata" aria-label="${title} replay"></video>`}</div>
      <div class="clip-controls" role="group" aria-label="Replay controls">
        <div class="clip-timeline">
          <output aria-live="off">0:00.00</output>
          <input type="range" min="0" max="${Math.ceil(duration)}" value="0" step="1" aria-label="Replay position">
          <span data-frame></span>
        </div>
        <div class="clip-transport">
          <button data-prev aria-label="Previous frame" aria-keyshortcuts="ArrowLeft" title="Previous frame (←)">${stepIcon}</button>
          <button class="primary" data-play>Pause</button>
          <button data-next aria-label="Next frame" aria-keyshortcuts="ArrowRight" title="Next frame (→)">${stepIcon}</button>
          <button data-rate title="Playback speed" aria-label="Playback speed, 1×">1×</button>
          <button data-hide aria-label="Close replay" title="Close replay"><span>Close</span><svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16"><path d="M3 3l14 14M3 17L17 3" stroke="currentColor" stroke-width="3"/></svg></button>
        </div>
      </div>
      <small role="status">${clip.temporary?'Temporary clip · Device storage unavailable':(boss?'Boss fight':'Final wave')+' · Saved on this device'}</small>`;
    const media=box.querySelector(strip?'img':'video'),button=box.querySelector('[data-play]');
    const rate=box.querySelector('[data-rate]'),seek=box.querySelector('input'),clock=box.querySelector('output');
    const prev=box.querySelector('[data-prev]'),next=box.querySelector('[data-next]'),counter=box.querySelector('[data-frame]');
    const status=box.querySelector('[role="status"]');
    let speed=1,pos=0,last=0,playing=false,frame=-1,raf,url,closed=false;
    function releaseUrl(){if(url)URL.revokeObjectURL(url);url=null;}
    function paint(){
      clock.textContent=preciseTime(pos)+' / '+preciseTime(duration);
      seek.value=String(Math.round(pos));
      let i=Math.max(0,frame);
      while(i&&at(i)>pos)i--;
      while(i<count-1&&at(i+1)<=pos)i++;
      if(frame===i)return;
      frame=i;
      counter.textContent=(times?'Frame ':'Frame ≈ ')+(i+1)+' / '+count;
      seek.setAttribute?.('aria-valuetext',counter.textContent);
      prev.disabled=i===0;next.disabled=i===count-1;
      if(!strip)return;
      const [,a,b]=clip.frames[first+i];releaseUrl();
      url=URL.createObjectURL(clip.data.slice(a,b,'image/jpeg'));
      media.src=url;
    }
    function jump(ms){
      pos=Math.max(0,Math.min(duration,ms));last=performance.now();
      if(!strip){
        const target=(offset+pos)/1000;
        if(media.readyState){media.onloadedmetadata=null;media.currentTime=target;}
        else media.onloadedmetadata=()=>{media.onloadedmetadata=null;media.currentTime=target;};
      }
      if(!playing)button.textContent=pos>=duration?'Replay':'Play';
      paint();
    }
    function advance(direction){
      const index=frame+direction;
      if(closed||index<0||index>=count)return;
      pausePlayback();
      jump(at(index));
      // A disabled button loses focus at either end. Keep arrow keys active.
      if((index===0||index===count-1)&&!box.contains?.(document.activeElement))button.focus?.({preventScroll:true});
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
      else pos=Math.max(0,media.currentTime*1000-offset);
      last=now;
      if((strip||boss)&&pos>=duration)return pausePlayback(true);
      paint();raf=requestAnimationFrame(step);
    }
    function start(){
      if(closed)return;
      if(pos>=duration-1)jump(0);
      playing=true;last=performance.now();button.textContent='Pause';
      if(!strip){
        media.playbackRate=speed;
        media.play().catch(()=>{if(!closed&&playing&&media.paused)pausePlayback()});
      }
      paint();raf=requestAnimationFrame(step);
    }
    dismiss=()=>{
      closed=true;playing=false;cancelAnimationFrame(raf);
      box.onkeydown=null;
      if(!strip){media.onended=media.onerror=media.onloadedmetadata=null;media.pause();}
      media.removeAttribute('src');releaseUrl();
    };
    if(!strip){
      media.muted=true;media.playsInline=true;
      media.onended=()=>pausePlayback(true);
      media.onerror=()=>{pausePlayback();status.textContent='This browser cannot play the saved recording.'};
      url=URL.createObjectURL(clip.data);media.src=url;
    }
    button.onclick=()=>playing?pausePlayback():start();
    prev.onclick=()=>advance(-1);
    next.onclick=()=>advance(1);
    box.onkeydown=event=>{
      if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
      event.preventDefault();advance(event.key==='ArrowLeft'?-1:1);
    };
    rate.onclick=()=>{
      speed=speed===1?.5:speed===.5?2:1;
      rate.textContent=speed+'×';rate.setAttribute?.('aria-label','Playback speed, '+rate.textContent);
      if(!strip)media.playbackRate=speed;
    };
    seek.oninput=()=>jump(Number(seek.value));
    if(boss?.phase!=null)box.querySelector('[data-phase]').onclick=()=>jump(boss.phase);
    box.querySelector('[data-hide]').onclick=()=>{close();back()};
    button.focus?.({preventScroll:true});
    if(offset)jump(0);
    start();
  }
  function offer(box,clip,chapters){
    const glyph='<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M2 5 11 9 16 3 21 9 30 5 26 20 21 27H11L6 20Z" fill="#251d1a" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path fill="currentColor" d="m9 13 6 3-1 3-4-1zm14 0-6 3 1 3 4-1zM13 22h6v3h-6z"/></svg>';
    const rows=chapters.map(({boss:b},i)=>`<button data-boss-clip="${i}" aria-label="Play ${bossName(b)} on wave ${b.wave}">
      ${glyph}<span><strong>${bossName(b)}</strong><small>Wave ${b.wave} · ${time(Math.max(1000,b.to-b.from))}${b.phase!==null?' · 2 phases':''}</small></span>
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5 2v16l13-8z"/></svg></button>`).join('');
    box.innerHTML=(clip?`<div class="clip-banner"><div><small>Final wave · ${time(clip.ms)}</small>
      <b>${clip.temporary?'Saved for this visit':'On this device'}</b></div><button class="primary" data-watch>Watch replay</button></div>`:'')+
      (rows?`<div class="boss-clips"><h4>Boss battles</h4>${rows}</div>`:'');
    const back=()=>offer(box,clip,chapters);
    if(clip)box.querySelector('[data-watch]').onclick=()=>{close();player(box,clip,null,back)};
    chapters.forEach((row,i)=>{
      const control=box.querySelector(`[data-boss-clip="${i}"]`);
      control.onclick=async()=>{
        close();
        const n=generation;
        const data=await read(row.id);
        if(n!==generation||mode!=='movie')return;
        if(!data?.boss){control.disabled=true;control.textContent='Clip no longer on this device';return;}
        player(box,data,data.boss,back);
        box.scrollIntoView?.({block:'nearest'});
      };
    });
  }
  async function mount(movie){
    close();
    const n=generation,box=panel.querySelector?.('.movie-clip');
    if(!box?.querySelector)return;
    box.textContent=pending.has(movie.id)?'Finishing replay…':'Checking for a replay…';
    await pending.get(movie.id);
    const [clip,all]=await Promise.all([read(movie.id),chapters()]);
    if(n!==generation||mode!=='movie')return;
    const battles=all.filter(row=>row.movie===movie.id);
    for(const button of panel.querySelectorAll?.('[data-reel]')??[]){
      const id=save.movies?.[Number(button.dataset.reel)]?.id;
      const n=all.filter(row=>row.movie===id).length;
      if(!n||button.querySelector('.boss-clip-count'))continue;
      const badge=document.createElement('span');
      badge.className='boss-clip-count';
      badge.textContent=n+(n===1?' boss fight':' boss fights');
      button.append(badge);
    }
    if(clip||battles.length)offer(box,clip,battles);
    else box.textContent='No clip on this device. Replays stay in the app or browser where you played.';
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  return {capture,finish,screen,mount,setting,toggle};
})();
