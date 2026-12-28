'use strict';

// Only the account service grants moderation access. A role check is valid
// for one visit to Profile. No report, ban list or email enters the game save.
globalThis.kotatoModeration=(()=>{
  const reasons={abuse:'Harassment',cheating:'Cheating',name:'Offensive name',spam:'Spam',other:'Other'};
  const terms={1:'1 hour',24:'1 day',168:'7 days',720:'30 days',0:'Permanent'};
  const codePattern=/^[0-9a-f]{16}$/;
  let roleCheck=null, adminOwner=null, active=null;
  const live=view=>active===view&&kotatoAccount.signedIn&&kotatoAccount.owner===view.owner&&mode===view.mode;
  const onlineAccount=()=>kotatoAccount.signedIn&&!kotatoAccount.pendingSignup&&navigator.onLine!==false;
  const allowed=()=>mode==='profile'&&kotatoAccount.signedIn&&adminOwner!=null&&adminOwner===kotatoAccount.owner;
  const button=(key,label,css='',attrs='')=>`<button type="button" data-mod="${key}" class="${css}" ${attrs}>${label}</button>`;
  const flag='<svg width="17" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 19V2m0 1c5-4 9 3 15-1v10c-6 4-10-3-15 1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const buttons=()=>`<div class="mod24-actions">${button('report',flag+'Report a player','mod24-flag')}<span hidden id="mod24-admin"></span></div>`;
  const friendButton=code=>codePattern.test(code)?button('friend','Report','mod24-flag',`data-friend="${code}"`):'';
  const reasonLabel=value=>Object.hasOwn(reasons,value)?reasons[value]:'Other';
  function date(ms){
    return new Date(ms).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  }
  function options(choices,selected){
    const keys=choices===terms?['1','24','168','720','0']:Object.keys(choices);
    return keys.map(key=>`<option value="${key}" ${key===String(selected)?'selected':''}>${choices[key]}</option>`).join('');
  }
  function reasonField(selected=''){
    return `<label>Reason<select name="reason" required><option value="">Choose a reason</option>${options(reasons,selected)}</select></label>`;
  }
  function close(view){
    if(!view||view!==active)return;
    active=null;
    if(view.dialog.open)view.dialog.close();
    view.dialog.remove();
  }
  function screen(next){
    roleCheck=null;
    adminOwner=null;
    close(active);
    if(next==='lobby'&&online){
      $('room-status')?.insertAdjacentHTML?.('beforebegin',button('room',flag+'Report a player','mod24-flag mod24-lobby'));
    }
  }
  async function checkRole(){
    const spot=$('mod24-admin');
    const check=roleCheck={owner:kotatoAccount.owner};
    adminOwner=null;
    if(!spot||!onlineAccount()||!kotatoAccount.moderation)return;
    try{
      const result=await kotatoAccount.moderation({op:'status'});
      if(check!==roleCheck||mode!=='profile'||check.owner!==kotatoAccount.owner||result?.admin!==true||!onlineAccount())return;
      adminOwner=check.owner;
      spot.innerHTML=button('manage','Moderation','mod24-manage');
      spot.hidden=false;
    }catch{ /* Ordinary offline profiles never need a moderation response. */ }
  }
  function handle(el){
    const action=el.dataset.mod;
    if(!action)return false;
    if(active||!kotatoAccount.signedIn)return true;
    if(action==='manage'&&allowed()){
      const view=open('Moderation','Private · Admin');
      void refresh(view);
    }
    if((action==='report'&&mode==='profile')||(action==='friend'&&mode==='friends')||(action==='room'&&mode==='lobby'&&online)){
      const view=open('Report a player','Player safety');
      if(onlineAccount())void report(view,action,el.dataset.friend);
      else paint(view,'<p>Connect to cloud saves and finish signing in to send a report.</p>');
    }
    return true;
  }
  function open(title,tag){
    const dialog=document.createElement('dialog');
    const view=active={dialog,owner:kotatoAccount.owner,mode,tab:'reports',busy:false};
    dialog.className='mod24';
    dialog.setAttribute('aria-labelledby','mod24-title');
    dialog.innerHTML=`<div class="mod24-header"><div><small>${tag}</small><h2 id="mod24-title">${title}</h2></div>
      ${button('close','Close')}</div><div class="mod24-body" tabindex="-1"></div><p role="status" class="mod24-message"></p>`;
    view.body=dialog.querySelector('.mod24-body');
    view.note=dialog.querySelector('.mod24-message');
    dialog.addEventListener('cancel',event=>{event.preventDefault();close(view);});
    dialog.addEventListener('click',event=>{
      const control=event.target.closest('button[data-mod]');
      if(!control)return;
      if(control.dataset.mod==='close'){close(view);return;}
      if(live(view)&&!view.busy)dispatch(view,control.dataset);
    });
    dialog.addEventListener('submit',event=>{
      event.preventDefault();
      if(live(view)&&!view.busy)submit(view,event.target);
    });
    document.body.append(dialog);
    dialog.showModal();
    return view;
  }
  function note(view,text,error=false){
    view.note.classList.toggle('mod24-error',error);
    view.note.textContent=text;
  }
  function paint(view,html,message=''){
    view.body.innerHTML=html;
    view.body.scrollTop=0;
    note(view,message);
    view.body.focus({preventScroll:true});
  }
  function busy(view,on){
    view.busy=on;
    view.body.setAttribute('aria-busy',String(on));
    for(const el of view.body.querySelectorAll('button,select,input'))el.disabled=on;
  }
  async function report(view,source,code){
    const players=[];
    if(source==='room'){
      // Get live seats from the server, including fellow room guests. Freeze
      // their IDs for this dialog even if the lobby changes order mid-report.
      view.room=online.code;
      paint(view,'<p>Finding players in this room…</p>');
      busy(view,true);
      try{
        const result=await kotatoAccount.moderation({op:'players',room:view.room});
        if(!live(view))return;
        if(!online||online.code!==view.room||!Array.isArray(result?.players))throw Error('Reopen the lobby to choose a player.');
        for(const player of result.players){
          if(!player?.id||player.id===online.id)continue;
          const host=player.id==='host';
          const seat=online.peers?.findIndex(p=>p.id===player.id)??-1;
          const name=host?'Room host':(seat<0?'':'P'+(seat+2)+' · ')+(player.nickname||'Player')+' · '+player.id.slice(0,4).toUpperCase();
          players.push({id:player.id,name});
        }
        busy(view,false);
      }catch(error){
        if(!live(view))return;
        busy(view,false);
        paint(view,button('roster','Try again'));
        note(view,error.message||'Couldn’t reach the room.',true);
        return;
      }
      if(!players.length){
        paint(view,'<p>No other players are here. You can also report a friend code from your profile.</p>');
        return;
      }
      view.players=players;
    }
    const address=players.length
      ?`<label>Player in this room<select name="peer" required><option value="">Choose a player</option>${players.map((p,i)=>`<option value="${i}">${safe(p.name)}</option>`).join('')}</select></label>`
      :`<label>Friend code<input name="code" required autocomplete="off" autocapitalize="characters" spellcheck="false"
          maxlength="24" placeholder="0000 0000 0000 0000" value="${codePattern.test(code)?code.toUpperCase().match(/.{4}/g).join(' '):''}"></label>`;
    paint(view,`<form data-task="report" class="mod24-form" autocomplete="off">
      ${address}${reasonField()}<p>Only moderators can review your report. Sending it won’t automatically ban the player.</p>
      <button type="submit" class="primary">Send report</button></form>`);
  }
  function submit(view,form){
    const fields=form.elements, reason=fields.reason.value;
    if(!Object.hasOwn(reasons,reason)){note(view,'Choose a reason.',true);return;}
    if(form.dataset.task==='report'){
      const payload={op:'report',reason};
      if(view.players){
        const peer=view.players[fields.peer.value];
        if(!peer||!online||online.code!==view.room){note(view,'Choose a player in the current room.',true);return;}
        payload.room=view.room;
        payload.peer=peer.id;
      }else{
        payload.code=fields.code.value.toLowerCase().replace(/[\s-]/g,'');
        if(!codePattern.test(payload.code)){note(view,'Enter the 16 characters in the player’s friend code.',true);return;}
      }
      void send(view,payload);
      return;
    }
    if(form.dataset.task!=='ban'||!allowed())return;
    const hours=Number(fields.hours.value);
    if(!Object.hasOwn(terms,hours))return;
    const email=fields.address?.value.trim().toLowerCase();
    if(!view.report&&!kotatoAccount.validEmail(email||'')){note(view,'Enter the full Kotato account email.',true);return;}
    const label=view.report?.label||email;
    view.review={action:'ban',reason,hours,email};
    const interval=hours===0?'until an admin lifts the ban':'for '+terms[hours];
    confirmAction(view,'Ban this player?',label,`Block online access ${interval}. This replaces any existing ban and closes all reports about this player. Offline play remains available.`,hours===0?'Ban permanently':'Ban for '+terms[hours],reason);
  }
  async function refresh(view,message=''){
    if(!live(view)||!allowed())return;
    paint(view,'<p>Checking reports and active bans…</p>',message);
    busy(view,true);
    try{
      const result=await kotatoAccount.moderation({op:'list'});
      if(!live(view))return;
      if(!allowed()||!Array.isArray(result?.reports)||!Array.isArray(result?.bans))throw Error('Sign in again to load moderation.');
      view.data=result;
      busy(view,false);
      dashboard(view,message);
    }catch(error){
      if(!live(view))return;
      busy(view,false);
      paint(view,button('refresh','Try again'),message);
      note(view,(message?message+' ':'')+(error.message||'Unable to load moderation.'),true);
    }
  }
  function dashboard(view,message=''){
    delete view.report;
    delete view.review;
    const {reports,bans}=view.data;
    const banTab=view.tab==='bans';
    const tab=(id,text,count)=>button(id,`${text} <b>${count}</b>`,'',`aria-pressed="${view.tab===id}"`);
    const rows=(banTab?bans:reports).map((row,i)=>{
      const stamp=banTab?(row.until?'Until '+date(row.until):'Permanent'):'Reported '+date(row.created);
      const id=`data-index="${i}"`;
      return `<article class="mod24-row"><div><strong>${safe(row.label)}</strong>
        <span>${reasonLabel(row.reason)}</span><small>${safe(stamp)}</small></div>
        <div class="mod24-tools">${banTab?button('lift','Unban','',id):
          button('resolve','Resolve','',id)+button('review','Ban…','mod24-caution',id)}</div></article>`;
    }).join('');
    paint(view,`<div class="mod24-tabs">${tab('reports','Reports',reports.length===100?'100+':reports.length)}${tab('bans','Active bans',bans.length)}</div>
      <div class="mod24-tools">${button('by-email','Ban by email','mod24-caution')}${button('refresh','Refresh')}</div>
      ${!banTab&&reports.length===100?'<p>Showing the oldest 100 reports. Resolve them to see newer ones.</p>':''}
      ${rows||`<div class="mod24-empty">${flag}<strong>${banTab?'No active bans':'No open reports'}</strong></div>`}`,message);
  }
  function banForm(view,record){
    view.report=record;
    const prior=view.review;
    paint(view,`<form data-task="ban" class="mod24-form" autocomplete="off">
      ${record?`<h3>Ban ${safe(record.label)}</h3>`:
        `<label>Kotato account email<input name="address" type="email" maxlength="254" required autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" value="${safe(prior?.email||'')}"></label>
        <p>Kotato converts the email to an account ID on this device. Only the ID goes to the server.</p>`}
      ${reasonField(prior?.reason??record?.reason)}
      <label>Duration<select name="hours">${options(terms,prior?.hours??24)}</select></label>
      <div class="mod24-tools">${button('back','Back')}<button type="submit" class="primary">Review ban</button></div></form>`);
    delete view.review;
  }
  function confirmAction(view,title,label,description,submitLabel,reason){
    paint(view,`<section class="mod24-confirm"><h3>${title}</h3><strong>${safe(label)}</strong>
      <span>${reasonLabel(reason)}</span><p>${description}</p>
      <div class="mod24-tools">${button('cancel',view.review.action==='ban'?'Edit':'Cancel')}
      ${button('confirm',submitLabel,view.review.action==='ban'?'mod24-danger':'primary')}</div></section>`);
  }
  function dispatch(view,{mod,index}){
    if(mod==='roster'&&mode==='lobby'&&online){void report(view,'room');return;}
    if(!allowed())return;
    if(mod==='refresh'){void refresh(view);return;}
    if(!view.data)return;
    const row=(view.tab==='bans'?view.data.bans:view.data.reports)[index];
    if(mod==='reports'||mod==='bans'){view.tab=mod;dashboard(view);}
    if(mod==='back')dashboard(view);
    if(mod==='by-email')banForm(view,null);
    if(mod==='review'&&row)banForm(view,row);
    if(mod==='resolve'&&row){
      view.review={action:'resolve',id:row.id};
      confirmAction(view,'Resolve this report?',row.label,'Close the report without changing this player’s access.','Resolve report',row.reason);
    }
    if(mod==='lift'&&row){
      view.review={action:'unban',id:row.id};
      confirmAction(view,'Lift this ban?',row.label,'This player can sign in and use online features again.','Unban player',row.reason);
    }
    if(mod==='cancel'){
      if(view.review?.action==='ban')banForm(view,view.report);
      else dashboard(view);
    }
    if(mod==='confirm'&&view.review){
      const {action,id,reason,hours,email}=view.review;
      const payload=action==='ban'?{op:action,reason,hours}:{op:action,id};
      if(action==='ban'&&view.report)payload.report=view.report.id;
      void send(view,payload,email);
    }
  }
  async function send(view,body,email){
    if(!live(view)||view.busy)return;
    busy(view,true);
    note(view,body.op==='report'?'Sending report…':'Saving decision…');
    try{
      if(email){
        const bytes=new TextEncoder().encode('kotato-email-v1:'+email);
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        body.target=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      }
      if(!live(view))return;
      if(body.op!=='report'&&!allowed())throw Error('Connect and sign in again to make changes.');
      const result=await kotatoAccount.moderation(body);
      if(!live(view))return;
      if(!result?.ok)throw Error('Kotato couldn’t confirm the change. Check your connection.');
      busy(view,false);
      if(body.op==='report'){
        paint(view,'<div class="mod24-empty">'+flag+'<strong>Report sent</strong><p>A moderator can now review it.</p></div>'+button('close','Done','primary'));
      }else{
        delete view.review;
        delete view.report;
        if(body.op==='ban')view.tab='bans';
        await refresh(view,{resolve:'Report resolved.',ban:'Online access suspended.',unban:'Ban lifted.'}[body.op]);
      }
    }catch(error){
      if(!live(view))return;
      busy(view,false);
      note(view,error.message||'Unable to connect. Try again.',true);
    }
  }
  return {buttons,friendButton,checkRole,handle,screen};
})();
