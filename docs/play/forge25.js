'use strict';

globalThis.kotatoForge=(()=>{
  // IDs 0–6 belong to the original mastery and daily rewards. All new
  // milestones use permanent records, including saves earned on older builds.
  const skins=[
    {name:'Deep Diver',tone:'#7ed8c9',colors:['#fff1b9','#316f6b','#163b44','#9cc9a0'],
      need:75,value:()=>save.totalKills,label:'total kills'},
    {name:'Riftborn',tone:'#ff9b65',colors:['#ffba75','#663c3e','#342735','#cf7853'],
      need:150,value:()=>save.best,label:'kills in one run'},
    {name:'Icebound',tone:'#92daff',colors:['#f8f7d6','#467dae','#243656','#abd4d8'],
      need:300,value:i=>save.mastery?.[i],label:'XP on this potato'},
    {name:'Eclipse',tone:'#edc383',colors:['#fedbaf','#735890','#372f58','#c899bb'],
      need:1,value:()=>save.wins,label:'campaign win'}
  ];
  const skin=id=>Number.isInteger(id)?skins[id-7]:null;
  const palette=id=>skin(id)?.colors;
  const earned=(i,s)=>Math.max(0,Math.floor(Number(s.value(i))||0));
  const unlocked=(i,id)=>!!skin(id)&&earned(i,skin(id))>=skin(id).need;
  const reduced=()=>!save.effects || steadyPreviews?.matches || globalThis.kotatoPrefs?.low();
  const results=new WeakMap();

  function trackSkins(seat){
    const indices=(online?[run.team[seat]]:run.team).map(p=>classes.findIndex(c=>c.name===p?.profile.name)).filter(i=>i>=0);
    const owned=indices.map(i=>skins.map((s,n)=>unlocked(i,n+7)));
    return ()=>{
      const names=skins.filter((s,n)=>indices.some((i,j)=>!owned[j][n]&&unlocked(i,n+7))).map(s=>s.name);
      if(names.length)results.set(run,'Unlocked in Mastery · '+names.join(', '));
    };
  }
  function collection(i,equipped){
    return `<section class="forge-skins"><h3>Exclusive skins <span>${skins.filter((s,n)=>unlocked(i,n+7)).length} / ${skins.length}</span></h3>
      <div class="forge-grid">${skins.map((s,n)=>{
        const id=n+7,open=unlocked(i,id),value=Math.min(earned(i,s),s.need);
        const hint=open?(equipped===id?'Equipped':'Equip'):`${value} / ${s.need} ${s.label}`;
        return `<button data-style="${id}" aria-pressed="${equipped===id}" style="--gem:${s.tone}" ${open?'':'disabled'}>
          <canvas width="240" height="208" data-portrait="${i}" data-style-preview="${id}" aria-hidden="true"></canvas>
          <b>${s.name}</b><small>${hint}</small>
          <progress value="${value}" max="${s.need}" aria-label="${s.name} unlock"></progress>
        </button>`;
      }).join('')}</div></section>`;
  }

  // Animated metalwork and mineral details follow the existing avatar's face,
  // gear and silhouette. No part of these skins changes the collision circle.
  const ink='#211e22';
  function facet(g,x,y,r,shade,tone){
    g.save();g.translate(x,y);g.scale(r,r);
    avatarPoly(g,[[0,-1.25],[.83,-.18],[.54,.6],[0,1.1],[-.77,.38],[-.87,-.38]],shade,ink,.3);
    avatarPoly(g,[[0,-1.13],[.68,-.2],[.04,.35],[-.65,-.28]],tone);
    avatarPoly(g,[[0,-1.1],[.05,.28],[-.67,-.34]],'#fff6d5');
    avatarLine(g,[[.65,-.06],[.02,.83]],tone,.16);
    g.restore();
  }
  function ornament(g,id,now){
    const s=skin(id);if(!s)return;
    const t=reduced()?0:now*.0015;
    g.save();g.lineCap='round';g.lineJoin='round';
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      if(id===7){
        // Patinated brass rivets and articulated hose.
        const hose=[[26,-2],[30,2],[31,9],[29,15],[23,18],[18,16]];
        avatarLine(g,hose,ink,6.9);avatarLine(g,hose,'#397772',4.4);avatarLine(g,hose,'#8bcbb1',1);
        for(let j=1;j<5;j++){
          const [x,y]=hose[j];
          g.save();g.translate(x,y);g.rotate(j*.5-.3);
          avatarLine(g,[[-2.3,0],[2.3,0]],'#c69b5f',2);g.restore();
        }
        avatarPoly(g,[[15,-16],[24,-16],[28,-12],[27,-3],[22,0],[20,-10]],'#ae6e3f',ink,1.6);
        ellipse(g,ink,25,-6,6.2,6.8);ellipse(g,'#e9b774',25,-6,5,5.3);
        ellipse(g,'#256468',25,-6,3.3,3.6);ellipse(g,s.tone,24,-7,1.6,1.6);
        avatarLine(g,[[0,-25],[10,-24],[19,-19],[22,-14]],ink,5);
        avatarLine(g,[[0,-25],[10,-24],[19,-19],[22,-14]],'#e0a560',2.5);
        avatarBolt(g,12,-23,1.55);
      }else if(id===8){
        avatarPoly(g,[[8,-20],[15,-26],[24,-25],[30,-33],[29,-20],[23,-12],[17,-10]],'#60373b',ink,2);
        avatarPoly(g,[[14,-21],[24,-23],[29,-30],[24,-17],[19,-15]],'#ce5340');
        avatarLine(g,[[12,-19],[22,-18],[21,-23],[25,-21],[28,-27]],'#ffc46e',1.6);
        avatarPoly(g,[[18,-9],[27,-15],[24,-5],[30,-9],[25,4],[21,6]],'#473743',ink,1.3);
        avatarLine(g,[[20,-7],[23,-5],[22,1],[25,-2]],s.tone,1.4);
        avatarLine(g,[[19,6],[13,8],[16,12],[11,17]],'#49232b',2.6);
        avatarLine(g,[[19,6],[13,8],[16,12],[11,17]],'#ffc37b',1.1);
        const drift=Math.sin(t+side);
        ellipse(g,'#ff9962',32,-15+drift*3,.9,1.5);ellipse(g,'#ffe3a1',18,-30-drift*2,1,1);
      }else if(id===9){
        for(let j=0;j<3;j++){
          g.save();g.translate(18+j*1.4,-8+j*8);g.rotate(.25+j*.59);
          const length=22-j*3;
          avatarPoly(g,[[-3,1],[-2,-9],[4,-length],[9,-9],[6,0],[2,4]],'#34699f',ink,1.4);
          avatarPoly(g,[[4,-length+2],[8,-9],[4,-6],[3,1]],'#61bded');
          avatarPoly(g,[[4,-length+2],[-1,-9],[3,-7]],'#e5fcff');
          avatarLine(g,[[4,-length+2],[3,-7],[-1,-3]],'#dafbff',.95);
          g.restore();
        }
        avatarPoly(g,[[0,-21],[9,-27],[16,-31],[13,-21],[8,-17]],'#64b6d1',ink,1.35);
        avatarPoly(g,[[2,-21],[14,-29],[8,-21]],'#deffff');
        facet(g,26,11+Math.sin(t+side),3,'#4271a4','#80edff');
      }else{
        avatarPoly(g,[[5,-21],[15,-23],[21,-30],[21,-20],[17,-15]],'#643957',ink,1.6);
        avatarLine(g,[[7,-20],[16,-21],[20,-27]],'#dcb26c',1.8);
        avatarPoly(g,[[20,-15],[26,-19],[28,-5],[25,12],[19,22],[18,14],[23,1]],'#514173',ink,1.8);
        avatarLine(g,[[24,-14],[26,-3],[22,13],[19,17]],'#f6d18e',1.4);
        facet(g,26,-7,3.3,'#704588','#d9a3ee');
        facet(g,31,5+2*Math.sin(t+side),2.2,'#c87f43','#ffe6a4');
        ellipse(g,'#eee0ff',29,-12,1.05,1.05);
      }
      g.restore();
    }
    if(id===7){
      ellipse(g,ink,0,-24,8.8,8.8);ellipse(g,'#ba8047',0,-24,7.4,7.4);
      ellipse(g,'#182e39',0,-24,5.6,5.6);ellipse(g,s.tone,0,-24,4,4);
      ellipse(g,'#e8fff5',-1,-25,1.8,1.8);
    }else if(id===8){
      facet(g,0,-23,5.2,'#a83325','#ff872e');
    }else if(id===9){
      facet(g,0,-24,6.4,'#367bbf','#88edff');
    }else{
      ellipse(g,ink,0,-24,9.2,9.2);ellipse(g,'#ffda85',0,-24,7.9,7.9);
      ellipse(g,'#443055',2,-25,6.3,6.3);facet(g,3,-25,2,'#dda44d','#fcc068');
    }
    g.restore();
  }

  const aspects={
    gun:{name:'Afterburn',tone:'#ffaf65',light:'#fff2ba',shade:'#be472a',metal:'#673c30'},
    magic:{name:'Astral core',tone:'#d7acff',light:'#fff2ff',shade:'#8357ce',metal:'#453466'},
    axe:{name:'Storm edge',tone:'#76e5ff',light:'#e8ffff',shade:'#318dbb',metal:'#295273'}
  };
  function inspect(p,slot){
    if(slot.rank!==4&&slot.rank!==5)return '';
    const w=weapons[slot.id],aspect=aspects[w.kind];
    const count=p.kit.filter(other=>weapons[other.id].kind===w.kind).length;
    const stats=slot.rank===5?'Evolved':`${Math.min(count,3)} / 3 ${w.kind==='axe'?'melee':w.kind==='gun'?'guns':'magic'} · ${Math.min(Math.floor(p.scrap),evolutionPrice)} / ${evolutionPrice} scrap`;
    const preview=slot.rank===5?'':`<small>On evolution · ${weaponDamage(w,5,p)} damage · ${weaponCooldown(w,5,p).toFixed(2)}s</small>`;
    return `<small class="forge-hint" style="--gem:${aspect.tone}">✦ ${aspect.name} · ${stats}</small>${preview}`;
  }

  function power(g,w,slot,muzzle){
    const a=aspects[w.kind],still=reduced(),t=still?0:performance.now()*.003;
    const flare=still?0:minmax((slot.flash||0)/.12,0,1);
    g.save();g.lineJoin='round';g.lineCap='round';
    if(w.kind==='gun'){
      // The vent vanes open as the barrel fires, then ease back into place.
      for(const side of [-1,1]){
        g.save();g.scale(1,side);
        const x=muzzle-2,y=8+flare*3;
        avatarPoly(g,[[x-14,3],[x-18,y+2],[x-3,y],[x,4]],a.metal,ink,1.25);
        avatarPoly(g,[[x-11,4],[x-15,y],[x-4,y-1],[x-2,4]],a.shade);
        avatarLine(g,[[x-14,y],[x-5,y-1]],a.light,1.25);
        for(let i=0;i<3;i++)avatarLine(g,[[x-4-i*3,4],[x-6-i*3,y-.5]],a.tone,.9);
        g.restore();
      }
      avatarPoly(g,[[-11,-4],[-14,-10],[-2,-8],[2,-4]],a.metal,ink,1.2);
      avatarLine(g,[[-12,-9],[-4,-7]],a.tone,1.5);
    }else if(w.kind==='magic'){
      g.save();g.translate(muzzle-3,0);g.rotate(t*.6);
      for(let i=0;i<4;i++){
        g.rotate(Math.PI/2);g.beginPath();g.arc(0,0,12,.28,1.14);
        g.lineWidth=2.1;g.strokeStyle=a.metal;g.stroke();
        g.lineWidth=.95;g.strokeStyle=a.tone;g.stroke();
        facet(g,12+flare*2,0,2.5,a.shade,a.tone);
      }
      g.restore();
      avatarLine(g,[[-12,2],[-7,-3],[-2,2],[3,-2],[7,1],[15,-3]],a.tone,1.15);
    }else{
      for(const side of [-1,1]){
        g.save();g.scale(1,side);
        avatarPoly(g,[[4,0],[7,8],[5,13],[13,9],[12,4],[16,0]],a.metal,ink,1.25);
        avatarLine(g,[[6,12],[11,8],[10,4],[14,1]],a.tone,1.7);
        g.restore();
      }
      avatarLine(g,[[12,1],[20,-3],[19,1],[muzzle,-1]],a.shade,3.5);
      avatarLine(g,[[12,1],[20,-3],[19,1],[muzzle,-1]],a.light,1.2);
    }
    facet(g,-5,-2,3.65,a.shade,a.tone);
    if(!still)glow(g,-5,-2,8+Math.sin(t)*1.6+flare*3,a.tone,.32);
    g.restore();
  }

  let banner=null;
  function dismiss(){
    banner?.box.remove();
    banner=null;
  }
  function evolve(player,seat,index){
    const slot=player.kit[index],w=weapons[slot?.id];
    if(!document.body?.append || slot?.rank!==5 || !w)return;
    dismiss();
    const aspect=aspects[w.kind];
    const box=document.createElement('div');
    box.className='forge-banner';
    box.setAttribute('role','status');
    box.style.setProperty('--gem',aspect.tone);
    box.innerHTML=`<canvas width="380" height="220" aria-hidden="true"></canvas>
      <div><small>${run.team.length>1?'P'+(seat+1)+' · ':''}IV → EVOLVED</small>
      <b>${safe(w.name)}</b>
      <span>${aspect.name} · ${weaponDamage(w,4,player)} → ${weaponDamage(w,5,player)} dmg</span></div>`;
    document.body.append(box);
    const start=performance.now();
    banner={box,start,w,aspect,g:box.querySelector('canvas').getContext('2d')};
    tick(start);
  }

  function syncEvolutions(previous,next){
    // Show a remote evolution once, from confirmed kits only. A restored
    // build or an unacknowledged click must never trigger an animation.
    for(let seat=0;seat<next.length;seat++){
      const p=next[seat],before=previous[seat];
      if(!before||p.peer!==before.peer)continue;
      const index=p.kit.findIndex((slot,i)=>slot.rank===5&&before.kit[i]?.rank===4&&slot.id===before.kit[i].id);
      if(index>=0)evolve(p,seat,index);
    }
  }

  function tick(now){
    if(!banner)return;
    const {box,start,w,aspect:a,g}=banner;
    const elapsed=Math.max(0,(now-start)*.001);
    if(mode!=='market'||elapsed>2.4){dismiss();return;}
    const still=reduced();
    if(still&&banner.static)return;
    banner.static=still;
    const t=still?1.5:elapsed;
    const lift=minmax(t/.50,0,1),burst=minmax((t-.50)/.65,0,1);
    box.style.opacity=String(Math.min(1,(2.4-t)*4));
    g.clearRect(0,0,380,220);g.save();g.translate(184,113);g.scale(4.5,4.5);
    const pulse=Math.sin(Math.PI*burst);
    glow(g,0,0,22+8*pulse,a.shade,.42);
    // Metal fragments converge on the weapon and break outward at the instant
    // the new geometry appears. No separate timer touches the shop state.
    g.save();g.rotate(t*.45);
    for(let i=0;i<12;i++){
      g.rotate(Math.PI/6);
      const radius=19+15*(1-lift)+7*burst;
      if(!still&&burst<1){
        g.globalAlpha=1-burst;
        avatarLine(g,[[radius,0],[radius+2+pulse*(i%2?7:14),0]],i%2?a.tone:a.light,1.15);
      }
      g.globalAlpha=.7;
      if(i%2===0)facet(g,17+4*burst,0,1.6,a.shade,a.tone);
    }
    g.restore();
    g.rotate(-.22-.38*Math.sin(lift*Math.PI));
    const size=1+.12*pulse-.12*Math.sin(lift*Math.PI);
    g.scale(size,size);g.translate(-9,0);
    drawWeaponGraphic(g,w,{rank:lift>=1?5:4,flash:0,fireIn:0,cycle:1});
    g.restore();
  }

  return {palette,unlocked,collection,ornament,trackSkins,summary:()=>results.get(run),
    inspect,power,tick,evolve,syncEvolutions};
})();
