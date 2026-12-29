'use strict';

globalThis.kotatoOnline = (() => {
  const protocol=7;
  const labels={help:'Help!',follow:'Follow me',retreat:'Retreat',ready:'Ready'};
  const validCall=kind=>typeof kind==='string'&&Object.prototype.hasOwnProperty.call(labels,kind);
  const ink={help:'#ffac87',follow:'#9de4ef',retreat:'#ffd178',ready:'#b0ec88'};
  const clean=s=>typeof s==='string'?s.replace(/[^A-Za-z0-9 _-]/g,'').trim().replace(/ +/g,' ').slice(0,14):'';
  const username=()=>clean(save.username);
  const readName=()=>String($('party-name')?.value||'').trim().replace(/ +/g,' ');
  const nameField=()=>`<label class="party-nickname" for="party-name">Player name
    <input id="party-name" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="14" value="${username()}" placeholder="Your nickname">
    <small>Shown in rooms and to friends. Use a nickname, up to 14 letters or numbers.</small></label>`;
  const guest=room=>room?.role==='guest';
  const result=()=>mode==='won'||mode==='lost';
  const className=member=>member?.profile?.name||classes[member?.profile]?.name||'Potato';
  const label=member=>clean(member.nickname)||className(member);
  const player=()=>guest(online)?run.team.find(p=>p.peer===online.id):run.team[0];
  const canPing=()=>mode==='play'&&online&&run.team.length>1&&player()?.hp>0&&!player().eliminated;
  let call=null,open=false;
  const selected=()=>call && performance.now()-call.at<2500 ? {kind:call.kind,tag:call.tag} : null;

  function sanitize(p) {
    p.nickname=clean(p.nickname);
    if (!p.signal || !validCall(p.signal.kind) || !Number.isSafeInteger(p.signal.tag))p.signal=null;
    if (!Number.isSafeInteger(p.latency)||p.latency<0||p.latency>9999)p.latency=null;
  }
  function latencyColor(ms) {
    if(!Number.isFinite(ms))return 'await';
    return ms<160?'good':ms<360?'fair':'poor';
  }
  function indicator(p) {
    const ms=p.latency,quality=latencyColor(ms);
    const detail=quality==='await'?'No reading':ms+' ms round trip';
    return `<i title="${detail}" class="party-bars ${quality}" aria-label="${detail}"></i>`;
  }
  function toggle(value) {
    open=!!(value && canPing());
    const wheel=$('call-wheel'),button=$('call-toggle');
    if(wheel)wheel.hidden=!open;
    button?.setAttribute('aria-expanded',String(open));
  }
  function ping(kind) {
    if(!canPing()||!validCall(kind))return;
    toggle(false);
    if(call && performance.now()-call.at<750)return;
    call={kind,tag:Date.now(),at:performance.now()};
    player().signal=selected();
    void roomTick(online);
  }
  function bind(){
    globalThis.kotatoChat?.bind();
    globalThis.kotatoPrivate?.bind();
    field.insertAdjacentHTML?.('afterend',`<div id="party-calls" hidden>
      <button type="button" id="call-toggle" aria-controls="call-wheel" aria-expanded="false" title="Ping wheel · P, then 1–4">Ping</button>
      <div id="call-wheel" hidden role="group" aria-label="Communication wheel">
       ${Object.entries(labels).map(([kind,title])=>`<button type="button" data-ping="${kind}" style="--call:${ink[kind]}">${title}</button>`).join('')}
       <button type="button" id="call-cancel" aria-label="Close wheel">×</button>
      </div>
    </div><div id="party-signal" role="status" hidden></div>`);
    $('call-toggle')?.addEventListener('click',()=>toggle(!open));
    $('call-cancel')?.addEventListener('click',()=>toggle(false));
    $('call-wheel')?.addEventListener('click',event=>{
      const signal=event.target.closest('[data-ping]')?.dataset.ping;
      if(signal)ping(signal);
    });
    field.addEventListener('pointerdown',()=>{if(open)toggle(false);});
    addEventListener('keydown',event=>{
      if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||!canPing()||globalThis.kotatoPrefs?.mapKey(event.code))return;
      if(event.code==='KeyP')toggle(!open);
      if(open&&/^Digit[1-4]$/.test(event.code))ping(Object.keys(labels)[Number(event.code.slice(-1))-1]);
    });
  }
  function hud(playing,member){
    const box=$('party-calls'),signal=$('party-signal');
    if(!box||!signal)return;
    box.hidden=!(playing&&online&&run.team.length>1&&member.hp>0&&!member.eliminated);
    if(box.hidden&&open)toggle(false);
    const calls=playing&&online ? run.team.flatMap((p,i)=>{
      const kind=p.signal?.kind;
      if(p.hp<=0||!validCall(kind)||globalThis.kotatoChat?.muted(p))return [];
      return ['P'+(i+1)+' · '+label(p)+' — '+labels[kind]];
    }):[];
    signal.hidden=!calls.length;
    const message=calls.join('   •   ');
    if(signal.textContent!==message)signal.textContent=message;
  }
  function drawLabel(g,p,i) {
    const kind=p.signal?.kind;
    const callout=validCall(kind)&&!globalThis.kotatoChat?.muted(p)?labels[kind]:'';
    const color=callout?ink[kind]:['#ffe5a6','#b5ef9d','#94e2ff','#dcb1ff'][i];
    const name=run.team.length>1?'P'+(i+1)+' · '+label(p):label(p);
    const s=Math.max(.64,view.scale);
    const y=p.y-(p.kit.length>2?80:67)-6/s;
    g.save();g.globalAlpha=1;
    g.translate(p.x,y);g.scale(1/s,1/s);
    g.font='bold 12px "Segoe UI",sans-serif';g.textAlign='center';
    const width=Math.min(154,Math.ceil(g.measureText(name)?.width||90)+14);
    g.fillStyle='#121814e0';g.fillRect(-width/2,-14,width,19);
    g.fillStyle=color;g.fillRect(-width/2,5,width,1.6);
    g.fillText(name,0,0,width-6);
    if(callout){
      g.fillStyle=color;g.fillRect(-39,-38,78,22);
      g.fillStyle='#171a15';g.fillText(callout,0,-23);
    }
    g.restore();
  }
  function relay(room){
    if(!online||room!==online)return;
    run.team.forEach((p,i)=>{
      const source=i?room.peers.find(peer=>peer.id===p.peer):room;
      if(!i)p.nickname=username();
      else if(source)p.nickname=clean(source.nickname);
      p.latency=source?.latency??null;
      p.signal=p.hp<=0?null:i?source?.signal??null:selected();
      sanitize(p);
    });
  }
  function peerData(room){
    return {match:room.match,ruleRevision:room.ruleRevision,latency:room.latency,nickname:username(),signal:canPing()?selected():null,
      focusId:room.focusFire && canPing()?room.focusId||0:0,
      again:room.again===true,gear:mode==='lobby'?room.gear:undefined};
  }
  function lobby(room){
    const box=$('party-list');
    if(!box)return;
    const line=(p,name,detail)=>`<div>${indicator(p)}<b>${safe(name)}</b><small>${detail} · ${Number.isFinite(p.latency)?p.latency+' ms':'Connecting'}</small></div>`;
    const mine=line(room,username()||'You',guest(room)?'Guest':'Host');
    const others=guest(room)?'':room.peers.map((p,i)=>line(p,clean(p.nickname)||'P'+(i+2),p.ready?'Ready':'Waiting')).join('');
    box.innerHTML=mine+others;
  }
  function sample(room,elapsed){
    globalThis.kotatoChat?.sample(room);
    room.latency=Math.min(9999,Math.max(1,Math.round(room.latency?room.latency*.72+elapsed*.28:elapsed)));
    if(mode==='lobby')lobby(room);
    else if(result())partyStatus(room);
  }
  function partyStatus(room) {
    const button=$('party-again'),status=$('party-progress');
    if(!button||!status)return;
    if(guest(room)) {
      button.textContent=room.again?'Staying ✓':'Stay with party';
      button.setAttribute('aria-pressed',String(!!room.again));
      status.textContent=room.again?'Waiting for the host to reopen the lobby.':'Keep your spot for the next game.';
    } else {
      const ready=room.peers.filter(p=>p.again).length;
      button.textContent=room.again?'Reopening lobby…':'Return party to lobby';
      button.disabled=ready!==room.peers.length||!!room.again;
      status.textContent=room.peers.length?ready+' / '+room.peers.length+' guests staying · Waiting for everyone to stay or leave.':'Reopen this room to invite more friends.';
    }
  }
  function syncMatch(room,out) {
    globalThis.kotatoPrivate?.sync(room,out);
    const next=out.match??room.code;
    const previous=room.match??room.code;
    room.match=next;
    if(previous===next)return;
    // A later match can arrive after this tab goes into the background.
    // Drop old commands, counters and ready flags before accepting its frame.
    Object.assign(room,{ready:false,again:false,started:false,received:0,sequence:0,command:null,schema:undefined,focusId:0,focusFire:false});
    onlineIntent='';joining='';roomMessage='';
    call=null;
    loadouts=[];run=freshRun();spectatorSeat=-1;
    saveSession();
    show('lobby');
  }
  function selectLoadout() {
    if(!guest(online)||onlineIntent!=='change')return;
    const p=loadouts[0];
    online.gear={profile:classes.indexOf(p.profile),weapon:weapons.indexOf(p.weapon),cosmetic:p.cosmetic??0};
    online.ready=false;
    onlineIntent='';
    saveSession();
    show('lobby');
    void roomTick(online);
  }
  function card(contact,fallback) {
    const id=Number.isInteger(contact.avatar)&&classes[contact.avatar]?contact.avatar:0;
    const badge=contact.badge?globalThis.kotatoPrefs?.badgeName?.(contact.badge)||'':'';
    const name=clean(contact.username);
    const title=name?name+' · '+String(contact.code).slice(-4).toUpperCase():fallback;
    return `<div class="party-person"><canvas width="106" height="86" data-portrait="${id}" data-style-preview="0" aria-hidden="true"></canvas><div><strong>${safe(title)}</strong>${badge?`<small>◆ ${safe(badge)}</small>`:''}</div></div>`;
  }
  let boardOwner=null;
  async function ranking() {
    const target=$('ranking');
    if(!target)return;
    boardOwner=target;
    target.textContent='Loading friends…';
    if(!kotatoAccount.signedIn){target.textContent='Sign in to use the friends leaderboard.';return;}
    try {
      const {records}=await kotatoAccount.social('ranking');
      if(mode!=='friend-board'||boardOwner!==target)return;
      target.innerHTML=`<p>Personal bests · Highest wave, then most eliminations in a run, then wins.</p>
      <div class="party-ranking">${records.map((person,i)=>`<div class="rank-row ${person.mine?'me':''}"><b>${i+1}</b>
        ${card(person,person.mine?'You':globalThis.kotatoFriends?.alias(person.code)||'Friend')}
        <div><strong>Wave ${Number(person.wave)}</strong><small>${Number(person.best)} kills · ${Number(person.wins)} wins</small></div></div>`).join('')}</div>
      ${records.length===1?'<p>Invite a friend from the Friends menu to compare your records.</p>':''}`;
      drawPortraits();
    } catch (error) {
      if(mode==='friend-board' && boardOwner===target)target.textContent=error.message;
    }
  }
  function screen(next){
    if(next!=='play'){call=null;toggle(false);}
    if(next==='lobby'&&online){
      globalThis.kotatoPrivate?.mount(online);
      $('room-status')?.insertAdjacentHTML?.('beforebegin',`<div id="party-list"></div>
        ${guest(online)?'<button class="party-change" data-command="party-change">Change loadout</button>':''}
        <p class="party-tip">One life per run. When you’re out, follow a teammate until the next game.</p>`);
    }
    if(result()&&online){
      panel.querySelector('.actions')?.insertAdjacentHTML?.('beforebegin','<div class="party-after"><button id="party-again" class="primary" data-command="party-again"></button><p id="party-progress" role="status"></p></div>');
      partyStatus(online);
    }
    if(next==='leaderboard')$('ranking')?.insertAdjacentHTML?.('beforebegin','<button class="party-rank-link" data-command="friend-board">Friends leaderboard</button>');
    if(next==='friend-board'){
      panel.innerHTML=`<span class="eyebrow">Friends only</span><h2>Leaderboard</h2><div id="ranking" role="status"></div>
        <div class="actions"><button data-command="friends">Friends</button><button data-command="${online?'lobby':'leaderboard'}">${online?'Back to lobby':'World rankings'}</button></div>`;
      void ranking();
    }
    globalThis.kotatoChat?.screen();
  }
  function handle(button) {
    const command=button.dataset.command;
    if(command==='private-reset'){globalThis.kotatoPrivate?.reset();return true;}
    if(command==='friend-board'){show('friend-board');return true;}
    if(command==='lobby'&&online&&mode==='friend-board'){show('lobby');return true;}
    if(command==='party-again'&&result()&&online){
      online.again=!online.again;saveSession();partyStatus(online);
      void roomTick(online);return true;
    }
    if(command==='party-change'&&mode==='lobby'&&guest(online)){
      online.ready=false;saveSession();onlineIntent='change';
      setup(1);void roomTick(online);return true;
    }
    return false;
  }
  return {protocol,bind,hud,screen,handle,lobby,sample,ping,drawLabel,nameField,username,readName,
    card,sanitize,indicator,peerData,syncMatch,selectLoadout,relay};
})();
