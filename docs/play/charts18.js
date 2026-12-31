'use strict';

// One row per weapon type, including weapons that were sold or forged away.
// The same compact format goes into Movie, independent of live room state.
globalThis.kotatoCharts=(()=>{
  const validId=id=>Number.isInteger(id)&&id>=-3&&id<weapons.length;
  const name=id=>weapons[id]?.name??(id===-1?'Turret':id===-2?'Thorns':'Other');
  const count=(n,max=1e10)=>Number.isFinite(n)?Math.min(max,Math.max(0,Math.round(n))):0;
  const amount=n=>n.toLocaleString();
  const rate=(hits,attempts)=>attempts?Math.round(100*hits/attempts)+'%':'—';
  function rows(player){
    const damage=player.weaponDamage??{},accuracy=player.weaponAccuracy??{};
    const ids=new Set([...player.kit.map(slot=>slot.id),...Object.keys(damage).map(Number),...Object.keys(accuracy).map(Number)]);
    return [...ids].filter(validId).map(id=>{
      const attempts=id>=-1?count(accuracy[id]?.[0]):0;
      return [id,count(damage[id],1e13),attempts,count(accuracy[id]?.[1],attempts)];
    }).sort((a,b)=>b[1]-a[1]||b[2]-a[2]||a[0]-b[0]);
  }
  function snapshot(player){
    return {stats:rows(player),partialAccuracy:player.partialAccuracy||!player.weaponAccuracy?true:undefined};
  }
  function totals(stats){
    let damage=0,attempts=0,hits=0;
    for(const [,d,a,h] of stats){damage+=d;attempts+=a;hits+=h;}
    return {damage,attempts,hits};
  }
  const bar=(part,whole)=>`<i aria-hidden="true"><i style="width:${whole?Math.round(part*1000/whole)/10:0}%"></i></i>`;
  function chart(data,title='Weapon stats',legacy=false){
    const {stats,partialAccuracy}=data;
    if(!stats.length)return '';
    const {damage,attempts,hits}=totals(stats);
    const lines=stats.map(([id,d,a,h])=>{
      const hitCount=a?`<span>${amount(h)} / ${amount(a)}</span>`:'';
      return `<li><b>${name(id)}</b>
        <div class="w-damage"><span class="w-access">Damage </span>${amount(d)}${bar(d,damage)}</div>
        <div class="w-accuracy"><span class="w-access">Accuracy </span>${rate(h,a)}${hitCount}${a?bar(h,a):''}</div></li>`;
    }).join('');
    const note=legacy?'This Movie saved only damage from the final kit.':
      partialAccuracy?attempts?'Accuracy covers attacks after the update.':'Accuracy was unavailable for this run.':
      'One hit per shot, swing or beam. Copies share a row.';
    return `<section class="weapon-breakdown" aria-label="${title}"><h4>${title}</h4>
      <div class="w-totals"><div class="w-damage">Damage <strong>${amount(damage)}</strong></div>
      <div class="w-accuracy">Accuracy <strong>${rate(hits,attempts)}</strong></div></div>
      <ul>${lines}</ul><div class="w-foot">${attempts?`<b>${amount(hits)} hits on ${amount(attempts)} attacks</b>`:''}${note}</div></section>`;
  }
  function movie(frame){
    if(Array.isArray(frame.stats)&&frame.stats.length&&frame.stats.length<=weapons.length+3&&
      frame.stats.every(row=>Array.isArray(row)&&row.length===4&&validId(row[0])&&
        count(row[1],1e13)===row[1]&&count(row[2])===row[2]&&count(row[3],row[2])===row[3]))return chart(frame);
    const seen=new Map();
    for(const [id,,d] of frame.kit){
      if(validId(id)&&!seen.has(id))seen.set(id,[id,count(d,1e13),0,0]);
    }
    return chart({stats:[...seen.values()].sort((a,b)=>b[1]-a[1])},'Final weapon damage',true);
  }
  function live(player){
    const seat=run.team.indexOf(player);
    const title=run.team.length>1&&seat>=0?`P${seat+1} · Weapon stats`:'Weapon stats';
    return chart(snapshot(player),title);
  }
  // Only the host resolves hits. Keep two small sets of totals in the run so
  // an endless game, reconnect or checkpoint never needs a hit log. A second
  // boss on the same wave contributes to the same fight.
  function bossStart(type,spawn=false){
    const legacy=run.bossBoard===undefined;
    const board=run.bossBoard??={all:[],legacy};
    if(board.current?.wave!==run.wave){
      board.current={wave:run.wave,type,seats:[]};
      // A pre-v28 checkpoint can already have a live boss. Starting a clock
      // on the next hit would give a false best for that encounter.
      if(spawn&&eligible()&&hasBossWave(run.wave)){
        const index=bossTypes.indexOf(waveIntro().type);
        if(index>=0&&(bossTypes[index]===type||run.waveEvent?.kind==='twin')){
          Object.assign(board.current,{index,elapsed:0});
        }
      }
    }
    else if(board.current.type!==type)board.current.type='multiple';
    return board;
  }

  // A record compares like-for-like fights. The profile key encodes mode,
  // difficulty, party size and boss stage. Repeated stages keep the minimum.
  const modes={campaign:'c',endless:'e',hardcore:'h',raid:'a',rush:'r'};
  const modeNames={c:'Campaign',e:'Endless',h:'Hardcore',a:'Boss raid',r:'Boss rush'};
  const eligible=()=>!run.weekly&&!isUnrankedRoom()&&!!modes[runMode()];
  const keyFor=i=>modes[runMode()]+run.config.difficulty+run.team.length+i;
  const validMs=n=>Number.isSafeInteger(n)&&n>=1&&n<=86400000;
  const timer=n=>Math.floor(n/60000)+':'+String(Math.floor(n/1000)%60).padStart(2,'0')+'.'+String(n%1000).padStart(3,'0');
  const bossName=(mode,i)=>i===2&&!['a','r'].includes(mode)?'Double boss':
    waveIntroductions.find(e=>e.type===bossTypes[i])?.name??'Boss';
  const party=n=>n===1?'Solo':n+' players';
  function seatForProfile(){
    return online?.role==='guest'?run.team.findIndex(p=>p.peer===online.id):0;
  }
  function personalRunTimes(){
    const best=run.bossBoard?.best;
    if(!best)return;
    if(online)return best[seatForProfile()];
    // The two local seats share one profile. Either survivor earns the clear.
    const combined={};
    for(const row of best)for(let i=0;i<4;i++){
      if(validMs(row?.[i]))combined[i]=Math.min(combined[i]??Infinity,row[i]);
    }
    return combined;
  }
  function claimBests(){
    const times=personalRunTimes();
    if(!times||!eligible())return;
    let changed=false;
    for(let i=0;i<4;i++){
      const ms=times[i],key=keyFor(i);
      if(!validMs(ms)||ms>=(save.bossTimes?.[key]??Infinity))continue;
      save.bossTimes={...save.bossTimes,[key]:ms};
      changed=true;
    }
    if(changed)persist();
  }
  function bossDefeated(){
    const board=run.bossBoard,fight=board?.current;
    if(!Number.isFinite(fight?.elapsed)||fight.clearMs||!eligible()||fight.wave!==run.wave)return;
    if(run.bossPending||run.twinPending||run.enemies.some(e=>e.boss&&e.hp>0))return;
    const ms=Math.max(1,Math.round(fight.elapsed*1000));
    if(!validMs(ms))return;
    fight.clearMs=ms;
    fight.survivors=[];
    board.best??=[];
    for(const [seat,p] of run.team.entries()){
      if(p.eliminated||p.hp<=0)continue;
      fight.survivors.push(seat);
      const times=board.best[seat]??={};
      times[fight.index]=Math.min(times[fight.index]??Infinity,ms);
    }
    // Transmit only per-seat minima from this run so a guest can catch up
    // after a reconnect, even if another wave has already started.
    claimBests();
  }
  function timeMarkup(final){
    const fight=run.bossBoard?.current;
    if(!eligible())return '';
    const mode=modes[runMode()];
    const label=difficulties[run.config.difficulty].name+' · '+party(run.team.length);
    const row=(title,ms,best)=>`<div class="boss-clock"><span>${title}</span><b>${timer(ms)}</b>${best?'<em>Personal best</em>':''}</div>`;
    if(final){
      const times=personalRunTimes();
      if(!times)return '';
      const rows=bossTypes.map((_,i)=>validMs(times[i])?row(bossName(mode,i),times[i],save.bossTimes?.[keyFor(i)]===times[i]):'').join('');
      return rows?`<div class="boss-run-times"><h5>Fastest this run · ${label}</h5>${rows}</div>`:'';
    }
    if(!Number.isFinite(fight?.elapsed))return '';
    const best=save.bossTimes?.[keyFor(fight.index)];
    const cleared=validMs(fight.clearMs);
    const mine=cleared&&(online?fight.survivors?.includes(seatForProfile()):fight.survivors?.length);
    const personal=mine&&fight.clearMs===best;
    return `<div class="boss-run-times"><h5>${label}</h5>${row(cleared?'Defeated':'Fight time',cleared?fight.clearMs:Math.round(fight.elapsed*1000),personal)}
      ${!personal&&validMs(best)?row('Personal best',best,false):''}</div>`;
  }
  function bossBests(){
    const groups=[];
    for(const [difficulty,{name}] of difficulties.entries()){
      const lines=[];
      for(const [mode,label] of Object.entries(modeNames)){
        for(let n=1;n<=4;n++){
          const entries=bossTypes.map((_,i)=>{
            const ms=save.bossTimes?.[mode+difficulty+n+i];
            return validMs(ms)?`<div class="boss-clock"><span>${bossName(mode,i)}</span><b>${timer(ms)}</b></div>`:'';
          }).join('');
          if(entries)lines.push(`<section><h4>${label} · ${party(n)}</h4>${entries}</section>`);
        }
      }
      if(lines.length)groups.push(`<section><h3>${name}</h3>${lines.join('')}</section>`);
    }
    const tally=groups.length?groups.length+' / '+difficulties.length+' difficulties':'No times yet';
    return `<details class="boss-bests"><summary>Boss bests <span>${tally}</span></summary>
      <p>Survive a boss fight to save your fastest time. The clock starts when the boss spawns and stops when the last boss falls. Pauses don’t count.</p>
      ${groups.join('')}<p>Practice, Competitive, Weekly Cup and custom rules don’t set times.</p></details>`;
  }
  function bossHit(enemy,player,weaponId,dealt){
    const seat=run.team.indexOf(player);
    if(seat<0||!Number.isFinite(dealt)||dealt<=0)return;
    const board=bossStart(enemy.type);
    const id=validId(weaponId)?weaponId:-3;
    for(const seats of [board.current.seats,board.all]){
      const damage=seats[seat]??={};
      damage[id]=(damage[id]??0)+dealt;
    }
  }

  // Use the same seat numbers as the HUD. No account names or contact data
  // enter these records, even for private lobbies.
  const hpFormat=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
  function bossPanel(player,final=false){
    const board=run.bossBoard;
    const fight=board?.current;
    if(!board||(!final&&fight?.wave!==run.wave))return '';
    const seats=final?board.all:fight.seats;
    if(!Array.isArray(seats))return '';
    const scores=run.team.map((_,seat)=>{
      const entries=Object.entries(seats[seat]??{}).map(([id,n])=>[Number(id),n])
        .filter(([id,n])=>validId(id)&&Number.isFinite(n)&&n>0)
        .sort(([a,x],[b,y])=>y-x||a-b);
      return {seat,entries,total:entries.reduce((sum,[,n])=>sum+n,0)};
    }).sort((a,b)=>b.total-a.total||a.seat-b.seat);
    const sum=scores.reduce((n,row)=>n+row.total,0);
    const hp=n=>hpFormat.format(n);
    const team=scores.length>1;
    const selected=run.team.indexOf(player);
    const weaponsFor=({seat,total,entries})=>{
      if(!entries.length)return '';
      const lines=entries.map(([id,n])=>`<li><span>${name(id)}</span><b>${hp(n)}</b>${bar(n,total)}</li>`).join('');
      return `<div class="boss-weapons"><h5>${team?'P'+(seat+1)+' · ':''}Damage by weapon</h5><ul>${lines}</ul></div>`;
    };
    const standings=team?`<ol>${scores.map(({seat,total})=>{
      const hero=classes.find(c=>c.name===run.team[seat].profile.name)?.name??'Potato';
      const pct=sum?Math.round(100*total/sum)+'%':'—';
      return `<li${seat===selected?' class="boss-selected"':''}><span>P${seat+1} · ${safe(hero)}</span><b>${hp(total)} <small>${pct}</small></b>${bar(total,sum)}</li>`;
    }).join('')}</ol>`:'';
    const weaponsShown=scores.filter(({seat})=>final||!online||seat===selected).map(weaponsFor).join('');
    const label=final?'All boss fights':`${waveIntroductions.find(e=>e.type===fight.type)?.name??'Bosses'} · Wave ${count(run.wave)+1}`;
    const note=board.legacy?'Damage recorded since the update.':'Only health removed by players counts.';
    const body=`<section class="boss-board" aria-label="Boss damage">
      <header><div><h4>Boss damage</h4><span>${label}</span></div><strong>${hp(sum)} HP</strong></header>
      ${timeMarkup(final)}${standings}${weaponsShown}<div class="w-foot">${note}</div></section>`;
    if(!final&&mode==='play')return body;
    return `<details class="weapon-summary"><summary>Boss damage <span>${hp(sum)} HP</span></summary>${body}</details>`;
  }
  function results(){
    // Each remote player gets their own breakdown even if they died and
    // watched somebody else finish. Local co-op shares one results screen.
    return bossPanel(null,true)+run.team.map((player,seat)=>{
      if(online&&(online.role==='guest'?player.peer!==online.id:seat!==0))return '';
      const data=snapshot(player);
      if(!data.stats.length)return '';
      const {hits,attempts}=totals(data.stats);
      const playerTag=run.team.length>1?`P${seat+1} · `:'';
      const accuracy=attempts?`<span>${rate(hits,attempts)} accuracy</span>`:'';
      return `<details class="weapon-summary"><summary>${playerTag}Weapon stats ${accuracy}</summary>${chart(data)}</details>`;
    }).join('');
  }
  return {snapshot,live,movie,results,bossStart,bossHit,bossPanel,bossDefeated,claimBests,bossBests};
})();
