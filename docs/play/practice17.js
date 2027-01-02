'use strict';

// Practice presets never store a player, stats, currencies or room credentials.
// Rebuild on the selected potato so perks, restrictions and stat caps still apply.
globalThis.kotatoPractice = (() => {
  const slots=5;
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const label=name=>typeof name==='string'?name.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,24):'';
  let selected=0;

  // A v16 Movie or checkpoint only has totals per body part. Treat any
  // unrecorded picks as tier I. All new picks also record their actual tier.
  function track(p,id,rank) {
    p.tiers??=Array(upgrades.length*4).fill(0);
    p.tiers[id*4+rank]++;
  }
  function tiers(body,counts) {
    return upgrades.flatMap((_,id)=>{
      const first=id*4;
      const higher=[1,2,3].map(rank=>counts?.[first+rank]??0);
      return [(body?.[id]??0)-sum(higher),...higher];
    });
  }
  function snapshot(source,movie) {
    return {
      kit:movie?source.kit.map(([id,rank])=>[id,rank]):source.kit.map(s=>[s.id,s.rank]),
      gear:movie?source.gear.map(([id,n])=>[id,n]):Object.entries(source.items).map(([id,n])=>[Number(id),n]),
      tiers:tiers(movie?source.body:source.bodyLevels,source.tiers)
    };
  }
  function valid(build) {
    const pair=(row,size,max)=>Array.isArray(row)&&row.length===2&&Number.isInteger(row[0])&&row[0]>=0&&row[0]<size&&
      Number.isInteger(row[1])&&row[1]>0&&row[1]<=max;
    return Array.isArray(build?.kit)&&build.kit.length>0&&build.kit.length<=kitLimit&&build.kit.every(row=>pair(row,weapons.length,5))&&
      Array.isArray(build.gear)&&build.gear.length<=items.length&&build.gear.every(row=>pair(row,items.length,1024))&&
      new Set(build.gear.map(row=>row[0])).size===build.gear.length&&sum(build.gear.map(row=>row[1]))<=1024&&
      Array.isArray(build.tiers)&&build.tiers.length===upgrades.length*4&&build.tiers.every(n=>Number.isInteger(n)&&n>=0)&&sum(build.tiers)<=512;
  }
  function issue(seat,build,remote=false) {
    const p=run.team[seat];
    if(mode!=='market'||!isPractice()||!p||p.eliminated||p.hp<=0||p.marketReady)return 'Return to your practice bench first.';
    if(!valid(build))return 'This build cannot be loaded. Try saving another one.';
    if(run.trades?.some(t=>t.from===seat||t.to===seat))return 'Finish your trade before loading a build.';
    if(online?.role==='guest'&&!run.practiceBuilds)return 'Ask the host to update Kotato to load builds.';
    if(build.gear.some(([id])=>!canEquipGear(p,1000+id))||
      (p.profile.name==='Ghost'&&build.tiers.some((n,i)=>n&&upgrades[Math.floor(i/4)].stat==='armor')))return 'Ghost cannot equip armor. Choose another build.';
    // Each player checks unlocks against their own profile, as on the free weapon bench.
    if(!remote)for(const [id] of build.kit){
      const weapon=weapons[id];
      if(weapon.opens&&!weapon.opens(save))return `Unlock ${weapon.name} first. ${weapon.locked||''}`;
    }
    return '';
  }
  function apply(seat,build) {
    if(issue(seat,build,online?.role==='host'&&seat>0))return false;
    const p=run.team[seat];
    const fresh=createPlayer({profile:p.profile,weapon:weapons[build.kit[0][0]],cosmetic:p.cosmetic},seat);
    globalThis.kotatoPrivate?.applyPlayer(fresh,run.config.privateRules);
    fresh.rawStats={};
    fresh.kit=build.kit.map(([id,rank])=>({id,rank,fireIn:0}));
    fresh.tiers=build.tiers.slice();
    fresh.tiers.forEach((count,i)=>{
      if(!count)return;
      const id=Math.floor(i/4);
      fresh.bodyLevels[id]+=count;
      adjustStat(fresh,upgrades[id].stat,upgradeValue({id,rank:i%4})*count);
    });
    for(const [id,n] of build.gear)for(let i=0;i<n;i++)applyItem(fresh,items[id]);
    const stats=new Set([...upgrades.map(u=>u.stat),...items.flatMap(item=>[item.stat,item.down]).filter(Boolean)]);
    for(const key of [...stats,'rawStats','bodyLevels','tiers','kit','items','weapon'])p[key]=fresh[key];
    p.hp=Math.min(p.hp,p.maxHp);
    if(seat===myMarketSeat())inspectedSlot=0;
    renderMarket();hud();
    return true;
  }

  function preview(preset) {
    const kit=preset.kit.map(([id,rank])=>
      `<span style="--rarity:${tierColors[rank-1]}">${weaponIcon({id,rank})}${weapons[id].name} ${roman(rank)}</span>`).join('');
    const totals=`${sum(preset.gear.map(row=>row[1]))} items · ${sum(preset.tiers)} upgrades`;
    const gear=preset.gear.map(([id,n])=>`${items[id].name} ×${n}`);
    const body=preset.tiers.flatMap((n,i)=>n?[`${upgrades[Math.floor(i/4)].name} ${roman(i%4+1)} ×${n}`]:[]);
    const details=[...body,...gear].join(' · ');
    return `<div class="build-summary">${kit}</div>${details?`<details class="build-stats"><summary>${totals}</summary>${details}</details>`:`<small>${totals}</small>`}`;
  }
  function content(movie,draft) {
    const options=Array.from({length:slots},(_,i)=>
      `<option value="${i}" ${i===selected?'selected':''}>${i+1} · ${safe(save.practice?.[i]?.name||'Empty')}</option>`).join('');
    const preset=save.practice?.[selected], usable=valid(preset);
    const name=draft??preset?.name??'';
    const note=movie?'Choose Practice in a new run to use this build.':'Load replaces weapons, items and body upgrades. Your potato stays the same.';
    return `<div class="build-fields">
      <label>Slot<select id="build-slot">${options}</select></label>
      <label>Build name<input id="build-name" autocomplete="off" maxlength="24" placeholder="Name this build" value="${safe(name)}"></label></div>
      ${usable?preview(preset):''}
      <small>${note}${movie&&!movie.tiers?.length&&movie.body?.some(Boolean)?' Older Movie upgrades use tier I.':''}</small>
      <div class="build-actions">
        ${!movie&&usable?'<button data-build="load" class="primary">Load build</button>':''}
        <button data-build="save" ${preset?'':'class="primary"'}>${preset?'Replace build':'Save build'}</button>
        ${preset?'<button data-build="rename">Rename</button><button data-build="delete">Delete</button>':''}
      </div>
      <div id="build-message" role="status"></div>`;
  }

  function markup(p,editable,movie) {
    const seat=movie?-1:run.team.indexOf(p);
    if(!movie&&(p.eliminated||seat!==myMarketSeat()||online?.role==='host'&&seat!==0))return '';
    const source=movie?movie.id:String(seat);
    const existing=$('practice-library');
    const same=existing?.dataset.source===source;
    if(!same){
      const slotIds=Array.from({length:slots},(_,i)=>i);
      selected=slotIds.find(i=>movie?!save.practice?.[i]:save.practice?.[i])??0;
    }
    const draft=same?$('build-name')?.value:undefined;
    return `<details id="practice-library" data-source="${safe(source)}" ${same&&existing.open?'open':''}>
      <summary>${movie?'Save for Practice':'Saved builds'} <small>${Object.values(save.practice??{}).filter(Boolean).length}/${slots}</small></summary>
      <fieldset id="build-editor" ${editable?'':'disabled'}>${content(movie,draft)}</fieldset>
    </details>`;
  }
  function context() {
    const source=$('practice-library')?.dataset.source;
    if(mode==='movie'){
      const movie=save.movies?.find(m=>m.id===source);
      return movie?{movie}:null;
    }
    if(mode!=='market'||!isPractice())return null;
    const seat=myMarketSeat(),p=run.team[seat];
    if(String(seat)!==source||!canTrade(seat)||p.marketReady||online?.command||online?.role==='host'&&seat!==0)return null;
    return {seat,p};
  }
  function change(field) {
    if(field.id!=='build-slot')return false;
    const active=context(),next=Number(field.value);
    if(active&&Number.isInteger(next)&&next>=0&&next<slots){
      selected=next;
      $('build-editor').innerHTML=content(active.movie);
      drawPortraits();
    }
    return true;
  }
  function handle(control) {
    if(control.dataset.course==='start'){startCourse();return true;}
    if(control.dataset.course==='abort'){
      if(mode==='pause'&&run.course&&isPractice()&&online?.role!=='guest')returnToBench();
      return true;
    }
    if(control.dataset.course&&control.dataset.course!=='ghost'){
      chooseCourse(control.dataset.course);
      return true;
    }
    if(control.dataset.course==='ghost'){
      if(mode==='market'&&isPractice()){
        const log=ghostLog();
        log.on=!log.on;
        saveGhosts(log);
        renderMarket();
        panel.querySelector('[data-course="ghost"]')?.focus();
      }
      return true;
    }
    const action=control.dataset.build;
    if(!action)return false;
    const active=context();
    if(!active)return true;
    const {seat,p,movie}=active;
    const preset=save.practice?.[selected];
    const status=$('build-message');
    if(action==='load'&&!movie){
      const why=issue(seat,preset);
      if(why){status.textContent=why;return true;}
      const {kit,gear,tiers}=preset;
      if(online?.role==='guest'){
        online.command={op:'train-loadout',slot:0,seq:++online.sequence,build:{kit,gear,tiers}};
        saveSession();renderMarket();
      }else if(apply(seat,preset))$('build-message').textContent='Build equipped.';
      return true;
    }
    if(action==='cancel'){status.textContent='';return true;}
    if(preset&&(action==='delete'||action==='save')){
      const remove=action==='delete';
      status.innerHTML=`${remove?'Delete':'Replace'} “${safe(preset.name)}”?
        <button data-build="${remove?'remove':'replace'}">${remove?'Yes, delete':'Yes, replace'}</button>
        <button data-build="cancel">Cancel</button>`;
      return true;
    }
    if(!['save','replace','rename','remove'].includes(action)||(!preset&&action!=='save'))return true;
    let entry=null;
    if(action!=='remove'){
      const name=label($('build-name').value);
      if(!name){status.textContent='Enter a build name first.';$('build-name').focus?.();return true;}
      entry={...(action==='rename'?preset:snapshot(movie||p,!!movie)),name};
      if(!valid(entry)){status.textContent='This build cannot be saved. Try a smaller build.';return true;}
    }
    save.practice={...save.practice,[selected]:entry};
    persist();
    $('build-editor').innerHTML=content(movie);
    drawPortraits();
    $('practice-library').querySelector('summary small').textContent=`${Object.values(save.practice).filter(Boolean).length}/${slots}`;
    $('build-message').textContent=entry?'Build saved for Practice.':'Build deleted.';
    return true;
  }

  // Use the same firing and contact counters as a real fight. A piercing
  // shot counts once, and swings, beams and turrets use their usual rules.
  const accuracy=(hits,attempts)=>attempts?Math.min(hits===attempts?100:99,Math.round(100*hits/attempts)):0;
  function score(p) {
    const counts=Object.values(p.weaponAccuracy??{});
    const attempts=sum(counts.map(row=>row[0])),hits=sum(counts.map(row=>row[1]));
    return {attempts,hits,percent:accuracy(hits,attempts)};
  }
  const courseLength=30;
  const lanes=['#ed6951','#ffbe55','#88cbb8'];
  // Codes hold only the course version, motion seed and hit target. The last
  // character catches typing errors. A code is never a room key or a ranked score.
  const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const newSeed=()=>1+Math.floor(Math.random()*1048575);
  const validGoal=hits=>Number.isInteger(hits)&&hits>=0&&hits<=63;
  const targetText=hits=>(hits===63?'Match ':'Beat ')+hits+(hits===1?' hit':' hits');
  // K31 keeps K30 target motion and changes the start position. A room
  // uses the host's UTC day, including through midnight. No network lookup.
  const utcDay=()=>Math.floor(Date.now()/86400000);
  const dailySeed=day=>1+(day*7919+301001)%1048575;
  const validDay=day=>Number.isInteger(day)&&day>=0&&day<=100000000;
  const firstOfWeek=day=>day-(day+3)%7; // Day zero was a Thursday. Start on Monday.
  const calendarWeeks=4;
  const dayLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  const fixedGear=kind=>kind==='challenge'||kind==='daily';
  function courseSetup(){
    const s=run.courseSetup;
    if(s?.mode==='daily'&&validDay(s.day)&&s.seed===dailySeed(s.day)&&s.goal===52)return s;
    if(Number.isInteger(s?.seed)&&s.seed>0&&s.seed<=1048575&&
       (s.mode==='shuffle'||s.mode==='challenge'&&validGoal(s.goal)))return s;
    return {mode:'classic'};
  }
  function challengeCode(seed,hits,version){
    const track=[15,10,5,0].map(shift=>alphabet[(seed>>shift)&31]).join('');
    const score=String(hits).padStart(2,'0');
    // Preserve the original K30 checksum and catch a mistyped version.
    let check=version===31?1:0;
    for(const c of track+score)check=(check*3+alphabet.indexOf(c))%32;
    return (version===31?'K31-':'K30-')+track+'-'+score+alphabet[check];
  }
  function parseCode(value){
    const raw=String(value).trim().toUpperCase().replace(/[\s‐‑–-]/g,'');
    if(!/^K3[01][A-Z0-9]{4}[0-9]{2}[A-Z0-9]$/.test(raw))return;
    let seed=0;
    for(const c of raw.slice(3,7)){
      const digit=alphabet.indexOf(c);
      if(digit===-1)return;
      seed=seed*32+digit;
    }
    const goal=Number(raw.slice(7,9)),version=Number(raw.slice(1,3));
    if(seed&&validGoal(goal)&&raw===challengeCode(seed,goal,version).replaceAll('-',''))
      return {mode:'challenge',seed,goal,version};
  }
  async function shareChallenge(action){
    const code=$('course-code'),message=$('course-message');
    if(!code||!message||!parseCode(code.value))return;
    if(action==='share'&&globalThis.kotatoShareChallenge?.(code.value))return;
    if(action==='share'&&navigator.share){
      try{await navigator.share({text:code.value});return;}
      catch(error){if(error.name==='AbortError')return;}
    }
    try{
      await navigator.clipboard.writeText(code.value);
      message.textContent='Code copied. Send it to a friend.';
    }catch{
      code.focus?.();code.select?.();
      message.textContent='Copy the selected code to share it.';
    }
  }
  function chooseCourse(action){
    if(mode!=='market'||!isPractice())return;
    const current=courseSetup();
    if(current.mode==='daily'&&(action==='week-prev'||action==='week-next')){
      const log=ghostLog();
      log.weekOffset=minmax(log.weekOffset+(action==='week-prev'?1:-1),0,calendarWeeks-1);
      renderMarket();
      const focus=log.weekOffset===0?'week-prev':log.weekOffset===calendarWeeks-1?'week-next':action;
      panel.querySelector('[data-course="'+focus+'"]')?.focus({preventScroll:true});
      return;
    }
    if(fixedGear(current.mode)&&(action==='copy'||action==='share')){
      void shareChallenge(action);
      return;
    }
    if(online?.role==='guest')return;
    let next;
    if(action==='load'){
      const input=$('course-entry');
      if(current.mode!=='challenge'||!input)return;
      next=parseCode(input.value);
      if(!next){
        $('course-message').textContent='Check the whole K30 or K31 code, including the last letter or number.';
        input.setAttribute('aria-invalid','true');input.focus?.();return;
      }
    }else{
      if(action===current.mode&&(action!=='daily'||current.day===utcDay()))return;
      const kind=action==='new'?current.mode:action;
      if(kind==='daily'){
        if(action==='new')return;
        const day=utcDay();
        next={mode:kind,day,seed:dailySeed(day),goal:52,version:31};
      }else if(kind==='challenge')next={mode:kind,seed:newSeed(),goal:52};
      else if(kind==='shuffle')next={mode:kind,seed:newSeed()};
      else if(kind!=='classic'||action==='new')return;
    }
    if(next)run.courseSetup=next;
    else delete run.courseSetup;
    delete run.courseScores;
    // A new course needs a fresh confirmation from each active guest.
    if(online)for(const p of run.team)if(p.peer&&!p.eliminated&&p.hp>0)p.marketReady=false;
    if($('course-entry'))$('course-entry').value='';
    renderMarket();
    panel.querySelector('[data-course="'+(action==='load'?'start':action)+'"]')?.focus();
    if(action==='load')$('course-message').textContent='Code loaded. '+targetText(next.goal)+'.';
  }
  function courseControls(guest,log){
    const {mode:kind,seed,goal,day,version}=courseSetup(),daily=kind==='daily';
    const names=['Classic','Shuffle','Challenge','Daily'];
    const tabs=guest?'<small class="course-host">Host selected '+names.find(name=>kind===name.toLowerCase())+'</small>':
      '<div role="group" aria-label="Target pattern" class="course-tabs">'+names.map(name=>
        `<button data-course="${name.toLowerCase()}" aria-pressed="${kind===name.toLowerCase()}">${name}</button>`).join('')+'</div>';
    if(kind==='classic')return tabs;
    const fresh=guest?'':'<button data-course="new">New pattern</button>';
    if(kind==='shuffle')return tabs+`<div class="course-mix"><small>Surprise turns with your own gear. Try again to repeat this pattern.</small>${fresh}</div>`;
    const seat=online?.role==='host'?0:myMarketSeat(),row=run.courseScores?.[seat];
    const hits=daily?dailyBest(log,day,seat)?.hits:row?.hits;
    const hasScore=validGoal(hits),code=challengeCode(seed,hasScore?hits:goal,version);
    const draft=$('course-entry')?.value??'';
    const date=daily?dayLabel.format(day*86400000):'';
    return tabs+`<div class="course-duel${daily?' course-daily':''}">
      ${daily?`<div class="daily-line">
        <div class="daily-date"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4"/></svg><b>${date}</b></div>
        <span>Daily best <strong>${hasScore?hits+' / 63':'—'}</strong></span>
      </div>
      <small>${targetText(goal)} with Quarryhand and a Cinder Pistol. New course at 00:00 UTC.</small>
      ${calendar(log,day,seat,goal)}`:
      `<div class="course-mix"><b>${targetText(goal)}</b>${fresh}</div>
      <small>Everyone gets Quarryhand and a Cinder Pistol for this pattern. Your gear returns after the round.</small>`}
      <label for="course-code">${daily?(hasScore?'Share '+(online||run.team.length===1?'your':'P'+(seat+1)+'’s')+' daily best':'Share daily course'):hasScore?'Share P'+(seat+1)+' · '+row.hits+' hits':'Share this challenge'}</label>
      <div class="course-code-row">
        <input id="course-code" readonly value="${code}">
        <button data-course="copy">Copy</button>
        ${(navigator.share||globalThis.kotatoShareChallenge)?'<button data-course="share">Share</button>':''}
      </div>
      ${guest||daily?'':`<div class="course-code-row">
        <input id="course-entry" aria-label="Friend’s challenge code" placeholder="Enter friend’s code" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${safe(draft)}">
        <button data-course="load">Load code</button>
      </div>`}
      <small role="status" id="course-message"></small>
    </div>`;
  }
  // A replay stays in this closure and the local profile. Never attach a path,
  // personal best or ghost preference to the host's broadcast run.
  const frequency=5, lastFrame=courseLength*frequency, maxTracks=8;
  let logbook,race;
  function validScore(row){
    return Number.isInteger(row?.hits)&&row.hits>=0&&Number.isInteger(row.attempts)&&
      row.attempts>=row.hits&&row.attempts>0&&row.attempts<=100000;
  }
  function validTrack(track){
    return validScore(track)&&typeof track.key==='string'&&track.key.length<=1024&&
      Array.isArray(track.frames)&&track.frames.length===(lastFrame+1)*3&&
      track.frames.every((n,i)=>Number.isInteger(n)&&(i%3===2?n>=0&&n<=track.hits:Math.abs(n)<=264));
  }
  // Daily gear and starts are identical, so a profile carries its record
  // between solo, host and guest. Couch partners have their own local slots.
  const dailySlot=i=>online?0:i;
  function dailyBest(log,day,i){
    const best=log.daily?.day===day?log.daily:log.history.find(item=>item.day===day);
    return best?.seats[dailySlot(i)];
  }
  function calendar(log,day,seat,goal){
    const start=firstOfWeek(day)-log.weekOffset*7;
    const label=d=>dayLabel.format(minmax(d,0,100000000)*86400000);
    let wins=0;
    const cells=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((name,i)=>{
      const d=start+i,hits=dailyBest(log,d,seat)?.hits;
      const played=validGoal(hits),won=played&&hits>goal;
      if(won)wins++;
      const desc=played?`${hits} ${hits===1?'hit':'hits'}${won?', goal beaten':hits===goal?', tied the goal':''}`:d>day?'Upcoming':'No score';
      return `<li class="${won?'won':played?'played':d>day?'upcoming':'empty'}" ${d===day?'aria-current="date"':''}>
        <span class="sr-only">${name} ${label(d)}, ${desc}</span>
        <span class="daily-cell" aria-hidden="true">
          <span>${name.slice(0,2)}</span>
          <span>${new Date(d*86400000).getUTCDate()}</span>
          <strong>${played?hits:'—'}</strong>
          ${won?'<svg viewBox="0 0 14 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 5l3 3 7-6"/></svg>':''}
        </span>
      </li>`;
    }).join('');
    const title=!online&&run.team.length>1?'P'+(seat+1)+' · ':'';
    return `<section class="daily-calendar" aria-label="${title}Daily scores on this device">
      <div class="daily-week-nav">
        <button data-course="week-prev" aria-describedby="daily-week-range" aria-label="Previous week" ${log.weekOffset===calendarWeeks-1?'disabled':''}><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M13 4l-6 6 6 6"/></svg></button>
        <div id="daily-week-range" aria-live="polite" aria-atomic="true"><strong>${label(start)} – ${label(start+6)}</strong>
          <span>${title}Goals beaten · ${wins} / 7</span></div>
        <button data-course="week-next" aria-describedby="daily-week-range" aria-label="Next week" ${log.weekOffset===0?'disabled':''}><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M7 4l6 6-6 6"/></svg></button>
      </div>
      <ol class="daily-week" role="list" aria-label="Best hits by day">${cells}</ol>
    </section>`;
  }
  // Keep the most recent day's ghost in the v31 location. Older days only
  // need scores. Rejoining a room with a different UTC day can revisit one.
  function dailyScores(entry,withGhost=false){
    if(!validDay(entry?.day)||!Array.isArray(entry.seats))return;
    const seats=entry.seats.slice(0,4).map(row=>{
      if(!validScore(row)||row.attempts>63)return null;
      return withGhost&&validTrack(row)?row:{hits:row.hits,attempts:row.attempts};
    });
    return {day:entry.day,seats};
  }
  function rotateDaily(log,day){
    if(log.daily?.day===day)return;
    const next=log.history.find(item=>item.day===day);
    log.history=log.history.filter(item=>item.day!==day);
    if(log.daily)log.history.unshift(dailyScores(log.daily));
    log.history=log.history.slice(0,calendarWeeks*7-1);
    log.daily=next??{day,seats:[]};
  }
  function ghostLog(){
    const owner=kotatoAccount.checkpointOwner;
    if(logbook?.owner===owner)return logbook;
    race=null;
    const log=logbook={owner,on:true,tracks:[],results:[],history:[],weekOffset:0,temporary:owner==='guest'};
    if(!log.temporary)try{
      const saved=JSON.parse(localStorage.getItem('kotato-ghost-v1-'+owner));
      log.on=saved?.on!==false;
      if(Array.isArray(saved?.tracks))log.tracks=saved.tracks.slice(0,maxTracks).filter(validTrack);
      log.daily=dailyScores(saved?.daily,true);
      if(Array.isArray(saved?.history))log.history=saved.history.slice(0,calendarWeeks*7-1)
        .map(item=>dailyScores(item)).filter(item=>item&&item.day!==log.daily?.day);
    }catch{}
    return log;
  }
  function saveGhosts(log){
    if(log.owner==='guest')return;
    try{
      localStorage.setItem('kotato-ghost-v1-'+log.owner,JSON.stringify({on:log.on,tracks:log.tracks,daily:log.daily,history:log.history}));
      log.temporary=false;
    }catch{log.temporary=true;}
  }
  function racers(log){
    const local=online?.role==='guest'?myMarketSeat():0;
    const {mode:kind,seed,day,version}=courseSetup();
    return run.team.flatMap((p,i)=>{
      if(p.eliminated||p.hp<=0||(online&&i!==local))return [];
      if(kind==='daily'){
        const record=dailyBest(log,day,i);
        return [{i,key:'daily',day,best:record?.frames?record:null,frames:[]}];
      }
      // Seat and party size fix the start position. A different potato, item
      // or upgrade gets its own time trial, even with the same gun equipped.
      const gear=kind==='challenge'?[]:[p.profile.name,snapshot(p,false)];
      const key=JSON.stringify([run.team.length,i,...gear,...(seed?[kind,seed]:[]),...(version===31?[31]:[])]);
      return [{i,key,best:log.tracks.find(track=>track.key===key),frames:[]}];
    });
  }
  function ghostControls(log){
    const daily=courseSetup().mode==='daily';
    const records=log.on?racers(log).filter(r=>r.best).map(({i,best})=>
      `${!online&&run.team.length>1?'P'+(i+1)+' ':''}Best · ${best.hits} ${best.hits===1?'hit':'hits'} · ${accuracy(best.hits,best.attempts)}%`):[];
    const summary=daily?(!log.on?'Ghost paused. Scores still count.':
      (records.length?'Race your daily best.':'Finish a round to record your ghost.')+(log.temporary?' This visit only.':'')):
      !log.on?'Recording and playback paused.':records.length?
      records.join('  /  ')+(log.temporary?' · This visit only':''):
      `Race your best for this build ${log.temporary?'this visit':'on this device'}. More hits win. Accuracy breaks ties.`;
    return `<div class="ghost-controls"><button data-course="ghost" aria-pressed="${log.on}">Ghost ${log.on?'on':'off'}</button>
      <small>${summary}</small></div>`;
  }

  // Sample positions relative to the target board on the simulation clock.
  // Guests sample confirmed coordinates whenever a new host frame arrives.
  function trackGhosts(){
    const {center,elapsed}=run.course;
    const id=run.enemies[0]?.id;
    if(!race||race.id!==id||elapsed<race.time){
      const log=ghostLog();
      race={id,time:0,owner:log.owner,runners:log.on?racers(log):[],full:elapsed<1};
      log.results=[];
    }
    if(elapsed-race.time>2)race.full=false;
    race.time=elapsed;
    const frame=Math.min(lastFrame,Math.floor(elapsed*frequency));
    for(const {i,frames} of race.runners){
      if(frames.length>frame*3)continue;
      const p=run.team[i];
      if(!p)continue;
      const x=Math.round((p.targetX??p.x)-center.x),y=Math.round((p.targetY??p.y)-center.y);
      const {hits}=score(p);
      while(frames.length<=frame*3)frames.push(x,y,hits);
    }
  }
  function finishGhosts(log){
    if(!run.courseScores)log.results=[];
    const round=race;
    race=null;
    if(run.courseScores&&courseSetup().mode==='daily'){
      // A final room score is enough to keep the result. Only save a path
      // when the client also received the whole round with recording enabled.
      let changed=false;
      for(const {i,day} of racers(log)){
        const row=run.courseScores[i];
        if(!validScore(row)||row.attempts>63)continue;
        const {hits,attempts}=row,record=dailyBest(log,day,i);
        const delta=hits-(record?.hits??0);
        const faster=!record||delta>0||(!delta&&attempts<record.attempts);
        const entry=round?.owner===log.owner?round.runners.find(r=>r.day===day&&r.i===i):null;
        if(round)log.results[i]=!record?'First daily score':faster?'New daily best'+(delta?' · +'+delta:''):
          delta?(-delta)+' behind daily best':'Matched daily hits';
        if(!faster&&(delta||attempts!==record.attempts||record.frames))continue;
        const track={hits,attempts,key:'daily'};
        if(log.on&&entry?.frames.length&&round.full&&round.time>=courseLength-2){
          const {frames}=entry;
          while(frames.length<=lastFrame*3)frames.push(frames.at(-3),frames.at(-2),hits);
          frames[lastFrame*3+2]=hits;
          track.frames=frames;
          if(!validTrack(track))delete track.frames;
        }
        if(!faster&&!track.frames)continue;
        rotateDaily(log,day);
        log.daily.seats[dailySlot(i)]=track;
        changed=true;
      }
      if(changed)saveGhosts(log);
      return;
    }
    if(!round||!run.courseScores||!log.on||round.owner!==log.owner)return;
    let changed=false;
    for(const {i,key,best,frames} of round.runners){
      const row=run.courseScores[i];
      if(!validScore(row))continue;
      const {hits,attempts}=row;
      if(!round.full||round.time<courseLength-2){
        log.results[i]='No replay · incomplete round';
        continue;
      }
      // A guest can miss the last few network frames. Hold its last known
      // position and include any trailing hits counted at the buzzer.
      while(frames.length<=lastFrame*3)frames.push(frames.at(-3),frames.at(-2),hits);
      frames[lastFrame*3+2]=hits;
      const track={key,hits,attempts,frames};
      if(!validTrack(track))continue;
      const delta=best?hits-best.hits:0;
      const faster=!best||delta>0||(!delta&&hits>0&&attempts<best.attempts);
      const margin=!best?'':delta?` · ${delta>0?'+':''}${delta} ${Math.abs(delta)===1?'hit':'hits'}`:
        hits>0&&attempts!==best.attempts?(faster?' · Better accuracy':' · Lower accuracy'):' · Tie';
      if(faster){
        log.tracks=[track,...log.tracks.filter(t=>t.key!==key)].slice(0,maxTracks);
        changed=true;
      }
      log.results[i]=(!best?'First ghost':faster?'New best':'Against ghost')+margin;
    }
    if(changed)saveGhosts(log);
  }
  function ghostPace(){
    const frame=Math.min(lastFrame,Math.floor(run.course.elapsed*frequency));
    const split=[];
    for(const {i,best} of race?.runners??[]){
      if(!best||!run.team[i])continue;
      const ghost=best.frames[frame*3+2],lead=score(run.team[i]).hits-ghost;
      const who=run.team.length>1&&!online?'P'+(i+1):'Ghost '+ghost;
      split.push(who+' · '+(lead===0?'Even':(lead>0?'+':'')+lead));
    }
    return split.join('  /  ');
  }
  function drawGhosts(g){
    const t=Math.min(lastFrame,run.course.elapsed*frequency),n=Math.floor(t),f=t-n;
    for(const {i,best} of race?.runners??[]){
      if(!best||!run.team[i])continue;
      const data=best.frames,a=n*3,b=Math.min(lastFrame,n+1)*3;
      const x=data[a]+(data[b]-data[a])*f,y=data[a+1]+(data[b+1]-data[a+1])*f;
      const color=i&&!online?'#deaaff':'#78efeb';
      g.save();
      for(let j=1;j<=Math.min(4,n);j++){
        g.globalAlpha=.6-.12*j;
        ellipse(g,color,data[a-3*j],data[a-3*j+1],5-j,5-j);
      }
      g.translate(x,y);
      g.globalAlpha=.48;
      const p=run.team[i],stride=t*2.5;
      drawAvatarLimbs(g,p.profile,stride);
      drawBody(g,p.profile,stride);
      g.globalAlpha=.2;
      ellipse(g,color,0,0,31,31);
      g.globalAlpha=.86;
      g.lineWidth=2;g.strokeStyle=color;g.setLineDash?.([5,5]);
      g.beginPath();g.arc(0,0,36,0,Math.PI*2);g.stroke();
      g.font='bold 11px Consolas, monospace';g.textAlign='center';
      g.fillStyle=color;
      g.fillText(run.team.length>1&&!online?'P'+(i+1)+' GHOST':'GHOST',0,-41);
      g.restore();
    }
  }

  function courseCard(){
    const log=ghostLog();
    finishGhosts(log);
    const {mode:kind,goal,day}=courseSetup(),daily=kind==='daily';
    if(!daily||log.viewDay!==day||log.roundId!==run.serial){
      log.weekOffset=0;
      log.viewDay=day;
      log.roundId=run.serial;
    }
    const waiting=guestsShopping().length,guest=online?.role==='guest';
    const blocked=guest?'Host starts when ready':waiting?`Waiting for ${waiting}`:run.trades?.length?'Finish trades first':'';
    const results=(run.courseScores??[]).map((row,i)=>{
      if(!row)return '';
      const player=run.team[i];
      const outcome=!fixedGear(kind)?'':row.hits>goal?(daily?'Daily goal beaten':'Challenge beaten')+' · +'+(row.hits-goal):
        row.hits===goal?'Matched the score':(goal-row.hits)+' short of a tie';
      return `<div class="course-score"><strong>P${i+1} · ${safe(player.nickname||player.profile.name)}</strong>
        <span>${row.hits} / ${row.attempts} hits</span><b>${row.attempts?row.percent+'%':'—'}</b>
        ${outcome?`<small class="course-outcome">${outcome}</small>`:''}
        ${(daily||log.on)&&log.results[i]?`<small class="ghost-result">${log.results[i]}</small>`:''}</div>
        ${fixedGear(kind)?'':globalThis.kotatoCharts?.courseCompare?.(row,i)??''}`;
    }).join('');
    return `<section class="target-course">
      <div class="course-copy"><strong>Moving targets · ${courseLength}s</strong>
        <small>${kind==='classic'?'Tap a bullseye to focus fire.':'Watch for sudden reversals.'} All three speed up every 10s.</small></div>
      ${courseControls(guest,log)}
      <button data-course="start" ${blocked?'disabled':''}>${blocked||(daily&&day!==utcDay()?'Today’s course':results?'Try again':'Start course')}</button>
      ${ghostControls(log)}
      ${results?`<div class="course-results" role="status">${results}</div>`:''}
    </section>`;
  }
  function clearField(){
    for(const key of ['enemies','shots','warnings','drops','particles','effects','props','hazards','scorches'])run[key]=[];
  }
  function startCourse(){
    if(mode!=='market'||!isPractice()||!run.practiceReady||online?.role==='guest'||
       guestsShopping().length||run.trades?.length||!run.team.some(p=>!p.eliminated&&p.hp>0))return;
    const center={x:world.w/2,y:world.h/2};
    // Crossing midnight never changes a round in progress. Refresh the next
    // attempt here and let online guests confirm the new route first.
    if(courseSetup().mode==='daily'&&courseSetup().day!==utcDay()){
      chooseCourse('daily');
      if(guestsShopping().length)return;
    }
    const {mode:kind,seed,goal,version}=courseSetup();
    const challenge=fixedGear(kind);
    // Keep the training wave, its shop and earlier combat totals intact.
    const stats=challenge?null:run.team.map(p=>({hp:p.hp,weaponAccuracy:p.weaponAccuracy,weaponDamage:p.weaponDamage,
      damageDealt:p.damageDealt,partialAccuracy:p.partialAccuracy}));
    run.course={center,elapsed:0,map:run.config.map,stats,seed,challenge,goal,previous:run.courseScores?.map(row=>row?.byWeapon)};
    if(challenge){
      // A separate team keeps modifiers, upgrades and training gear out of the
      // trial. Retain the bench in the host snapshot so a reconnect restores it.
      run.course.bench=run.team;
      run.course.difficulty=run.config.difficulty;
      run.config.difficulty=1;
      run.team=run.team.map((p,i)=>{
        if(p.eliminated||p.hp<=0)return p;
        const fighter=createPlayer({profile:classes[0],weapon:weapons[0]},i);
        return Object.assign(fighter,{peer:p.peer,nickname:p.nickname,crit:0,eliminated:false});
      });
    }
    delete run.courseScores;
    run.config.map=0;
    run.time=courseLength;
    run.bossPending=run.twinPending=false;
    run.waveEvent=null;
    clearField();
    paintFloor();
    globalThis.kotatoWorld?.startWave();
    run.team.forEach((p,i)=>{
      if(p.eliminated||p.hp<=0)return;
      Object.assign(p,{x:center.x+(challenge?0:(i-(run.team.length-1)/2)*64),y:center.y+(version===31?-150:65),focusId:0,slowTime:0,
        weaponAccuracy:{},weaponDamage:{},damageDealt:0,partialAccuracy:false});
      p.kit.forEach((slot,j)=>Object.assign(slot,{fireIn:j*.08,heat:0,flash:0}));
    });
    run.enemies=lanes.map((_,lane)=>({courseTarget:true,lane,id:++run.serial,type:'crawler',seed:lane,
      hp:10000,maxHp:10000,r:21,speed:0,face:0,hit:0,spawnMark:0}));
    stepCourse(0);
    show('play');
  }
  function stepCourse(dt){
    const {center,seed}=run.course;
    const t=run.course.elapsed+=dt;
    // Integrate the speed changes so the disks never jump between phases.
    const phase=t*.89+Math.max(0,t-10)*.56+Math.max(0,t-20)*.61;
    for(const e of run.enemies){
      e.x=center.x+(seed?kotatoTargets.x(seed,e.lane,t):220*Math.sin(phase+e.lane*2*Math.PI/3));
      e.y=center.y+(e.lane-1)*110;
    }
    for(const p of run.team){
      p.x=minmax(p.x,center.x-264,center.x+264);
      p.y=minmax(p.y,center.y-163,center.y+163);
    }
    trackGhosts();
  }
  function finishCourse(){
    // Stop firing at the buzzer, then let the last rounds reach the targets.
    if(run.course.elapsed<courseLength+1.5&&run.shots.some(s=>s.pendingHit))return;
    run.courseScores=run.team.map((p,i)=>{
      if(p.eliminated||p.hp<=0)return null;
      const result=score(p);
      result.byWeapon=globalThis.kotatoCharts?.courseRows?.(p,run.course.previous?.[i]??[]);
      return result;
    });
    returnToBench();
  }
  function returnToBench(){
    if(run.course.challenge){
      run.team=run.course.bench;
      run.config.difficulty=run.course.difficulty;
    }
    run.team.forEach((p,i)=>{
      if(p.eliminated||p.hp<=0)return;
      if(run.course.stats)Object.assign(p,run.course.stats[i],{turret:null});
      p.focusId=0;p.marketReady=false;
    });
    run.config.map=run.course.map;
    delete run.course;
    clearField();
    paintFloor();
    show('market');
  }
  function courseHud(player,partner){
    if(online?.role==='guest')trackGhosts();
    const stage=run.time>20?'Glide':run.time>10?'Sprint':run.time>0?'Blitz':'Last shots';
    const label=courseSetup().mode==='daily'?'DAILY '+run.course.goal:run.course.challenge?'GOAL '+run.course.goal:run.course.seed?'SHUFFLE':'TARGETS';
    $('wave').textContent=`${label} · ${stage.toUpperCase()}`;
    if($('wave-threat')){
      $('wave-threat').textContent=ghostPace()||'Tap a bullseye to focus';
      $('wave-threat').title='Move closer to land more hits.';
    }
    if($('wave-progress'))$('wave-progress').style.width=`${100*run.time/courseLength}%`;
    const {percent,hits,attempts}=score(player);
    $('hp-label').textContent=partner?'P1 HITS':'HITS';
    $('hp').textContent=`${hits} / ${attempts}`;
    $('health').style.width=`${percent}%`;
    $('xp-label').textContent=partner?'P1 ACCURACY':'ACCURACY';
    $('xp-count').textContent=attempts?percent+'%':'—';
    $('xp').style.width=`${percent}%`;
    if(partner){
      const other=score(partner);
      $('hp2').textContent=`P2 ${other.hits} / ${other.attempts} · ${other.percent}%`;
      $('health2').style.width=`${other.percent}%`;
    }
  }
  function drawCourse(g){
    const {x,y}=run.course.center;
    g.save();
    g.translate(x,y);
    box(g,'#161a16bd',-291,-190,582,380);
    for(const side of [-1,1]){
      box(g,'#b9a877',-290,side*188,580,2);
      box(g,'#b9a877',side*289,-188,2,378);
      for(let i=-264;i<=264;i+=22)box(g,'#b9a87788',i,side*188,2,-side*(i%88===0?13:6));
    }
    lanes.forEach((color,i)=>{
      const y=(i-1)*110+20;
      box(g,'#100f0cb0',-244,y,488,7);
      box(g,'#85765f',-244,y+1,488,1.5);
      for(const side of [-1,1]){
        box(g,'#211e19',side*244-5,y-6,10,17);
        box(g,color,side*244-3,y-4,6,11);
      }
    });
    drawGhosts(g);
    g.restore();
  }
  function drawTarget(g,e){
    const color=lanes[e.lane];
    g.save();
    g.translate(e.x,e.y);
    ellipse(g,'#0e0c0abd',0,24,24,5);
    box(g,'#151511',-14,15,28,10);
    box(g,'#97866e',-12,18,24,4);
    ellipse(g,'#19140f',0,1,24,24);
    ellipse(g,'#826345',0,2,21,21);
    for(const [r,c] of [[21,'#e9b776'],[19,'#33251f'],[17,color],[12,'#fff4d4'],[7,color],[3,'#30201b']]){
      ellipse(g,c,0,-1,r,r);
    }
    if(e.hit>0){
      g.globalAlpha=Math.min(1,e.hit*7);
      ellipse(g,'#fff8db',0,-1,21,21);
    }
    g.restore();
  }
  return {markup,handle,change,apply,track,tiers,courseCard,stepCourse,finishCourse,courseHud,drawCourse,drawTarget};
})();
