'use strict';
globalThis.kotatoAccess=(()=>{
  const palettes={
    classic:{label:'Classic',xp:'#b9ed83',hp:'#f7c997',shot:'#b4e877',spawn:'#ff7777',tiers:tierColors.slice()},
    rg:{label:'Red–green',xp:'#68ceff',hp:'#ffcb5e',shot:'#ff9744',spawn:'#fff49e',tiers:['#c8c8cc','#65d4ff','#efabff','#ffc747','#ff9860']},
    by:{label:'Blue–yellow',xp:'#57f3ce',hp:'#ffa8b8',shot:'#ff738a',spawn:'#fff7ea',tiers:['#c9ced0','#4cf1bf','#a3d8ff','#ff9b9b','#ffd4e0']},
    contrast:{label:'High contrast',xp:'#00eeff',hp:'#ffffff',shot:'#ffda27',spawn:'#ffffff',tiers:['#dddddb','#6cf9c9','#6ce6ff','#ffdf43','#ffb7f6']}
  };
  let value='classic', colors;
  const storageKey='kotato-vision-v1';
  function set(key,save=true){
    value=Object.prototype.hasOwnProperty.call(palettes,key)?key:'classic';
    colors=palettes[value];
    if(save)try{localStorage.setItem(storageKey,value)}catch{}
    tierColors.splice(0,tierColors.length,...colors.tiers);
    const root=globalThis.document?.documentElement;
    if(root?.dataset)root.dataset.vision=value;
    for(const item of ['xp','hp','shot','spawn'])root?.style?.setProperty?.('--vision-'+item,colors[item]);
  }
  let preferred;
  try{preferred=localStorage.getItem(storageKey)}catch{}
  set(preferred,false);
  function controls(){
    return `<label>Colorblind mode<select data-pref="vision">${Object.keys(palettes).map(k=>`<option value="${k}" ${value===k?'selected':''}>${palettes[k].label}</option>`).join('')}</select></label>
      <div class="vision-key" aria-live="polite"><span><b>◆</b> XP</span><span><b>✚</b> Health</span><span><b>◉</b> Enemy shot</span><span><b>×</b> Spawn</span></div>
      <p>${value==='classic'?'Choose a palette for larger pickups, rings around enemy shots and striped poison.':'Outlined pickups, enemy shot rings and striped poison are on. Saved on this device.'}</p>`;
  }
  const scale=()=>Math.max(.75,1/Math.max(view.scale,.35));
  function pickup(g,drop){
    if(value==='classic')return false;
    const xp=drop.type==='xp',size=scale();
    g.save();g.translate(drop.x,drop.y);g.scale(size,size);
    g.fillStyle='#090b11';g.strokeStyle='#090b11';g.lineJoin='round';g.lineWidth=3;
    if(xp){
      g.rotate(Math.PI*.25);g.fillStyle=colors.xp;
      g.strokeRect(-3,-3,6,6);g.fillRect(-3,-3,6,6);
    }else{
      g.beginPath();g.arc(0,0,8,0,Math.PI*2);g.fill();
      g.strokeStyle=colors.hp;g.beginPath();g.moveTo(-5,0);g.lineTo(5,0);g.moveTo(0,-5);g.lineTo(0,5);g.stroke();
    }
    g.restore();
    return true;
  }
  function enemyShot(g){
    if(value==='classic')return;
    const unit=scale();
    g.save();g.beginPath();g.arc(0,0,Math.max(10,6*unit),0,Math.PI*2);
    g.strokeStyle='#140e13';g.lineWidth=4*unit;g.stroke();
    g.strokeStyle=colors.shot;g.lineWidth=2*unit;g.stroke();
    g.fillStyle=colors.shot;g.beginPath();g.arc(0,0,2.3*unit,0,Math.PI*2);g.fill();g.restore();
  }
  function poison(g,r){
    if(value==='classic')return;
    const unit=scale();
    g.save();g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.clip();
    g.strokeStyle=colors.shot;g.lineWidth=3*unit;g.stroke();g.rotate(-Math.PI/4);
    g.globalAlpha=.62;g.beginPath();
    for(let x=-r;x<=r;x+=9*unit){g.moveTo(x,-r);g.lineTo(x,r);}
    g.stroke();g.restore();
  }
  return {set,controls,pickup,enemyShot,poison,get spawn(){return value==='classic'?null:colors.spawn}};
})();
