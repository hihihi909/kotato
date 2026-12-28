'use strict';

// Permanent progress lives in the account. An interrupted local battle stays
// with the browser that played it, separate from the online room ticket.
globalThis.kotatoJourney = (() => {
  const thresholds = [0, 40, 125, 300, 600, 1000];
  const finishes = [
    ['Plain', '#d2cdb2', 1], ['Copper wings', '#e89259', 2],
    ['Jade laurel', '#91da83', 3], ['Ember crest', '#ff6546', 5],
    ['Amethyst', '#ce9bff'], ['Frost ring', '#83dcff'], ['Sun crown', '#ffcd53']
  ];
  const goals = [
    ['Clear 3 waves', 'waves', 3], ['Defeat 45 monsters', 'kills', 45],
    ['Reach level 6', 'level', 6], ['Defeat 75 monsters', 'kills', 75],
    ['Clear 5 waves', 'waves', 5], ['Reach level 8', 'level', 8],
    ['Defeat 60 monsters', 'kills', 60]
  ];
  const number = n => Math.max(0,Math.floor(Number(n)||0));
  const indexOf = p => classes.findIndex(c=>c.name===p.profile.name);
  const xp = i => number(save.mastery?.[i]);
  const level = i => thresholds.filter(n=>n<=xp(i)).length;
  const open = i => !!classes[i] && (!classes[i].opens || classes[i].opens(save));
  const unlocked = (i,id) => id>=7 ? globalThis.kotatoForge?.unlocked(i,id) :
    finishes[id] && (id<4 ? level(i)>=finishes[id][2] : !!(save.rewardMask & (1<<id)));
  const chosen = i => unlocked(i,save.cosmetics?.[i]) ? save.cosmetics[i] : 0;
  const dayId = () => Math.floor(Date.now()/86400000);
  let selected=0, selectedBackup=null, history=null, backupPage=0, lastResult='', checkpointWarning='';
  const stages = ['play','pause','market','upgrade'];

  function daily() {
    const d = dayId();
    const [text,field,goal] = goals[d%goals.length];
    const score = save.dailyDay===d ? Math.min(number(save.dailyScore),goal) : 0;
    const reward = 4+d%3;
    return {d,text,field,goal,score,reward,done:score>=goal};
  }

  function trackDaily(ending=false) {
    if(globalThis.isUnrankedRoom?.())return false;
    const task = daily();
    if (task.done || !isSurvival() || !run.team.length) return false;
    const p = online?.role==='guest' ? run.team.find(player=>player.peer===online.id) : run.team[0];
    if(!p)return false;
    const current = task.field==='level' ? run.level : task.field==='kills' ?
      (online ? p.kills : run.kills) : Math.max(run.wave,p.survivedWaves||0);
    const score = Math.min(number(current),task.goal);
    if (score<=task.score) return false;
    save.dailyDay=task.d;
    save.dailyScore=score;
    if(score===task.goal){
      save.rewardMask = (save.rewardMask||0)|(1<<task.reward);
      run.dailyReward = task.reward;
    }
    if (!ending) persist();
    return true;
  }

  function finish(seat) {
    trackDaily(true);
    const players = online ? [run.team[seat]] : run.team;
    const lines=[];
    const points={...save.mastery};
    for(const p of players){
      if(!p)continue;
      const i=indexOf(p);
      if (i<0) continue;
      const gain=number(p.kills)+number(p.survivedWaves)*10;
      if(!gain)continue;
      points[i]=number(points[i])+gain;
      lines.push(classes[i].name+' +'+gain+' mastery XP');
    }
    save.mastery=points;
    if (run.dailyReward && finishes[run.dailyReward]) lines.push('Daily reward · '+finishes[run.dailyReward][0]);
    lastResult=lines.join(' · ');
    if (!online) {
      try { localStorage.removeItem(checkpointKey()); } catch {}
    }
  }

  function drawStyle(g,id,now=0) {
    if(id>=7)return globalThis.kotatoForge?.ornament(g,id,now);
    if (!id || !finishes[id]) return;
    const tone=finishes[id][1];
    g.save();
    g.lineJoin='round';
    g.strokeStyle='#211a14';
    function shape(pts,color=tone) {
      g.fillStyle=color;g.lineWidth=1.35;g.beginPath();
      pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
      g.closePath();g.fill();g.stroke();
    }
    // The ornaments frame the silhouette. Armor, hands and face stay visible.
    if (id===1 || id===2) {
      for (const side of [-1,1]) {
        g.save();g.scale(side,1);
        if(id===1) {
          for(let i=0;i<3;i++)shape([[19,0+i*5],[36-i*2,-9+i*7],[32-i*2,-2+i*7],[19,6+i*4]]);
        } else {
          for(let i=0;i<5;i++){
            g.save();g.rotate(.66-i*.32);
            shape([[20,2],[26,-7],[29,-9],[28,-2],[24,4]],i%2?'#4da864':tone);
            g.restore();
          }
        }
        g.restore();
      }
    } else if(id===3 || id===6) {
      shape([[-16,-17],[-19,-30],[-9,-24],[-5,-33],[0,-26],[7,-34],[10,-24],[19,-30],[15,-17],[0,-20]]);
      shape([[-15,-21],[0,-24],[15,-21],[14,-16],[0,-18],[-14,-16]],id===3?'#942b28':'#c48827');
      shape([[-4,-21],[0,-26],[4,-21],[0,-16]],id===3?'#ffe065':'#fffaaf');
    } else {
      g.rotate(save.effects?now*.00055:0);
      g.strokeStyle=tone;g.lineWidth=1.4;
      const n=id===4?4:6;
      for(let i=0;i<n;i++){
        g.rotate(fullCircle/n);
        if(id===5){g.beginPath();g.arc(0,0,27,.15,.9);g.stroke();}
        g.save();g.strokeStyle='#1c212e';
        shape([[24,0],[29,-3],[35,0],[29,3]]);
        ellipse(g,'#fff7d7',29,0,1.4,1.4);g.restore();
      }
    }
    g.restore();
  }

  const meter = (value,total) => `<progress class="progress-track" max="${total}" value="${Math.min(value,total)}"></progress>`;
  function mastery() {
    if(!open(selected))selected=0;
    const i=selected,c=classes[i],rank=level(i),next=thresholds[rank];
    panel.innerHTML=`<div class="journey-head"><div><span class="eyebrow">Character collection</span><h2>Mastery</h2></div>
      <button data-command="title">Back</button></div>
      <div class="mastery-wrap"><section class="mastery-preview">
      <canvas width="360" height="288" data-portrait="${i}" aria-label="${c.name}"></canvas>
      <h3>${c.name}</h3><strong>Rank ${rank} · ${xp(i)}${next?' / '+next:''} XP</strong>
      ${meter(next?xp(i)-thresholds[rank-1]:1,next?next-thresholds[rank-1]:1)}
      <p>Finish a run to earn 1 XP per kill and 10 per wave survived with this potato.</p>
      <label>Character<select data-mastery-select>${classes.map((item,k)=>`<option value="${k}" ${k===i?'selected':''} ${open(k)?'':'disabled'}>${item.name} · ${open(k)?'Rank '+level(k):'Locked'}</option>`).join('')}</select></label>
      </section>
      ${globalThis.kotatoForge?.collection(i,chosen(i))??''}
      <section class="style-list"><h3>Cosmetics</h3>
        ${finishes.map(([name,tint,required],id)=>`<button data-style="${id}" aria-pressed="${chosen(i)===id}" ${unlocked(i,id)?'':'disabled'}>
          <i style="--stone:${tint}"></i><b>${name}</b><small>${chosen(i)===id?'Equipped':unlocked(i,id)?'Equip':required?'Rank '+required:'Daily challenge'}</small></button>`).join('')}
        <button data-command="daily">Today’s challenge</button>
      </section></div>`;
    drawPortraits();
  }

  function challenge() {
    const t=daily();
    const date=new Date(t.d*86400000).toLocaleDateString('en',{month:'short',day:'numeric',timeZone:'UTC'});
    panel.innerHTML=`<span class="eyebrow">Daily challenge · ${date} UTC</span>
      <h2>${t.text}</h2><p>In one Campaign or Endless run. Solo and co-op both count. A new challenge arrives at midnight UTC.</p>
      <div class="daily-medal"><canvas width="240" height="194" data-portrait="0" data-style-preview="${t.reward}" aria-hidden="true"></canvas>
      <div><small>Permanent cosmetic</small><h3>${finishes[t.reward][0]}</h3>
      <b>${t.done?'Completed':t.score+' / '+t.goal}</b>${meter(t.score,t.goal)}</div></div>
      <p>${t.done?'Equip this reward on any unlocked character in Mastery.':(save.rewardMask & (1<<t.reward))?'You already own this reward. Beat today’s goal for the challenge.':'Progress is automatic. A clear or defeat records your best attempt.'}</p>
      <div class="journey-actions"><button class="primary" data-command="daily-start">Play campaign</button><button data-command="mastery">Mastery</button><button data-command="title">Back</button></div>`;
    drawPortraits();
  }

  const checkpointKey=()=> 'kotato-local-run-v1-'+kotatoAccount.checkpointOwner;
  function checkpoint() {
    if(online || (typeof isPractice==='function' && isPractice()) || !stages.includes(mode) || !run?.team?.length || run.team.some(p=>p.peer)) return;
    try {
      const state={v:1,mode,shopSeat,upgradeSeat,inspectedSlot,
        run:{...run,particles:[],effects:[],scorches:[]},at:Date.now(),
        loadouts:loadouts.map(({profile,weapon,cosmetic})=>({character:classes.indexOf(profile),arm:weapons.indexOf(weapon),cosmetic}))};
      localStorage.setItem(checkpointKey(),JSON.stringify(state));
      checkpointWarning='';
    } catch { checkpointWarning='Device storage unavailable. Keep the game open to continue.'; }
  }

  function readCheckpoint() {
    try {
      const snapshot=JSON.parse(localStorage.getItem(checkpointKey()));
      if(snapshot?.v!==1 || !stages.includes(snapshot.mode))return null;
      const game=snapshot.run;
      if(!Number.isSafeInteger(game.wave)||game.wave<0||!game.config||!Number.isFinite(game.time)||
        ![1,2].includes(game.team.length)||!game.team.every(p=>!p.peer && indexOf(p)>=0 &&
        Array.isArray(p.kit)&&p.kit.every(slot=>weapons[slot.id])))return null;
      return snapshot;
    } catch { return null; }
  }

  function resumeLocal() {
    if(online)return;
    const snap=readCheckpoint();
    if(!snap){show('title');return;}
    run=snap.run;
    run.config=normalizeConfig(run.config);
    if(!run.weekly)Object.assign(options,run.config);
    playerCount=run.team.length;setupPlayer=0;onlineIntent='';joining='';
    shopSeat=snap.shopSeat||0;upgradeSeat=snap.upgradeSeat||0;inspectedSlot=snap.inspectedSlot||0;tradeDraft={};
    loadouts=run.team.map((p,i)=>{
      const orig=snap.loadouts?.[i];
      p.profile=classes[indexOf(p)];
      p.weapon=weapons[orig?.arm] || weapons[p.kit[0]?.id] || weapons[0];
      return {profile:p.profile,weapon:p.weapon,cosmetic:p.cosmetic||0};
    });
    paintFloor();
    show(snap.mode==='play'?'pause':snap.mode);
  }

  function resumeCard(){
    const snapshot=readCheckpoint();
    if(!snapshot)return '';
    const state=snapshot.run;
    return `<button data-command="continue-run" class="continue-card"><b>Continue run</b><small>${state.weekly?'Weekly Cup':state.team.length>1?'Local co-op':state.team[0].profile.name} · Wave ${state.wave+1}</small></button>`;
  }

  function chooseRun(count) {
    if(readCheckpoint()){
      show('replace-run');
      panel.innerHTML=`<span class="eyebrow">Local checkpoint</span><h2>Start a new run?</h2>
        <p>Your current checkpoint will be replaced when the new battle starts.</p>
        <div class="journey-actions">${resumeCard()}<button data-new-count="${count}">New run</button><button data-command="title">Back</button></div>`;
      return;
    }
    setup(count);
  }

  const saveTime=b=>safe(new Date(b.created).toLocaleString(undefined,{
    year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'
  }));
  const saveKind=b=>b.beforeRestore?'Before restore':b.manual?'Manual':'Automatic';
  const saveStats=b=>`Wave ${number(b.wave)} · Level ${number(b.level)} · ${number(b.totalKills).toLocaleString()} kills`;
  function saveDetails(label,b) {
    const options=b.builds===undefined?'':`<small>${number(b.builds)} Practice builds · Sound ${b.sound?'on':'off'} · ${b.wide?'Wide':'Close'} camera · ${b.effects?'Full':'Reduced'} effects</small>`;
    return `<div class="save-preview"><strong>${label}</strong><span>${saveStats(b)}</span>${options}</div>`;
  }
  async function backups(op='list',id,revision) {
    const page=++backupPage;
    history=selectedBackup=null;
    panel.innerHTML=`<div class="journey-head"><div><span class="eyebrow">Account</span><h2>Cloud save history</h2></div>
      <button data-command="settings">Back</button></div><div class="backup-list" id="saved-versions"></div>`;
    const region=$('saved-versions');
    if (!kotatoAccount.signedIn) { region.textContent='Sign in to see your cloud saves.';return; }
    region.innerHTML=`<p role="status">${op==='recover'?'Restoring your save…':op==='create'?'Saving a copy…':op==='favorite'?'Protecting your save…':op==='unfavorite'?'Removing protection…':'Syncing saves…'}</p>`;
    let notice='';
    try {
      if(op!=='list'){
        await kotatoAccount.backups(op,id,revision);
        if(page!==backupPage || mode!=='backups')return;
        notice=op==='recover'?'Restored your settings and kept your highest records.':op==='favorite'?'Favorite protected from replacement.':op==='unfavorite'?'Protection removed. This save can rotate out.':'Manual save created.';
      }
      const data=await kotatoAccount.backups('list');
      if(page!==backupPage || mode!=='backups')return;
      history=data;
      const manual=data.backups.filter(b=>b.manual&&!b.beforeRestore);
      const starred=data.backups.filter(b=>b.favorite);
      const remaining=data.backups.filter(b=>!b.favorite);
      const allManual=manual.length>=3&&manual.every(b=>b.favorite);
      const rows=items=>items.map(b=>`<button class="save-slot" data-backup-id="${safe(b.id)}" data-kind="${b.beforeRestore?'safety':b.manual?'manual':'auto'}" data-star="${!!b.favorite}">
        <b>${b.favorite?'<span class="save-star" aria-label="Protected favorite">★</span> ':''}${saveKind(b)}</b><time>${saveTime(b)}</time><small>${saveStats(b)}</small></button>`).join('');
      const limits=data.current?'12 automatic saves, 3 manual saves and 3 copies from before restores':'5 automatic and 3 manual saves';
      region.innerHTML=`${notice?`<strong class="save-notice" role="status">${notice}</strong>`:''}
        ${data.current?saveDetails('Current cloud save',data.current):''}
        <button class="primary" data-backup-create ${allManual?'disabled':''}>Back up now · ${manual.length}/3 manual</button>
        ${allManual?'<strong class="save-notice">Unstar a manual save to free a replacement slot.</strong>':''}
        <p>Kotato keeps up to ${limits}. Active runs stay on this device.</p>
        ${data.backups.length?'<span class="eyebrow">Select a save to preview · Local time</span>':'<p>Your first cloud update will appear here.</p>'}
        ${data.favoriteLimit?`<div class="favorites-head"><strong>★ Protected favorites</strong><b>${starred.length} / ${number(data.favoriteLimit)}</b></div>
          ${starred.length?rows(starred):'<p>Open a save and star it to keep it from being replaced.</p>'}`:''}
        ${starred.length&&remaining.length?'<span class="eyebrow">Recent saves</span>':''}${rows(remaining)}`;
    } catch(error) {
      if(page!==backupPage || mode!=='backups')return;
      region.innerHTML=`<p role="alert">${notice} ${safe(error.message)}</p><button data-command="backups">Refresh history</button>`;
    }
  }

  function handle(control) {
    const data=control.dataset;
    if(data.command==='continue-run'){resumeLocal();return true;}
    if(data.newCount && mode==='replace-run'){setup(data.newCount==='2'?2:1);return true;}
    if(data.command==='daily-start'){onlineIntent='';options.mode='campaign';options.endless=false;chooseRun(1);return true;}
    if(data.style!==undefined && mode==='mastery'){
      const id=Number(data.style);
      if(unlocked(selected,id)){
        save.cosmetics={...save.cosmetics,[selected]:id};
        persist();mastery();
      }
      return true;
    }
    if(mode==='backups' && history){
      const region=$('saved-versions');
      if(data.backupCreate!==undefined){
        const manual=history.backups.filter(b=>b.manual&&!b.beforeRestore);
        const oldest=manual.filter(b=>!b.favorite).at(-1);
        if(manual.length<3)void backups('create',null);
        else if(!oldest)return true;
        else if(data.backupCreate==='replace')void backups('create',oldest.id);
        else{
          region.innerHTML=`<p>Replace your oldest unprotected manual save from ${saveTime(oldest)}?</p>
            <div class="journey-actions"><button class="primary" data-backup-create="replace">Replace oldest</button><button data-command="backups">Cancel</button></div>`;
          region.scrollTop=0;
        }
        return true;
      }
      if(data.backupId){
        selectedBackup=history.backups.find(b=>b.id===data.backupId);
        if(!selectedBackup)return true;
        const stars=history.backups.filter(b=>b.favorite);
        const atLimit=stars.length>=history.favoriteLimit;
        const safetyLimit=selectedBackup.beforeRestore && stars.filter(b=>b.beforeRestore).length>=2;
        const blocked=!selectedBackup.favorite&&(atLimit||safetyLimit);
        region.innerHTML=`<span class="eyebrow">Review restore</span>
          ${history.current?saveDetails('Current cloud save',history.current):''}
          ${saveDetails(saveKind(selectedBackup)+' · '+saveTime(selectedBackup),selectedBackup)}
          ${history.favoriteLimit?`<button class="save-protect" data-protect aria-pressed="${!!selectedBackup.favorite}" ${blocked?'disabled':''}>
            ${selectedBackup.favorite?'★ Unstar this save':'☆ Star and protect'}</button>
            <p>${selectedBackup.favorite?'Protected. Unstarring lets newer saves replace this copy.':blocked?(safetyLimit?'Two copies from before restores are already protected. Leave one slot for the next restore.':'Unstar a favorite to protect another save.'):'A starred copy stays in its slot until you unstar it.'}</p>`:''}
          <p>Restore this profile’s settings, appearance and saved Practice builds? You keep newer kills, mastery, unlocks and best results.</p>
          <p>${history.current?'Kotato keeps a copy of your current save under “Before restore”. Your manual slots stay intact.':'A copy of the current profile will take one manual slot.'}</p>
          <div class="journey-actions"><button class="primary" data-recover>Restore save</button><button data-command="backups">Cancel</button></div>`;
        region.scrollTop=0;
        return true;
      }
      if(data.protect!==undefined && selectedBackup && history.favoriteLimit){
        void backups(selectedBackup.favorite?'unfavorite':'favorite',selectedBackup.id);
        return true;
      }
      if(data.recover!==undefined && selectedBackup){void backups('recover',selectedBackup.id,history.revision);return true;}
    }
    return false;
  }

  function screen(next) {
    if(next==='mastery')mastery();
    if(next==='daily')challenge();
    if(next==='backups')void backups();
    else if(history || selectedBackup){history=selectedBackup=null;}
    if(next==='welcome'){selected=0;lastResult='';}
    if(next==='market'||next==='upgrade')trackDaily();
    if(stages.includes(next))checkpoint();
    if(next==='pause' && !online && $('checkpoint-status'))$('checkpoint-status').textContent=globalThis.isPractice?.()?'Practice is temporary. Your saved run is unchanged.':checkpointWarning||'Checkpoint saved on this device';
  }

  function bind() {
    panel.addEventListener('change',e=>{
      if(mode==='mastery' && e.target.dataset.masterySelect!==undefined){
        selected=Number(e.target.value);mastery();
      }
    });
    // Record shop interactions after their normal handlers have applied.
    panel.addEventListener('click',()=>{if(mode==='market'||mode==='upgrade')checkpoint();});
    addEventListener('pagehide',checkpoint);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();});
    setInterval(()=>{if(mode==='play')checkpoint();},4000);
  }
  return {screen,handle,bind,drawStyle,chosen,level,finish,daily,resumeCard,chooseRun,
    summary:()=>[lastResult,globalThis.kotatoForge?.summary()].filter(Boolean).join(' · '), select:i=>{selected=i;}};
})();
