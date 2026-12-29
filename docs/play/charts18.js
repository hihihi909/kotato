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
  function bossStart(type){
    const legacy=run.bossBoard===undefined;
    const board=run.bossBoard??={all:[],legacy};
    if(board.current?.wave!==run.wave)board.current={wave:run.wave,type,seats:[]};
    else if(board.current.type!==type)board.current.type='multiple';
    return board;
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
      ${standings}${weaponsShown}<div class="w-foot">${note}</div></section>`;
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
  return {snapshot,live,movie,results,bossStart,bossHit,bossPanel};
})();
