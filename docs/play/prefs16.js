'use strict';

// Controls and frame settings belong to the hardware. Player identity and
// finished builds belong to the current profile.
globalThis.kotatoPrefs = (() => {
  const localKey='kotato-controls-v1';
  const inputs=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Escape','KeyI'];
  const labels=['Up','Left','Down','Right','Up','Left','Down','Right','Pause','Stats'];
  const sightColors={Gold:'#ffcd4b',Cyan:'#57e9ff',Lime:'#b3ff63',Rose:'#ff79a6',White:'#ffffff'};
  const sightSizes={Compact:.76,Standard:1,Large:1.52};
  const sight=()=>({color:sightColors[prefs.sightColor],scale:sightSizes[prefs.sightSize]});
  // Standard Gamepad button indices. Movement and A/B stay available even
  // when a different combat layout has just been selected.
  const padButtons={2:'X / Square',3:'Y / Triangle',4:'LB / L1',5:'RB / R1',6:'LT / L2',7:'RT / R2',9:'Start',10:'L3',11:'R3'};
  const padActions={prev:'Previous target',next:'Next target',clear:'Clear target',stats:'Stats',pause:'Pause',modifier:'Spectate / Ping',retreat:'Retreat',ready:'Ready'};
  const presets={
    Standard:{prev:4,next:5,clear:11,stats:3,pause:9,modifier:2,retreat:6,ready:7},
    Triggers:{prev:6,next:7,clear:11,stats:3,pause:9,modifier:2,retreat:4,ready:5}
  };
  const actionsFor=i=>i?['prev','next','clear']:Object.keys(padActions);
  function loadPad(data,i){
    const custom={};
    const used=new Set();
    for(const key of actionsFor(i)){
      const n=data?.custom?.[key];
      if(!Number.isInteger(n)||!Object.hasOwn(padButtons,n)||used.has(n))return {name:'Standard',custom:{...presets.Standard}};
      custom[key]=n;used.add(n);
    }
    return {name:['Standard','Triggers','Custom'].includes(data.name)?data.name:'Standard',custom};
  }
  const defaults={sightColor:'Gold',sightSize:'Standard',keys:inputs.slice(),side:'left',size:102,lift:17,inset:17,quality:'auto',battery:false};
  const prefs={...defaults};
  prefs.layouts=[loadPad(null,0),loadPad(null,1)];
  const legal=/^(Key[A-Z]|Digit[0-9]|Arrow(?:Up|Left|Down|Right)|Escape|Space|ShiftLeft|ShiftRight|Numpad[0-9]|Comma|Period|Slash|Semicolon|BracketLeft|BracketRight|Minus|Equal)$/;
  try {
    const stored=JSON.parse(localStorage.getItem(localKey));
    if(stored){
      if(Array.isArray(stored.layouts))prefs.layouts=[loadPad(stored.layouts[0],0),loadPad(stored.layouts[1],1)];
      for(const field of ['size','lift','inset']) if(Number.isFinite(stored[field]))prefs[field]=stored[field];
      if(stored.side==='right')prefs.side='right';
      if(typeof stored.sightColor==='string'&&Object.hasOwn(sightColors,stored.sightColor))prefs.sightColor=stored.sightColor;
      if(typeof stored.sightSize==='string'&&Object.hasOwn(sightSizes,stored.sightSize))prefs.sightSize=stored.sightSize;
      if(['high','balanced','low','auto'].includes(stored.quality))prefs.quality=stored.quality;
      prefs.battery=!!stored.battery;
      if(stored.keys?.length===inputs.length && new Set(stored.keys).size===inputs.length && stored.keys.every(k=>legal.test(k)))prefs.keys=stored.keys;
    }
  } catch {}
  const write=()=>{try{localStorage.setItem(localKey,JSON.stringify(prefs));return true;}catch{return false;}};
  const chosen=(a,b)=>a===b?'selected':'';
  const toggle=b=>b?'On':'Off';
  const number=(v,max=1e10)=>Math.min(max,Math.max(0,Math.round(Number(v)||0)));
  const keyName=k=>k.replace(/^Key|^Digit/,'').replace('Arrow','').replace('ShiftLeft','L Shift').replace('ShiftRight','R Shift');
  const badgeName=id=>achievements[id-1]?.[0]||'';
  const accessible=c=>c&&(!c.opens||c.opens(save));
  const unlocked=id=>!id||achievements[id-1]?.[2](save);
  const status=(msg)=>{const el=$('prefs-status');if(el)el.textContent=msg;};
  const head=(label,back='settings',tag='Settings')=>`<div class="journey-head"><div><span class="eyebrow">${tag}</span><h2>${label}</h2></div><button data-command="${back}">Back</button></div>`;
  const foot='<p id="prefs-status" class="pref-note" role="status"></p>';
  let capture=-1, avatar=0, badge=0, movieIndex=0;
  const pages=['controls','display','versions','profile','movie','recover','recovery-code'];
  const sticksCss=()=>{
    const inset=Math.max(4,Math.min(prefs.inset,80))+'px';
    const offset=mode==='play'&&!online&&run.team.length>1?'min('+inset+', calc(10vw - 6px))':inset;
    for (const [i,stick] of sticks.entries()){
      const style=stick.control.style;
      if(!style)continue;
      const left=(i===0)===(prefs.side==='left');
      const size='min('+Math.max(70,Math.min(prefs.size,160))+'px, 38vw, 47dvh)';
      style.width=size;style.height=size;
      style.left=left?offset:'auto';style.right=left?'auto':offset;
      style.bottom='min('+Math.max(4,Math.min(prefs.lift,140))+'px, 40dvh)';
      stick.thumb.style.width=stick.thumb.style.height='36%';
    }
  };
  const shortKeys=i=>prefs.keys.slice(i,i+4).map(keyName).join(' ');
  function keyboardHelp() {
    const el=$('keyboard-help');
    if(!el)return;
    const dual=!online&&run.team.length===2;
    el.textContent=dual?'P1 '+shortKeys(0)+' · P2 '+shortKeys(4):shortKeys(0)+' or '+shortKeys(4)+' to move';
  }
  function sightPanel(){
    const choices=(key,list)=>Object.keys(list).map(label=>{
      const swatch=key==='sightColor'?'<i style="background:'+list[label]+'" aria-hidden="true"></i>':'';
      return '<button type="button" data-pref="'+key+'" data-choice="'+label+'" aria-pressed="'+(prefs[key]===label)+'">'+swatch+label+'</button>';
    }).join('');
    return `<section class="pref-box focus-options">
      <div class="sight-info"><h3>Focus fire</h3>
        <p>Tap a monster to lock on. Shots turn briefly, so fast targets can dodge. Tap again or tap the ground to release.</p>
        <p>A hollow gray sight means move closer. Share a target on one screen or pick your own online.</p>
      </div>
      <div class="sight-sample" aria-hidden="true"><canvas id="sight-sample" width="240" height="240"></canvas></div>
      <div class="sight-choices">
        <div role="group" aria-label="Sight size"><h4>Size</h4><div class="sight-sizes">${choices('sightSize',sightSizes)}</div></div>
        <div role="group" aria-label="Sight color"><h4>Color</h4><div class="sight-colors">${choices('sightColor',sightColors)}</div></div>
      </div>
    </section>`;
  }
  function previewSight(){
    const g=$('sight-sample')?.getContext?.('2d');
    if(!g||typeof paintFocusSight!=='function')return;
    g.save();g.clearRect(0,0,240,240);g.scale(2,2);g.translate(60,62);
    // Deliberately neutral practice target. Previewing never reveals locked monsters.
    for(const [r,color] of [[23,'#151710'],[21,'#a27c52'],[19,'#372d20'],[15,'#cbab78'],[11,'#433122'],[6,'#dd7543']]){
      g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fillStyle=color;g.fill();
    }
    paintFocusSight(g,23,true);
    g.restore();
  }
  let editingPad=-1,aimPad=0;
  const layoutFor=i=>presets[prefs.layouts[i].name]??prefs.layouts[i].custom;
  const shortButton=n=>padButtons[n].split(' ')[0];
  function padHint(locked){
    const i=aimPad&&!online&&run.team.length>1&&pads.length>1?1:0;
    const map=layoutFor(i);
    return locked?'Locked · '+shortButton(map.clear)+' to clear':shortButton(map.prev)+' / '+shortButton(map.next)+' · Pick a target';
  }
  function padPreview(){
    const key=(n,x,y,w)=>`<g data-pad-key="${n}" transform="translate(${x} ${y})">
      <rect x="${-w/2}" y="-12" width="${w}" height="24" rx="${w>32?7:12}"/>
      <text y="5">${shortButton(n)}</text></g>`;
    return `<svg class="pad-art" viewBox="0 0 300 190" aria-hidden="true">
      ${key(6,66,21,46)}${key(7,234,21,46)}
      <path d="M17 162Q24 66 48 49H252Q276 66 283 162Q281 189 256 179L219 143H81L44 179Q19 189 17 162Z" fill="#121711" stroke="#0c100b" stroke-width="4"/>
      <path d="M17 152Q27 58 49 42H251Q273 58 283 152Q280 179 259 168L222 134H78L41 168Q20 179 17 152Z" fill="#454b38" stroke="#929479" stroke-width="2"/>
      ${key(4,66,44,64)}${key(5,234,44,64)}
      <circle cx="65" cy="90" r="21" fill="#10150f"/><circle cx="184" cy="116" r="21" fill="#10150f"/>
      ${key(10,65,90,30)}${key(11,184,116,30)}
      <path d="M108 93h14v13h13v14h-13v13h-14v-13H95v-14h13Z" fill="#1d2318" stroke="#83866a"/>
      ${key(9,150,74,58)}${key(2,206,89,24)}${key(3,231,65,24)}
      <circle cx="232" cy="113" r="10" fill="#1b2116"/><circle cx="256" cy="89" r="10" fill="#1b2116"/>
      <text x="232" y="118">A</text><text x="256" y="94">B</text>
    </svg>`;
  }
  function padEditor(i,focus){
    capture=-1;editingPad=i;padCount=-1;
    const map=layoutFor(i);
    const choices=actionsFor(i).map(key=>`<label>${padActions[key]}
      <select data-pad-field="${key}">${Object.entries(padButtons).map(([n,label])=>`<option value="${n}" ${chosen(map[key],Number(n))}>${label}</option>`).join('')}</select></label>`).join('');
    panel.innerHTML=head('Controller layout','controls','Settings · Controls')+`
      <section class="pref-box pad-editor">
        <div class="pad-tabs">
          <div role="group" aria-label="Controller to edit">${[0,1].map(n=>`<button type="button" data-pref="pad-seat" data-seat="${n}" aria-pressed="${i===n}">Player ${n+1}</button>`).join('')}</div>
          <div role="group" aria-label="Layout">${['Standard','Triggers','Custom'].map(name=>`<button type="button" data-pref="pad-preset" data-choice="${name}" aria-pressed="${prefs.layouts[i].name===name}">${name}</button>`).join('')}</div>
        </div>
        <div class="pad-grid">
          <div class="pad-visual">${padPreview()}<p id="pad-status">Press a button to connect a controller.</p></div>
          <div class="pad-fields">${choices}</div>
        </div>
        <p id="pad-combo"></p>
        <p>Move with the left stick or D-pad. Player 1 uses A to select and B to go back. Change a button to save a Custom layout on this device. Buttons already in use swap places. Select Standard to restore the defaults.</p>
        ${foot}
      </section>`;
    padInstructions();
    if(focus)panel.querySelector(focus)?.focus({preventScroll:true});
  }
  function padInstructions(){
    const map=layoutFor(editingPad);
    $('pad-combo').textContent=editingPad?'Player 2 can move and change the shared target in local co-op. Player 1 controls the menus.':
      'Online, hold '+shortButton(map.modifier)+' and tap '+shortButton(map.prev)+' for Help or '+shortButton(map.next)+' for Follow. While spectating, press '+shortButton(map.modifier)+' to switch players.';
  }
  function markButton(number){
    for(const item of panel.querySelectorAll('[data-pad-key]'))item.classList.toggle('mapped',item.dataset.padKey===number);
  }
  function rebindPad(key,button){
    if(!actionsFor(editingPad).includes(key)||!Object.hasOwn(padButtons,button))return;
    const map={...layoutFor(editingPad)};
    if(map[key]===button)return;
    const swap=actionsFor(editingPad).find(action=>map[action]===button);
    if(swap)map[swap]=map[key];
    map[key]=button;
    prefs.layouts[editingPad]={name:'Custom',custom:map};
    // Update in place so a swap doesn't lose keyboard or D-pad focus.
    for(const el of panel.querySelectorAll('[data-pad-field]'))el.value=String(map[el.dataset.padField]);
    for(const el of panel.querySelectorAll('[data-pref="pad-preset"]'))el.setAttribute('aria-pressed',String(el.dataset.choice==='Custom'));
    markButton(String(button));
    padInstructions();
    const summary=padActions[key]+' uses '+shortButton(button)+(swap?' and '+padActions[swap]+' uses '+shortButton(map[swap]):'')+'. ';
    status(summary+(write()?'Saved on this device.':'Storage unavailable. Changes apply until you close the game.'));
  }
  function controls() {
    editingPad=-1;
    const slider=(field,title,min,max)=>`<label>${title} <output id="unit-${field}">${prefs[field]} px</output>
      <input data-pref="${field}" type="range" min="${min}" max="${max}" value="${prefs[field]}"></label>`;
    const row=(start,len)=>`<div class="bindings">${labels.slice(start,start+len).map((label,j)=>`<button data-bind="${j+start}" aria-pressed="${capture===j+start}"><span>${label}</span><kbd>${capture===j+start?'Press a key':keyName(prefs.keys[j+start])}</kbd></button>`).join('')}</div>`;
    panel.innerHTML=head('Controls')+`<button class="pad-open" data-pref="pad-open">Controller layout <span>P1 · ${prefs.layouts[0].name} &nbsp; P2 · ${prefs.layouts[1].name}</span></button>`+sightPanel()+`<div class="prefs-grid"><section class="pref-box"><h3>Touch joystick</h3>
      <div class="stick-demo" aria-hidden="true"><i></i></div>
      <button class="row-toggle" data-pref="side">Player 1 side <b>${prefs.side==='left'?'Left':'Right'}</b></button>
      ${slider('size','Diameter',72,154)}${slider('inset','From side',4,64)}${slider('lift','From bottom',4,120)}</section>
      <section class="pref-box"><h3>Keyboard</h3><p>Pick a control, then press its new key. Choosing a key already in use swaps the two controls.</p>
      <h4>Player 1</h4>${row(0,4)}<h4>Player 2</h4>${row(4,4)}${row(8,2)}
      <button data-pref="reset-controls">Reset controls</button></section></div>${foot}`;
    stickPreview();previewSight();
    if(capture>=0)panel.querySelector('[data-bind="'+capture+'"]')?.focus({preventScroll:true});
  }
  function stickPreview(){
    const target=panel.querySelector('.stick-demo i');
    if(!target?.style)return;
    const css=target.style;css.width=css.height=prefs.size*.39+'px';css.bottom=prefs.lift*.39+'px';
    css[prefs.side]=prefs.inset*.39+'px';
  }
  function keyCode(event){
    if(mode==='controls'&&editingPad>=0&&event.code==='Escape'&&!event.repeat){
      event.preventDefault();show('controls');return null;
    }
    if(capture>=0&&mode==='controls'){
      event.preventDefault();
      if(event.repeat)return null;
      if(!legal.test(event.code)){status('Choose a letter, number, arrow, Space, Shift or punctuation key.');return null;}
      const next=prefs.keys.slice(),other=next.indexOf(event.code);
      if(other>=0)next[other]=next[capture];
      next[capture]=event.code;
      capture=-1;prefs.keys=next;write();controls();keyboardHelp();
      status('Control saved on this device.');
      return null;
    }
    if(event.altKey||event.ctrlKey||event.metaKey)return null;
    const mapped=mapKey(event.code);
    if(mode==='play'&&mapped==='KeyI'&&!event.repeat){event.preventDefault();$('stats-toggle')?.click();}
    return mapped;
  }
  const mapKey=code=>inputs[prefs.keys.indexOf(code)];
  const pads=[],held=[],zero=[0,0];
  let padCount=-1;
  function pollPads(now) {
    if(!globalThis.navigator?.getGamepads||document.hidden)return;
    let controllers;
    try { controllers=Array.from(navigator.getGamepads()).filter(p=>p?.connected!==false&&p).slice(0,2); }catch{return;}
    const editing=mode==='controls'&&editingPad>=0;
    if(editing&&padCount!==controllers.length){
      padCount=controllers.length;
      const connected=padCount>editingPad;
      $('pad-status').textContent=connected?'Player '+(editingPad+1)+' connected':'Connect controller '+(editingPad+1)+' to test buttons.';
      if(!connected)for(const key of panel.querySelectorAll('[data-pad-key]'))key.classList.remove('pressed');
    }
    pads.length=held.length=controllers.length;
    controllers.forEach((pad,i)=>{
      const pressed=n=>!!pad.buttons[n]?.pressed;
      const axis=n=>Math.abs(pad.axes[n]||0)>.2?pad.axes[n]:0;
      const x=axis(0)+Number(pressed(15))-Number(pressed(14)),y=axis(1)+Number(pressed(13))-Number(pressed(12));
      pads[i]=[x,y];
      const prior=held[i] || {};
      const edge=n=>pressed(n)&&!prior[n];
      const step=Math.abs(y)>.6?Math.sign(y):Math.abs(x)>.6?Math.sign(x):0;
      const move=step && (step!==prior.step||now>=prior.next);
      held[i]={0:pressed(0),1:pressed(1),2:pressed(2),3:pressed(3),4:pressed(4),5:pressed(5),6:pressed(6),7:pressed(7),9:pressed(9),10:pressed(10),11:pressed(11),
        step,next:move?now+(prior.step===step?165:355):prior.next};
      if(editing&&editingPad===i&&Object.keys(padButtons).some(n=>pressed(n)!==prior[n])){
        for(const key of panel.querySelectorAll('[data-pad-key]'))key.classList.toggle('pressed',pressed(key.dataset.padKey));
      }
      const map=layoutFor(i);
      if(mode==='play'&&(!i || (!online&&run.team.length>1))){
        if(edge(map.clear)){aimPad=i;cycleFocus(0);}
        else if(edge(map.prev)!==edge(map.next)){
          if(online&&pressed(map.modifier))globalThis.kotatoOnline?.ping(edge(map.prev)?'help':'follow');
          else {aimPad=i;cycleFocus(edge(map.prev)?-1:1);}
        }
      }
      if(i)return;
      if(edge(map.pause)&&['play','pause'].includes(mode)&&online?.role!=='guest'){pause();return;}
      if(mode==='play'){
        if(edge(map.stats))$('stats-toggle')?.click();
        if(edge(map.modifier)&&spectatorSeat>=0)nextSpectator();
        if(online && edge(map.retreat))globalThis.kotatoOnline?.ping('retreat');
        if(online && edge(map.ready))globalThis.kotatoOnline?.ping('ready');
        return;
      }
      if(capture>=0){if(edge(1)){capture=-1;controls();}return;}
      const targets=Array.from(panel.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),a[href],details>summary')).filter(el=>el.getClientRects().length);
      if(!targets.length)return;
      const at=targets.indexOf(document.activeElement),el=targets[at];
      if(move && el?.tagName==='SELECT' && Math.abs(x)>.6){
        const choices=[...el.options].filter(o=>!o.disabled);
        const index=choices.indexOf(el.selectedOptions[0]);
        el.value=choices[(index+step+choices.length)%choices.length].value;
        el.dispatchEvent(new Event('change',{bubbles:true}));
      } else if(move)targets[at<0?0:(at+step+targets.length)%targets.length].focus();
      else if(edge(0))(el||targets[0]).click();
      else if(edge(1))targets.find(t=>/^(Back|Resume|Title screen|Back to lobby)$/.test(t.textContent.trim()))?.click();
    });
  }
  let lastFrame=0,lastPaint=0,samples=0,elapsed=0,adaptive=1,stable=0;
  const quality=()=>prefs.battery?'low':prefs.quality==='auto'?['low','balanced','high'][adaptive]:prefs.quality;
  const low=()=>!save.effects||quality()==='low';
  const pixelLimit=()=>({high:2,balanced:1.45,low:1})[quality()];
  function drawFrame(now) {
    pollPads(now);
    const delta=now-lastFrame;lastFrame=now;
    // Limit drawing independently of simulation and online room ticks.
    if(prefs.quality==='auto'&&!prefs.battery&&mode==='play'&&delta>0&&delta<250){
      samples++;elapsed+=delta;
      if(elapsed>=2400){
        const fps=samples*1000/elapsed,old=adaptive;
        stable=fps>56?stable+1:0;
        if(fps<42)adaptive=Math.max(0,adaptive-1);
        if(stable>=3){adaptive=Math.min(2,adaptive+1);stable=0;}
        if(old!==adaptive)resize();
        samples=0;elapsed=0;
      }
    }
    const rate=prefs.battery?30:mode!=='play'?45:quality()==='low'?45:90;
    const interval=1000/rate;
    if(lastPaint&&now-lastPaint<interval-1)return false;
    lastPaint=now-Math.max(0,now-lastPaint)%interval;
    return true;
  }
  const expanded=()=>!!(document.fullscreenElement||document.webkitFullscreenElement||document.body.classList.contains('game-expanded'));
  function display(){
    panel.innerHTML=head('Display & power')+`<div class="pref-box settings">
      ${globalThis.kotatoVisual?.weatherSetting()||''}
      <button data-pref="full">Full screen <b>${toggle(expanded())}</b></button>
      <label>Graphics quality<select data-pref="quality">${['auto','high','balanced','low'].map(q=>`<option value="${q}" ${chosen(prefs.quality,q)}>${q==='auto'?'Automatic':q[0].toUpperCase()+q.slice(1)}</option>`).join('')}</select></label>
      ${globalThis.kotatoAccess?.controls()??''}
      ${globalThis.kotatoReplay?.setting()??''}
      <button data-pref="battery" aria-pressed="${prefs.battery}">Battery saver <b>${toggle(prefs.battery)}</b></button>
      <p>${prefs.battery?'Battery saver limits drawing to 30 frames per second and lowers effects.':'Automatic adjusts rendering quality as the battle gets busier. Games run at the same speed on all settings.'}</p>
      <p>On iPhone, use Share → Add to Home Screen in Safari for full-screen play.</p></div>${foot}`;
  }
  async function fullscreen(){
    const doc=document,root=doc.documentElement;
    try{
      if(doc.fullscreenElement||doc.webkitFullscreenElement)await (doc.exitFullscreen||doc.webkitExitFullscreen).call(doc);
      else if(doc.body.classList.contains('game-expanded'))doc.body.classList.remove('game-expanded');
      else if(root.requestFullscreen||root.webkitRequestFullscreen)await (root.requestFullscreen||root.webkitRequestFullscreen).call(root);
      else doc.body.classList.add('game-expanded');
    } catch {doc.body.classList.toggle('game-expanded');}
    if(mode==='display'){
      display();
      if(doc.body.classList.contains('game-expanded'))status('Game expanded to the browser edges. Install on the Home Screen to hide browser controls.');
    }
  }

  function profile(){
    const username=globalThis.kotatoOnline?.nameField?.()??'';
    panel.innerHTML=head('Player profile','title','Kotato')+`<div class="prefs-grid">
      <section class="pref-box avatar-panel">
        <div class="profile-coin" data-badge="${badge}"><canvas width="290" height="232" aria-label="Profile picture" data-portrait="${avatar}"></canvas></div>
        <h3>${classes[avatar].name}</h3><div class="earned-badge">${badge?'★ '+badgeName(badge):'No badge'}</div>
        <div class="profile-totals"><span>Best level<b>${number(save.level)}</b></span><span>Eliminations<b>${number(save.totalKills).toLocaleString()}</b></span><span>Wins<b>${number(save.wins)}</b></span></div>
        <section class="sync-card" id="profile-sync">
          <div role="status"><strong id="profile-save-state"></strong>
            <small id="profile-sync-time"></small><small id="profile-sync-note" hidden></small></div>
          <button id="profile-sync-now" data-command="sync-now" hidden>Sync now</button>
        </section>
      </section><section class="pref-box edit-profile">${username}
      <label>Profile picture<select data-pref="avatar">${classes.map((c,i)=>`<option value="${i}" ${chosen(i,avatar)} ${accessible(c)?'':'disabled'}>${c.name}${accessible(c)?'':' · Locked'}</option>`).join('')}</select></label>
      <label>Achievement badge<select data-pref="badge"><option value="0">No badge</option>${achievements.map(([name,desc,done],i)=>`<option value="${i+1}" ${chosen(i+1,badge)} ${done(save)?'':'disabled'}>${name}${done(save)?'':' · Locked'}</option>`).join('')}</select></label>
      <button class="primary" data-pref="save-profile">Save profile</button>
      <button data-command="achievements">Achievements</button>
      <button id="profile-copy" data-command="save-copy">Save offline copy</button>
      <button data-command="recovery-code">Account recovery</button>
      ${globalThis.kotatoModeration?.buttons()??''}
      ${foot}</section></div>`;
    drawPortraits();
    kotatoAccount.refreshProfile();
    globalThis.kotatoModeration?.checkRole();
  }
  function homeCard(){
    const pic=accessible(classes[save.avatar])?save.avatar:0;
    const name=save.username||'Profile';
    const mark=unlocked(save.badge)&&badgeName(save.badge);
    return `<button class="player-chip" data-command="profile" aria-label="Player profile"><canvas width="120" height="98" data-portrait="${pic}" aria-hidden="true"></canvas><span>${safe(name)}<small>${mark?'★ '+mark:'Edit profile'}</small></span></button>`;
  }
  function movieResult(won,seat){
    if(run.config.mode==='practice')return;
    const p=run.team[seat];
    if(!p)return;
    const frame={id:kotatoAccount.uuid(),at:Date.now(),won:!!won,avatar:Math.max(0,classes.findIndex(c=>c.name===p.profile.name)),
      cosmetic:number(p.cosmetic,10),map:run.config.map,difficulty:run.config.difficulty,mode:isUnrankedRoom()?'private':run.weekly?(run.weekly.ticket?'cup':'cup-free'):run.config.mode,
      wave:run.wave+1,level:run.level,kills:p.kills||0,
      kit:p.kit.map(s=>[s.id,s.rank,number(p.weaponDamage?.[s.id],1e13)]),
      ...globalThis.kotatoCharts?.snapshot(p),
      gear:Object.entries(p.items).map(([id,n])=>[Number(id),n]),body:p.bodyLevels.slice(),
      tiers:globalThis.kotatoPractice?.tiers(p.bodyLevels,p.tiers)};
    const expired=(save.movies??[]).slice(11).map(m=>m.id);
    save.movies=[frame,...(save.movies||[])].slice(0,12);
    globalThis.kotatoReplay?.finish(frame,expired);
  }
  function movie(){
    const frames=save.movies||[], m=frames[movieIndex];
    if(!m){
      panel.innerHTML=head('Movie','title','Run history')+`<div class="movie-clip"></div><section class="empty-movie"><div aria-hidden="true">▶</div><h3>No finished runs yet</h3><p>Finish a run to watch your final wave, replay boss battles and compare weapons. This device keeps clips for recent runs. Your last 12 builds are saved. Practice doesn’t count.</p><button class="primary" data-command="solo">Play single player</button></section>`;
      void globalThis.kotatoReplay?.mount(null);
      return;
    }
    const list=frames.map((f,i)=>`<button data-reel="${i}" aria-pressed="${i===movieIndex}"><b>${classes[f.avatar]?.name} · Wave ${number(f.wave)}</b><small>${new Date(f.at).toLocaleDateString()} · ${arenas[f.map]?.name}</small></button>`).join('');
    const body=m.body.map((n,i)=>n&&upgrades[i]?`<span>${upgrades[i].name} ×${number(n)}</span>`:'').join('');
    const gear=m.gear.map(([i,n])=>items[i]?`<span>${items[i].name} ×${number(n)}</span>`:'').join('');
    const counts=new Set();
    const rack=m.kit.map(([id,rank,damage])=>{
      if(!weapons[id])return '';
      const duplicate=counts.has(id);
      counts.add(id);
      return `<div><canvas data-weapon-portrait="${number(id)}" width="152" height="94"></canvas><b>${weapons[id].name} ${roman(number(rank,5))}</b><small>${duplicate?'Shared total':number(damage).toLocaleString()+' damage'}</small></div>`;
    }).join('');
    panel.innerHTML=head('Movie','title','Run history')+`<div class="movie-grid">
      <nav aria-label="Finished runs">${list}</nav><section class="reel">
      <div class="reel-card"><canvas width="220" height="178" data-portrait="${number(m.avatar)}" data-style-preview="${number(m.cosmetic,10)}"></canvas>
      <div><span class="eyebrow">${m.won?'Victory':'Run ended'} · ${difficulties[m.difficulty]?.name}</span>
      <h3>${classes[m.avatar]?.name} · Wave ${number(m.wave)}</h3>
      <p>${arenas[m.map]?.name} · ${m.mode==='private'?'Custom room · Unranked':m.mode==='cup'?'Weekly Cup':m.mode==='cup-free'?'Weekly Cup · Unranked':runModes.find(t=>t.id===m.mode)?.name||'Campaign'}<br>Level ${number(m.level)} · ${number(m.kills)} eliminations</p></div></div>
      <div class="movie-clip"></div>
      <h4>Final weapons</h4><div class="movie-kit">${rack||'None'}</div>
      ${globalThis.kotatoCharts?.movie(m)??''}
      <h4>Body upgrades</h4><div class="movie-gear">${body||'None'}</div>
      <h4>Items</h4><div class="movie-gear">${gear||'None'}</div>
      ${globalThis.kotatoPractice?.markup(null,true,m)??''}
      </section></div>`;
    drawPortraits();
    void globalThis.kotatoReplay?.mount(m);
  }
  function versions(){
    const entries=[
      [32,'The no-hit challenge','Try to beat a boss without taking damage. Check your weekly scores under Daily and bookmark your favorite moments in Movie. From wave 4 on Normal and above, packs move faster and bosses fire more often in phase two.'],
      [31,'Daily targets and boss practice','Play the same 30-second course as your friends each day. Revisit bosses you’ve defeated at the Practice bench. Open Movie to compare two boss replays side by side.'],
      [30,'Take the challenge','In Moving targets, pick Shuffle for surprise turns or Challenge to send a friend the same course and a score to beat. Watch your fastest boss fights in Movie. From wave 4 on Normal and above, swarms close in faster and bosses attack more often.'],
      [29,'Race your ghost','Run Moving targets twice with the same kit to race your best round. Compare weapon accuracy and see how long each boss phase takes. After wave 3 on Normal and above, monsters move faster and give you less time between attacks.'],
      [28,'Beat your best','Test your accuracy on moving targets in Practice. Remap controller buttons in Controls and compare boss times in Achievements. From wave 4 on Normal and above, packs close in faster and bosses fire more often.'],
      [27,'Pick your shot','Fast targets can dodge. Adjust your sight in Controls, cycle with the bumpers and check boss damage in Stats. Watch for Razorwing, Ember Smith and Thornburst in the later waves.'],
      [26,'Focus fire','Tap or click a monster to concentrate fire. Gold means a weapon can reach it. Tap again or tap the ground to clear your target. Expect faster packs, pincer attacks and tougher bosses from wave 4 onward. Scout keeps its gentler pace.'],
      [25,'Vault & forge','Star your favorite cloud saves, chat or mute in private rooms and replay boss fights in Movie. Earn four new skins in Mastery and see your weapons evolve.'],
      [24,'Accounts and safety','Continue with Google, report players from your lobby or Friends, and browse Cloud save history in Settings. A safety copy protects your progress before a restore.'],
      [23,'Kotato accounts','Sign in or sign up to play. You can sign up offline or sign in with an account saved on this device. Bring older guest records with you at sign-up.'],
      [22,'Desktop updates','On Windows, Mac and Linux, install v22 once if you’re using v21 or earlier. Kotato then downloads signed game updates in the background. They apply on your next launch, or you can choose Update now outside a run. Check progress under Settings → Desktop updates.'],
      [21,'Tracks in the ice','Follow footprints on Frozen Caverns ice, slow down the Monster guide or step through a Movie. Profile shows your last cloud sync.'],
      [20,'Monster movement','Watch crawlers scuttle, brutes stamp and wisps float. Wounded monsters limp and slump when defeated. The Monster guide shows each unlocked creature in motion.'],
      [19,'Sign-in and cloud saves','Kotato retries interrupted sign-ins. If your device takes a moment to load a remembered login, Kotato tries again and keeps the session for your next visit.'],
      [18,'Replays & weapon stats','Open Movie to replay the final wave of a new run. Pause, scrub or change speed. Compare weapon accuracy and damage in Stats, results and Movie. Clips stay on the device where you played.'],
      [17,'Weekly Cup','Compete on Hard with a shared starter kit. Change private room rules, save five Practice builds, choose colorblind palettes and see arena weather and victory poses.'],
      [16,'Mutation','Explore four new arenas and eight new potatoes. Fight with five new weapons, try Practice, Hardcore or Infinite Boss Rush, and review your builds in Movie. Death lasts for the rest of a run. You can spectate surviving players.'],
      [16,'Friends & controls','Stay in a party between matches, send pings and compare scores with friends. Edit your profile and set up account recovery. Change joystick placement, keys, controller and display settings.'],
      [15,'Mastery & friends','Daily goals, character mastery, unlockable cosmetics, weapon forging, friend codes, mid-run checkpoints and cloud backups.'],
      [14,'Offline play','Install the game for offline play and sync player progress when a connection returns. Discover monsters as you reach their waves.'],
      [13,'Device saves','Play with an account on this device when the cloud is unavailable.']
    ];
    panel.innerHTML=head('Update history','settings','Kotato · v32')+`<div class="update-log">${entries.map(([id,title,desc])=>`<section><b>v${id}</b><div><h3>${title}</h3><p>${desc}</p></div></section>`).join('')}</div>`;
  }
  function recovery(make) {
    panel.innerHTML=head(make?'Recovery code':'Reset password',make?'profile':'signin','Kotato account')+
      `<p>${make?'Create a single-use code while you have access to this account. A new code replaces the last one. Keep it somewhere private.':'Enter the code you saved from your profile. This signs out existing sessions. Without a saved code, try another device where you still know your password.'}</p>
      <form id="recover-form" class="prefs-recover" method="post">
      ${make?'':'<label>Email<input required name="email" type="email" autocomplete="username"></label><label>Recovery code<input name="code" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-…" maxlength="60" required></label>'}
      <label>${make?'Current':'New'} Kotato password<input required type="password" name="password" autocomplete="${make?'current-password':'new-password'}" maxlength="256" ${make?'':'minlength="15"'}></label>
      ${make?'':'<small>Use at least 15 characters.</small><label><input type="checkbox" name="remember"> Keep me signed in</label>'}
      <button class="primary" type="submit">${make?'Create new code':'Reset and sign in'}</button></form>${foot}`;
  }
  async function submitRecovery(form) {
    if(form.dataset.busy)return;
    const fields=form.elements,make=mode==='recovery-code',password=fields.password.value;
    const page=mode,back=panel.querySelector('[data-command]');
    form.dataset.busy='1';
    for(const f of fields)f.disabled=true;
    back.disabled=true;
    status(make?'Preparing recovery code…':'Resetting password…');
    try{
      if(make){
        const code=await kotatoAccount.createRecovery(password);
        if(mode!==page)return;
        form.innerHTML=`<strong>Save this code now</strong><output class="secret-code">${code}</output><p>This code is shown once. Anyone with your email and this code can reset your password.</p><button type="button" data-command="profile">I saved it</button>`;
        status('');
      }else{
        const profile=await kotatoAccount.recover(fields.email.value,fields.code.value,password,fields.remember.checked);
        fields.password.value='';fields.code.value='';
        startProfile(profile);
      }
    }catch(error){
      delete form.dataset.busy;
      for(const f of fields)f.disabled=false;
      fields.password.value='';
      status(error.message);
    }finally{back.disabled=false;}
  }
  function handle(el) {
    if (globalThis.kotatoModeration?.handle(el)) return true;
    const {command,pref,bind,reel}=el.dataset;
    if(pages.includes(command)){show(command);return true;}
    if(bind!==undefined && mode==='controls'){capture=Number(bind);controls();return true;}
    if(reel!==undefined&&mode==='movie'){movieIndex=Number(reel);movie();return true;}
    if(!pref)return false;
    if(mode==='controls'&&pref==='pad-open'){
      $('overlay').scrollTop=0;
      padEditor(0,'[data-pref="pad-seat"][data-seat="0"]');
      return true;
    }
    if(mode==='controls'&&editingPad>=0&&pref==='pad-seat'){
      const i=Number(el.dataset.seat);
      if(i===0||i===1)padEditor(i,'[data-pref="pad-seat"][data-seat="'+i+'"]');
      return true;
    }
    if(mode==='controls'&&editingPad>=0&&pref==='pad-preset'){
      const name=el.dataset.choice;
      if(['Standard','Triggers','Custom'].includes(name)){
        prefs.layouts[editingPad].name=name;
        padEditor(editingPad,'[data-pref="pad-preset"][data-choice="'+name+'"]');
        status(write()?'Player '+(editingPad+1)+' · '+name+' layout saved on this device.':'Storage unavailable. Changes apply until you close the game.');
      }
      return true;
    }
    if(pref==='save-profile'){
      const name=globalThis.kotatoOnline?.readName?.()??'';
      if(!/^[a-zA-Z0-9 _-]{0,14}$/.test(name)){status('Use up to 14 letters, numbers, spaces, underscores or dashes.');return true;}
      save.username=name.trim();save.avatar=avatar;save.badge=badge;
      const stored=persist();
      status(stored===false?'Couldn’t save your profile on this device. Check available storage and try again.':'Profile saved.');return true;
    }
    if(pref==='side'){prefs.side=prefs.side==='left'?'right':'left';controls();sticksCss();}
    if(pref==='sightColor'||pref==='sightSize'){
      const choice=el.dataset.choice;
      if(mode!=='controls'||!Object.hasOwn(pref==='sightSize'?sightSizes:sightColors,choice))return true;
      prefs[pref]=choice;
      for(const item of panel.querySelectorAll('[data-pref="'+pref+'"]'))item.setAttribute('aria-pressed',String(item.dataset.choice===choice));
      previewSight();
    }
    if(pref==='reset-controls'){
      for(const key of ['size','lift','side','inset','keys','sightSize','sightColor'])prefs[key]=defaults[key];
      for(const layout of prefs.layouts)layout.name='Standard';
      capture=-1;controls();sticksCss();keyboardHelp();
    }
    if(pref==='weather'){globalThis.kotatoVisual?.toggleWeather();display();return true;}
    if(pref==='full'){void fullscreen();return true;}
    if(pref==='record'){globalThis.kotatoReplay?.toggle();display();return true;}
    if(pref==='battery'){prefs.battery=!prefs.battery;resize();display();}
    write();
    return true;
  }
  function change(el){
    if(mode==='controls'&&editingPad>=0&&el.dataset.padField){
      rebindPad(el.dataset.padField,Number(el.value));return;
    }
    const key=el.dataset.pref;
    if(key==='vision'){globalThis.kotatoAccess?.set(el.value);display();panel.querySelector('[data-pref="vision"]')?.focus({preventScroll:true});return;}
    if(key==='quality'){
      prefs.quality=el.value;write();resize();display();
    }
    if((key==='avatar'||key==='badge')&&mode==='profile'){
      const value=Number(el.value);
      if(key==='avatar'&&accessible(classes[value]))avatar=value;
      if(key==='badge'&&unlocked(value))badge=value;
      const prev=$('party-name')?.value;
      profile();
      if(prev!==undefined&&$('party-name'))$('party-name').value=prev;
      panel.querySelector('[data-pref="'+key+'"]')?.focus({preventScroll:true});
    }
  }
  function input(el) {
    const field=el.dataset.pref;
    if(['size','lift','inset'].includes(field)){
      prefs[field]=Number(el.value);write();sticksCss();stickPreview();
      $('unit-'+field).textContent=el.value+' px';
    }
  }
  function screen(next){
    globalThis.kotatoModeration?.screen(next);
    capture=-1;editingPad=-1;
    if(next==='play')sticksCss();
    keyboardHelp();
    if(next==='title')drawPortraits();
    if(next==='controls'){padCount=-1;controls();}
    if(next==='display')display();
    if(next==='versions')versions();
    if(next==='profile'){
      avatar=accessible(classes[save.avatar])?save.avatar:0;
      badge=unlocked(save.badge)?save.badge||0:0;
      profile();
    }
    if(next==='movie'){movieIndex=0;movie();}
    if(next==='recover'||next==='recovery-code')recovery(next==='recovery-code');
  }
  function bind(){
    sticksCss();
    panel.addEventListener('focusin',event=>{
      if(editingPad>=0)markButton(event.target.dataset.padField?event.target.value:null);
    });
    for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,()=>{if(mode==='display')display();});
  }
  return {drawFrame,low,pixelLimit,sight,padHint,usingPad:()=>pads.length>0,pad:i=>pads[i]||zero,keyCode,mapKey,handle,input,change,screen,homeCard,bind,badgeName,movieResult,submitRecovery};
})();
