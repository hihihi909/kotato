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
  return {markup,handle,change,apply,track,tiers};
})();
