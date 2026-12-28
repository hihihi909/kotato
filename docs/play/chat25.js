'use strict';

// The dialog and all text it contains belong to a single signed-in room.
// A room tick schedules a lightweight count when closed, never a second timer loop.
globalThis.kotatoChat=(()=>{
  let state=null;
  const modes=new Set(['lobby','play','pause','market','upgrade','won','lost']);
  const valid=room=>!!(room&&room===online&&room.rules&&room.key&&kotatoAccount.roomToken&&navigator.onLine!==false&&!document.hidden);
  const current=s=>state===s&&valid(s.room)&&s.owner===kotatoAccount.owner;
  const matches=(s,dialog)=>current(s)&&s.dialog===dialog;
  const label=p=>p.seat==='host'?(p.mine?'You · Host':'Host'):(p.mine?'You':p.nickname||'Player')+' · '+p.seat.slice(0,4).toUpperCase();
  const get=(s,selector)=>s.dialog.querySelector(selector);
  const element=(tag,text,cl)=>{
    const node=document.createElement(tag);
    node.textContent=text;
    if(cl)node.className=cl;
    return node;
  };
  function close(s){
    if(!s?.dialog)return;
    const d=s.dialog;
    s.dialog=null;
    s.request++;
    s.busy=false;
    s.polling=0;
    s.next=0;
    d.close();
    d.remove();
  }
  function reset(){
    if(state){
      clearTimeout(state.expiry);
      close(state);
      state.button.remove();
      state=null;
    }
  }
  function make(room){
    const button=element('button','','chat25-open');
    button.type='button';
    button.setAttribute('aria-haspopup','dialog');
    button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 18H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-7l-5 4zM7 9h10m-10 4h6"/></svg><span>Chat</span><b hidden></b>';
    const s=state={room,button,owner:kotatoAccount.owner,request:0,seen:0,next:0,muted:new Set()};
    button.addEventListener('click',ev=>{
      ev.stopPropagation();
      if(current(s)&&!s.dialog)open(s);
    });
    return s;
  }
  function mount(room,screenChange=false){
    if(!document.body||!valid(room)){reset();return;}
    if(state&&(state.room!==room||state.owner!==kotatoAccount.owner))reset();
    if(!modes.has(mode)){close(state);state?.button.remove();return;}
    const s=state||make(room);
    if(screenChange&&s.mode!==mode)close(s);
    s.mode=mode;
    if(s.button.isConnected&&!screenChange)return;
    const b=s.button;
    b.remove();
    b.classList.toggle('chat25-combat',mode==='play');
    if(mode==='play')field.after(b);
    else if(mode==='lobby')$('party-list')?.before(b);
    else if(mode==='market'||mode==='upgrade')panel.querySelector('.choices')?.append(b);
    else (panel.querySelector('.party-after')||panel).append(b);
  }
  function sample(room){
    mount(room);
    const s=state;
    if(!s||!s.button.isConnected||s.busy||s.polling||performance.now()<s.next)return;
    void sync(s);
  }
  function note(s,text,error=false){
    const status=get(s,'.chat25-note');
    status.textContent=text;
    status.classList.toggle('error',error);
  }
  function controls(s,busy){
    s.busy=busy;
    for(const b of s.dialog?.querySelectorAll('.chat25-write, .chat25-roster button')||[])b.disabled=busy;
  }
  async function sync(s,body={op:'read'}){
    if(!current(s)||s.busy)return;
    const dialog=s.dialog,request=++s.request;
    const writing=body.op!=='read';
    if(writing)controls(s,true);
    else s.polling=request;
    s.next=performance.now()+(dialog?1750:5200);
    try{
      const {room}=s;
      const data=await quarryRooms.request('chat',{code:room.code,id:room.id,summary:!dialog,...body},room.key);
      if(!matches(s,dialog)||request!==s.request)return;
      // A stale connection may stop normal room ticks without an offline event.
      // Drop the room's local data when it no longer has a recent receipt.
      clearTimeout(s.expiry);
      s.expiry=setTimeout(()=>{if(state===s)reset();},15000);
      s.muted=new Set(data.members.filter(p=>p.muted).map(p=>p.seat));
      const badge=s.button.querySelector('b');
      const mine=new Set(data.members.filter(p=>p.mine).map(p=>p.seat));
      const unread=dialog?0:data.messages.filter(m=>m.seq>s.seen&&!mine.has(m.seat)).length;
      badge.hidden=!unread;
      badge.textContent=unread>9?'9+':String(unread);
      s.button.setAttribute('aria-label',unread?'Room chat, '+unread+' unread':'Room chat');
      if(!dialog)return;
      render(s,data);
      s.seen=Math.max(s.seen,data.messages.at(-1)?.seq||0);
      if(body.op==='send'){
        const input=get(s,'input');
        if(input.value.trim()===body.text)input.value='';
        note(s,'Sent');
      }else if(body.op==='mute')note(s,body.muted?'Messages and pings muted in this room.':'Player unmuted.');
      else if(s.unavailable||s.loading)note(s,'');
      s.loading=s.unavailable=false;
    }catch(error){
      if(!matches(s,dialog)||request!==s.request)return;
      if([401,410,423].includes(error.status)){reset();return;}
      if(dialog){
        s.unavailable=body.op==='read';
        note(s,error.message||'Chat is unavailable.',true);
      }
    }finally{
      if(s.polling===request)s.polling=0;
      if(matches(s,dialog)&&request===s.request&&writing)controls(s,false);
    }
  }
  function render(s,{members,messages}){
    const roster=get(s,'.chat25-roster'),log=get(s,'.chat25-log');
    const byId=new Map(members.map(p=>[p.seat,p]));
    const rosterKey=JSON.stringify(members);
    if(s.rosterKey!==rosterKey){
      s.rosterKey=rosterKey;
      const rows=members.filter(p=>!p.mine).map(p=>{
        const row=element('div','','chat25-person');
        const toggle=element('button',p.muted?'Unmute':'Mute');
        const report=element('button','Report','chat25-flag');
        toggle.type=report.type='button';
        toggle.setAttribute('aria-label',toggle.textContent+' '+label(p));
        report.setAttribute('aria-label','Report '+label(p));
        toggle.onclick=()=>void sync(s,{op:'mute',target:p.seat,muted:!p.muted});
        report.onclick=()=>reportForm(s,p);
        row.append(element('strong',label(p)),toggle,report);
        return row;
      });
      roster.replaceChildren(...(rows.length?rows:[element('p','Invite a teammate to start chatting.')]));
      get(s,'summary').textContent='Players ('+members.length+') · Mute or report';
    }
    const key=rosterKey+messages.map(m=>m.seq).join(',');
    if(key===s.logKey)return;
    const end=!s.logKey||log.scrollHeight-log.clientHeight-log.scrollTop<44;
    s.logKey=key;
    const rows=messages.flatMap(m=>{
      const p=byId.get(m.seat);
      if(!p||p.muted||typeof m.text!=='string')return [];
      const row=element('div','',p.mine?'mine':'other');
      row.append(element('strong',label(p)),element('span',m.text));
      return [row];
    });
    log.replaceChildren(...(rows.length?rows:[element('p','No messages yet. Say hello to your party.')]));
    if(end)log.scrollTop=log.scrollHeight;
  }
  function reportForm(s,p){
    if(!current(s)||s.busy||!s.dialog)return;
    const dialog=s.dialog,form=get(s,'.chat25-report');
    form.reset();
    form.hidden=false;
    get(s,'details').open=false;
    get(s,'.chat25-compose').hidden=true;
    get(s,'.chat25-report strong').textContent='Report '+label(p);
    form.onsubmit=async ev=>{
      ev.preventDefault();
      if(!matches(s,dialog)||s.busy)return;
      const reason=form.querySelector('select').value;
      controls(s,true);
      try{
        await kotatoAccount.moderation({op:'report',room:s.room.code,peer:p.seat,reason});
        if(!matches(s,dialog))return;
        note(s,'Report sent. A moderator will review your report.');
        cancelReport(s);
      }catch(error){
        if(matches(s,dialog))note(s,error.message,true);
      }finally{if(matches(s,dialog))controls(s,false);}
    };
  }
  function cancelReport(s){
    get(s,'.chat25-report').hidden=true;
    get(s,'.chat25-compose').hidden=false;
  }
  function open(s){
    const dialog=s.dialog=document.createElement('dialog');
    s.logKey=s.rosterKey=null;
    s.loading=true;
    keys.clear();
    sticks.forEach(resetStick);
    dialog.className='chat25';
    dialog.setAttribute('aria-labelledby','chat25-title');
    dialog.innerHTML=`<div class="chat25-head"><div><small>PRIVATE ROOM</small><h2 id="chat25-title">Party chat</h2></div>
      <button type="button" class="chat25-close" autofocus>Close</button></div>
      <p class="chat25-info">${mode==='play'?'The battle continues. ':''}Only current players can read messages. They disappear after 10 minutes. Keep personal information private.</p>
      <details><summary>Players · Mute or report</summary><div class="chat25-roster"></div></details>
      <div class="chat25-log" role="log" aria-label="Room messages" tabindex="0"></div>
      <form class="chat25-report" hidden><strong></strong>
        <select aria-label="Reason" required><option value="">Choose reason</option><option value="abuse">Harassment</option><option value="spam">Spam</option><option value="name">Offensive name</option><option value="cheating">Cheating</option><option value="other">Other</option></select>
        <button type="button" class="chat25-cancel chat25-write">Cancel</button>
        <button class="chat25-write primary">Send report</button></form>
      <form class="chat25-compose" autocomplete="off"><input aria-label="Message to room" type="text" maxlength="160" placeholder="Message your party" enterkeyhint="send" required>
        <button class="chat25-write primary">Send</button></form>
      <div class="chat25-note" role="status">Connecting…</div>`;
    get(s,'.chat25-close').onclick=()=>close(s);
    get(s,'.chat25-cancel').onclick=()=>cancelReport(s);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close(s);});
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    get(s,'.chat25-compose').onsubmit=e=>{
      e.preventDefault();
      const text=dialog.querySelector('input').value.trim();
      if(!text){note(s,'Type a message before sending.',true);return;}
      if(matches(s,dialog))void sync(s,{op:'send',text});
    };
    document.body.append(dialog);
    dialog.showModal();
    void sync(s);
  }
  function bind(){
    addEventListener('offline',reset);
    addEventListener('pagehide',reset);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  }
  const muted=p=>!!state&&state.room===online&&state.muted.has(p.peer||'host');
  return {bind,reset,muted,sample,screen:()=>mount(online,true)};
})();
