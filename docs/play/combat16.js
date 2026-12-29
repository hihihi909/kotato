'use strict';

// Shared campaign rules. Only the host advances combat. Presentation is
// local on every client, including guest-side sounds and graphic quality.
globalThis.kotatoCombat16=(()=>{
  const models=[
    ['Minigun','⫶','gun',5,.18,410,27,'twin','Twin belts fire paired red rounds. Every sixth pair punches through a second target.'],
    ['Flamethrower','♨','gun',8,.135,236,26,'torch','A weaving jet ignites enemies and detonates poison clouds.'],
    ['Plasma Cannon','◉','gun',27,.92,496,32,'plasma','Charged orbs burst on impact, slowing enemies in the blast.'],
    ['Chainsaw','⛓','axe',9,.145,102,23,'saw','Shreds a narrow arc, tearing through armor at double strength.'],
    ['Thunder Hammer','ϟ','axe',39,1.04,134,29,'thunder','A heavy strike arcs lightning to three nearby monsters.']
  ].map(([name,glyph,kind,damage,delay,range,price,pattern,description])=>({name,glyph,kind,damage,delay,range,price,pattern,description}));
  const arrivals=[
    {wave:7,type:'devourer',name:'The Devourer',description:'Swallows smaller monsters to gain armor, size and attack power. Stop it before its fourth meal.'},
    {wave:9,type:'razorwing',name:'Razorwing',description:'Darts sideways as it fires two curved blades. Move through the gap before the blades cross.'},
    {wave:12,type:'juggernaut',name:'The Juggernaut',description:'Charges in a straight line, plowing through barrels and crates. Its steel shell can be broken.'},
    {wave:13,type:'embersmith',name:'Ember Smith',description:'Fits breakable armor to two nearby horde monsters at a time. Each monster can receive its armor only once.'},
    {wave:17,type:'thornburst',name:'Thornburst',description:'Launches a seed that splits into six needles in midair. Take cover behind a crate to stop the seed.'},
    {wave:18,type:'queen',name:'The Queen',description:'Breeds waves of small hunters and spits venom. Defeat her to cut off reinforcements.'}
  ];
  const specs={
    devourer:{r:24,hp:42,speed:117,weight:2,brute:true},
    razorwing:{r:21,hp:40,speed:141,weight:1,shooter:true,eliteType:'razorwing',volley:2.85,unique:true},
    juggernaut:{r:31,hp:68,speed:94,weight:2,brute:true,eliteType:'juggernaut',volley:3.1},
    embersmith:{r:28,hp:63,speed:99,weight:1,brute:true,eliteType:'embersmith',volley:3.9,unique:true},
    thornburst:{r:25,hp:50,speed:107,weight:1,shooter:true,eliteType:'thornburst',volley:3.4,unique:true},
    queen:{r:30,hp:56,speed:93,weight:1,brute:true,shooter:true,eliteType:'queen',volley:2.8}
  };
  const art={
    razorwing:{waveArt:true,skin:['#bbeca8','#479d71','#193c3e'],eye:'#ffe28c',bone:'#e6f5ce',accent:'#75f5df',shape:[[-.86,-.38],[-.47,-.85],[0,-1.02],[.47,-.85],[.86,-.38],[.81,.18],[.37,.73],[0,1.04],[-.37,.73],[-.81,.18]],rough:.19,texture:'scales',face:'fangs'},
    embersmith:{waveArt:true,skin:['#acbc76','#606d41','#30332d'],eye:'#ffcd5f',bone:'#ead593',accent:'#ffad56',shape:[[-1.19,.51],[-1.27,-.36],[-.78,-.97],[-.34,-1.04],[.51,-1.01],[1.15,-.55],[1.24,.58],[.74,.91],[-.77,.91]],rough:.12,limbs:'heavy',texture:'rock',face:'mask'},
    thornburst:{waveArt:true,skin:['#c8de72','#558045','#28362e'],eye:'#f4f8b1',bone:'#eed290',accent:'#f4a2dc',shape:[[-1,.26],[-.85,-.46],[-.44,-.91],[.06,-1.05],[.48,-.87],[.94,-.43],[1,.29],[.58,.86],[-.04,1.04],[-.69,.78]],rough:.39,limbs:'tendrils',texture:'veins',face:'sucker'},
    devourer:{waveArt:true,skin:['#bed66f','#728d43','#223929'],eye:'#f8ca48',bone:'#e8d495',accent:'#e4bb69',shape:[[-1.19,.52],[-1.27,-.12],[-1.09,-.6],[-.74,-.73],[-.42,-.96],[.08,-1.09],[.69,-.85],[1.17,-.46],[1.24,.4],[.6,.94],[-.32,1.05]],rough:.35,limbs:'tendrils',crest:'spikes',texture:'veins',face:'sucker'},
    juggernaut:{waveArt:true,skin:['#acc08a','#61785f','#253630'],eye:'#ffc077',bone:'#dac9a3',accent:'#c17746',shape:[[-1.28,.56],[-1.34,-.15],[-.91,-.88],[-.29,-.99],[.45,-1.12],[1.17,-.59],[1.3,.51],[.75,.92],[-.82,.96]],rough:.12,limbs:'heavy',crest:'cowl',texture:'plates',face:'mask'},
    queen:{waveArt:true,skin:['#a6bc99','#63874c','#2f4140'],eye:'#ffe395',bone:'#e5d28c',accent:'#c099ec',shape:[[-1.1,.3],[-1.24,-.31],[-.71,-.71],[-.42,-1.06],[-.07,-.99],[.43,-1.04],[.83,-.58],[1.05,-.21],[1,.48],[.43,.9],[-.48,.89]],rough:.29,limbs:'pincers',crest:'fin',texture:'growths',face:'many'}
  };
  const light=()=>!save.effects||globalThis.kotatoPrefs?.low?.();
  const armed=e=>e.type==='detonator'||e.mutation==='explosive';
  const toxic=e=>e.mutation==='poison'||e.poisonTime>0;
  const targetable=e=>e.hp>0&&!(e.underground>0);
  const burning=w=>['flame','torch','cone','burst'].includes(w?.pattern);

  function decorate(e,mark,wave,survival){
    if(mark.offspring){
      e.r=10;e.offspring=true;e.speed*=1.08;
      e.hp=e.maxHp=Math.max(1,Math.round(e.maxHp*.54));
      e.eliteShield=0;delete e.mutation;
    }else if(e.type==='juggernaut'){
      e.eliteShield=Math.ceil(e.maxHp*.44);
    }else if(survival&&wave>=6&&!e.boss&&!e.elite&&!e.mutation&&e.type!==waveIntro().type&&e.seed>6.08){
      // Rare variants are distinct from the armor/poison/fuse mutations.
      e.elite=true;
      e.affix=e.id%2?'frenzy':'frost';
      e.hp=e.maxHp=Math.ceil(e.maxHp*1.35);
      if(e.affix==='frenzy')e.speed*=1.20;
    }
    if(e.eliteShield>0)e.plateMax=e.eliteShield;
  }

  function specialMovement(e,p,length,dt){
    if(e.underground>0){
      e.underground=Math.max(0,e.underground-dt);
      const step=Math.min(Math.max(0,length-p.r-e.r-17),e.speed*dt*2.45);
      move(e,Math.cos(e.face)*step,Math.sin(e.face)*step);
      if(e.underground<=0){
        particles(e.x,e.y,'#b9925e',10,148);
        e.sprint=.36;
      }
      return true;
    }
    if(e.type==='juggernaut'&&e.sprint>0){
      move(e,Math.cos(e.rushAngle)*e.speed*dt*3.3,Math.sin(e.rushAngle)*e.speed*dt*3.3);
      for(const prop of run.props??[])if(prop.hp>0&&distance(prop,e)<=e.r+prop.r)damageProp(prop,prop.hp,null);
      return false;
    }
    if(e.type!=='devourer'||e.meals>=4)return;
    e.chew=(e.chew??0)-dt;
    if(e.chew>0)return;
    let near=172,prey;
    for(const other of run.enemies){
      if(!targetable(other)||other.boss||other.elite||other.type==='devourer'||other.r>=e.r||other.spawnMark>0)continue;
      const d=distance(e,other);
      if(d<near){near=d;prey=other;}
    }
    if(!prey||length<e.r+p.r+25)return;
    if(near>e.r+prey.r+2){
      const a=Math.atan2(prey.y-e.y,prey.x-e.x);
      e.face=a;
      move(e,Math.cos(a)*e.speed*dt*1.4,Math.sin(a)*e.speed*dt*1.4);
    }else{
      prey.hp=0; // Consumption awards neither kills nor salvage.
      e.meals=(e.meals??0)+1;e.chew=1.5;e.r+=3;
      e.eliteShield=e.plateMax=Math.ceil(e.maxHp*(.09+.035*e.meals));
      e.hp=Math.min(e.maxHp,e.hp+Math.ceil(prey.maxHp*.32));
      particles(prey.x,prey.y,'#bcdf91',8,98);
      combatNumber(e.x,e.y-e.r,'+BITE');
    }
    return true;
  }

  function forgePlates(smith){
    // A broken plate stays broken, even when a different smith arrives.
    const candidates=[];
    for(const ally of run.enemies){
      if(!targetable(ally)||ally.boss||ally.elite||ally.tempered||ally.eliteShield>0||ally.spawnMark>0)continue;
      const d=distance(smith,ally);
      if(d<180)candidates.push({ally,d});
    }
    for(const {ally} of candidates.sort((a,b)=>a.d-b.d).slice(0,2)){
      ally.tempered=true;
      ally.eliteShield=ally.plateMax=Math.ceil(ally.maxHp*.23);
      if(run.effects.length<150)run.effects.push({type:'link',x:smith.x,y:smith.y,tx:ally.x,ty:ally.y,life:.17,color:art.embersmith.accent});
      particles(ally.x,ally.y-ally.r,'#ffcb73',5,83);
    }
  }

  // Only the host splits a seed. The next frame carries the real needles
  // and their IDs to guests, even if the original shooter has since died.
  function splitSeed(shot,fragments){
    const heading=Math.atan2(shot.dy,shot.dx);
    for(let i=0;i<6;i++){
      const a=heading+i*fullCircle/6;
      fragments.push({id:++run.serial,x:shot.x,y:shot.y,dx:Math.cos(a)*227,dy:Math.sin(a)*227,
        ammo:'thorn',damage:Math.max(3,shot.damage-2),hostile:true,life:1.05});
    }
    particles(shot.x,shot.y,art.thornburst.accent,6,96);
  }

  function specialVolley(e){
    if(e.type==='razorwing'){
      // Keep the sidestep perpendicular to the original line of fire.
      let angle=e.face+(e.volleyPhase%2?1:-1)*Math.PI/2;
      const x=e.x+Math.cos(angle)*115,y=e.y+Math.sin(angle)*115;
      if(x<50||y<50||x>world.w-50||y>world.h-50)angle+=Math.PI;
      e.slipAngle=angle;e.slip=.26;
      for(const side of [-1,1]){
        const a=e.face+side*.46;
        run.shots.push({id:++run.serial,x:e.x,y:e.y,dx:Math.cos(a)*263,dy:Math.sin(a)*263,
          curve:-side*.98,ammo:'razor',damage:6,hostile:true,life:1.95});
      }
      return true;
    }
    if(e.type==='embersmith'){
      forgePlates(e);
      return true;
    }
    if(e.type==='thornburst'){
      run.shots.push({id:++run.serial,x:e.x,y:e.y,dx:Math.cos(e.face)*210,dy:Math.sin(e.face)*210,
        ammo:'seed',damage:7,hostile:true,life:.52});
      return true;
    }
    if(e.type==='burrower'){
      e.underground=.82;
      particles(e.x,e.y,'#a78964',7,90);
      return true;
    }
    if(e.type==='juggernaut'){
      e.rushAngle=e.face;e.sprint=.72;
      return true;
    }
    if(e.type==='queen'){
      for(let i=0;i<3;i++){
        const a=i*fullCircle/3+e.seed;
        if(queueSlime(i===2?'crawler':'runner',{x:e.x+Math.cos(a)*94,y:e.y+Math.sin(a)*94}))run.warnings.at(-1).offspring=true;
      }
      for(const delta of [-.26,0,.26]){
        const a=e.face+delta;
        run.shots.push({id:++run.serial,x:e.x,y:e.y,dx:Math.cos(a)*254,dy:Math.sin(a)*254,damage:6,hostile:true,life:2.2,slow:1.1});
      }
      return true;
    }
    return false;
  }

  function tally(player,weaponId,amount){
    if(!player||amount<=0||!Number.isFinite(amount))return;
    player.damageDealt=(player.damageDealt??0)+amount;
    const byWeapon=player.weaponDamage??={};
    const id=Number.isInteger(weaponId)?weaponId:-3;
    byWeapon[id]=(byWeapon[id]??0)+amount;
  }
  function stats(player){
    const report={...player.weaponDamage};
    for(const slot of player.kit)report[slot.id]??=0;
    const entries=Object.entries(report).sort((a,b)=>b[1]-a[1]);
    const best=Math.max(1,entries[0]?.[1]||0);
    return '<section class="damage-report"><h4>Damage by weapon</h4>'+entries.map(([id,n])=>{
      const name=weapons[id]?.name??(id==-1?'Turret':id==-2?'Thorns':'Other');
      return '<div><span>'+name+'</span><b>'+Math.round(n).toLocaleString()+'</b><i style="width:'+minmax(n/best*100,0,100)+'%"></i></div>';
    }).join('')+'</section>';
  }

  // Propagation follows the killing weapon. Every pod can enter the queue
  // once. An iterative queue keeps a dense crowd from recursing on death.
  const detonations=[];
  let exploding=false;
  function detonate(source,owner,weaponId,kind='pod'){
    const chemical=kind==='toxic';
    const radius=chemical?99:source.type==='detonator'?94:76;
    const force=chemical?25+run.wave*4:27+run.wave*5;
    detonations.push({x:source.x,y:source.y,owner,weaponId,chemical,radius,force,contact:kind==='contact'});
    if(exploding)return;
    exploding=true;
    try {
      for(let index=0;index<detonations.length;index++){
        const b=detonations[index];
        blastEffect(b,b.radius,b.chemical?'#dd87ff':'#ff9d42');
        if(b.chemical)combatNumber(b.x,b.y-21,'TOXIC');
        if(b.contact||(!b.chemical&&b.owner==null)){
          for(const p of run.team)if(p.hp>0&&!p.eliminated&&distance(p,b)<b.radius+p.r)hurtPlayer(p,b.contact?12+run.wave*.42:9);
        }
        for(const e of run.enemies){
          if(!targetable(e)||distance(e,b)>b.radius+e.r)continue;
          const amount=armed(e)?e.hp+(e.eliteShield||0):Math.round(b.force*(e.boss?.55:1));
          damageSlime(e,amount,false,b.owner,b.weaponId);
        }
        for(const prop of run.props??[])if(prop.hp>0&&distance(prop,b)<b.radius+prop.r)damageProp(prop,b.force,b.owner,b.weaponId);
      }
    }finally{detonations.length=0;exploding=false;}
  }

  function kill(e,owner,id,critical){
    if(critical&&run.effects.length<215)run.effects.push({type:'finisher',x:e.x,y:e.y,radius:e.r,life:.49});
    if(armed(e))detonate(e,owner,id);
    else if(toxic(e)){
      if(e.burnTime>0||burning(weapons[id])||owner?.burn>0)detonate(e,owner,id,'toxic');
      else if(e.mutation==='poison')warnHazard('poison',e,54,0);
    }
  }
  function chemistry(e,owner,id){
    if(!targetable(e)||!owner)return;
    const w=weapons[id];
    if(id===7)e.poisonTime=2.8;
    if(!toxic(e)||!(e.burnTime>0||burning(w)||owner.burn>0))return;
    e.poisonTime=0;
    if(e.mutation==='poison')delete e.mutation;
    detonate(e,owner,id,'toxic');
  }
  function lightPool(shot,owner){
    if(!burning(shot))return;
    const pools=run.hazards;
    for(let i=(pools?.length??0)-1;i>=0;i--){
      const h=pools[i];
      if(h.kind==='poison'&&distance(h,shot)<h.radius+6){
        pools.splice(i,1);
        detonate(h,owner,shot.weaponId,'toxic');
      }
    }
  }
  function shatter(e){
    if(run.effects.length>215)return;
    run.effects.push({type:'shatter',x:e.x,y:e.y,radius:e.r,life:.45});
    particles(e.x,e.y,'#d3e8ea',6,162);
  }
  function improvedAttack(p,slot,w,nearest,origin,damage,critical){
    const id=slot.id;
    slot.pulse=((slot.pulse??0)+1)%600;
    slot.cycle=slot.fireIn;
    if(!['saw','thunder','twin','torch','plasma'].includes(w.pattern))return false;
    const range=w.range*p.range;
    if(w.pattern==='thunder'||w.pattern==='saw'){
      const saw=w.pattern==='saw';
      const arc=saw?.51:1.12;
      run.effects.push({type:'arc',x:p.x,y:p.y,radius:range,angle:p.facing,halfArc:arc,life:.15,color:saw?'#ff9840':'#94eaff'});
      const strikes=[];
      let struckProp=false;
      for(const e of [...run.enemies,...(run.props??[])]){
        if(!targetable(e)||distance(p,e)>range+e.r*.3)continue;
        const a=Math.atan2(e.y-p.y,e.x-p.x)-p.facing;
        if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))>arc)continue;
        if(e.kind==='barrel'||e.kind==='crate'){
          struckProp=true;
          damageProp(e,damage,p,id);
        }
        else {
          strikes.push(e);
          hitEnemy(e,damage+(saw?Math.min(damage,e.eliteShield||0):0),p,critical,id);
          if(saw&&run.effects.length<180)particles(e.x,e.y,'#ffb662',2,76);
        }
      }
      recordWeaponUse(p,id,struckProp||strikes.length>0);
      if(!saw&&strikes.length){
        let previous=strikes[0];
        for(let i=0;i<3;i++){
          const e=nearestFighter(run.enemies.filter(o=>targetable(o)&&!strikes.includes(o)&&distance(o,previous)<146),previous);
          if(!e)break;
          strikes.push(e);
          run.effects.push({type:'spark',x:previous.x,y:previous.y,tx:e.x,ty:e.y,life:.26});
          hitEnemy(e,Math.round(damage*(.67-.11*i)),p,critical,id);previous=e;
        }
      }
      return true;
    }
    const twin=w.pattern==='twin',torch=w.pattern==='torch',v=twin?980:torch?547:528;
    for(const offset of twin?[-.051,.051]:torch?[Math.sin(slot.pulse*1.4)*.14]:[0]){
      const a=slot.angle+offset,lead=Math.min(23,distance(origin,nearest)*.45);
      const extra=twin?Number(slot.pulse%6===0):torch?3:0;
      launchPlayerShot(p,{id:++run.serial,x:origin.x+Math.cos(a)*lead,y:origin.y+Math.sin(a)*lead,
        dx:Math.cos(a)*v,dy:Math.sin(a)*v,life:range/v,damage,critical,pattern:w.pattern,weaponId:id,
        owner:run.team.indexOf(p),hitIds:[],evolved:slot.rank>=5,pierce:w.pattern==='plasma'?0:Math.max(0,extra+Math.floor(p.pierce)+(slot.rank>=5?1:0))},nearest);
    }
    return true;
  }
  function plasma(shot,hit,owner){
    const radius=shot.evolved?116:91;
    blastEffect(hit,radius,'#70edff');
    for(const e of run.enemies){
      if(!targetable(e)||distance(e,hit)>radius+e.r*.4)continue;
      e.slowTime=Math.max(e.slowTime||0,e.boss?.32:1.35);
      if(e!==hit)hitEnemy(e,Math.round(shot.damage*.69),owner,false,shot.weaponId);
    }
  }

  function model(g,name){
    function rivet(x,y){weaponPin(g,x,y);}
    function grip(){
      weaponShape(g,[[-9,-5],[2,-6],[0,7],[-4,14],[-11,14],[-8,5]],'#42372b');
      weaponLine(g,[[-6,7],[-7.5,12]],'#ad8864',2.2);
    }
    switch(name){
    case 'Minigun':
      grip();
      weaponMetal(g,-11,-8,23,16,'#576064','#bdc3b7');
      weaponMetal(g,-14,-6,5,13,'#83392a','#c57344');
      for(const y of [-5,0,5])weaponMetal(g,8,y-1.9,24,3.8,'#38404a','#aab7c4');
      for(const x of [11,23,30])weaponMetal(g,x,-8,3,16,x===23?'#c98035':'#726959','#f4d090');
      weaponMetal(g,-7,-12,11,4,'#484741');
      for(let i=0;i<5;i++)weaponMetal(g,-2+i*3,6+i*.78,2.5,6,'#c98433','#ffd383');
      rivet(-6,-2);rivet(4,3);return 34;
    case 'Flamethrower':
      grip();
      weaponLine(g,[[-8,10],[0,13],[11,10],[17,3]],'#291e1d',4);
      weaponLine(g,[[-8,10],[0,13],[11,10],[17,3]],'#ca6436',1.6);
      weaponMetal(g,-12,-7,23,14,'#754035','#df8557');
      weaponMetal(g,-9,-14,17,6,'#cc5d33','#ffd17e');
      for(const x of [-6,3])weaponMetal(g,x,-15,2,9,'#655a42');
      weaponMetal(g,9,-3,18,6,'#93592f');
      weaponShape(g,[[19,-4],[31,-8],[31,8],[19,4]],'#574b46');
      for(const x of [21,25,29])weaponLine(g,[[x,-4],[x,4]],'#e7964a',1.5);
      weaponMetal(g,31,-8,3,16,'#6c6058','#aa9780');
      ellipse(g,'#372922',-2,-1,5,5);ellipse(g,'#ffbc63',-2,-1,3.6,3.6);
      weaponLine(g,[[-2,-1],[.5,-2.8]],'#4a372e',1.3);return 35;
    case 'Plasma Cannon':
      grip();
      weaponShape(g,[[-15,-5],[-9,-10],[4,-10],[12,-5],[22,-5],[27,0],[22,5],[7,5],[-7,9],[-14,3]],'#344755');
      weaponMetal(g,-14,-4,8,8,'#2d7890','#94e7f3');
      weaponMetal(g,5,-5,22,10,'#358a95','#baffff');
      for(const side of [-1,1]){
        g.save();g.scale(1,side);
        weaponShape(g,[[-7,4],[9,6],[20,7],[31,5],[33,9],[14,12],[1,11]],'#6e7883');
        weaponLine(g,[[-1,7],[16,9],[29,7]],'#beedf2',1.45);
        g.restore();
      }
      for(const x of [7,11,15,19])weaponLine(g,[[x,-5],[x+1,5]],'#172e3b',1.75);
      weaponCrystal(g,0,0,6,'#7ef9ff');ellipse(g,'#e0ffff',26,0,3.7,4.2);return 32;
    case 'Chainsaw':
      weaponLine(g,[[-5,-5],[-11,-10],[-15,-8],[-16,5],[-11,9],[-3,5]],'#242728',4);
      weaponLine(g,[[-5,-5],[-11,-10],[-15,-8],[-16,5],[-11,9],[-3,5]],'#7a7e73',1.6);
      weaponShape(g,[[1,-6],[29,-6],[35,-3],[35,3],[29,6],[1,6]],'#898b7d');
      for(const side of [-1,1])for(let x=7;x<31;x+=5)weaponShape(g,[[x,5*side],[x+4*side,8*side],[x+4,5*side]],'#e7e5d1','#25231f',.8);
      weaponLine(g,[[7,0],[30,0]],'#454543',2.3);
      weaponMetal(g,-9,-9,16,18,'#c25f29','#ffb84d');
      weaponMetal(g,2,-14,4,23,'#686b5b');
      for(let x=-7;x<=-1;x+=3)weaponLine(g,[[x,-5],[x,5]],'#6e331d',1.5);
      rivet(28,0);return 35;
    case 'Thunder Hammer':
      weaponHandle(g,17,'#536d6f');
      for(const x of [1,5])weaponMetal(g,x,-4,3,8,'#846338','#ffdb71');
      weaponShape(g,[[8,-11],[13,-14],[23,-14],[29,-10],[29,10],[24,14],[13,14],[8,10]],'#415463');
      for(const side of [-1,1]){
        g.save();g.scale(1,side);
        weaponMetal(g,9,11,21,5,'#8597ad','#d7e3eb');
        weaponLine(g,[[12,9],[26,9]],'#5fcef8',2);
        g.restore();
      }
      weaponShape(g,[[20,-10],[13,1],[18,1],[16,10],[25,-2],[20,-1],[24,-10]],'#8af4ff','#14314b');
      rivet(11,-4);rivet(27,4);return 30;
    }
  }

  function reload(g,w,slot,muzzle){
    if(light()||!slot.cycle||!(slot.fireIn>0))return;
    const phase=minmax(1-slot.fireIn/slot.cycle,0,1);
    const slide=Math.sin(phase*Math.PI);
    g.save();
    if(w.pattern==='twin'||w.pattern==='minigun'){
      for(let i=0;i<3;i++){
        const a=phase*fullCircle+i*fullCircle/3;
        const y=4.7*Math.sin(a);
        if(Math.cos(a)>-.22)weaponLine(g,[[muzzle-17,y],[muzzle-5,y]],'#edcf99',1.4);
      }
    }else if(w.pattern==='saw'){
      for(let i=0;i<4;i++){
        const x=8+i*5;
        weaponLine(g,[[x+phase*4,-5],[x+2+phase*4,-6]],'#fff6cf',1.6);
        weaponLine(g,[[x-phase*4,5],[x+2-phase*4,6]],'#fff6cf',1.6);
      }
    }else if(w.pattern==='torch'||w.pattern==='flame'){
      ellipse(g,'#ff9933',muzzle+3,0,2+slide*3,2);
      ellipse(g,'#fff4ab',muzzle+1,0,1.8,1);
    }else if(w.pattern==='plasma'||w.pattern==='thunder'||w.kind==='magic'){
      const x=w.pattern==='thunder'?19:muzzle-6;
      glow(g,x,0,4+7*phase,w.kind==='magic'?'#ffe1fe':'#96f9ff',phase*.76);
      ellipse(g,'#effaff',x,0,.5+phase*2,.4+phase*2);
    }else if(w.name==='Cinder Bow'){
      weaponLine(g,[[0,-12],[-slide*9,0],[0,12]],'#ead89d',.8);
    }else if(w.kind==='gun'){
      const x=8-slide*6;
      weaponMetal(g,x,-4,6,4,'#414751','#bfc8be');
      weaponLine(g,[[x+2,-1],[x+4,-1]],'#efb16a',1.6);
      if(slot.cycle>.55)weaponMetal(g,1,4+slide*4,5,5,'#5e5443','#c8aa75');
    }
    g.restore();
  }
  // Bake the bladed wings, forge and thorn crown into the cached sprite.
  // The same artwork then follows the gait in play, the guide and the slump.
  function eliteTrim(g,skin){
    if(skin===art.razorwing){
      for(const side of [-1,1]){
        g.save();g.scale(side,1);
        monsterPlate(g,[[.54,-.40],[.96,-.95],[1.80,-1.38],[1.55,-.44],[1.14,.05],[.73,.19]],
          ['#d9ffdc','#40aaa5','#163e4b']);
        weaponLine(g,[[.74,-.19],[1.24,-.75],[1.56,-1.06],[1.26,-.45],[.95,-.20]],'#acffe7',.08);
        monsterPlate(g,[[.64,.19],[1.07,.02],[1.51,-.32],[1.18,.49],[.73,.63]],['#ceffd3','#5ab487','#22494a']);
        weaponShape(g,[[.06,-.54],[.77,-.94],[.51,-.51],[.12,-.34]],'#347974','#1c302f',.055);
        g.restore();
      }
      waveMonsterShard(g,0,-.61,.39,.69,['#ffeec1','#ddb753','#78563d'],0);
    }else if(skin===art.embersmith){
      for(const side of [-1,1]){
        g.save();g.scale(side,1);
        monsterPlate(g,[[.52,-.65],[.49,-1.33],[.90,-1.44],[1,-.62]],['#c59468','#815542','#362f29']);
        monsterPlate(g,[[.41,-1.18],[.39,-1.41],[.98,-1.52],[1,-1.28]],['#d6be88','#927054','#372b24']);
        weaponLine(g,[[.54,-1.34],[.85,-1.40]],'#ffbe55',.10);
        monsterPlate(g,[[.56,-.16],[1.11,-.45],[1.43,-.25],[1.36,.47],[.70,.66]],['#e1b069','#884d35','#423333']);
        weaponLine(g,[[.74,.13],[1.18,-.07],[1.25,-.03]],'#ffc377',.08);
        for(const x of [.84,1.16])ellipse(g,'#f2cf98',x,.36,.074,.074);
        g.restore();
      }
      for(const i of [-1,0,1]){
        box(g,'#dc672e',i*.18-.044,.17,.088,.26);
        box(g,'#ffdc81',i*.18-.036,.26,.072,.13);
      }
      waveMonsterOrb(g,0,-.82,.19,.19,skin.accent);
    }else if(skin===art.thornburst){
      for(let i=-3;i<=3;i++){
        g.save();g.rotate(i*.60);
        waveMonsterShard(g,0,-.74,.40,i%2?.66:.87,['#ffd7ec','#b75888','#533447'],.08);
        waveMonsterOrb(g,0,-.79,.16,.15,i%2?skin.accent:'#d5ec79');
        g.restore();
      }
      waveMonsterOrb(g,0,.31,.22,.22,skin.accent);
    }
  }
  function monsterDetail(g,e,time){
    const r=e.r;
    g.save();g.scale(r,r);
    if(e.type==='devourer'){
      for(const s of [-1,1]){
        g.save();g.scale(s,1);
        weaponShape(g,[[.32,.74],[.64,.52],[.82,-.04],[.98,.51],[.85,.87]],'#e5c888','#263128',.066);
        g.restore();
      }
    }else if(e.type==='queen'){
      for(const s of [-1,1]){
        g.save();g.scale(s,1);
        ellipse(g,'#272733',1.12,-.18,.29,.49);
        ellipse(g,'#a179b5',1.11,-.17,.23,.41);
        ellipse(g,'#dbbddd',1.02,-.34,.075,.10);
        g.restore();
      }
      weaponShape(g,[[-.61,-.62],[-.79,-1.27],[-.32,-1.02],[0,-1.52],[.32,-1.02],[.79,-1.27],[.61,-.62],[0,-.78]],'#d99739','#342437',.06);
      weaponShape(g,[[-.13,-1.04],[0,-1.34],[.13,-1.04],[0,-.88]],'#f6dfb2','#8a6330',.05);
    }else if(e.type==='juggernaut'){
      for(const s of [-1,1]){
        g.save();g.scale(s,1);
        weaponShape(g,[[.63,.26],[1.10,.02],[1.52,.37],[1.02,.48],[.9,.82]],'#924d34','#232725',.055);
        weaponLine(g,[[.82,.28],[1.11,.18],[1.35,.32]],'#d99d65',.066);
        g.restore();
      }
    }
    if(e.eliteShield>0){
      const fraction=e.eliteShield/(e.plateMax||e.eliteShield);
      for(let i=-1;i<=1;i++){
        if(i===1&&fraction<.66||i===-1&&fraction<.33)continue;
        g.save();
        g.rotate(i*.89);
        weaponShape(g,[[-.43,-1.10],[0,-1.26],[.43,-1.10],[.36,-.79],[0,-.68],[-.36,-.79]],'#7d92a4','#1e2b38',.06);
        weaponLine(g,[[-.36,-1.05],[0,-1.19],[.36,-1.05]],'#d6f4ef',.06);
        ellipse(g,'#374351',0,-.89,.067,.067);
        if(fraction<.78)weaponLine(g,[[-.18,-1.15],[.03,-1],[-.08,-.86],[.07,-.72]],'#2e3442',.066);
        g.restore();
      }
    }
    if(e.affix){
      const tint=e.affix==='frenzy'?'#ec6950':'#81d9ff';
      for(const s of [-1,1]){
        g.save();g.scale(s,1);
        weaponShape(g,[[.65,-.65],[1.41,-1.03],[1.17,-.24],[.83,-.16]],tint,'#232825',.07);
        weaponLine(g,[[.87,-.61],[1.21,-.78],[1.09,-.44]],'#fff8da',.068);
        g.restore();
      }
    }
    if(e.poisonTime>0){
      for(let i=0;i<3;i++)ellipse(g,'#e8a5ff',i*.39-.39,-1.12-.17*Math.sin(time*5+i),.12,.12);
    }
    g.restore();
  }
  function drawTunnel(g,e,time){
    const r=e.r;
    ellipse(g,'#241914b0',0,0,r*1.04,r*.58);
    for(let i=0;i<7;i++){
      const a=i*2.4,y=Math.sin(a)*r*.47-(light()?0:Math.abs(Math.sin(i+time*12))*3);
      ellipse(g,'#41312b',Math.cos(a)*r*.77,y,r*.41,r*.29);
      ellipse(g,'#98724e',Math.cos(a)*r*.77-1,y-2,r*.36,r*.17);
    }
  }
  // This clock belongs to the guide only. Integrate elapsed time so switching
  // speed, pausing or returning to the tab never jumps to another walking pose.
  let guide;
  function startGuide(entries){
    guide=null;
    if(!entries.length)return;
    const portraits=[];
    for(const canvas of panel.querySelectorAll?.('[data-monster-portrait]')??[]){
      const i=Number(canvas.dataset.monsterPortrait),entry=entries[i];
      if(!entry)continue;
      const e={...entry.flags,type:entry.type,id:i+1,x:canvas.width/2,y:canvas.height*.54,r:45,seed:i*.62+.31,face:.1,
        hp:100,maxHp:100,hit:0,preview:true,eliteShield:['juggernaut','bulwark','burrower'].includes(entry.type)?1:0};
      portraits.push({canvas,e,card:canvas.closest('.monster-card'),category:entry.category});
    }
    if(!portraits.length)return;
    guide={portraits,grid:panel.querySelector('.monster-guide'),rate:1,seconds:0,last:null};
    const speeds=panel.querySelectorAll('[data-guide-speed]');
    for(const button of speeds)button.addEventListener('click',()=>{
      guide.rate=Number(button.dataset.guideSpeed);
      guide.last=null;
      for(const choice of speeds)choice.setAttribute('aria-pressed',String(choice===button));
      // Freeze offscreen portraits on the same frame as the visible cards.
      if(!guide.rate)paintGuide(true);
    });
    panel.querySelector('[data-guide-filter]')?.addEventListener('change',event=>{
      const filter=event.target.value;
      for(const {card,category} of portraits)card.hidden=Boolean(filter&&category!==filter);
      guide.grid.scrollTop=0;
      paintGuide(true);
    });
    animateGuide(0);
  }
  function animateGuide(now){
    if(!guide)return;
    const reason=steadyPreviews?.matches?'Reduced motion':!save.effects?'Reduced effects':light()?'Low graphics':'';
    if(reason!==guide.reason){
      guide.reason=reason;
      guide.last=null;
      const note=panel.querySelector('.guide-still');
      panel.querySelector('.guide-motion').hidden=Boolean(reason);
      note.hidden=!reason;
      note.textContent=reason?`Still portraits · ${reason}`:'';
      paintGuide(true);
      return;
    }
    if(reason||!guide.rate)return;
    if(guide.last===null){guide.last=now;return;}
    const elapsed=now-guide.last;
    if(elapsed<65)return;
    guide.seconds+=Math.min(150,elapsed)*guide.rate/1000;
    guide.last=now;
    paintGuide(false);
  }
  function paintGuide(all){
    const bounds=all?null:guide.grid.getBoundingClientRect();
    for(const {canvas,e,card} of guide.portraits){
      if(card.hidden)continue;
      if(bounds){
        const rect=canvas.getBoundingClientRect();
        if(rect.bottom<Math.max(0,bounds.top)||rect.top>Math.min(globalThis.innerHeight,bounds.bottom))continue;
      }
      const g=canvas.getContext('2d');
      e.livePreview=!guide.reason;
      g.clearRect(0,0,canvas.width,canvas.height);
      drawMonster(g,e,guide.seconds);
    }
  }

  function drawEffect(e,now){
    if(!['shatter','finisher','spark'].includes(e.type))return false;
    if(light()||!visibleActor(e,190))return true;
    const spark=e.type==='spark',shards=e.type==='shatter';
    const t=effectProgress(e,now,spark?.26:shards?.45:.49),r=e.radius??20;
    ctx.save();ctx.translate(e.x,e.y);ctx.globalAlpha=1-t;
    if(spark){
      const dx=e.tx-e.x,dy=e.ty-e.y;
      const pts=[[0,0],[dx*.3+6,dy*.3-8],[dx*.44-7,dy*.44+8],[dx*.68+3,dy*.68-5],[dx,dy]];
      weaponLine(ctx,pts,'#5394eb',7);weaponLine(ctx,pts,'#d4fbff',2.6);
    }else if(shards){
      for(let i=0;i<6;i++){
        const angle=i*2.4;
        ctx.save();ctx.translate(Math.cos(angle)*r*(1+t*1.45),Math.sin(angle)*r*(1+t*1.35)-r*3*t*(1-t));
        ctx.rotate(angle+t*8);ctx.scale(r/20,r/20);
        weaponShape(ctx,[[-4,-5],[6,-2],[4,5],[-6,3]],'#687c90','#263544');
        weaponLine(ctx,[[-4,-4],[5,-1]],'#def3fc',1.7);ctx.restore();
      }
    }else{
      glow(ctx,0,0,r*2.4,'#ffd85b',(1-t)*.55);
      ctx.rotate((e.x+e.y)*.26);
      for(let i=0;i<8;i++){
        ctx.rotate(Math.PI*.25);
        const d=r*(.48+1.95*t);
        weaponShape(ctx,[[d,-2],[d+r*(i%2?.65:1.68)*(1-t),0],[d,2]],'#fff4a6','#dd7131',1);
      }
    }
    ctx.restore();
    return true;
  }
  function explosion(e,t){
    if(light())return;
    const r=e.radius;
    ctx.save();ctx.translate(e.x,e.y);
    for(let i=0;i<8;i++){
      ctx.rotate(.785398);
      const d=r*(.14+t*.85);
      ctx.globalAlpha=(1-t)*.84;
      weaponShape(ctx,[[d,-4],[d+r*(i%2?.4:.2)*(1-t),0],[d,4]],e.color??'#ffad38','#ffeea1');
    }
    ctx.restore();
  }
  function impact(mark){
    if(light())return;
    ctx.save();ctx.rotate(mark.x+mark.y);
    for(let i=0;i<9;i++){
      ctx.rotate(2.4);
      const d=.51+(i%3)*.117;
      ellipse(ctx,'#1e1912',d,.1,.06,.04);
      ellipse(ctx,'#90745d',d,.08,.052,.028);
      if(mark.life>4)weaponLine(ctx,[[.28,-.12],[.39,-.05],[d,.03]],mark.color??'#ff934f',.016);
    }
    ctx.restore();
  }

  // Procedural one-shots. Build each short noise/impact envelope once on
  // demand, with no audio network requests. Avoid overlapping rapid voices.
  let audio,output,nextSound=0;
  const tones=new Map(),heard=new Map();
  function enableAudio(){
    if(!save.sound)return;
    try{
      const AudioEngine=globalThis.AudioContext??globalThis.webkitAudioContext;
      if(!AudioEngine)return;
      if(!audio){
        audio=new AudioEngine();
        output=audio.createGain();output.gain.value=.22;output.connect(audio.destination);
      }
      if(audio.state==='suspended'||audio.state==='interrupted')void audio.resume().catch(()=>{});
    }catch{audio=null;}
  }
  function tone(id){
    if(tones.has(id))return tones.get(id);
    const w=weapons[id],type=w.pattern;
    const pitch=([760,1080,320,215,160,275,615,490,337,845,175,281,143,738,195,470,169,332,925,241,1344,587,136,120,437,410,82,856,694,365,195,1010,154,98])[id]||430;
    const torch=['flame','torch','cone'].includes(type);
    const blade=w.kind==='axe',energy=w.kind==='magic'||type==='laser'||type==='plasma';
    const rapid=['twin','minigun','saw'].includes(type);
    const duration=rapid?.087:torch?.17:energy?.24:blade?.21:.155;
    const rate=audio.sampleRate;
    const buffer=audio.createBuffer(1,Math.floor(rate*duration),rate);
    const out=buffer.getChannelData(0);
    let phase=0,rumble=0,seed=6031+id;
    for(let n=0;n<out.length;n++){
      const t=n/rate,u=t/duration;
      const noise=((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2147483648-1;
      rumble=rumble*.78+noise*.22;
      phase+=fullCircle*pitch*(energy?1-u*.84:.22+Math.exp(-u*16))/rate;
      const env=Math.min(t*(torch?68:920),1)*Math.pow(1-u,torch?1.6:2.55);
      const strike=Math.sin(phase);
      const signal=type==='saw'?(.57*Math.sign(strike)+.29*noise):
        type==='thunder'?(.57*strike+.59*rumble+noise*.31):
        torch?(.91*rumble+.14*noise+.13*strike):
        energy?(.44*strike+.18*Math.sin(phase*1.43)+.14*noise):
        blade?(.72*rumble+.30*noise+.23*Math.sin(phase*3.1)):
        (.4*strike+.73*rumble+noise*(.25+.5*Math.exp(-t*140)));
      out[n]=signal*env*(rapid?.52:1);
    }
    tones.set(id,buffer);return buffer;
  }
  function listen(){
    if(!audio||!save.sound||audio.state!=='running'||document.hidden)return;
    const mine=online?.role==='guest'?run.team.findIndex(p=>p.peer===online.id):0;
    const active=spectatorSeat>=0?spectatorSeat:mine;
    for(let i=0;i<run.team.length;i++){
      if(online&&i!==active)continue;
      const p=run.team[i];
      if(p.hp<=0||p.eliminated)continue;
      for(let k=0;k<p.kit.length;k++){
        const slot=p.kit[k],key=i*6+k;
        if(!slot.pulse||!weapons[slot.id])continue;
        const stamp=slot.id*1000+slot.pulse;
        if(heard.get(key)===stamp)continue;
        heard.set(key,stamp);
        if(audio.currentTime<nextSound||!(slot.flash>0))continue;
        try{
          const sound=audio.createBufferSource();
          sound.buffer=tone(slot.id);sound.connect(output);sound.start();
          nextSound=audio.currentTime+(light()?.055:.032);
        }catch{return;}
      }
    }
  }
  return {models,arrivals,art,specs,decorate,specialMovement,specialVolley,splitSeed,tally,stats,detonate,kill,chemistry,lightPool,shatter,
    improvedAttack,plasma,model,reload,eliteTrim,monsterDetail,drawTunnel,startGuide,animateGuide,drawEffect,explosion,impact,enableAudio,listen};
})();
