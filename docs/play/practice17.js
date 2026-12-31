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
  function score(p) {
    const counts=Object.values(p.weaponAccuracy??{});
    const attempts=sum(counts.map(row=>row[0])),hits=sum(counts.map(row=>row[1]));
    const percent=attempts?Math.min(hits===attempts?100:99,Math.round(100*hits/attempts)):0;
    return {attempts,hits,percent};
  }
  const courseLength=30;
  const lanes=['#ed6951','#ffbe55','#88cbb8'];
  function courseCard(){
    const waiting=guestsShopping().length,guest=online?.role==='guest';
    const blocked=guest?'Host starts when ready':waiting?`Waiting for ${waiting}`:run.trades?.length?'Finish trades first':'';
    const results=(run.courseScores??[]).map((row,i)=>{
      if(!row)return '';
      const player=run.team[i];
      return `<div class="course-score"><strong>P${i+1} · ${safe(player.nickname||player.profile.name)}</strong>
        <span>${row.hits} / ${row.attempts} hits</span><b>${row.attempts?row.percent+'%':'—'}</b></div>`;
    }).join('');
    return `<section class="target-course">
      <div class="course-copy"><strong>Moving targets · ${courseLength}s</strong>
        <small>Tap a bullseye to focus fire. All three speed up every 10s.</small></div>
      <button data-course="start" ${blocked?'disabled':''}>${blocked||(results?'Try again':'Start course')}</button>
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
    // Keep the training wave, its shop and earlier combat totals intact.
    const stats=run.team.map(p=>({hp:p.hp,weaponAccuracy:p.weaponAccuracy,weaponDamage:p.weaponDamage,
      damageDealt:p.damageDealt,partialAccuracy:p.partialAccuracy}));
    run.course={center,elapsed:0,map:run.config.map,stats};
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
      Object.assign(p,{x:center.x+(i-(run.team.length-1)/2)*64,y:center.y+65,focusId:0,slowTime:0,
        weaponAccuracy:{},weaponDamage:{},damageDealt:0,partialAccuracy:false});
      p.kit.forEach((slot,j)=>Object.assign(slot,{fireIn:j*.08,heat:0,flash:0}));
    });
    run.enemies=lanes.map((_,lane)=>({courseTarget:true,lane,id:++run.serial,type:'crawler',seed:lane,
      hp:10000,maxHp:10000,r:21,speed:0,face:0,hit:0,spawnMark:0}));
    stepCourse(0);
    show('play');
  }
  function stepCourse(dt){
    const {center}=run.course;
    const t=run.course.elapsed+=dt;
    // Integrate the speed changes so the disks never jump between phases.
    const phase=t*.89+Math.max(0,t-10)*.56+Math.max(0,t-20)*.61;
    for(const e of run.enemies){
      e.x=center.x+220*Math.sin(phase+e.lane*2*Math.PI/3);
      e.y=center.y+(e.lane-1)*110;
    }
    for(const p of run.team){
      p.x=minmax(p.x,center.x-264,center.x+264);
      p.y=minmax(p.y,center.y-163,center.y+163);
    }
  }
  function finishCourse(){
    // Stop firing at the buzzer, then let the last rounds reach the targets.
    if(run.course.elapsed<courseLength+1.5&&run.shots.some(s=>s.pendingHit))return;
    run.courseScores=run.team.map((p,i)=>{
      if(p.eliminated||p.hp<=0)return null;
      const result=score(p);
      Object.assign(p,run.course.stats[i],{focusId:0,marketReady:false,turret:null});
      return result;
    });
    run.config.map=run.course.map;
    delete run.course;
    clearField();
    paintFloor();
    show('market');
  }
  function courseHud(player,partner){
    const stage=run.time>20?'Glide':run.time>10?'Sprint':run.time>0?'Blitz':'Last shots';
    $('wave').textContent=`TARGETS · ${stage.toUpperCase()}`;
    if($('wave-threat')){
      $('wave-threat').textContent='Tap a bullseye to focus';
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
