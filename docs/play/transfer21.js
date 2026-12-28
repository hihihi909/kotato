'use strict';

// A guest code is a local copy of gameplay records. It never contains a name,
// board ID, credentials, clips, an active run or anything from the sync queue.
globalThis.kotatoTransfer = (() => {
  const fields=['level','wave','discoveredWave','best','totalKills','wins','highestDifficulty',
    'onlineWins','raidWins','competitiveWins','revives','rewardMask'];
  const integer=(n,limit=1e12)=>Number.isSafeInteger(n)&&n>=0&&n<=limit;
  const checksum=text=>{
    let sum=0;
    for(const c of text)sum=(Math.imul(sum,31)+c.charCodeAt(0))>>>0;
    return sum.toString(36);
  };
  function encode() {
    const stats={...save,discoveredWave:discoveredCount()};
    const numbers=fields.map(key=>(stats[key]||0).toString(36)).join('.');
    const group=(keys,values)=>keys.filter(k=>values?.[k]>0)
      .map(k=>k+':'+values[k].toString(36)).join('.');
    const mastery=group(classes.map((_,i)=>i),save.mastery);
    const kills=group(guideSpecies.map(e=>e.type),save.monsterKills);
    const text=['KOTATO1',numbers,mastery,kills].join('/');
    return text+'/'+checksum(text);
  }

  function preview(text) {
    if(typeof text!=='string'||text.length>4096)return null;
    const code=text.replace(/\s/g,'');
    const parts=code.split('/');
    if(parts.length!==5||parts[0]!=='KOTATO1'||parts[4]!==checksum(parts.slice(0,4).join('/')))return null;
    const parse=s=>/^[a-z0-9]{1,8}$/.test(s)?parseInt(s,36):NaN;
    const nums=parts[1].split('.').map(parse);
    if(nums.length!==fields.length||!nums.every(n=>integer(n))||
       nums[0]<1||nums[2]>waveIntroductions.length||nums[6]>4||nums[11]!== (nums[11]&112))return null;
    const merged={...save,discoveredWave:discoveredCount()};
    fields.forEach((key,i)=>{
      merged[key]=key==='rewardMask' ? (merged[key]||0)|nums[i] : Math.max(merged[key]||0,nums[i]);
    });
    // Keys are stable game IDs, independent of future changes to guide order.
    for(const [name,raw,keys] of [
      ['mastery',parts[2],new Set(classes.map((_,i)=>String(i)))],
      ['monsterKills',parts[3],new Set(guideSpecies.map(e=>e.type))]
    ]){
      merged[name]={...save[name]};
      for(const pair of raw?raw.split('.'):[]){
        const [key,value,...extra]=pair.split(':');
        if(!keys.delete(key)||extra.length||!value||!integer(parse(value),1e10))return null;
        merged[name][key]=Math.max(merged[name][key]||0,parse(value));
      }
    }
    return merged;
  }

  function render(){
    if(kotatoAccount.signedIn)return;
    panel.innerHTML=`<div class="journey-head"><div><span class="eyebrow">Offline transfer</span>
      <h2>Transfer old progress</h2></div><button data-command="signup">Back to sign up</button></div>
      <div class="guest-transfer">
        <section><label for="guest-output">Your code</label>
          <p>Copy this code to your other device. Keep it private. Anyone with it can copy your stats and unlocks.</p>
          <textarea rows="2" id="guest-output" readonly spellcheck="false"></textarea>
          <button data-transfer="copy">Copy code</button><small id="guest-copy-status" role="status"></small>
        </section>
        <section><label for="guest-input">Bring progress here</label>
          <p>Paste a code from your other device. Kotato keeps the higher value for each record. It never adds totals together.</p>
          <textarea id="guest-input" rows="2" placeholder="Paste your Kotato code" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="4096"></textarea>
          <button data-transfer="preview">Preview progress</button>
          <div id="guest-preview" role="status"></div>
          <button class="primary" data-transfer="confirm" id="guest-confirm" hidden>Apply progress</button>
        </section>
      </div><p class="record">Transfers records, mastery and discoveries. Nickname, settings, Movies, Practice builds and current runs stay on each device.</p>`;
    $('guest-output').value=encode();
    const input=$('guest-input'),summary=$('guest-preview'),confirm=$('guest-confirm');
    let reviewed=null;
    input.oninput=()=>{reviewed=null;confirm.hidden=true;summary.textContent='';};
    panel.querySelector('[data-transfer="copy"]').onclick=async()=>{
      const output=$('guest-output'),note=$('guest-copy-status');
      try{
        await navigator.clipboard.writeText(output.value);
        note.textContent='Copied. On your other device, open Sign up → Transfer old progress.';
      }catch{
        output.focus();output.select();output.setSelectionRange(0,output.value.length);
        note.textContent='Select Copy on the highlighted code.';
      }
    };
    panel.querySelector('[data-transfer="preview"]').onclick=()=>{
      input.oninput();
      const next=preview(input.value);
      if(!next){summary.textContent='This code looks incomplete or damaged. Copy the full guest code again.';return;}
      reviewed=input.value;
      summary.innerHTML='<strong>After transfer</strong>'+[
        ['Best level',save.level,next.level],['Waves cleared',save.wave,next.wave],
        ['Eliminations',save.totalKills,next.totalKills],['Wins',save.wins,next.wins],
        ['Monsters seen',knownSpecies(),guideSpecies.filter(e=>e.wave<=next.discoveredWave).length]
      ].map(([title,old,n])=>'<span>'+title+'<b>'+Number(old).toLocaleString()+' → '+Number(n).toLocaleString()+'</b></span>').join('');
      confirm.hidden=false;
    };
    confirm.onclick=()=>{
      if(mode!=='guest-transfer'||kotatoAccount.signedIn||reviewed!==input.value)return;
      const next=preview(reviewed);
      if(!next)return;
      if(!storeGuest(next)){summary.textContent='Couldn’t save here. Check storage and try again. Your progress hasn’t changed.';return;}
      save=next;
      show('signup');
      $('account-status').textContent='Progress saved here. Include it when you sign up.';
    };
  }
  return {render};
})();
