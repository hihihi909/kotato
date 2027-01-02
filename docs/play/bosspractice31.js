'use strict';

// The bench only knows a player's own discoveries. In a room each player
// confirms the host's current choice as part of the ordinary Ready action.
globalThis.kotatoBossPractice=(()=>{
  const active=p=>!p.eliminated&&p.hp>0;
  const wave=i=>5*i+4;
  const intro=i=>waveIntroductions[wave(i)];
  // The Ready slot includes the ruleset. A delayed normal Ready must never
  // admit a player to a no-hit attempt (or a different boss).
  const noHit=()=>run.bossChoice>bossTypes.length;
  const slot=(i,challenge)=>i+1+(challenge?bossTypes.length:0);
  function choice(){
    const n=run.bossChoice;
    return Number.isInteger(n)&&n>0&&n<=2*bossTypes.length?(n-1)%bossTypes.length:-1;
  }
  const seconds=t=>(Math.max(0,t)||0).toFixed(1)+'s';
  function unlocked(i){
    if(!bossTypes[i])return false;
    if((save.monsterKills?.[bossTypes[i]]??0)>0)return true;
    return Object.entries(save.bossTimes??{}).some(([key,ms])=>{
      if(!/^[cehar][0-4][1-4][0-3]$/.test(key)||!Number.isSafeInteger(ms)||ms<1||ms>86400000)return false;
      // Campaign wave 15 includes both the Titan and the Warden.
      return Number(key[3])===i||i===0&&key[3]==='2'&&'ceh'.includes(key[0]);
    });
  }
  function readySlot(){
    const i=choice();
    return isPractice()&&unlocked(i)?run.bossChoice:0;
  }
  function blocked(i){
    if(!unlocked(i))return 'Defeat this boss outside Practice first.';
    if(!run.team.some(active))return 'No fighters left.';
    if(run.trades?.length)return 'Finish the trade before starting.';
    if(online?.role==='host'){
      const players=run.team.slice(1).filter(active);
      if(players.some(p=>!online.peers.some(peer=>peer.id===p.peer)))return 'Waiting for a player to reconnect.';
      if(players.some(p=>!p.marketReady))return 'Waiting for everyone to ready up.';
      const locked=run.team.findIndex(p=>p.peer&&active(p)&&p.readyBoss!==run.bossChoice);
      if(locked>0)return run.team[locked].readyBoss?
        'P'+(locked+1)+' needs to ready up again.':
        'P'+(locked+1)+' needs this boss unlocked and '+(noHit()?'v32':'v31')+' or later.';
    }
    return '';
  }

  // Only the shared result travels in a room frame. Each participant keeps
  // their own fastest clear under this profile, difficulty and party size.
  let book;
  function bestTime(i,result){
    const owner=kotatoAccount.checkpointOwner;
    const storageKey='kotato-nohit-v1-'+owner;
    if(book?.owner!==owner){
      book={owner,times:{},temporary:owner==='guest'};
      if(!book.temporary)try{
        const saved=JSON.parse(localStorage.getItem(storageKey));
        for(const [k,ms] of Object.entries(saved??{})){
          if(/^[0-3][0-4][1-4]$/.test(k)&&Number.isSafeInteger(ms)&&ms>0&&ms<=86400000)book.times[k]=ms;
        }
      }catch{}
    }
    const {difficulty}=run.config;
    const size=run.team.length;
    const key=''+i+difficulty+size;
    const mine=online?.role==='guest'?myMarketSeat():0;
    const ms=Math.round(result?.elapsed*1000);
    const playing=online?run.team[mine]&&active(run.team[mine]):run.team.some(active);
    if(playing&&result?.noHit&&result.won&&Number.isSafeInteger(ms)&&ms>0&&ms<(book.times[key]??86400001)){
      book.times[key]=ms;
      if(owner!=='guest')try{
        localStorage.setItem(storageKey,JSON.stringify(book.times));
        book.temporary=false;
      }catch{book.temporary=true;}
    }
    const best=book.times[key];
    const label=best?'Best '+(book.temporary?'this visit':'on this device')+' · '+(best/1000).toFixed(3)+'s':'No clear yet';
    return `<small class="drill-best">${safe(difficulties[difficulty].name)} · ${size===1?'Solo':size+' players'} · <b>${label}</b></small>`;
  }
  function challengeControl(guest){
    const on=noHit();
    return `<button data-drill="nohit" role="switch" aria-label="No-hit challenge" aria-checked="${on}" ${guest?'disabled':''}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
        <path d="M12 2 3.5 5v6c0 5 4 8.5 8.5 11 4.5-2.5 8.5-6 8.5-11V5z"/>
        <path d="m12 7 1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5Z" fill="currentColor" stroke="none"/>
      </svg>
      <span>No-hit challenge<small>${run.team.length===1?'Taking damage ends the fight.':'The fight ends if anyone takes damage.'}</small></span>
      <span class="drill-switch" aria-hidden="true">${on?'On':'Off'}</span>
    </button>`;
  }
  function outcome(i,result){
    const remaining=Math.round(minmax(result.hp,0,100))+'% boss HP left';
    const timing=result.noHit?Number(result.elapsed).toFixed(3)+'s':seconds(result.elapsed);
    const who=run.team.length>1&&result.hitSeat?'P'+Number(result.hitSeat)+' hit':'Hit taken';
    const failed=result.hp===0?who+' on the final blow':who+' · '+remaining;
    const title=result.won?(result.noHit?'No-hit clear · ':'Defeated ')+safe(intro(i).name):
      result.noHit?failed:'Defeat · '+remaining;
    return `<div class="drill-outcome${result.noHit?(result.won?' drill-clear':' drill-hit'):''}" role="status"><b>${title}</b>
      <span>${timing}${result.phaseAt!=null?' · Phase II '+seconds(result.elapsed-result.phaseAt):''}</span></div>`;
  }
  function card(){
    const i=choice(),guest=online?.role==='guest';
    const count=bossTypes.filter((_,id)=>unlocked(id)).length;
    const lineup=bossTypes.map((type,id)=>{
      const known=unlocked(id);
      const title=known?safe(intro(id).name):'Locked';
      const art=known?`<canvas data-drill-portrait="${id}" width="180" height="120" aria-hidden="true"></canvas>`:
        '<span class="drill-lock" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 11V7a5 5 0 0 1 10 0v4M12 15v3"/><rect x="4" y="10" width="16" height="12" rx="3"/></svg></span>';
      return `<button ${known?'data-drill="'+type+'"':''} aria-pressed="${id===i}" ${guest||!known?'disabled':''}>
        ${art}<b>${title}</b><small>Wave ${wave(id)+1}</small></button>`;
    }).join('');
    const note=i<0?(guest?'The host chooses the fight.':count?'Pick a boss for a rematch or a no-hit challenge.':'Defeat a boss outside Practice to unlock a rematch.'):
      !unlocked(i)?'Beat the wave '+(wave(i)+1)+' boss outside Practice to join this fight.':
      guest?'Host picked '+intro(i).name+'. Ready up to join.':bossMoves[i];
    const selected=i>=0&&unlocked(i);
    const last=run.bossResult;
    const result=selected&&last?.index===i&&(!last.noHit||
      last.difficulty===run.config.difficulty&&last.size===run.team.length)?last:null;
    const feedback=result?outcome(i,result):'';
    const reason=i>=0&&!guest?blocked(i):'';
    return `<section class="boss-drill" aria-label="Boss practice">
      <div class="drill-header"><strong>Boss practice</strong><span>${count} / 4 unlocked</span></div>
      <div class="drill-select">${lineup}</div>
      <small>${safe(note)}</small>
      ${selected?challengeControl(guest):''}${feedback}
      ${selected&&noHit()?bestTime(i,result):''}
      ${!selected||guest?'':`<div class="drill-launch">
        <small>${safe(reason||(noHit()?'Practice only. No rewards.':'Fight with your current gear. No rewards or records.'))}</small>
        <button data-drill="start" ${reason?'disabled':''}>${noHit()?(feedback?'Try again':'Start no-hit'):feedback?'Fight again':'Fight boss'}</button>
      </div>`}
    </section>`;
  }

  function paint(){
    for(const canvas of panel.querySelectorAll?.('[data-drill-portrait]')??[]){
      const index=Number(canvas.dataset.drillPortrait);
      if(!unlocked(index))continue;
      const g=canvas.getContext('2d');
      g.clearRect(0,0,canvas.width,canvas.height);
      drawMonster(g,{id:index+1,type:bossTypes[index],boss:true,bossIndex:index,brute:true,
        x:canvas.width*.5,y:canvas.height*.54,r:31,seed:index*.62+.31,face:.1,hp:100,maxHp:100,hit:0,preview:true},1.2);
    }
  }
  function resetReady(){
    for(const p of run.team){
      p.marketReady=!active(p);
      delete p.readyBoss;
    }
  }
  function handle(control){
    const op=control.dataset.drill;
    if(op==null)return false;
    if(!isPractice()||online?.role==='guest')return true;
    if(op==='abort'&&mode==='pause'&&run.bossDrill){restore(null);return true;}
    if(mode!=='market'||!run.practiceReady||run.bossDrill||run.course)return true;
    const toggle=op==='nohit',id=toggle?choice():bossTypes.indexOf(op);
    if(id>=0&&unlocked(id)&&(toggle||id!==choice())){
      run.bossChoice=slot(id,toggle?!noHit():noHit());
      delete run.bossResult;
      resetReady();
      renderMarket();
      panel.querySelector('[data-drill="'+op+'"]')?.focus?.({preventScroll:true});
    }else if(op==='start'&&!blocked(choice()))start(choice());
    return true;
  }

  // Keep the bench in the authoritative frame so the host can reconnect.
  // Every drill uses temporary fighters, including their kit and damage stats.
  function start(i){
    const bench={};
    for(const field of ['team','wave','time','level','xp','picks','xpFraction','scrap','kills','bossBoard','spawnIn','introSpawnWave','waveEvent'])
      bench[field]=run[field];
    run.team=JSON.parse(JSON.stringify(bench.team));
    run.bossDrill={index:i,bench,elapsed:0,phaseAt:null,noHit:noHit()};
    run.wave=wave(i);
    run.kills=0;
    run.time=waveDuration(run.wave);
    run.bossBoard=null;
    run.bossPending=true;
    run.twinPending=false;
    run.waveEvent=null;
    run.spawnIn=0;
    clearField();
    paintFloor();
    run.team.forEach((p,seat)=>{
      if(!active(p))return;
      Object.assign(p,{x:world.w/2-120,y:world.h/2+70*(seat-(run.team.length-1)/2),hp:p.maxHp,
        inv:.5,slowTime:0,focusId:0,weaponAccuracy:{},weaponDamage:{},damageDealt:0,partialAccuracy:false});
      p.kit.forEach((slot,j)=>Object.assign(slot,{fireIn:j*.08,heat:0,flash:0}));
    });
    globalThis.kotatoWorld?.startWave();
    if(!queueSlime(bossTypes[i],{x:world.w/2+140,y:world.h/2})){restore(null);return;}
    show('play');
  }
  function clearField(){
    for(const key of ['enemies','shots','warnings','drops','particles','effects','props','hazards','scorches'])
      run[key]=[];
  }
  function restore(result){
    // JSON round trips omit missing fields in a saved room frame.
    delete run.introSpawnWave;
    Object.assign(run,run.bossDrill.bench);
    delete run.bossDrill;
    if(result)run.bossResult=result;
    else delete run.bossResult;
    run.bossPending=run.twinPending=false;
    alertLeft=0;
    $('alert').hidden=true;
    clearField();
    resetReady();
    show('market');
    panel.querySelector('.boss-drill')?.scrollIntoView?.({block:'center'});
  }
  function check(dt){
    const drill=run.bossDrill;
    const boss=run.enemies.find(e=>e.boss&&e.hp>0);
    const alive=run.team.some(active);
    if(!run.bossPending){
      drill.elapsed+=dt;
      if(boss?.phaseTwo&&drill.phaseAt===null)drill.phaseAt=drill.elapsed;
    }
    const failed=drill.noHit&&drill.hitSeat>0;
    if(failed||!alive||!run.bossPending&&!boss){
      restore({won:alive&&!failed,index:drill.index,noHit:drill.noHit,hitSeat:drill.hitSeat,
        difficulty:run.config.difficulty,size:run.team.length,
        elapsed:drill.elapsed,phaseAt:drill.phaseAt,
        hp:boss?Math.ceil(100*boss.hp/boss.maxHp):run.bossPending?100:0});
    }
  }
  function hud(){
    const drill=run.bossDrill,boss=run.enemies.find(e=>e.boss&&e.hp>0);
    const ratio=boss?minmax(boss.hp/boss.maxHp,0,1):1;
    $('wave').textContent=drill.noHit?'NO-HIT BOSS':'BOSS PRACTICE';
    $('time').textContent=seconds(drill.elapsed);
    $('xp-label').textContent='BOSS HP';
    $('xp-count').textContent=boss?Math.ceil(boss.hp)+' / '+Math.ceil(boss.maxHp):'Get ready';
    $('xp').style.width=100*ratio+'%';
    $('wave-progress').style.width=100*ratio+'%';
    if($('wave-threat'))$('wave-threat').textContent=(intro(drill.index)?.name??'Boss')+
      (boss?.phaseTwo?' · Phase II':boss?' · Phase I':'');
  }
  return {card,paint,handle,check,hud,readySlot};
})();
