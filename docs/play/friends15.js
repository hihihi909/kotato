'use strict';

// Friend codes are random and unrelated to a player's login or leaderboard ID.
// The contact list is held in memory only and reset on every profile change.
globalThis.kotatoFriends = (() => {
  let owner = null, state = null, timer, generation = 0, requestSerial = 0, activeRequest = 0;
  let back = 'title', previous = 'title';
  const aliases = ['Cinder','Copper','Twilight','Ember','Iron','Jade','Lava','Moon','Quartz','Ruby','Shadow','Solar','Stone','Storm','Thunder','Wild'];
  const roles = ['Archer','Bolt','Comet','Crow','Drifter','Fang','Falcon','Forge','Golem','Hawk','Knight','Miner','Ranger','Rider','Scout','Wolf'];
  const alias = code => aliases[parseInt(code[0],16)]+' '+roles[parseInt(code[1],16)]+' · '+code.slice(-4).toUpperCase();
  const pretty = code => code.toUpperCase().match(/.{4}/g).join(' ');
  const here = () => mode==='friends';
  const onlineProfile = () => kotatoAccount.signedIn && !kotatoAccount.pendingSignup;
  const status = text => {
    const target = $('friends-status');
    if (target) target.textContent = text;
  };

  function badge() {
    const count = state?.contacts?.filter(c=>c.room || (!c.accepted&&!c.outbound)).length || 0;
    for (const node of panel.querySelectorAll?.('[data-command="friends"]') ?? []) {
      const old = node.querySelector('.friend-count');
      if (old) old.remove();
      if (count) node.insertAdjacentHTML('beforeend',`<small class="friend-count">${count} new</small>`);
    }
    const menu = panel.querySelector('.main-menu');
    if (!['title','multiplayer'].includes(mode) || !menu?.insertAdjacentHTML) return;
    const resume = $('resume-seat');
    if (online || !state?.recover) {
      resume?.remove();
    } else if (!resume) {
      menu.insertAdjacentHTML('afterbegin','<button id="resume-seat" class="primary">Reconnect to room <small>Resume online</small></button>');
      $('resume-seat').onclick = async event => {
        const btn=event.currentTarget, view=mode, ticket=state?.recover;
        btn.disabled=true;
        try {
          const saved=await kotatoAccount.social('recover',{room:ticket,ruleSupport:!!globalThis.kotatoPrivate});
          if (!online && mode===view && ticket===state?.recover) await resumeSession({...saved,owner:kotatoAccount.owner});
        } catch (error) {
          btn.textContent=error.message;
          btn.disabled=false;
        }
      };
    }
  }

  function paint() {
    if (!here() || !state) return;
    const body = $('friends-body');
    if (!body) return;
    if (!state.enabled) {
      body.innerHTML=`<p>Share a private code to add friends. Only accepted friends see when you’re online. You can hide your status anytime.</p>
        <button class="primary" data-social="enable">Enable friends</button>`;
      return;
    }
    // Poll just the list so refreshes never clear a code someone is typing.
    if (!$('friend-list')) body.innerHTML=`
      <section class="friend-id"><small>${globalThis.kotatoOnline?.username()||alias(state.code)} · Your code</small>
        <div><strong>${pretty(state.code)}</strong><button data-social="copy">Copy</button></div></section>
      <button class="party-rank-link" data-command="friend-board">Friends leaderboard</button>
      <form id="friend-request"><label for="friend-code">Add a friend</label>
        <div><input id="friend-code" placeholder="Friend code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" required><button class="primary" type="submit">Send request</button></div></form>
      <div class="friend-privacy"><button id="friend-privacy" data-social="visibility"></button><button data-social="status">Refresh</button></div>
      <div id="friend-list"></div>`;
    const privacy=$('friend-privacy');
    privacy.textContent=state.visible?'Online status · Visible':'Online status · Hidden';
    privacy.setAttribute('aria-pressed',String(state.visible));
    const row=(contact,kind)=>{
      const button=(action,label,primary=false)=>`<button class="${primary?'primary':''}" data-social="${action}" data-code="${contact.code}">${label}</button>`;
      const prefix=kind==='invite'?'Room invite':kind==='in'?'Wants to be friends':kind==='out'?'Request sent':contact.present?'Online':'Offline';
      const controls=kind==='invite' ? button('join','Join',true)+button('dismiss','Decline')
        : kind==='out' ? button('remove','Cancel')
        : kind==='in' ? button('accept','Accept',true)+button('remove','Decline')
        : button('invite',online?'Invite':'Host & invite',true)+button('remove','Remove');
      const card=globalThis.kotatoOnline?.card(contact,alias(contact.code))??`<strong>${alias(contact.code)}</strong>`;
      return `<article class="friend-row"><div>${card}<small class="${contact.present?'present':''}">${prefix}</small></div>
        <div class="friend-actions">${controls}${globalThis.kotatoModeration?.friendButton(contact.code)??''}</div></article>`;
    };
    const group=(title,kind,filter)=>{
      const contacts=state.contacts.filter(filter);
      return contacts.length?`<h3>${title} · ${contacts.length}</h3>${contacts.map(c=>row(c,kind)).join('')}`:'';
    };
    const html=group('Room invites','invite',c=>c.room&&!online)
      +group('Requests','in',c=>!c.accepted&&!c.outbound)
      +group('Friends','friend',c=>c.accepted)
      +group('Sent requests','out',c=>!c.accepted&&c.outbound);
    const list=$('friend-list');
    if (list.dataset.view!==html) {
      list.dataset.view=html;
      list.innerHTML=html || '<p>Share your code with a friend, or enter theirs above.</p>';
      if(html && globalThis.kotatoOnline)drawPortraits();
    }
  }

  function next() {
    clearTimeout(timer);
    if (onlineProfile() && !document.hidden && (here() || state?.enabled || !state)) {
      timer=setTimeout(()=>update(),here()?8000:20000);
    }
  }

  async function update(action='status',body={},message='') {
    if (!onlineProfile()) return;
    const epoch=generation;
    if (activeRequest && action==='status') return;
    const index=activeRequest=++requestSerial;
    clearTimeout(timer);
    try {
      const data=await kotatoAccount.social(action,body);
      if (generation!==epoch || activeRequest!==index) return;
      state=data;
      if (online) state.recover=null;
      badge();
      paint();
      if (action==='request' && $('friend-code')) $('friend-code').value='';
      status(message);
      if (action==='invite' && mode==='lobby') { roomMessage=message;updateLobby(); }
    } catch (error) {
      if (epoch!==generation || activeRequest!==index) return;
      status(error.message);
      if (action==='invite' && mode==='lobby') { roomMessage=error.message;updateLobby(); }
    } finally {
      if (epoch===generation && activeRequest===index) { activeRequest=0;next(); }
    }
  }

  async function act(button) {
    const action=button.dataset.social,friend=button.dataset.code;
    if(action==='back'){show(online?'lobby':back);return;}
    if(action==='copy'){
      try { await navigator.clipboard.writeText(pretty(state.code)); status('Friend code copied.'); }
      catch { status('Press and hold your code to copy it.'); }
      return;
    }
    if(action==='join'){
      const invite=state.contacts.find(c=>c.code===friend)?.room;
      if(online||!invite)return;
      joining=invite;onlineIntent='join';setup(1);
      return;
    }
    if(action==='remove' && state.contacts.find(c=>c.code===friend)?.accepted && !button.dataset.confirm){
      button.dataset.confirm='yes';button.textContent='Confirm removal';return;
    }
    button.disabled=true;
    try {
      if(action==='invite'){
        if(!online){
          show('multiplayer');
          await makeRoom(false);
        }
        if(online?.role!=='host'||online.started)return;
        await update('invite',{friend,room:online.code,roomKey:online.key},'Invite sent to '+alias(friend)+'.');
      }else if(action==='visibility'){
        await update(action,{visible:!state.visible});
      }else{
        await update(action,{friend},action==='accept'?'Friend added.':action==='status'?'Up to date.':'');
      }
    } finally { button.disabled=false; }
  }

  function render() {
    if (['multiplayer','title'].includes(previous)) back=previous;
    panel.innerHTML=`<div class="friend-panel"><span class="eyebrow">Online co-op</span><h2>Friends</h2>
      <p id="friends-status" role="status"></p><div id="friends-body"></div>
      <button data-social="back">${online?'Back to lobby':'Back'}</button></div>`;
    const holder=panel.querySelector('.friend-panel');
    holder?.addEventListener?.('click',event=>{
      const button=event.target.closest('button[data-social]');
      if(button)void act(button);
    });
    holder?.addEventListener?.('submit',event=>{
      event.preventDefault();
      const code=$('friend-code').value.toLowerCase().replace(/[\s-]/g,'');
      if(!/^[0-9a-f]{16}$/.test(code)) { status('Check the 16-character friend code.');return; }
      void update('request',{friend:code},'Friend request sent.');
    });
    if (!onlineProfile()) {
      status(kotatoAccount.signedIn?'Sync your profile to enable friends.':'Sign in to a Kotato account to add friends.');
      if(!kotatoAccount.signedIn&&!online) $('friends-body').innerHTML='<button class="primary" data-command="welcome">Sign in or sign up</button>';
      return;
    }
    if (!state) status('Checking friends…');
    paint();
    void update();
  }

  function screen(current) {
    previous=current;
    const profile=onlineProfile()?kotatoAccount.owner:null;
    if (profile!==owner || current==='signing-out') {
      generation++;owner=profile;state=null;activeRequest=0;clearTimeout(timer);
    }
    if (!profile || current==='signing-out') return;
    if (current==='title'||current==='multiplayer'||current==='lobby') {
      if (online&&state) state.recover=null;
      badge();
      if (!state || current==='multiplayer' || (current==='title'&&state.recover)) void update();
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {
      clearTimeout(timer);
      if(state?.enabled) void kotatoAccount.social('away',{}).catch(()=>{});
    } else if (onlineProfile()) void update();
  });
  addEventListener('online',()=>{ if(onlineProfile())void update(); });
  return {render,screen,alias};
})();
