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
  function results(){
    // Each remote player gets their own breakdown even if they died and
    // watched somebody else finish. Local co-op shares one results screen.
    return run.team.map((player,seat)=>{
      if(online&&(online.role==='guest'?player.peer!==online.id:seat!==0))return '';
      const data=snapshot(player);
      if(!data.stats.length)return '';
      const {hits,attempts}=totals(data.stats);
      const playerTag=run.team.length>1?`P${seat+1} · `:'';
      const accuracy=attempts?`<span>${rate(hits,attempts)} accuracy</span>`:'';
      return `<details class="weapon-summary"><summary>${playerTag}Weapon stats ${accuracy}</summary>${chart(data)}</details>`;
    }).join('');
  }
  return {snapshot,live,movie,results};
})();
