'use strict';

globalThis.kotatoWorld = (() => {
  const reduced=()=>!save.effects || globalThis.kotatoPrefs?.low() || steadyPreviews?.matches;
  const trainingWaves=()=>Math.max(1,Math.min(waveIntroductions.length,discoveredCount()));
  function optionsMarkup(){
    const n=trainingWaves();
    options.training=minmax(Math.trunc(options.training)||0,0,n-1);
    return `<div class="world-options"><p id="arena-tip">${arenas[options.map].tip??''}</p>
      <label id="training-pick" ${isPractice(options)?'':'hidden'}>Training wave
      <select data-option="training">${Array.from({length:n},(_,i)=>`<option value="${i}" ${i===options.training?'selected':''}>${i+1} · ${waveIntroductions[i].name}</option>`).join('')}</select></label></div>`;
  }
  function optionsChanged(){
    const tip=$('arena-tip'),pick=$('training-pick');
    if(tip)tip.textContent=arenas[options.map].tip??'';
    if(pick)pick.hidden=!isPractice(options);
  }
  const practiceChoice = new Map();
  function bench(p,editable) {
    const picks=weapons.map((w,id)=>({w,id})).filter(({w})=>!w.recipe&&(!w.opens||w.opens(save)));
    const seat=run.team.indexOf(p),choice=practiceChoice.get(seat)??0;
    const selected=picks.some(({id})=>id===choice)?choice:0;
    return `<div class="training-bench">
      <label>Practice weapon<select data-training-seat="${seat}" ${editable?'':'disabled'}>
      ${picks.map(({w,id})=>`<option value="${id}" ${selected===id?'selected':''}>${w.name}</option>`).join('')}</select></label>
      <button id="equip-training" data-market="train-weapon" data-slot="${selected}" ${editable?'':'disabled'}>${p.kit.length>=kitLimit?'Replace last':'Equip free'}</button>
      </div>${globalThis.kotatoPractice?.markup(p,editable)??''}`;
  }
  function selectTraining(field) {
    const id=Number(field.value);
    practiceChoice.set(Number(field.dataset.trainingSeat),id);
    const equip=$('equip-training');
    if(equip)equip.dataset.slot=String(id);
  }
  function equip(p,id) {
    if(!isPractice()||!Number.isInteger(id)||!weapons[id]||weapons[id].recipe)return false;
    if(!p.peer&&weapons[id].opens&&!weapons[id].opens(save))return false;
    p.kit[Math.min(kitLimit-1,p.kit.length)]={id,rank:1,fireIn:0};
    return true;
  }

  // A preference on this device, scoped to the player who chose the character.
  const heroKey=()=> 'kotato-hero-'+kotatoAccount.checkpointOwner;
  let mini=null,lastPaint=0;
  function remember(id) { try { localStorage.setItem(heroKey(),String(id)); } catch {} }
  function home(){
    let id=0;
    try { id=Number(localStorage.getItem(heroKey())); } catch {}
    if(!classes[id] || (classes[id].opens && !classes[id].opens(save)))id=0;
    const hero=run.team[0];
    hero.profile=classes[id];
    hero.hp=hero.maxHp=hero.profile.hp;
    hero.cosmetic=globalThis.kotatoJourney?.chosen(id)??0;
    panel.querySelector('h1')?.insertAdjacentHTML?.('beforeend',`<canvas id="home-potato" width="176" height="156" aria-label="${hero.profile.name}"></canvas>`);
    mini=panel.querySelector('#home-potato');
    lastPaint=0;
    paintFloor();
  }
  function idle(p,now) {
    const t=reduced()?0:now*.0023;
    p.facing=-.29+.38*Math.sin(t*.71);
    p.stride=.46*Math.sin(t);
    ctx.translate(0,Math.sin(t)*1.8);
    if(mini?.getContext&&mini.clientWidth&&(lastPaint===0||!reduced()&&now-lastPaint>50)){
      const g=mini.getContext('2d');
      g.clearRect(0,0,176,156);
      g.save();g.translate(88,78+Math.sin(t)*4);g.scale(2.03,2.03);
      drawAvatarLimbs(g,p.profile,p.stride);
      drawBody(g,p.profile,p.stride,p,now);
      globalThis.kotatoJourney?.drawStyle(g,p.cosmetic,now);
      g.restore();lastPaint=now;
    }
  }

  function attire(g,gear,accent){
    const edge='#241e22',steel='#c3c9b3';
    const poly=(pts,color,outline=edge,width=1.4)=>avatarPoly(g,pts,color,outline,width);
    const both=fn=>{for(const sign of [-1,1]){g.save();g.scale(sign,1);fn();g.restore();}};
    if(gear==='vampire') {
      both(()=>{
        poly([[11,-14],[22,-17],[29,-25],[26,-9],[21,2]],'#442534');
        poly([[18,-12],[26,-20],[22,-7]],'#bd4754',null);
        poly([[17,14],[29,8],[21,24],[6,26]],'#761f38');
      });
      poly([[-21,-13],[-13,-24],[-4,-27],[8,-26],[18,-21],[21,-13],[10,-18],[-1,-10],[-11,-18]],'#382536');
    } else if(gear==='tank'){
      both(()=>{
        poly([[18,-14],[27,-11],[29,9],[22,17],[16,11]],'#3b493e');
        for(let y=-7;y<10;y+=6)avatarLine(g,[[20,y],[26,y+2]],steel,1.5);
      });
      poly([[-27,-9],[-24,-18],[-16,-25],[0,-28],[18,-23],[25,-15],[28,-7],[8,-11],[-13,-11]],accent);
      poly([[-25,-13],[-2,-16],[25,-12],[26,-7],[0,-11],[-26,-8]],'#34463d');
      avatarLine(g,[[-17,-21],[0,-26],[14,-22]],'#a3c1a6',2);
      for (const x of [-19,-10,10,19])avatarBolt(g,x,-14,1.1);
    } else if(gear==='assassin'){
      poly([[-24,12],[-27,-7],[-22,-21],[-5,-30],[11,-26],[24,-16],[27,3],[19,14],[15,-9],[0,-15],[-14,-10],[-18,14]],accent);
      avatarLine(g,[[-20,-7],[0,-16],[19,-9]],'#b99ade',2);
      poly([[-4,-19],[0,-25],[4,-20],[0,-16]],'#edbced');
    } else if(gear==='engineer'){
      poly([[-23,-12],[-22,-18],[-16,-24],[0,-28],[17,-23],[23,-13]],'#d28529');
      poly([[-6,-13],[-5,-28],[4,-28],[6,-13]],'#ffcf62');
      poly([[-27,-14],[0,-17],[27,-13],[27,-9],[0,-12],[-27,-10]],'#ffc356');
      both(()=>{
        ellipse(g,edge,10,-17,7.6,6.7);ellipse(g,steel,10,-17,6.1,5.5);
        ellipse(g,'#23484d',10,-17,4.9,4.4);ellipse(g,'#94dce1',8.6,-18,2.3,1.4);
        avatarBolt(g,20,-14);
      });
    } else if(gear==='merchant'){
      poly([[-24,-12],[-26,-19],[-16,-23],[-11,-28],[10,-28],[23,-19],[21,-12]],'#763840');
      avatarHeadband(g,accent,gear);
      poly([[-6,-18],[0,-24],[6,-17],[0,-12]],'#f1bf5b');
      ellipse(g,'#4da391',0,-18,2.2,2.8);
      for(const x of [19,22,25]){ellipse(g,'#5e3b25',x,10,2.8,4.5);ellipse(g,'#ffc665',x,10,1.4,3);}
    } else if(gear==='berserker'){
      both(()=>{
        poly([[11,-20],[21,-18],[28,-22],[30,-29],[31,-17],[26,-10],[14,-9]],'#e0cea4');
        avatarLine(g,[[19,-15],[24,-14],[29,-19]],'#a48965',1.4);
      });
      avatarHeadband(g,accent,gear);
      poly([[-7,-14],[-5,-27],[2,-30],[5,-22],[9,-17],[0,-11]],'#b63525');
    } else if(gear==='gambler'){
      poly([[-20,-16],[-16,-27],[-2,-25],[13,-29],[18,-15],[25,-12],[22,-8],[-24,-11],[-29,-17]],'#304237');
      poly([[-19,-18],[17,-20],[17,-16],[-18,-14]],'#ad4c3d');
      poly([[9,-14],[3,-25],[12,-29],[18,-19]],'#e8ddbd');
      poly([[8,-23],[10,-26],[13,-23],[11,-20]],'#b43835',null);
    } else if(gear==='ghost'){
      both(()=>{
        poly([[14,-20],[23,-26],[22,-18],[28,-15],[24,-9],[18,-8]],'#9ae7d5');
        ellipse(g,'#67e7c7',28,-3,2.5,4);ellipse(g,'#dbfff1',28,-3,1.5,1.8);
      });
      poly([[-21,-19],[-9,-24],[0,-29],[9,-24],[21,-18],[0,-12]],'#44867f');
      poly([[-6,-21],[0,-27],[6,-21],[0,-15]],'#bffff0');
    }
  }
  function face(g,gear,p,now){
    if(gear==='assassin'){
      avatarPoly(g,[[-19,3],[-7,7],[0,4],[10,7],[19,3],[16,15],[3,22],[-12,18]],'#312a42','#241d2e',1.5);
      avatarLine(g,[[-11,10],[3,14],[12,10]],'#8f70b1',1.6);
    }
    if(gear==='vampire'){
      for(const x of [-8,8])avatarPoly(g,[[x-2.2,8],[x+2.2,8],[x,15]],'#fff0be','#5a3028',.7);
    }
    if(gear==='ghost'||gear==='vampire'){
      const eye=gear==='ghost'?'#99ffe5':'#ff5950';
      for(const x of [-8,8]){ellipse(g,eye,x,-1,2.3,1.9);ellipse(g,'#fff9da',x-.4,-1.4,.9,1);}
    }
    if(!p||reduced())return;
    if(p.hp<=0||p.inv>.43){
      for(const d of [-1,1]){
        avatarLine(g,[[14*d,-4],[6*d,-1],[13*d,1]],'#332325',2.2);
        if(p.hp<=0)avatarLine(g,[[13*d,-5],[6*d,2]],'#332325',2);
      }
    } else if(p.hp<p.maxHp*.35) {
      const y=2+3*Math.sin(now*.007);
      ellipse(g,'#2d4d54',17,y,1.7,3);ellipse(g,'#b4e2e6',16.7,y-.7,.9,1.9);
      avatarLine(g,[[-14,-6],[-5,-9],[0,-7]],'#5a392c',1.6);
    } else if(p.recoil>.052) {
      avatarLine(g,[[6,-2],[9,-4],[14,-3]],'#35282a',2);
      avatarLine(g,[[-15,-8],[-4,-6]],'#35282a',2);
    }
  }


  // The same surface layout is used on every device. Damage and drift are
  // calculated on the host. Time-dependent vents use the shared wave clock.
  const surfaces=[
    [275,270,68],[785,220,57],[1360,350,95],[1910,218,69],[2200,480,84],
    [578,502,95],[940,580,70],[1625,690,72],[1960,855,89],[286,881,94],
    [681,887,79],[1335,992,81],[964,1130,77],[516,1299,90],[250,1538,56],
    [906,1480,63],[1428,1464,85],[1708,1248,70],[2102,1411,99],[2214,1103,66]
  ].map(([x,y,r],id)=>({x,y,r,id}));
  const surfaceAt=p=>surfaces.find(s=>(s.x-p.x)**2+(s.y-p.y)**2<s.r*s.r);
  const activeVent=id=>((waveDuration(run.wave)-run.time+id*1.6)%5)<1.55;
  function paint(g,kind,rand){
    if(!['lab','lava','woods','ice'].includes(kind))return;
    g.save();
    if(kind==='lab'){
      for(let x=0;x<world.w;x+=160)for(let y=0;y<world.h;y+=160){
        box(g,(x+y)%320?'#58787232':'#131f1d22',x,y,159,159);
        g.strokeStyle='#1d28269c';g.lineWidth=3;g.strokeRect(x,y,160,160);
        g.strokeStyle='#92b7aa42';g.lineWidth=1;g.strokeRect(x+3,y+3,154,154);
        for(const dx of [9,151])ellipse(g,'#243231',x+dx,y+9,3,3);
      }
      for(let x=155;x<world.w;x+=860){
        box(g,'#1a2426',x-3,0,24,world.h);box(g,'#536361',x,0,14,world.h);box(g,'#79938d',x+3,0,3,world.h);
        for(let y=75;y<world.h;y+=156){box(g,'#152623',x-5,y,24,15);box(g,'#536463',x-4,y+3,22,8);box(g,'#7ef5a7',x+3,y+11,8,3);}
      }
    } else {
      for(let i=0;i<88;i++){
        const x=rand()*world.w,y=rand()*world.h;
        g.save();g.translate(x,y);g.rotate(rand()*fullCircle);
        const scale=.52+rand()*.86;g.scale(scale,scale);
        if(kind==='woods'){
          avatarLine(g,[[-43,0],[-25,5],[-4,0],[15,-10],[44,-11]],'#241d1a',7);
          avatarLine(g,[[-43,0],[-25,4],[-4,-1],[15,-11],[43,-11]],'#5b4933',3);
          avatarLine(g,[[9,-9],[18,12],[42,15]],'#392719',4);
          for(let j=0;j<7;j++)ellipse(g,j%2?'#816b3c92':'#66803889',rand()*90-45,rand()*44-22,7,2.9);
        }else{
          const path=[[-62,-5],[-43,0],[-12,-8],[6,3],[35,-8],[76,7]];
          avatarLine(g,path,kind==='ice'?'#234253a3':'#261918',6);
          avatarLine(g,path,kind==='ice'?'#b5e7ff93':'#a54629',2);
          avatarLine(g,[[6,3],[9,14],[20,26]],kind==='ice'?'#aeeaff6f':'#7a3220',2);
        }
        g.restore();
      }
    }
    for(const s of surfaces){
      g.save();g.translate(s.x,s.y);g.scale(s.r/80,s.r/80);
      const shade={lava:['#271816','#873727','#bc4524'],ice:['#295266','#5e9cbd','#74bdd5'],woods:['#272818','#394720','#617338'],lab:['#17251e','#2c5c33','#5ca836']}[kind];
      const rim=Array.from({length:17},(_,i)=>{
        const t=i*fullCircle/17,r=76+rand()*11;return [Math.cos(t)*r,Math.sin(t)*r];
      });
      avatarPoly(g,rim,shade[1],shade[0],9);
      avatarPoly(g,rim.map(([x,y])=>[x*.87,y*.87]),shade[2],null);
      if(kind==='lava'){
        for(let i=0;i<17;i++){
          const [x,y]=rim[i];
          ellipse(g,'#211818',x,y,17,10);ellipse(g,'#49312a',x-1,y-3,14,7);
          ellipse(g,'#a75838',x*.94,y*.94-5,7,2);
        }
        for(let j=0;j<13;j++){
          const x=rand()*80-40,y=rand()*80-40;
          avatarLine(g,[[x-14,y+7],[x,y],[x+8,y+3],[x+15,y-6]],'#e46b31',3);
        }
      } else if(kind==='ice'){
        for(let i=1;i<rim.length;i+=3){
          const [x,y]=rim[i];
          avatarLine(g,[[x,y],[x*.57,y*.49],[x*.35,y*.42],[x*.18,y*.16]],'#367494',2.5);
          avatarLine(g,[[x-1,y],[x*.57-1,y*.49],[x*.35-1,y*.42]],'#d8f9ff',1.6);
        }
        for(const dx of [-38,-16,4]){
          avatarPoly(g,[[dx-19,22],[dx+20,-33],[dx+30,-32],[dx-6,21]],'#e3f8ff54');
        }
        for(const dx of [-35,-11,22]){
          const y=-64-Math.abs(dx)*.15;
          avatarPoly(g,[[dx-12,y],[dx-3,y-30],[dx+11,y-8],[dx+7,y+6]],'#91d6ed','#33566d',2);
          avatarLine(g,[[dx-3,y-26],[dx+3,y+1]],'#e5feff',3);
        }
      } else if(kind==='woods'){
        for(let i=0;i<16;i++){
          g.save();g.rotate(i*fullCircle/16);
          const h=46+rand()*39;
          avatarPoly(g,[[-7,12],[-12,h-10],[0,h+8],[13,h-12],[5,11]],i%2?'#547236':'#7d943d','#252d19',2.8);
          avatarLine(g,[[0,6],[1,h-18],[0,h]],'#c8cc76',1.6);
          avatarPoly(g,[[-9,h-24],[-16,h-14],[-8,h-16]],'#dfda9a');
          g.restore();
        }
        for(let j=0;j<12;j++){
          const x=rand()*64-32,y=rand()*64-32;
          ellipse(g,'#392534',x,y,9,9);ellipse(g,'#9757a1',x,y-2,6,6);ellipse(g,'#f5d8ff',x-2,y-4,2,2);
        }
      } else{
        for(let j=0;j<19;j++){
          const [x,y]=rim[j%rim.length],f=.32+rand()*.59;
          ellipse(g,'#336b28',x*f,y*f,8,6);ellipse(g,'#aaee46',x*f,y*f-2,6,4);
        }
        g.rotate(s.id*.38);
        box(g,'#16251f',41,-40,50,72);box(g,'#586460',45,-36,42,64);
        for(let y=-30;y<26;y+=9)box(g,'#243832',50,y,32,5);
        box(g,'#95e54d',39,-21,5,25);
      }
      g.restore();
    }
    g.restore();
  }

  function startWave(){
    for(const p of run.team){
      p.turret=null;p.glideX=0;p.glideY=0;p.venomTime=0;
      if(p.profile.name==='Gambler')p.rollPower=.7+Math.random()*.85;
    }
  }
  function onSpawn(e){
    if(e.boss)return;
    const m=run.config.map;
    if(m===4&&!e.mutation&&e.seed<1.4){
      e.mutation=['armor','poison','explosive'][e.id%3];
      if(e.mutation==='armor')e.eliteShield=Math.ceil(e.hp*.32);
    }
    if(m===5&&e.seed<2.2)e.frost=true;
    if(m===6&&e.seed<1.7){e.venom=true;e.mutation??='poison';}
  }
  function turret(p,owner,dt){
    if(!p.turret||p.turret.remaining<=0){
      p.turret={x:minmax(p.x-42,40,world.w-40),y:minmax(p.y+9,40,world.h-40),remaining:8,delay:.25,angle:0};
    }
    const t=p.turret;
    t.remaining-=dt;t.delay-=dt;
    if(t.delay>0)return;
    let target,range=510;
    for(const e of run.enemies)if(e.hp>0&&!(e.underground>0)){
      const d=distance(t,e);
      if(d<range){target=e;range=d;}
    }
    if(!target){t.delay=.06;return;}
    t.angle=Math.atan2(target.y-t.y,target.x-t.x);
    t.delay=.34/Math.max(.66,p.haste);
    const x=Math.cos(t.angle),y=Math.sin(t.angle);
    launchPlayerShot(p,{id:++run.serial,owner,weaponId:-1,x:t.x+x*14,y:t.y+y*14,dx:x*795,dy:y*795,damage:Math.round(12+p.damageBonus+run.wave*1.5),pattern:'single',pierce:0,life:.72,critical:false,hitIds:[]});
    t.flash=.1;
  }
  function advance(p,seat,vx,vy,dt){
    const map=run.config.map;
    const s=map>=3&&surfaceAt(p);
    if(map===5&&s){
      const k=1-Math.exp(-dt*3.2);
      vx=(p.glideX||0)*(1-k)+vx*k;vy=(p.glideY||0)*(1-k)+vy*k;
    }
    if(map===5){p.glideX=vx;p.glideY=vy;}
    move(p,vx*dt,vy*dt);
    if(s){
      if(map===3&&activeVent(s.id))hurtPlayer(p,3);
      if(map===4){hurtPlayer(p,2);p.slowTime=Math.max(p.slowTime,.24);}
      if(map===6){p.slowTime=Math.max(p.slowTime,.65);p.venomTime=1.25;}
    }
    if(p.venomTime>0){p.venomTime=Math.max(0,p.venomTime-dt);hurtPlayer(p,1);}
    if(p.hp<=0)return;
    if(p.profile.name==='Engineer'){
      turret(p,seat,dt);
      p.turret.flash=Math.max(0,(p.turret.flash||0)-dt);
    }
  }
  function igniteVents(){
    if(run.config.map!==3)return;
    for(const e of run.enemies)if(e.hp>0&&e.spawnMark<=0&&!(e.burnTime>.6)){
      const s=surfaceAt(e);
      if(s&&activeVent(s.id))igniteEnemy(e,3+run.wave*.4,1.2,null,-3);
    }
  }

  let shadowX=6,shadowY=4,lightFX=false;
  function shadow(g,x,y,rx,ry,lift){
    if(!lightFX||!lift)return;
    const f=Math.min(2.4,.35+lift/13);
    ellipse(g,'#0c0f1280',x+shadowX*f,y+shadowY*f,rx*1.04,ry*1.22);
  }
  function drawTurret(t){
    ctx.save();ctx.translate(t.x,t.y);
    castShadow(ctx,1,10,20,8,11);
    for(const sign of [-1,1]){
      box(ctx,'#262a28',sign*14-5,-5,10,20);
      for(let y=-2;y<14;y+=6)box(ctx,'#758284',sign*14-4,y,8,3);
    }
    ellipse(ctx,'#1b1e1a',0,0,16,13);
    ellipse(ctx,'#bb7437',0,-2,14,10);
    ctx.rotate(t.angle);
    box(ctx,'#24272a',3,-6,25,12);box(ctx,'#82919a',6,-4,19,8);box(ctx,'#f6daa3',8,-4,15,2);
    ellipse(ctx,'#292f2d',0,0,10,10);ellipse(ctx,'#e8b953',0,0,7,7);ellipse(ctx,'#d55539',1,-2,4,4);
    if(t.flash>0)ellipse(ctx,'#fff2ba',32,0,6,4);
    ctx.restore();
  }
  function floorLight(now){
    const map=run.config.map;
    lightFX=!reduced();
    const t=lightFX?now*.001:0;
    if(lightFX){
      shadowX=7*Math.sin(t*.71);shadowY=5+2*Math.cos(t*.48);
      for(const p of run.team)if(p.hp>0){
        glow(ctx,p.x-shadowX*8,p.y-58,180+12*Math.sin(t*2.1),map===5?'#82dfff':'#ffd277',.105);
      }
      const flash=run.effects.find(e=>e.type==='explosion'&&e.life>.14);
      if(flash){
        const d=distance(flash,run.team[0])||1;
        shadowX+=(run.team[0].x-flash.x)*8/d;shadowY+=(run.team[0].y-flash.y)*5/d;
        glow(ctx,flash.x,flash.y,225,'#ff9848',.32);
      }
    }
    if(map>=3){
      for(const s of surfaces)if(visibleActor(s,130)){
        const lava=map===3&&activeVent(s.id);
        if(lava)ellipse(ctx,'#fe902a',s.x,s.y,s.r*.7,s.r*.7);
        if(lightFX)glow(ctx,s.x,s.y,s.r*1.55,['#ff6a20','#95e845','#8dddff','#a6c754'][map-3],lava?.37:.13);
        if(!lightFX)continue;
        for(let i=0;i<8;i++){
          const phase=(t*(lava?1.5:.39)+i*.17+s.id*.086)%1;
          const x=s.x+Math.sin(s.id*3+i*4+phase*.6)*s.r*.6;
          const y=s.y+Math.cos(s.id+i*4)*s.r*.4-phase*(lava?80:25);
          const color=lava?'#ffdf6c':map===3?'#fa8544':map===4?'#ceff7b':map===5?'#d4fbff':'#efb3ff';
          ellipse(ctx,color,x,y,1.6+phase,1+Math.sin(phase*Math.PI)*(lava?6:1.5));
        }
      }
      for(const e of run.enemies)if(e.frost&&visibleActor(e,55)){
        ellipse(ctx,'#b9ecff80',e.x,e.y,e.r+5,e.r+5);
        avatarPoly(ctx,[[e.x-6,e.y-e.r],[e.x-2,e.y-e.r-11],[e.x+5,e.y-e.r]],'#b6e7ef','#517a98');
      }
    }
    for(const p of run.team)if(p.hp>0&&p.turret&&visibleActor(p.turret,48))drawTurret(p.turret);
  }
  return {optionsMarkup,optionsChanged,bench,selectTraining,equip,remember,home,idle,attire,face,
    paint,surfaceAt,startWave,onSpawn,advance,igniteVents,floorLight,shadow};
})();
