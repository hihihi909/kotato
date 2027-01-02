'use strict';

// Only the rendered battlefield is captured. No microphone, device screen,
// account data, network packets, music or video bytes go into a cloud save.
globalThis.kotatoReplay=(()=>{
  const pref='kotato-record-v18', MB=1024*1024;
  const pending=new Map(), volatile=new Map(), staged=[];
  const writingBests=new Set(),writingMarks=new Set();
  let enabled=true, live=null, dismiss=null, generation=0;
  try{enabled=localStorage.getItem(pref)!=='off'}catch{}
  function toggle(){
    enabled=!enabled;
    try{localStorage.setItem(pref,enabled?'on':'off')}catch{}
    if(!enabled)abandon();
  }
  const setting=()=>`<button data-pref="record" aria-pressed="${enabled}">Boss & final-wave replays <b>${enabled?'On':'Off'}</b></button>
    <p>Movie keeps the last wave and up to four boss fights per finished run. It also keeps your four fastest recorded boss clears. Silent clips share 128 MB on this device. Bookmarks stay with their clips. Turning recording off keeps saved clips.</p>`;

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
  // Encoding can finish out of order. Prefer faster records, then uncut
  // footage on a tie. Keep a single clear per mode, difficulty, team size
  // and stage for each local profile.
  function pins(rows){
    const seen=new Map(),keep=new Set();
    for(const row of rows.filter(r=>r.best).sort((a,b)=>a.best.ms-b.best.ms||
      Number(a.best.partial)-Number(b.best.partial)||b.at-a.at)){
      const {owner,key}=row.best;
      if(!seen.has(owner))seen.set(owner,new Set());
      const keys=seen.get(owner);
      if(keys.size>=4||keys.has(key))continue;
      keys.add(key);keep.add(row);
    }
    return keep;
  }
  async function store(id,clip,movie,best){
    const meta={id,movie,at:Date.now(),size:clip.data.size,boss:clip.boss,best};
    try{
      await transaction('readwrite',(clips,index)=>{
        // The index is tiny. Never read every video into memory to evict one.
        const list=index.getAll();
        list.onsuccess=()=>{
          const rows=list.result.filter(row=>row.id!==id);
          const keep=pins([...rows,meta]);
          // One file can back both a Movie and a personal best. Pinned
          // records survive Movie expiry, within the shared byte budget.
          let bytes=meta.size;
          rows.sort((a,b)=>Number(keep.has(b))-Number(keep.has(a))||b.at-a.at);
          for(const row of rows){
            if(bytes+row.size>128*MB||(!keep.has(row)&&row.movie===null&&meta.at-row.at>86400000)){
              clips.delete(row.id);index.delete(row.id);
            }else{
              bytes+=row.size;
              if(row.best&&!keep.has(row))index.put({...row,best:undefined},row.id);
            }
          }
          index.put(keep.has(meta)?meta:{...meta,best:undefined},id);
        };
        clips.put(clip,id);
      });
    }catch{
      volatile.set(id,{...clip,...meta,temporary:true});
      if(volatile.size>3){
        const older=[...volatile.values()].filter(row=>row.id!==id);
        const keep=pins([...volatile.values()]);
        const drop=older.find(row=>!keep.has(row))??older.sort((a,b)=>b.best.ms-a.best.ms)[0];
        volatile.delete(drop.id);
      }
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
      if(drop(row)&&!row.best)volatile.delete(id);
      else if(drop(row))row.movie=null;
      else if(keys.includes(id))row.movie=movie;
    }
    try{
      await transaction('readwrite',(clips,index)=>{
        const entries=index.getAll();
        entries.onsuccess=()=>{
          for(const row of entries.result){
            if(drop(row)&&!row.best){clips.delete(row.id);index.delete(row.id);}
            else if(drop(row))index.put({...row,movie:null},row.id);
            else if(keys.includes(row.id))index.put({...row,movie},row.id);
          }
        };
      });
    }catch{ /* The device may only have temporary storage. */ }
  }
  // Keep bookmarks in the small local index. Eviction, Movie rotation and
  // account deletion then remove them with the recording. A bookmark never
  // pins a video, copies its bytes or writes to the player's cloud save.
  const maxMarks=8;
  function readMarks(row,owner){
    if(!owner||owner==='guest'||row.markOwner!==owner||!Array.isArray(row.marks))return [];
    return row.marks.filter(m=>Number.isFinite(m?.at)&&m.at>=0&&Number.isSafeInteger(m.saved)).slice(0,maxMarks);
  }
  async function library(owner){
    let rows=[];
    try{rows=await transaction('readonly',(_,index)=>index.getAll?.())??[];}catch{}
    for(const {id,movie,boss,best,at,marks,markOwner} of volatile.values())
      rows.push({id,movie,boss,best,at,marks,markOwner,temporary:true});
    return rows.filter(row=>row.movie||row.best).map(row=>({
      ...row,book:{id:row.id,owner,temporary:row.temporary,marks:readMarks(row,owner)}
    }));
  }
  async function editMark(book,mark,remove){
    const {id,owner}=book;
    let message='Clip no longer on this device.',result;
    function edit(row,write){
      if(!row||!owner||owner==='guest'||owner!==kotatoAccount.checkpointOwner||
         row.best&&row.best.owner!==owner||row.markOwner&&row.markOwner!==owner)return;
      const marks=readMarks(row,owner);
      const idx=marks.findIndex(m=>Math.floor(m.at/10)===Math.floor(mark.at/10));
      if(remove){
        if(idx<0)return marks;
        marks.splice(idx,1);message='Bookmark removed.';
      }else{
        if(idx>=0){message='Already bookmarked.';return marks;}
        if(marks.length>=maxMarks){message='8 bookmarks per clip. Remove one to add another.';return marks;}
        marks.push(mark);
        message=book.temporary?'Saved for this visit.':'Saved on this device.';
      }
      write({...row,markOwner:marks.length?owner:undefined,marks});
      return marks;
    }
    if(book.temporary)result=edit(volatile.get(id),row=>volatile.set(id,row));
    else{
      // Read and write in the same transaction so two open tabs never
      // replace each other's marks or restore an already evicted clip.
      await transaction('readwrite',(_,index)=>{
        const req=index.get(id);
        req.onsuccess=()=>{result=edit(req.result,row=>index.put(row,id))};
      });
    }
    book.marks=result??[];
    return message;
  }
  async function eraseBests(owner){
    if(!owner||owner==='guest')return;
    if(live?.best?.owner===owner)discard();
    await Promise.all(writingBests);
    for(const [id,row] of volatile)if(row.best?.owner===owner)volatile.delete(id);
    try{
      await transaction('readwrite',(clips,index)=>{
        const list=index.getAll();
        list.onsuccess=()=>{
          for(const row of list.result)if(row.best?.owner===owner){
            clips.delete(row.id);index.delete(row.id);
          }
        };
      });
    }catch{}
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
    // Returning home from the shop still keeps a completed personal best.
    if(live?.best&&enabled){
      void saveClip(live,kotatoAccount.uuid(),null);
      live=null;
    }else discard();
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
      const fight=run.bossBoard?.current;
      if(fight?.wave===s.wave&&Number.isFinite(fight.elapsed)){
        const at=Math.round(fight.elapsed*1000);
        if(at-(b.lastClock??0)>500)b.gap=true;
        b.lastClock=at;
        b.index=fight.index;
      }
    }
  }
  function personalBest(key,fight){
    const b=live?.boss,owner=kotatoAccount.checkpointOwner;
    if(!enabled||!owner||owner==='guest'||!b||live.wave!==fight.wave||
       b.index!==fight.index||!Number.isFinite(b.lastClock)||b.lastClock>fight.clearMs)return;
    live.best={owner,key,ms:fight.clearMs,partial:!!b.gap||fight.clearMs-b.lastClock>500};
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
      entry:b.start-shift>=from&&b.start-shift<to?b.start-shift-from:null,
      phase:phase>from&&phase<to?phase-from:null};
  }
  function saveClip(s,id,movie){
    const done=encode(s).then(clip=>{
      if(!clip?.data?.size)return;
      clip.boss=interval(s,clip);
      let best;
      if(s.best&&clip.boss&&clip.boss.start<clip.boss.end){
        const dropped=clip.frames&&s.frames[0].at>s.boss.start;
        best={...s.best,partial:s.best.partial||!!dropped};
      }
      if(movie||clip.boss)return store(id,clip,movie,best);
    }).catch(()=>{});
    if(s.best){
      writingBests.add(done);
      done.finally(()=>writingBests.delete(done));
    }
    return done;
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
  const markerIcon='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12v18l-6-4-6 4Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  // Times are absolute within one recording. A final wave, a boss highlight
  // and a phase-aligned comparison can all seek to the very same frame.
  function bookmarks(box,tracks,position,seekTo){
    const get=s=>box.querySelector(s),tools=get('[data-marks]');
    if(!tools||tracks.some(t=>!t.book))return;
    const version=generation,paired=tracks.length===2;
    const valid=()=>generation===version&&mode==='movie'&&tracks[0].book.owner===kotatoAccount.checkpointOwner;
    tools.innerHTML=`<div class="mark-actions">${tracks.map((_,i)=>
      `<button data-bookmark="${i}">${markerIcon}Bookmark${paired?i?' B':' A':''}</button>`).join('')}
      <small data-mark-note role="status"></small></div><div data-mark-list></div>`;
    const note=get('[data-mark-note]'),list=get('[data-mark-list]');
    async function change(i,mark,remove=false){
      if(!valid())return;
      const done=editMark(tracks[i].book,mark,remove);
      writingMarks.add(done);
      try{
        const message=await done;
        if(!valid())return;
        render();note.textContent=message;
        if(remove)get('[data-bookmark="'+i+'"]').focus?.({preventScroll:true});
      }catch{if(valid())note.textContent='Couldn’t save the change on this device.'}
      finally{writingMarks.delete(done)}
    }
    function render(){
      const entries=tracks.flatMap(({book,start,duration},i)=>book.marks.map(mark=>({
        mark,i,ms:mark.at-start,limit:duration
      }))).filter(m=>m.ms>=0&&m.ms<=m.limit+.001).sort((a,b)=>a.ms-b.ms);
      const duration=Math.max(...tracks.map(t=>t.duration));
      get('[data-mark-ticks]').innerHTML=entries.map(({i,ms})=>
        `<i data-lane="${i}" style="left:${100*ms/duration}%"></i>`).join('');
      list.innerHTML=entries.map(({i,ms},j)=>{
        const label=(paired?i?'B · ':'A · ':'')+preciseTime(ms);
        return `<span data-lane="${i}"><button data-mark-jump="${j}" aria-label="Jump to ${label}">${label}</button>
          <button data-mark-remove="${j}" aria-label="Remove bookmark ${label}" title="Remove bookmark">×</button></span>`;
      }).join('');
      entries.forEach(({i,ms,mark},j)=>{
        get('[data-mark-jump="'+j+'"]').onclick=()=>{if(valid()){seekTo(ms);note.textContent='Paused at '+preciseTime(ms);}};
        get('[data-mark-remove="'+j+'"]').onclick=()=>change(i,mark,true);
      });
    }
    tracks.forEach(({start,duration},i)=>{
      get('[data-bookmark="'+i+'"]').onclick=()=>change(i,{
        at:start+Math.min(duration,position()),saved:Date.now(),boss:paired||!!tracks[i].boss
      });
    });
    render();
  }
  function transport(duration){
    const stepIcon='<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M4 4v16l12-8zM17 4h3v16h-3z"/></svg>';
    return `<div class="clip-controls" role="group" aria-label="Replay controls">
        <div class="clip-timeline">
          <output aria-live="off">0:00.00</output>
          <div class="clip-track"><input type="range" min="0" max="${Math.ceil(duration)}" value="0" step="1" aria-label="Replay position"><span data-mark-ticks aria-hidden="true"></span></div>
          <span data-frame></span>
        </div>
        <div class="clip-transport">
          <button data-prev aria-label="Previous frame" aria-keyshortcuts="ArrowLeft" title="Previous frame (←)">${stepIcon}</button>
          <button class="primary" data-play>Pause</button>
          <button data-next aria-label="Next frame" aria-keyshortcuts="ArrowRight" title="Next frame (→)">${stepIcon}</button>
          <button data-rate title="Playback speed" aria-label="Playback speed, 1×">1×</button>
          <button data-hide aria-label="Close replay" title="Close replay"><span>Close</span><svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16"><path d="M3 3l14 14M3 17L17 3" stroke="currentColor" stroke-width="3"/></svg></button>
        </div>
        <div data-marks></div>
      </div>`;
  }
  // A comparison never loads the whole library. Only the two clips selected
  // from this profile's Movie IDs and personal records are read into memory.
  function pairsFor(all,movie,records){
    const mine=save.movies??[],byId=new Map(records.map(row=>[row.id,row]));
    const rows=[];
    for(const row of all){
      const index=mine.findIndex(m=>m.id===row.movie);
      const label=byId.get(row.id)?.label;
      if(index<0&&!label)continue;
      if(row.best&&row.best.owner!==kotatoAccount.checkpointOwner)continue;
      const b=row.boss;
      if(!(b.to>b.from&&b.end>b.start)||rows.some(r=>r.id===row.id))continue;
      const run=index>=0?mine[index]:null;
      const tag=run?'Run '+(index+1):'Best';
      const who=run?classes[run.avatar]?.name:null;
      const date=new Date(row.at).toLocaleDateString(undefined,{month:'short',day:'numeric'});
      const caption=['Wave '+b.wave,date,who,run?difficulties[run.difficulty]?.name:label?.category].filter(Boolean).join(' · ');
      rows.push({id:row.id,boss:b,movie:row.movie,record:label?row.best:null,book:row.book,
        title:bossName(b),tag,caption,highlight:label?.time,selected:row.movie===movie?.id});
    }
    return rows.sort((a,b)=>Number(b.selected)-Number(a.selected));
  }
  function defaultPair(rows){
    for(let i=0;i<rows.length;i++){
      const j=rows.findIndex((b,k)=>k!==i&&rows[i].title===b.title);
      if(j>=0)return [i,j];
    }
    return [0,1];
  }
  function compareAvailable(row){
    return !!((row.movie&&save.movies?.some(m=>m.id===row.movie))||currentLabel(row.record));
  }
  async function loadPair(box,rows,indices,back,phase=false){
    close();
    const version=generation,owner=kotatoAccount.checkpointOwner;
    const current=()=>version===generation&&mode==='movie'&&owner===kotatoAccount.checkpointOwner;
    const selected=indices.map(i=>rows[i]);
    if(!selected.every(compareAvailable))return back();
    box.innerHTML='<p role="status">Loading both fights…</p>';
    const clips=await Promise.all(selected.map(row=>read(row.id)));
    if(!current())return;
    if(!selected.every(compareAvailable)||clips.some(c=>!c?.boss||!c.data)){
      box.innerHTML='<p role="status">One recording is no longer on this device.</p><button data-hide>Back to Movie</button>';
      box.querySelector('[data-hide]').onclick=()=>{close();show('movie')};
      return;
    }
    const options=rows.map((r,i)=>`<option value="${i}">${r.tag} · W${r.boss.wave} · ${r.title}</option>`).join('');
    const hasPhase=clips.every(c=>c.boss.phase!=null);
    const fromBoss=clips.every(c=>c.boss.entry!=null);
    const tracks=clips.map((clip,i)=>{
      const b=clip.boss,strip=!!clip.frames;
      const start=b.from+(phase?b.phase:fromBoss?b.entry:0);
      const times=strip?clip.frames.map(f=>f[0]):clip.times;
      const duration=b.to-start;
      const row=selected[i];
      const letter=i?'B':'A';
      const desc=`${letter} · ${row.title} · Wave ${b.wave}`;
      const markup=`<div class="versus-lane">
        <label><b>${letter}</b><span>${row.tag}</span><select data-pick="${i}" aria-label="Fight ${letter}">${options}</select></label>
        <strong>${row.title}</strong><small>${row.caption}</small>
        <div class="clip-stage">${strip?`<img data-track="${i}" alt="${desc}">`:`<video data-track="${i}" playsinline muted preload="auto" aria-label="${desc}"></video>`}</div>
        <div class="versus-meter"><i data-meter="${i}"></i></div>
        <div class="versus-score"><span data-elapsed="${i}"></span><span data-state="${i}"></span></div>
        ${row.highlight?`<small>Best ${row.highlight}${row.record.partial?' · Partial':''}</small>`:''}
      </div>`;
      return {start,duration,times,strip,markup,clip,b,book:row.book,frame:-1};
    });
    const duration=Math.max(...tracks.map(t=>t.duration));
    // Use captured times to step either lane when it changes. Older native
    // videos without an index use nominal 24 fps steps between seeks.
    const frames=[...new Set([0,...tracks.flatMap(t=>t.times?
      t.times.slice(t.b.start,t.b.end+1).map(ms=>ms-t.start).filter(ms=>ms>0):
      Array.from({length:Math.ceil(t.duration*24/1000)},(_,i)=>i*1000/24)),duration])].sort((a,b)=>a-b);
    box.innerHTML=`<section class="versus">
      <div class="versus-head"><h4>Compare boss fights</h4>
      ${hasPhase?`<button data-align aria-pressed="${phase}">${phase?'Reset to start':'Align phase 2'}</button>`:''}</div>
      <div class="versus-grid">${tracks.map(t=>t.markup).join('')}</div>
      ${transport(duration)}
      <small role="status">${phase?'Both clips start at phase 2.':fromBoss?'Aligned at first boss sighting.':'Aligned at highlight start.'} Timers show recorded footage.</small>
      </section>`;
    const get=s=>box.querySelector(s);
    const button=get('[data-play]'),rate=get('[data-rate]'),seek=get('input'),clock=get('output');
    const prev=get('[data-prev]'),next=get('[data-next]'),counter=get('[data-frame]'),status=get('[role="status"]');
    const videos=tracks.filter(t=>!t.strip);
    let pos=0,frame=0,speed=1,playing=false,last=0,raf,closed=false;
    function release(t){
      if(t.url)URL.revokeObjectURL(t.url);
      t.url=null;
    }
    // One clock for both tracks. Correct a drifting video against that clock,
    // but don't force a decoder seek on every paint or while one is pending.
    function render(seeking=false){
      clock.textContent=preciseTime(pos)+' / '+preciseTime(duration);
      seek.value=String(Math.round(pos));
      seek.setAttribute?.('aria-valuetext',clock.textContent);
      while(frame&&frames[frame]>pos)frame--;
      while(frame+1<frames.length&&frames[frame+1]<=pos)frame++;
      prev.disabled=pos<=0;next.disabled=pos>=duration;
      counter.textContent='Step '+(frame+1)+' / '+frames.length;
      for(const t of tracks){
        const age=Math.min(pos,t.duration),at=t.start+age,done=age>=t.duration;
        t.meter.style.width=(100*age/t.duration)+'%';
        t.elapsed.textContent=preciseTime(age);
        t.state.textContent=done?'End':t.b.phase!=null&&at>=t.b.from+t.b.phase?'Phase 2':'';
        if(t.strip){
          let i=Math.max(t.b.start,t.frame);
          while(i>t.b.start&&t.times[i]-t.start>age)i--;
          while(i<t.b.end&&t.times[i+1]-t.start<=age)i++;
          if(t.frame===i)continue;
          t.frame=i;
          const [,a,b]=t.clip.frames[i];release(t);
          t.url=URL.createObjectURL(t.clip.data.slice(a,b,'image/jpeg'));
          t.media.src=t.url;
        }else if(t.media.readyState){
          if(done)t.media.pause();
          if(seeking||(!t.media.seeking&&Math.abs(t.media.currentTime*1000-at)>90))
            t.media.currentTime=at/1000;
        }
      }
    }
    function pausePair(){
      playing=false;cancelAnimationFrame(raf);
      for(const {media} of videos)media.pause();
      button.textContent=pos>=duration?'Replay':'Play';
    }
    function step(now){
      if(!playing||closed)return;
      if(!current()||!selected.every(compareAvailable)){close();box.innerHTML='';return;}
      if(document.hidden){pausePair();return;}
      if(videos.every(t=>pos>=t.duration||t.media.ended||t.media.readyState>=2&&!t.media.seeking))
        pos=Math.min(duration,pos+Math.max(0,now-last)*speed);
      last=now;
      render();
      if(pos>=duration){pausePair();return;}
      raf=requestAnimationFrame(step);
    }
    function start(){
      if(closed)return;
      if(pos>=duration){pos=frame=0;render(true);}
      playing=true;last=performance.now();button.textContent='Pause';
      for(const t of videos){
        if(pos>=t.duration)continue;
        t.media.playbackRate=speed;
        t.media.play().catch(()=>{
          if(!closed&&playing&&t.media.paused&&pos<t.duration){
            pausePair();status.textContent='Press Play to start both recordings.';
          }
        });
      }
      raf=requestAnimationFrame(step);
    }
    function jump(ms){
      pos=Math.min(duration,Math.max(0,ms));pausePair();render(true);
    }
    function advance(dir){
      const target=dir<0&&frames[frame]<pos?frame:frame+dir;
      if(target>=0&&target<frames.length)jump(frames[target]);
    }
    dismiss=()=>{
      closed=true;pausePair();box.onkeydown=null;
      for(const t of tracks){
        t.media.onloadedmetadata=t.media.onerror=null;
        t.media.removeAttribute('src');release(t);
      }
    };
    for(const [i,t] of tracks.entries()){
      t.media=get('[data-track="'+i+'"]');t.elapsed=get('[data-elapsed="'+i+'"]');
      t.state=get('[data-state="'+i+'"]');t.meter=get('[data-meter="'+i+'"]');
      const pick=get('[data-pick="'+i+'"]');
      pick.value=String(indices[i]);
      pick.onchange=()=>{
        const choice=Number(pick.value);
        if(!rows[choice]||choice===indices[i])return;
        const pair=indices.slice();
        if(choice===pair[1-i])pair[1-i]=indices[i];
        pair[i]=choice;
        return loadPair(box,rows,pair,back);
      };
      if(!t.strip){
        t.media.muted=true;t.media.playsInline=true;
        t.media.onloadedmetadata=()=>{t.media.currentTime=(t.start+Math.min(pos,t.duration))/1000};
        t.media.onerror=()=>{pausePair();status.textContent='This browser cannot play one of these recordings.'};
        t.url=URL.createObjectURL(t.clip.data);t.media.src=t.url;
      }
    }
    get('[data-hide]').onclick=()=>{close();back()};
    if(hasPhase)get('[data-align]').onclick=()=>loadPair(box,rows,indices,back,!phase);
    button.onclick=()=>playing?pausePair():start();
    rate.onclick=()=>{
      speed=speed===1?.5:speed===.5?2:1;
      rate.textContent=speed+'×';rate.setAttribute?.('aria-label','Playback speed, '+rate.textContent);
      for(const t of videos)t.media.playbackRate=speed;
    };
    seek.oninput=()=>jump(Number(seek.value));
    prev.onclick=()=>advance(-1);next.onclick=()=>advance(1);
    box.onkeydown=event=>{
      if(event.target.tagName==='SELECT'||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();advance(event.key==='ArrowLeft'?-1:1);
    };
    bookmarks(box,tracks,()=>pos,jump);
    button.focus?.({preventScroll:true});
    box.scrollIntoView?.({block:'nearest'});
    render(true);start();
  }
  function player(box,clip,boss,back,record,book,favorite){
    const strip=!!clip.frames, offset=boss?.from??0, first=boss?.start??0;
    const duration=Math.max(100,boss?boss.to-offset:clip.ms);
    const recorded=strip?clip.frames.map(f=>f[0]):clip.times;
    const times=boss?recorded?.slice(first,boss.end+1).map(ms=>ms-offset):recorded;
    // Older native clips have no capture timeline. Use the original target
    // rate and label the estimates rather than inventing exact frame numbers.
    const count=times?.length||Math.ceil(duration*24/1000);
    const at=i=>times?.[i]??i*1000/24;
    const title=boss?`${bossName(boss)} · Wave ${boss.wave}`:'Final wave';
    box.innerHTML=`${favorite&&favorite.run>=0?`<div class="best-caption"><strong>Bookmark · Run ${favorite.run+1}</strong>
      <span>Wave ${favorite.wave} · ${preciseTime(favorite.mark.at-offset)}</span></div>`:''}
      ${record?`<div class="best-caption"><strong>Personal best · ${record.time}</strong>
      <span>${record.category} · ${record.partial?'Partial clip':'Recorded highlight'}</span></div>`:''}
      ${boss?`<div class="boss-clip-head"><b>${title}</b>
      ${boss.phase!==null?`<button data-phase>Jump to phase 2</button>`:''}</div>`:''}
      <div class="clip-stage">${strip?`<img alt="${title} replay">`:`<video muted playsinline preload="metadata" aria-label="${title} replay"></video>`}</div>
      ${transport(duration)}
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
    bookmarks(box,[{book,start:offset,duration,boss}],()=>pos,ms=>{pausePlayback();jump(ms)});
    button.focus?.({preventScroll:true});
    if(favorite){jump(favorite.mark.at-offset);return;}
    if(offset)jump(0);
    start();
  }
  function currentLabel(best){
    if(!best||best.owner!==kotatoAccount.checkpointOwner)return;
    return globalThis.kotatoCharts?.replayLabel?.(best.key,best.ms);
  }
  function fastest(rows){
    const mine=rows.map(row=>({...row,label:currentLabel(row.best)})).filter(row=>row.label);
    return [...pins(mine)];
  }
  const bestHint=()=>!Object.keys(save.bossTimes??{}).length?'':enabled?
    'Match or beat a boss time here to record a personal best. Clips stay on this device.':
    'To save boss replays, turn recording on in Settings → Display & power.';
  function favorites(entries,records){
    const result=[];
    for(const row of entries){
      if(!row.book.marks.length||row.book.owner!==kotatoAccount.checkpointOwner)continue;
      if(row.best&&row.best.owner!==row.book.owner)continue;
      const run=save.movies?.findIndex(movie=>movie.id===row.movie)??-1;
      const record=records.find(r=>r.id===row.id);
      if(run<0&&!record)continue;
      for(const mark of row.book.marks){
        const boss=mark.boss||row.movie!==row.id?row.boss:null;
        if(boss&&(mark.at<boss.from||mark.at>boss.to+.001))continue;
        if(!boss&&run<0)continue;
        const wave=Number(boss?.wave??save.movies[run]?.wave)||1;
        result.push({row,mark,boss,record,run,wave});
      }
    }
    return result.sort((a,b)=>b.mark.saved-a.mark.saved);
  }
  function offer(box,clip,chapters,records,pairs,entries,movie){
    const glyph='<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M2 5 11 9 16 3 21 9 30 5 26 20 21 27H11L6 20Z" fill="#251d1a" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path fill="currentColor" d="m9 13 6 3-1 3-4-1zm14 0-6 3 1 3 4-1zM13 22h6v3h-6z"/></svg>';
    const rows=chapters.map(({boss:b},i)=>`<button data-boss-clip="${i}" aria-label="Play ${bossName(b)} on wave ${b.wave}">
      ${glyph}<span><strong>${bossName(b)}</strong><small>Wave ${b.wave} · ${time(Math.max(1000,b.to-b.from))}${b.phase!==null?' · 2 phases':''}</small></span>
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5 2v16l13-8z"/></svg></button>`).join('');
    const best=records.map(({label,best,temporary},i)=>`<button data-best-clip="${i}">
      <span class="best-name">${label.title}</span><b>${label.time}</b>
      <small>${label.category}</small>
      <small>${best.partial?'Partial clip':'Watch highlight'}${temporary?' · This visit only':''}</small>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M5 3v18l15-9z"/></svg></button>`).join('');
    box.innerHTML=(best?`<section class="best-clips" aria-label="Fastest boss replays">
      <h4>Fastest boss replays <small>All runs · This device</small></h4>${best}</section>`:
      bestHint()?`<p class="best-hint">${bestHint()}</p>`:'')+
      (clip?`<div class="clip-banner"><div><small>Final wave · ${time(clip.ms)}</small>
      <b>${clip.temporary?'Saved for this visit':'On this device'}</b></div><button class="primary" data-watch>Watch replay</button></div>`:'')+
      (rows?`<div class="boss-clips"><h4>Boss battles</h4>${rows}</div>`:'');
    const available=pairs.filter(compareAvailable),saved=favorites(entries,records);
    const back=()=>writingMarks.size?mount(movie):offer(box,clip,chapters,records.filter(row=>currentLabel(row.best)),available,entries,movie);
    if(saved.length){
      const items=saved.map(({row,run,mark,boss,wave},i)=>{
        const name=boss?bossName(boss):'Final wave';
        const tag=run<0?'Personal best':'Run '+(run+1);
        return `<button data-favorite="${i}"><span>${name}</span>
          <small>${tag} · Wave ${wave}${row.temporary?' · This visit':''}</small>
          <b>${preciseTime(mark.at-(boss?.from??0))}</b></button>`;
      }).join('');
      box.innerHTML=`<details class="clip-favorites"><summary>${markerIcon}Bookmarks <b>${saved.length}</b></summary>
        <small>All runs on this device. Bookmarks expire with their clips.</small>
        <div>${items}</div></details>`+box.innerHTML;
    }
    if(available.length>=2){
      box.innerHTML='<button data-compare><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="5" width="8" height="14" rx="2"/><rect x="14" y="5" width="8" height="14" rx="2"/></svg>Compare boss fights <span>'+available.length+' clips</span></button>'+box.innerHTML;
      box.querySelector('[data-compare]').onclick=()=>loadPair(box,available,defaultPair(available),back);
    }else if(available.length===1){
      box.innerHTML+='<p class="best-hint">Record one more boss fight to compare two clips side by side.</p>';
    }
    if(clip)box.querySelector('[data-watch]').onclick=()=>{
      close();player(box,clip,null,back,null,entries.find(r=>r.id===movie.id)?.book);
    };
    const link=(row,i,record=false,favorite=null)=>{
      const kind=favorite?'favorite':record?'best-clip':'boss-clip';
      const control=box.querySelector(`[data-${kind}="${i}"]`);
      control.onclick=async()=>{
        close();
        const n=generation;
        const data=await read(row.id);
        if(n!==generation||mode!=='movie'||row.book.owner!==kotatoAccount.checkpointOwner)return;
        if(record&&!currentLabel(row.best)){back();return;}
        const full=favorite&&!favorite.boss;
        if(!data?.data||!full&&!data.boss){control.disabled=true;control.textContent='Clip no longer on this device';return;}
        player(box,data,full?null:data.boss,back,record?{...row.label,partial:row.best.partial}:null,row.book,favorite);
        box.scrollIntoView?.({block:'nearest'});
      };
    };
    saved.forEach((item,i)=>link(item.run<0?item.record:item.row,i,item.run<0,item));
    chapters.forEach((row,i)=>link(row,i));
    records.forEach((row,i)=>link(row,i,true));
  }
  async function mount(movie){
    close();
    const n=generation,box=panel.querySelector?.('.movie-clip');
    if(!box?.querySelector)return;
    box.textContent=pending.has(movie?.id)||writingBests.size?'Finishing replay…':'Checking for a replay…';
    const owner=kotatoAccount.checkpointOwner;
    await Promise.allSettled([pending.get(movie?.id),...writingBests,...writingMarks]);
    const [clip,entries]=await Promise.all([movie?read(movie.id):null,library(owner)]);
    if(n!==generation||mode!=='movie'||owner!==kotatoAccount.checkpointOwner)return;
    const all=entries.filter(row=>row.boss).sort((a,b)=>a.boss.wave-b.boss.wave);
    const battles=movie?all.filter(row=>row.movie===movie.id):[];
    for(const button of panel.querySelectorAll?.('[data-reel]')??[]){
      const id=save.movies?.[Number(button.dataset.reel)]?.id;
      const n=all.filter(row=>row.movie===id).length;
      if(!n||button.querySelector('.boss-clip-count'))continue;
      const badge=document.createElement('span');
      badge.className='boss-clip-count';
      badge.textContent=n+(n===1?' boss fight':' boss fights');
      button.append(badge);
    }
    const records=fastest(all);
    const pairs=pairsFor(all,movie,records);
    if(clip||battles.length||records.length||pairs.length>=2||favorites(entries,records).length)
      offer(box,clip,battles,records,pairs,entries,movie);
    else box.textContent=bestHint()||(movie?'No clip on this device. Replays stay in the app or browser where you played.':'');
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  return {capture,finish,screen,mount,setting,toggle,personalBest,eraseBests};
})();
