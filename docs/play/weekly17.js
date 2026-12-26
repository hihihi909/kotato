'use strict';
globalThis.kotatoWeekly=(()=>{
  const epoch=345600000, span=604800000;
  const current=()=>Math.floor((Date.now()-epoch)/span);
  const deadline=week=>epoch+(week+1)*span;
  const date=time=>new Date(time).toLocaleDateString('en',{month:'short',day:'numeric',timeZone:'UTC'});
  const dateRange=week=>date(deadline(week)-span)+' – '+date(deadline(week)-1);
  const ready=()=>kotatoAccount.signedIn&&!kotatoAccount.pendingSignup;
  const key=()=>'kotato-cup-pending-v1-'+kotatoAccount.owner;
  const trophy=`<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true"><path d="M13 9H4Q4 25 18 26M35 9h9q0 16-14 17M24 28v11" stroke="#dc8a3e" stroke-width="4"/><path d="M10 4h28l-2 13q-1 13-12 14Q13 30 12 17zM17 37h14l5 6H12z" fill="#ffd075" stroke="#ffc057" stroke-linejoin="round" stroke-width="2"/><path d="M24 8l3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1z" fill="#925632"/></svg>`;
  const menu=()=>`<button class="cup-tile" data-command="weekly">${trophy}<span>Weekly Cup<small>Solo tournament · Hard</small></span></button>`;
  const pick=week=>({map:week%arenas.length,hero:week%3,weapon:[0,3,2,1,0,2][week%6]});
  const name=value=>/^Spud-[A-F0-9]{7}$/.test(value)?value:'Spud';
  let generation=0,weekShown=0,previous=false,timer,posting=false,entering=false;
  const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
  const write=(k,v)=>{try{if(v)localStorage.setItem(k,JSON.stringify(v));else localStorage.removeItem(k);return true}catch{return false}};
  const active=(n)=>mode==='weekly'&&generation===n;
  function drawBoard(week,board,error=''){
    const {map,hero,weapon}=pick(week);
    weekShown=week;
    const rows=board?.rows??[], mine=board?.mine;
    const rank=r=>`<tr class="${r.mine?'cup-me':''}"><td>${Number(r.place)}</td><td>${name(r.alias)}${r.mine?' · You':''}</td><td>${Number(r.waves)}</td><td>${Number(r.kills)}</td></tr>`;
    const character=classes[hero], gun=weapons[weapon];
    const playing=ready(),onlineReady=board&&playing&&board.alias;
    panel.innerHTML=`<div class="journey-head"><div><span class="eyebrow">Solo tournament · ${dateRange(week)} UTC</span><h2>Weekly Cup</h2></div><button data-command="title">Back</button></div>
      <div class="cup-layout"><section class="cup-event">
        <span class="eyebrow">Hard · 20 waves</span><h3>${arenas[map].name}</h3>
        <div class="cup-kit"><div><canvas data-portrait="${hero}" width="188" height="152"></canvas>${character.name}</div>
          <div><canvas data-weapon-portrait="${weapon}" data-rank="1" width="240" height="160"></canvas>${gun.name}</div></div>
        <p>Everyone starts with this kit. Clear the most waves. Eliminations break ties.</p>
        <p class="cup-detail">${previous?'This cup has closed.':'Your best run counts. Enter again until Monday at 00:00 UTC.'}</p>
        <div id="cup-actions">${previous?'<button class="primary" data-cup="current">This week’s challenge</button>':
          (playing?`<button data-cup="ranked" class="primary" ${onlineReady?'':'disabled'}>Enter ranked</button>`:'<button class="primary" data-command="welcome">Sign in to compete</button>')+
          '<button data-cup="practice">Play unranked</button>'}</div>
        <div id="cup-alert" role="status">${error}</div></section>
      <section class="cup-table"><div class="cup-caption">${trophy}<h3>${previous?'Last week':'Standings'}</h3><span>${board?Number(board.count)+' entered':''}</span></div>
      ${board?.alias?`<p class="cup-tag">You · ${name(board.alias)} ${mine?'· Rank '+Number(mine.place):''}</p>`:''}
      ${rows.length?`<div class="cup-scroll"><table><thead><tr><th>#</th><th>Player</th><th>Waves</th><th>Kills</th></tr></thead><tbody>${rows.map(rank).join('')}${mine?.position>15?rank(mine):''}</tbody></table></div>`:
        `<p class="cup-empty" role="status">${error?'Standings unavailable':!board?'Loading standings…':previous?'No scores were posted.':'Be the first to finish a ranked run.'}</p>`}
      <div class="cup-links"><button data-cup="${previous?'current':'previous'}">${previous?'This week':'Last week'}</button><button data-cup="refresh">Refresh</button></div></section></div>`;
    drawPortraits();
  }
  async function load(past){
    const n=++generation, week=current()-(past?1:0);
    previous=past;entering=false;
    drawBoard(week,null);
    try{
      const data=await kotatoAccount.weekly('board',{previous:past});
      if(active(n))drawBoard(data.week,data);
    }catch{
      if(active(n))drawBoard(week,null,'Connect to cloud saves and refresh to compete.');
    }
  }
  async function start(ranked,confirmed=false){
    if(mode!=='weekly'||previous||online)return;
    entering=true;
    const resume=globalThis.kotatoJourney?.resumeCard();
    const n=++generation, week=weekShown;
    if(resume&&!confirmed){
      $('cup-actions').innerHTML=`<p>Starting replaces your saved run.</p>${resume}<button class="primary" data-cup="${ranked?'confirm':'confirm-free'}">Replace and play</button><button data-cup="refresh">Cancel</button>`;
      return;
    }
    let ticket=null;
    if(ranked){
      $('cup-actions').innerHTML='<p role="status">Entering the cup…</p>';
      try{
        ticket=await kotatoAccount.weekly('enter',{week});
        if(!active(n))return;
      }catch(e){
        if(active(n))drawBoard(week,null,e.status===409?'This cup has ended. Refresh to continue.':'Couldn’t enter. Refresh to try again.');
        return;
      }
    }
    const {map,hero,weapon}=pick(week);
    playerCount=1;setupPlayer=0;onlineIntent='';joining='';
    loadouts=[{profile:classes[hero],weapon:weapons[weapon],cosmetic:globalThis.kotatoJourney?.chosen(hero)??0}];
    run=freshRun(loadouts,{mode:'campaign',difficulty:2,map,endless:false});
    run.weekly={week,ticket:ticket?.ticket??null,alias:ticket?.alias??'',ends:deadline(week)};
    beginWave();
  }

  function result(text){
    const target=$('cup-result');
    if(target)target.textContent=text;
  }
  function status(entry,text){
    if(run?.weekly?.ticket===entry.ticket)result(text);
  }
  // Queue only the strongest pending finish for this profile. Tickets cannot
  // be submitted without a live session for the account that started the run.
  async function post(){
    if(posting||!ready())return;
    const k=key(), entry=read(k);
    if(!entry)return;
    clearTimeout(timer);
    posting=true;
    try{
      const board=await kotatoAccount.weekly('submit',entry);
      if(read(k)?.ticket===entry.ticket)write(k,null);
      if(key()===k){
        status(entry,`Weekly Cup · Rank ${board.mine.place} of ${board.count} · Best ${board.mine.waves} waves, ${board.mine.kills} kills`);
        if(mode==='weekly'&&!previous&&!entering)void load(false);
      }
    }catch(e){
      if([400,409,422].includes(e.status)){
        if(read(k)?.ticket===entry.ticket)write(k,null);
        status(entry,e.status===409?'Cup closed or entry expired. Your progress is saved.':'This score could not be ranked.');
      }else{
        status(entry,'Score saved here. Reconnect before Monday at 00:00 UTC to rank.');
        if(key()===k)timer=setTimeout(post,30000);
      }
    }finally{
      posting=false;
      const pending=read(k);
      if(ready()&&(key()!==k||(pending?.ticket&&pending.ticket!==entry.ticket)))void post();
    }
  }
  async function finish(won){
    const {week,ticket}=run.weekly;
    if(!ticket)return;
    const entry={week,ticket,waves:won?20:run.wave,kills:run.kills},k=key(),old=read(k);
    if(old&&(old.week>week||old.week===week&&(old.waves>entry.waves||old.waves===entry.waves&&old.kills>=entry.kills))){
      result('Your better score is queued for the standings.');
    }else if(!write(k,entry)){
      try{const data=await kotatoAccount.weekly('submit',entry);status(entry,'Weekly Cup · Rank '+data.mine.place);}
      catch{status(entry,'Score not submitted. Device storage unavailable.');}
      return;
    }
    await post();
  }
  function screen(next){
    generation++;
    if(next==='weekly')void load(false);
    if(next==='title'||next==='weekly')void post();
  }
  function handle({dataset:{command,cup}}){
    if(command==='weekly'){show('weekly');return true;}
    if(!cup||mode!=='weekly')return false;
    if(['current','previous','refresh'].includes(cup)){
      void load(cup==='previous'||cup==='refresh'&&previous);
      void post();
    }else void start(['ranked','confirm'].includes(cup),cup.startsWith('confirm'));
    return true;
  }
  globalThis.addEventListener?.('online',()=>void post());
  globalThis.addEventListener?.('pageshow',()=>void post());
  return {menu,screen,handle,finish};
})();
