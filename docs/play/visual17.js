'use strict';

// Decorative layers share the game's paint loop. They do not consume combat
// randomness, update a player or add data to a room frame or a checkpoint.
globalThis.kotatoVisual = (() => {
  const key='kotato-weather-v17';
  let enabled=true;
  try { enabled=localStorage.getItem(key)!=='off'; } catch {}
  const reduced=()=>!save.effects || steadyPreviews?.matches || globalThis.kotatoPrefs?.low();
  function weatherSetting(){
    const label=enabled?(reduced()?'Paused':'On'):'Off';
    return `<button data-pref="weather" aria-pressed="${enabled}">Arena weather <b>${label}</b></button>
      ${enabled&&reduced()?'<p>Weather pauses with reduced motion, reduced effects, low graphics or battery saver.</p>':''}`;
  }
  function toggleWeather(){
    enabled=!enabled;
    try {localStorage.setItem(key,enabled?'on':'off');}catch{}
  }

  // Ice holds shallow indentations for a few seconds. Cache one small cutout per
  // gait, with a dark groove and a sunlit lip, rather than redrawing every toe.
  const imprints=new Map(),tracks=[];
  function imprint(kind){
    if(imprints.has(kind))return imprints.get(kind);
    const c=document.createElement('canvas');c.width=c.height=64;
    const g=c.getContext('2d');
    g.translate(32,32);g.lineJoin=g.lineCap='round';
    for(const raised of [true,false]){
      const ink=raised?'#e3ffff':'#144568';
      g.save();if(raised)g.translate(-1,3);
      if(kind==='crawl'){
        // A dragging belly scores parallel grooves instead of leaving paw pads.
        for(const y of [-5,4])avatarLine(g,[[-28,y-4],[-13,y+1],[1,y+2],[23,y-4]],ink,y<0?6:3);
      }else if(kind==='scuttle'){
        for(const side of [-1,1])avatarPoly(g,[[-15,side*4],[-4,side*14],[22,side*10],[2,side*5]],ink);
      }else{
        const heavy=kind==='lumber',quick=kind==='bound';
        if(heavy){
          avatarLine(g,[[-7,-12],[-17,-19],[-18,-25],[-26,-29]],ink,2.5);
          avatarLine(g,[[-9,13],[-13,19],[-8,24],[-14,30]],ink,2.5);
        }
        ellipse(g,ink,-8,0,quick?14:11,heavy?17:quick?8:12);
        for(const y of heavy?[-14,0,14]:[-9,9]){
          const x=heavy&&!y?13:9;
          if(quick)avatarPoly(g,[[4,y-5],[24,y*1.3],[9,y+5],[4,y+3]],ink);
          else ellipse(g,ink,x,y,heavy?7:6,heavy?6:5);
        }
      }
      g.restore();
    }
    imprints.set(kind,c);return c;
  }
  function iceStep(e,{kind,gait},pose,side){
    if(reduced()||document.hidden)return;
    const drag=kind==='crawl';
    // The sprites face the camera. Turn their stance into the direction of
    // travel so the two tracks remain distinct on horizontal crossings.
    const spread=gait.spread*(1-.77*Math.abs(pose.dx));
    const x=e.x+e.r*(drag?pose.sway:side*spread+pose.dx*.37);
    const y=e.y+e.r*(drag?.85:1.095+pose.dy*.165+side*pose.dx*.36);
    const pool=globalThis.kotatoWorld?.surfaceAt({x,y});
    if(!pool)return;
    const size=Math.min(36,e.r*(drag?1.6:kind==='lumber'?1.33:1.12));
    // Keep the whole impression inside the jagged rim, even for a boss.
    if(Math.hypot(x-pool.x,y-pool.y)+size*.5>pool.r*.95)return;
    if(tracks.length===96)tracks.shift();
    tracks.push({x,y,size,angle:Math.atan2(pose.dy,pose.dx)+side*.11,
      sprite:imprint(kind),age:0,life:kind==='lumber'?3.5:2.45});
  }
  let lastIceTime=0,iceWave=-1;
  function iceTracks(g,now){
    const dt=now-lastIceTime;
    lastIceTime=now;
    if(run.config.map!==5||iceWave!==run.wave||!['play','pause'].includes(mode)||reduced()||document.hidden){
      tracks.length=0;iceWave=run.wave;
    }
    if(!tracks.length)return;
    let kept=0;
    for(const print of tracks){
      if(mode==='play')print.age+=Math.max(0,dt);
      if(print.age>=print.life)continue;
      tracks[kept++]=print;
      if(!visibleActor(print,print.size))continue;
      g.save();g.translate(print.x,print.y);g.rotate(print.angle);
      const t=print.age/print.life;
      g.globalAlpha=.83*(1-t*t);
      g.drawImage(print.sprite,-print.size/2,-print.size*.4,print.size,print.size*.8);
      g.restore();
    }
    tracks.length=kept;
  }
  // A stable set of depths and staggered phases keeps the sky continuous
  // across frames, and makes skipped frames inexpensive on smaller devices.
  const wrap=(n,w)=>((n%w)+w)%w;
  const air=Array.from({length:124},(_,i)=>({
    u:wrap(i*.754877666+.49,1),v:wrap(i*.569840296+.15,1),
    z:.35+.65*wrap(i*.618033989+.38,1),phase:i*2.399963
  }));
  const skies=[
    {wind:-143,fall:510,density:1.45,tint:'#9fbdcf'}, // Quarry · showers
    {wind:48,fall:-116,density:.85,tint:'#ffbc67'},  // Foundry · hot drafts
    {wind:226,fall:18,density:1.08,tint:'#dca559'},   // Wasteland · dust storm
    {wind:-59,fall:64,density:.98,tint:'#ea8059'},    // Volcanic · falling ash
    {wind:38,fall:395,density:.53,tint:'#9ff6d9'},    // Laboratory · coolant mist
    {wind:76,fall:91,density:1.55,tint:'#c4edff'},    // Caverns · snow flurries
    {wind:93,fall:71,density:.55,tint:'#d1b86d'}      // Dead Forest · fallen leaves
  ];
  const streak=(g,x,y,dx,dy)=>{
    g.moveTo(x,y);g.lineTo(x+dx,y+dy);
  };
  // Reuse low-resolution, translucent cloud textures for dust and vapor.
  const clouds=new Map();
  function cloud(color){
    if(!clouds.has(color)){
      const c=document.createElement('canvas');c.width=256;c.height=80;
      const g=c.getContext('2d');
      g.scale(3.2,1);
      const gradient=g.createRadialGradient(40,40,0,40,40,40);
      gradient.addColorStop(0,color);gradient.addColorStop(.5,color+'65');gradient.addColorStop(1,color+'00');
      g.fillStyle=gradient;g.fillRect(0,0,80,80);
      clouds.set(color,c);
    }
    return clouds.get(color);
  }
  function weather(now){
    if(!enabled||reduced()||document.hidden)return;
    const m=run.config.map, sky=skies[m];
    if(!sky)return;
    const w=view.width,h=view.height,t=now/1000;
    if(w<1||h<1)return;
    const vx=view.x*view.scale,vy=view.y*view.scale;
    const count=Math.min(air.length,Math.ceil((18+w*h/12000)*sky.density));
    const gust=Math.sin(t*.83+m)*.55+Math.cos(t*.41)*.45;
    const drift=t+gust*.27;
    ctx.save();
    // Screen-size droplets at every zoom level. Spawn marks, combat effects,
    // players and pickups are painted later, always above the weather.
    ctx.setTransform(view.dpi,0,0,view.dpi,0,0);
    ctx.lineCap='round';
    if(m===2 || m===4){
      const band=Math.min(w*.86,710),height=band*(m===4?.34:.18);
      const texture=cloud(sky.tint);
      for(let i=0;i<6;i++){
        const {u,v,z}=air[i];
        const x=wrap((w+band)*u+sky.wind*drift*z-vx*.25,w+band)-band;
        const y=wrap(h*v+height*.12*Math.cos(t*.8+i)-vy*.25,h+height)-height;
        ctx.globalAlpha=(m===4?.19:.2)*z;
        ctx.drawImage(texture,x,y,band,height);
      }
    }
    for(let i=0;i<count;i++){
      const {u,v,z,phase}=air[i];
      const fall=m===3&&i%4===0?-100:sky.fall;
      const px=u*(w+48)+(sky.wind*drift-vx*.55)*z;
      const py=v*(h+48)+(fall*t-vy*.55)*z;
      const x=wrap(px,w+48)-24, y=wrap(py,h+48)-24;
      const a=t*(1.4+z)+phase;
      ctx.globalAlpha=.25+.4*z;
      if(m===0||m===4){
        if(i%5===0){
          const ripple=wrap(phase+t*1.15,1);
          const sx=wrap(u*w-vx*.8,w),sy=wrap(v*h-vy*.8,h);
          ctx.globalAlpha=(1-ripple)*.43;
          ctx.strokeStyle=sky.tint;ctx.lineWidth=1;
          ctx.beginPath();ctx.ellipse(sx,sy,ripple*7+.5,ripple*2.8+.3,0,0,Math.PI*2);ctx.stroke();
        }else{
          ctx.strokeStyle=sky.tint;ctx.globalAlpha=.18+.27*z;ctx.lineWidth=.6+.5*z;
          ctx.beginPath();streak(ctx,x,y,(m===4?1.1:-4.5)*z,(m===4?10:16)*z);ctx.stroke();
        }
      }else if(m===1||m===3&&fall<0){
        const sparkX=x+12*Math.sin(a);
        const heat=z*(.76+.22*Math.cos(a*2));
        ctx.globalAlpha=heat*.3;
        ellipse(ctx,'#ff8c29',sparkX,y,3*z,5*z);
        ctx.globalAlpha=heat;
        ctx.strokeStyle=i%3?'#ffca66':'#ff8831';ctx.lineWidth=1.75*z;
        ctx.beginPath();streak(ctx,sparkX,y,-1.4*z,5*z);ctx.stroke();
      }else if(m===2){
        ctx.strokeStyle=sky.tint;ctx.lineWidth=1+z*.55;
        ctx.beginPath();streak(ctx,x,y,(i%4===0?19:5)*z*(1+gust*.3),.9);ctx.stroke();
      }else if(m===3){
        ctx.globalAlpha=.32+.4*z;
        ctx.strokeStyle=i%2?'#e0c7ac':'#17120e';ctx.lineWidth=z*2.2;
        ctx.beginPath();streak(ctx,x+Math.sin(a)*5,y,z*3*Math.sin(a),2*Math.cos(a));ctx.stroke();
      }else if(m===5){
        const fx=x+Math.sin(a)*z*12;
        if(i%10!==0)ellipse(ctx,'#e7f9ff',fx,y,1.8*z,1.95*z);
        else {
          ctx.strokeStyle='#e7f9ff';ctx.lineWidth=.95;ctx.beginPath();
          for(let k=0;k<3;k++){
            const angle=a*.37+k*Math.PI/3;
            const dx=4*z*Math.cos(angle),dy=4*z*Math.sin(angle);
            streak(ctx,fx-dx,y-dy,dx*2,dy*2);
          }
          ctx.stroke();
        }
      }else {
        ctx.save();ctx.translate(x+13*Math.sin(a),y+7*Math.cos(a));ctx.rotate(a*.69);
        ctx.scale(z,z*(.2+.8*Math.abs(Math.cos(a))));
        ctx.fillStyle=['#cc994d','#a3a450','#dc8541'][i%3];
        ctx.beginPath();ctx.moveTo(-7,0);ctx.quadraticCurveTo(-1,-6,6,0);ctx.quadraticCurveTo(0,6,-7,0);ctx.fill();
        ctx.strokeStyle='#5c3922';ctx.beginPath();streak(ctx,-9,0,13,0);ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
  }

  let portraits=[],start=0,lastPaint=0;

  function screen(next){
    portraits=[];
    if(next!=='won')return;
    const heading=panel.querySelector('h2');
    if(!heading?.insertAdjacentHTML)return;
    const winner=isCompetitive()?competitiveStandings()[0]?.seat:null;
    const members=run.team.map((p,seat)=>{
      const out=p.hp<=0||p.eliminated;
      const cheering=!out&&(winner===null||seat===winner);
      const title=out?'Out':winner===seat?'Winner':'';
      const label=(run.team.length>1?'P'+(seat+1)+' · ':'')+safe(p.nickname||p.profile.name);
      const markup=`<figure class="${out?'out':cheering?'cheering':''}"><canvas id="pose17-${seat}" width="400" height="310" aria-hidden="true"></canvas>
        <figcaption><span>${label}</span>${title?`<b>${title}</b>`:''}</figcaption></figure>`;
      return {p,seat,cheering,markup};
    });
    heading.insertAdjacentHTML('afterend',`<section aria-label="Final lineup" class="victory17" data-count="${members.length}">${members.map(m=>m.markup).join('')}</section>`);
    portraits=members.map(({p,seat,cheering})=>{
      const g=$('pose17-'+seat)?.getContext('2d');
      const actor={...p,inv:0,maxHp:p.hp||1};
      const slots=p.kit.filter(s=>weapons[s.id]).map(s=>({...s,flash:0,fireIn:0}));
      slots.sort((a,b)=>b.rank-a.rank);
      return {g,actor,worn:visibleGear(p),slots,seat,cheering};
    }).filter(card=>card.g);
    start=performance.now();lastPaint=-Infinity;
    celebrate(start);
  }

  function celebrate(now){
    if(!portraits.length||document.hidden||now-lastPaint<1000/24)return;
    const still=reduced();
    lastPaint=now;
    for(const card of portraits){
      const t=Math.max(0,(now-start)/1000-card.seat*.14);
      if(card.finished)continue;
      // After a few hops hold the final pose, then cost nothing while the
      // results are open. Eliminated teammates stay still on their podium.
      card.finished=still||!card.cheering||t>=8;
      pose(card,card.finished?0:t);
    }
  }

  function hand(g,x,y,side){
    g.save();g.translate(x,y);g.scale(side,1);
    ellipse(g,'#251e18',0,0,6.5,6);
    ellipse(g,'#855a36',0,0,5.3,4.8);
    avatarPoly(g,[[-4,0],[-3,-4],[1,-4.7],[4,-2],[4,0],[2,2]],'#df9757');
    avatarLine(g,[[-3,-3],[1,-3.6],[3,-2]],'#ffe095',1.2);
    for(const x of [-1,1.5])avatarLine(g,[[x,-2.6],[x-.6,.4]],'#6d4526',.9);
    ellipse(g,'#c47e48',-4,-.9,2.5,3);
    g.restore();
  }

  function pose({g,actor,worn,slots,cheering},t){
    const primary=slots[0],kind=weapons[primary?.id]?.kind;
    const magic=kind==='magic',melee=kind==='axe';
    const phase=(t/(magic?2:melee?1.76:1.58))%1;
    const u=Math.min(1,phase/.43);
    const jump=cheering?4*u*(1-u):0;
    const dip=cheering?Math.max(0,1-Math.abs(phase-.48)/.07):0;
    const swing=cheering?Math.sin(t*4):0;
    const lift=jump*(magic?16:13)-dip*3;
    g.clearRect(0,0,400,310);
    g.save();g.setTransform(2.25,0,0,2.25,200,202);g.lineCap=g.lineJoin='round';
    if(cheering){
      glow(g,0,-12,77,'#ffc651',.19);
      for(let i=0;i<19;i++){
        const {u,v,z,phase}=air[i];
        const x=(u-.5)*152+4*Math.sin(phase+t*2),y=wrap(v*118+t*29,118)-86;
        g.save();g.translate(x,y);g.rotate(phase+t*3);g.scale(z,z);
        g.globalAlpha=Math.max(0,Math.min(1,(y+86)/22,(32-y)/14));
        g.fillStyle=['#ffda83','#f78d49','#fff2b9','#a1cdc0'][i%4];g.fillRect(-1,-2.7,2,5.4);g.restore();
      }
    }
    // Bevels on the podium and a shrinking contact shadow anchor each jump.
    const trim=cheering?'#f0ba65':'#898b79';
    ellipse(g,'#14150fbb',0,35,56,8);
    ellipse(g,'#201f19',0,32,52,9);
    ellipse(g,cheering?'#936137':'#50514a',0,31,51,8);
    ellipse(g,trim,0,29,51,8);
    ellipse(g,'#423e31',0,29,48,6.5);
    ellipse(g,'#191712a9',0,29,30-jump*9,4.6-jump);
    avatarPoly(g,[[0,34],[5,38],[0,42],[-5,38]],trim,'#352819',1);
    avatarLine(g,[[-2,38],[0,36],[2,38]],'#fff2c4',.8);

    g.save();g.translate(0,-lift);g.rotate(-.07*jump+.025*swing);
    // Fan the sidearms behind the character, leaving the face and gear clear.
    for(let i=1;i<slots.length;i++){
      const angle=-2.82+(i-1)*(magic?1.41:1.68)/Math.max(3,slots.length-2)+swing*.045;
      g.save();g.rotate(angle);g.translate(31,0);g.scale(.86,Math.cos(angle)<0?-.86:.86);
      drawWeaponGraphic(g,weapons[slots[i].id],slots[i]);g.restore();
    }
    const right=cheering?-10-6*jump+2*swing:9;
    const left=cheering?(melee?5:-6)-11*jump-2*swing:9;
    for(const side of [-1,1]){
      const arm=[[side*19,8],[side*29,7],[side*34,side>0?right:left]];
      avatarLine(g,arm,'#211d18',8);avatarLine(g,arm,'#805139',5);
      avatarLine(g,arm.slice(1),'#c68647',3);
    }
    drawAvatarLimbs(g,actor.profile,1.6*jump,worn.boots,true);
    drawBody(g,actor.profile,jump,actor,t*1000,worn);
    globalThis.kotatoJourney?.drawStyle(g,actor.cosmetic,t*1000);
    hand(g,-34,left,-1);
    if(primary){
      g.save();g.translate(34,right);
      g.rotate(cheering?(magic?-1.3:melee?-.97:-.66)-jump*(melee?.47:.25)+.08*swing:.12);
      g.scale(1.2,1.2);
      drawWeaponGraphic(g,weapons[primary.id],primary);
      g.restore();
    }
    hand(g,34,right+2,1);
    g.restore();g.restore();
  }

  return {weather,weatherSetting,toggleWeather,screen,celebrate,iceStep,iceTracks};
})();
