'use strict';

globalThis.kotatoPrivate=(()=>{
  const fields=[
    ['speed','Enemy speed',[75,100,125,150]],
    ['health','Enemy HP',[50,100,150,200]],
    ['players','Starting HP',[75,100,125,150]],
    ['scrap','Bonus scrap',[0,20,50,100]]
  ];
  const defaults={speed:100,health:100,players:100,scrap:0};
  const custom=rules=>!!rules&&fields.some(([k])=>defaults[k]!==rules[k]);
  const valid=rules=>!!rules&&fields.every(([k,,values])=>values.includes(rules[k]));
  const format=(k,v)=>k==='scrap'?'+'+v:v+'%';

  function mount(room){
    if(!valid(room.rules))return;
    const host=room.role==='host';
    panel.querySelector(host?'.room-entry .actions':'[data-command="ready"]')?.insertAdjacentHTML?.(
      'beforebegin','<section id="room-rules" aria-label="Private room rules"></section>');
    render(room);
  }

  function render(room){
    const section=$('room-rules');
    if(!section||mode!=='lobby')return;
    const host=room.role==='host',busy=!!room.pendingRules;
    const rules=room.pendingRules||room.rules,changed=custom(rules);
    const status=busy?'Saving…':changed?'Custom · Unranked':'Standard';
    const note=changed?'Custom runs don’t count toward records, unlocks or daily goals.':
      host?'Changing a rule clears everyone’s ready check.':'The host can change these rules before the run.';
    const values=fields.map(([key,label,choices])=>{
      const highlight=rules[key]!==defaults[key]?' class="modified"':'';
      if(!host)return `<div${highlight}><span>${label}</span><strong>${format(key,rules[key])}</strong></div>`;
      return `<label${highlight}>${label}<select data-room-rule="${key}" ${busy?'disabled':''}>
        ${choices.map(value=>`<option value="${value}" ${value===rules[key]?'selected':''}>${format(key,value)}</option>`).join('')}
      </select></label>`;
    }).join('');
    section.innerHTML=`<div class="rules-heading"><strong>Room rules</strong><span role="status">${status}</span></div>
      <div class="rules-grid">${values}</div><div class="rules-note"><small>${note}</small>
      ${host&&changed?`<button type="button" data-command="private-reset" ${busy?'disabled':''}>Reset</button>`:''}</div>`;
  }

  function sync(room,out){
    if(!valid(out.rules)||!Number.isSafeInteger(out.ruleRevision))return;
    if(room.ruleRevision===out.ruleRevision&&fields.every(([key])=>room.rules?.[key]===out.rules[key]))return;
    // A lobby poll started before an edit can arrive after the confirmation.
    if(!room.restoring&&out.ruleRevision<room.ruleRevision){
      room.peers?.forEach(p=>p.ready=false);
      return;
    }
    const wasMounted=valid(room.rules);
    room.rules=out.rules;
    room.ruleRevision=out.ruleRevision;
    room.ready=false;
    if(!out.peers)room.peers?.forEach(p=>p.ready=false);
    saveSession();
    if(mode!=='lobby')return;
    roomMessage=room.role==='guest'&&wasMounted?'Rules changed. Check them and ready up again.':'';
    if(!wasMounted)mount(room);
    else render(room);
    const ready=panel.querySelector('[data-command="ready"]');
    if(ready)ready.textContent='Ready up';
    updateLobby();
  }

  async function edit(rules){
    const room=online;
    if(mode!=='lobby'||room?.role!=='host'||room.started||room.pendingRules||!valid(room.rules)||!valid(rules))return;
    if(fields.every(([k])=>rules[k]===room.rules[k]))return;
    room.pendingRules=rules;
    roomMessage='';
    render(room);updateLobby();
    try{
      const out=await quarryRooms.request('rules',{code:room.code,match:room.match,ruleRevision:room.ruleRevision,rules},room.key);
      if(online===room)sync(room,out);
    }catch(error){
      if(online===room)roomMessage=error.message;
    }finally{
      room.pendingRules=null;
      if(online===room&&mode==='lobby'){render(room);updateLobby();}
    }
  }

  function bind(){
    panel.addEventListener('change',event=>{
      const key=event.target.dataset.roomRule;
      if(key&&Object.hasOwn(defaults,key))void edit({...online?.rules,[key]:Number(event.target.value)});
    });
  }

  // Frames and reconnects inherit the server's rules. Only fresh characters
  // receive the starting bonuses, never a player returning mid-run.
  function markRun(state,room){
    if(custom(room.rules))state.config.privateRules={...room.rules};
    else delete state.config.privateRules;
  }
  function applyPlayer(p,rules){
    if(!rules||p.eliminated||p.hp<=0)return;
    p.hp=p.maxHp=Math.max(1,Math.round(p.maxHp*rules.players/100));
    p.scrap+=rules.scrap;
  }
  function start(state,room){
    markRun(state,room);
    for(const p of state.team)applyPlayer(p,state.config.privateRules);
  }
  return {bind,mount,sync,markRun,applyPlayer,start,reset:()=>edit(defaults)};
})();
