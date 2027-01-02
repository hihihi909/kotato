'use strict';

const $ = id => document.getElementById(id);
const field = $('field');
const ctx = field.getContext('2d');
const panel = $('panel');
const world = { w: 2400, h: 1720 };
const view = { w: 1000, h: 600, x: 0, y: 0, scale: 1, dpi: 1 };
const floor = document.createElement('canvas');
floor.width = world.w;
floor.height = world.h;
const stone = new Image();
const fullCircle = Math.PI * 2;
const campaignWaves = 20;
const runModes = [
  {id:'campaign',name:'Campaign · 20 waves',description:'Build your loadout and survive twenty waves.'},
  {id:'endless',name:'Endless survival',description:'Survive increasingly dangerous waves for your record.'},
  {id:'competitive',name:'Competitive survival · 10 waves',description:'Last potato standing wins. Ties are ranked by waves survived, kills and health.'},
  {id:'raid',name:'Boss raid · 4 stages',description:'Start with a rank-II weapon and defeat four escalating bosses together before each timer expires.'},
  {id:'practice',name:'Practice arena',description:'Try the moving target course or choose a wave. Build a free loadout at the bench. Progress stays separate.'},
  {id:'hardcore',name:'Hardcore',description:'Survive 20 waves. Enemies move faster and grow more aggressive every wave. Missing health carries over.'},
  {id:'rush',name:'Infinite boss rush',description:'Hunt a repeating cycle of tougher bosses. Defeat each before time runs out.'}
];
const options = { difficulty: 1, map: 0, mode:'campaign', endless: false };

function normalizeConfig(config={}){
  const selected=runMode(config);
  return {...config,difficulty:Math.min(4,Math.max(0,Math.trunc(config.difficulty??1)||0)),map:Math.min(arenas.length-1,Math.max(0,Math.trunc(config.map??0)||0)),mode:selected,endless:selected==='endless'};
}
function runMode(config=run?.config??options){
  if(['raid','competitive','practice','hardcore','rush'].includes(config.mode))return config.mode;
  return config.mode==='endless'||config.endless?'endless':'campaign';
}
function isRaid(config=run?.config??options){return ['raid','rush'].includes(runMode(config));}
function isPractice(config=run?.config??options){return runMode(config)==='practice';}
function isUnrankedRoom(config=run?.config){return Boolean(config?.privateRules);}
function isCompetitive(config=run?.config??options){return runMode(config)==='competitive';}
function isSurvival(config=run?.config??options){return !isRaid(config)&&!isCompetitive(config)&&!isPractice(config);}
function waveLimit(config=run?.config??options){
  const selected=runMode(config);
  return ['endless','rush','practice'].includes(selected)?Infinity:selected==='raid'?4:selected==='competitive'?10:campaignWaves;
}
function hasBossWave(wave,config=run?.config??options){return isRaid(config)||wave%5===4;}
function waveDuration(wave,config=run?.config??options){
  return isRaid(config)?58+Math.min(3,wave)*8:isCompetitive(config)?Math.min(52,24+wave*3):Math.min(56,22+wave*2.1);
}
const kitLimit = 6;
const upgrades = [
  ['Core','♥','maxHp',7], ['Muscles','◆','damageBonus',3], ['Hands','✦','haste',.10],
  ['Teeth','▼','crit',.055], ['Skin','⬡','armor',1.5], ['Legs','↟','speed',16],
  ['Eyes','◎','range',.10], ['Roots','♧','regen',.48], ['Reflexes','⌁','dodge',.04], ['Heart','✚','lifesteal',.03], ['Fortune','◈','luck',.06],
  ['Brain','✺','xp',.12], ['Bones','▰','thorns',4], ['Lungs','◉','magnet',26]
].map(([name,glyph,stat,value])=>({name,glyph,stat,value}));
const upgradeMultipliers=[1,1.5,2,3];
const classes = [
  { name: 'Quarryhand', glyph: '◒', hp: 40, speed: 240, gun: 1, magic: 1, axe: 1, tint: '#cc9e66', good: 'Steady health and speed', bad: 'No weapon specialization' },
  { name: 'Ranger', glyph: '⌖', hp: 24, speed: 252, gun: 1.60, magic: 1, axe: .84, tint: '#d8a974', good: '+60% gun damage', bad: '24 HP and weaker axes' },
  { name: 'Chopper', glyph: '◧', hp: 43, speed: 203, gun: .83, magic: 1, axe: 1.55, tint: '#bf8767', good: '+55% axe damage', bad: 'Slow and weaker with guns' },
  { name: 'Basalt', glyph: '⬡', hp: 60, speed: 190, gun: .92, magic: 1, axe: 1.15, armor: 2, tint: '#a5a085', good: '60 HP and 2 armor', bad: 'Slowest movement', locked: 'Clear wave 1', opens: save => save.wave >= 1 },
  { name: 'Hexroot', glyph: '♢', hp: 31, speed: 238, gun: .82, magic: 1.65, axe: 1, tint: '#b5ae91', good: '+65% magic damage', bad: 'Low health and weaker guns', locked: 'Reach level 3', opens: save => save.level >= 3 },
  { name: 'Cinder', glyph: '✶', hp: 27, speed: 276, gun: 1.24, magic: 1.24, axe: 1.24, tint: '#d79572', good: 'Fastest · +24% all damage', bad: 'Only 27 HP', locked: 'Clear the quarry', opens: save => save.wins > 0 },
];
const weapons = [
  { name: 'Cinder Pistol', glyph: '⌁', kind: 'gun', damage: 12, delay: .48, range: 510, description: 'Fires a long-range red tracer.' },
  { name: 'Hex Wand', glyph: '✦', kind: 'magic', damage: 10, delay: .68, range: 400, description: 'Fires a crimson bolt that can jump to a second monster.' },
  { name: 'Grave Axe', glyph: '◧', kind: 'axe', damage: 20, delay: .67, range: 128, description: 'Sweeps through nearby enemies with a red cleave.' },
  { name: 'Scattergun', glyph: '⋔', kind: 'gun', damage: 7, delay: .82, range: 285, description: 'Fires three red pellets in a fan.' },
  { name: 'Eternal Axe', glyph: '✶', kind: 'axe', damage: 33, delay: .76, range: 162, description: 'Cuts a wide arc and restores 1 HP on a hit.', locked: 'Clear the quarry', opens: save => save.wins > 0 },
];
classes.push(...extraClasses);
const characterLooks = [
  ['plain',1.01,1,'#b68552'],['goggles',.99,1.025,'#56685b'],['bandana',1.025,.99,'#8f3c37'],['stone',1.05,.965,'#747b72'],['hood',.985,1.035,'#574b6b'],['flame',.975,1.04,'#bb5534'],
  ['visor',.995,1.02,'#a08662'],['moss',1.04,.97,'#547848'],['stripe',.965,1.035,'#a6b779'],['plate',1.045,.985,'#89908b'],['lamp',.99,1.025,'#d6aa56'],['rivets',1.02,.995,'#985238'],
  ['thorns',.99,1.02,'#657348'],['goggles',1.02,.985,'#b6773c'],['spikes',1.035,.995,'#806346'],['hood',.97,1.04,'#775381'],['candle',1.01,1.01,'#e5c184'],['stripe',.975,1.03,'#807e71'],
  ['flame',1.02,1,'#c25936'],['visor',.985,1.02,'#546e75'],['plate',1.055,.965,'#b49a67'],['wrap',.97,1.035,'#ae9160'],['lamp',1.025,.98,'#bc8740'],['moon',.99,1.03,'#aaa9ce'],
  ['scar',1.01,1,'#956c6c'],['stone',1.06,.97,'#70534c'],['rivets',.995,1.015,'#c5a25b'],['mask',.995,1.025,'#ddd0af'],['pack',1.05,.98,'#67775a'],['crown',.98,1.04,'#585070'],
  ['vampire',1,1.015,'#ad3846'],['tank',1.05,.985,'#668174'],['assassin',.98,1.025,'#493763'],['engineer',1.025,1,'#cc7b29'],
  ['merchant',1.01,1,'#bb8135'],['berserker',1.04,.97,'#9c3b25'],['gambler',1,1,'#3e644b'],['ghost',1,.99,'#74ceb4']
];
classes.forEach((profile,i)=>{ profile.look=characterLooks[i]; });
classes.slice(0,6).forEach((p,i)=>Object.assign(p,[{perk:'hp',value:5},{perk:'crit',value:.05},{perk:'thorns',value:3},{perk:'regen',value:.35},{perk:'range',value:.12},{perk:'haste',value:.12}][i]));
weapons.push(...extraWeapons);
const weaponPrices = [10,12,12,14,23];
weapons.slice(0,5).forEach((w,i)=>Object.assign(w,{price:weaponPrices[i],pattern:['single','chain','sweep','spread','wide'][i]}));
// Keep the starting / shop pool and historical weapon IDs stable. Each pair
// of different, unevolved weapons yields one model exclusive to the forge.
const baseWeaponCount = weapons.length;
const forgedWeapons = [
  ['axe+axe', 'Quake Maul', 'axe', 46, .68, 156, 'pulse', 'Slams every enemy around you.'],
  ['axe+gun', 'Harpoon Rifle', 'gun', 32, .48, 590, 'pierce', 'Punches through two extra targets.'],
  ['axe+magic', 'Moonblade', 'axe', 32, .36, 181, 'katana', 'Fast, sweeping crescent slash.'],
  ['gun+gun', 'Siege Mortar', 'gun', 40, .83, 490, 'blast', 'Heavy shells explode on impact.'],
  ['gun+magic', 'Hex Volley', 'magic', 14, .56, 380, 'spread', 'Casts three hex bolts in a fan.'],
  ['magic+magic', 'Triune Orb', 'magic', 19, .43, 445, 'orbit', 'Fires three bolts in a full circle.']
].map(([recipe,name,kind,damage,delay,range,pattern,description],i) =>
  ({id:baseWeaponCount+i, recipe, name, kind, damage, delay, range, pattern, description, price:20}));
weapons.push(...forgedWeapons);
// Save and room IDs 23–28 belong to the six original forge recipes.
const combat16=globalThis.kotatoCombat16;
if(combat16){
  weapons.push(...combat16.models);
  weapons[7].description='A venomous bolt jumps between enemies. Fire ignites the poison.';
}
const starterWeaponIds=weapons.map((w,i)=>w.recipe?-1:i).filter(i=>i>=0);
const keys = new Set();
const sticks = [{ id: null, x: 0, y: 0, control: $('stick'), thumb: $('thumb') },
  { id: null, x: 0, y: 0, control: $('stick2'), thumb: $('thumb2') }];
const minmax = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
let mode = 'title';
let run;
let alertLeft = 0;
let playerCount = 1;
let setupPlayer = 0;
let loadouts = [];
let soundtrack;
let musicTrack = '';
let online = null;
let onlineIntent = '';
let joining = '';
let roomMessage = '';
let roomBusy = false;
let shopSeat = 0;
let upgradeSeat = 0;
let spectatorSeat = -1;
let tradeDraft = {};

let unsavedGuest=null;
function progress(includeGuest = true) {
  const defaults = { best: 0, wave: 0, level: 1, wins: 0, totalKills:0, highestDifficulty:0, onlineWins:0, revives:0, boardId:'', sound: true, effects: true, wide: true };
  if (!includeGuest) return defaults;
  if (unsavedGuest) return unsavedGuest;
  try {
    defaults.best = Number(localStorage.getItem('potato-quarry-best')) || 0;
    const saved = JSON.parse(localStorage.getItem('kotato-quarry-v2'));
    return { ...defaults, ...saved };
  } catch { return defaults; }
}

let save = progress();
function storeGuest(profile) {
  try { localStorage.setItem('kotato-quarry-v2', JSON.stringify(profile)); unsavedGuest=null; return true; }
  catch {
    if (profile===save) unsavedGuest=profile;
    return false;
  }
}
function persist() {
  if (kotatoAccount.signedIn) {
    kotatoAccount.queue(save);
    return;
  }
  return storeGuest(save);
}

function syncMusic() {
  if (!soundtrack) return;
  if (!save.sound || mode !== 'play') { soundtrack.pause(); return; }
  const target = hasBossWave(run.wave) ? 'boss' : 'battle';
  if (target !== musicTrack) { musicTrack=target; soundtrack.src=`./music/${target}.mp3`; }
  if (soundtrack.paused) soundtrack.play().catch(()=>{});
}

function createPlayer({ profile, weapon, cosmetic=0 }, i) {
  const p = { x: 1040 + i * 65, y: 825 - i * 38, r: 17, hp: profile.hp, maxHp: profile.hp,
    speed: profile.speed, armor: profile.armor ?? 0, damageBonus: 0, haste: 1, range:1, crit:.05, lifesteal:0, regen:0, dodge:0, magnet:90, income:1, xp:1, thorns:0, burn:0, pierce:0, scrap:0, items:{}, locks:[], weapon, profile, cosmetic,
    kit: [{ id: weapons.indexOf(weapon), rank: 1, fireIn: 0 }], inv: 0, facing: i ? -.8 : -.18, stride: 0, recoil: 0, upgradePoints:0, bodyLevels:Array(upgrades.length).fill(0), upgradeOffers:[], upgradeRolls:0, marketReady:false };
  Object.assign(p,{luck:0,kills:0,damageDealt:0,weaponAccuracy:{},knockouts:0,slowTime:0});
  if (profile.perk==='hp') { p.hp+=profile.value; p.maxHp+=profile.value; }
  else if (profile.perk) p[profile.perk]+=profile.value;
  return p;
}

function freshRun(selection = [{ profile: classes[0], weapon: weapons[0] }],settings=options) {
  const config=normalizeConfig(settings);
  if(selection.length<2&&(runMode(config)==='raid'||isCompetitive(config))){config.mode='campaign';config.endless=false;}
  const team=selection.map((entry,i)=>{
    const p=createPlayer(entry,i);
    Object.assign(p,{kills:0,damageDealt:0,knockouts:0,survivedWaves:0,eliminated:false});
    if(isRaid(config)){p.kit[0].rank=2;p.scrap=15;p.maxHp+=8;p.hp=p.maxHp;}
    return p;
  });
  return { wave: 0, time: waveDuration(0,config), config, spawnIn: 0, kills: 0, level: 1, xp: 0, picks: 0, scrap: 0, xpFraction:0, revives:0,
    bossPending: false, bossBoard:null, serial: 0, market: [], ack: {}, team, enemies: [], shots: [], drops: [], particles: [], warnings: [], effects: [], props:[], trades:[], tradeSerial:0 };
}

function xpTarget() { return 8 + (run.level - 1) * 4; }

function hud() {
  const limit=waveLimit();
  $('wave').textContent = `${run.weekly?'CUP':isPractice()?'PRACTICE':runMode()==='rush'?'RUSH':isRaid()?'RAID':isCompetitive()?'VS WAVE':'WAVE'} ${String(run.wave + 1).padStart(2, '0')} / ${Number.isFinite(limit)?limit:'∞'}`;
  const seconds=Math.ceil(run.time);
  $('time').textContent = run.time <= 0 && run.enemies.some(e => e.boss) ? 'BOSS' : `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  const mySeat = online?.role === 'guest' ? Math.max(0, run.team.findIndex(p => p.peer === online.id)) : 0;
  const mine = run.team[mySeat];
  const p2 = !online ? run.team[1] : null;
  updateBattleInterface(mySeat,mine,p2);
  const watching=online && spectatorSeat>=0;
  const p1 = watching ? run.team[spectatorSeat] : mine;
  $('hp-label').textContent = watching ? `FOLLOWING P${spectatorSeat+1}` : online?.started || (online?.role === 'guest' && run.team.length > 1) ? `PLAYER ${mySeat + 1} HEALTH` : p2 ? 'TEAM HEALTH' : 'HEALTH';
  $('hp').textContent = `${p2 ? 'P1 ' : ''}${Math.max(0, Math.ceil(p1.hp))} / ${p1.maxHp}`;
  $('health').style.width = `${minmax(p1.hp / p1.maxHp, 0, 1) * 100}%`;
  $('partner-health').hidden = !p2;
  if (p2) {
    $('hp2').textContent = `P2 ${Math.max(0, Math.ceil(p2.hp))} / ${p2.maxHp}`;
    $('health2').style.width = `${minmax(p2.hp / p2.maxHp, 0, 1) * 100}%`;
  }
  $('xp-label').textContent = `LEVEL ${run.level}${p1.upgradePoints ? ' · +' + p1.upgradePoints : ''}`;
  $('xp-count').textContent = `${run.xp} / ${xpTarget()} XP`;
  $('xp').style.width = `${run.xp / xpTarget() * 100}%`;
  if($('scrap-count'))$('scrap-count').textContent=String(Math.floor(p1.scrap??0));
  if($('wave-progress'))$('wave-progress').style.width=`${minmax(run.time/waveDuration(run.wave),0,1)*100}%`;
  const rack=$('loadout-strip');
  if(rack){
    const signature=p1.kit.map(slot=>`${slot.id}:${slot.rank}`).join(',');
    if(rack.dataset?.signature!==signature){
      if(rack.dataset)rack.dataset.signature=signature;
      rack.innerHTML=Array.from({length:kitLimit},(_,i)=>{
        const slot=p1.kit[i];if(!slot)return `<span class="loadout-chip empty" aria-label="Empty weapon slot ${i+1}">—</span>`;
        const weapon=weapons[slot.id];return `<span class="loadout-chip" style="--rarity:${tierColors[slot.rank-1]}" title="${weapon.name} ${roman(slot.rank)}"><b>${weapon.glyph}</b><span>${weapon.name} ${roman(slot.rank)}</span></span>`;
      }).join('');
    }
  }
  if(run.course)globalThis.kotatoPractice?.courseHud(p1,p2);
  if(run.bossDrill)globalThis.kotatoBossPractice?.hud();
}

let statsSeat=-1,statsHtml='',statsNextPaint=0;
function updateBattleInterface(mySeat,player,partner){
  const playing=mode==='play';
  const candidates=run.team.map((p,i)=>({p,i})).filter(({p,i})=>i!==mySeat&&p.hp>0&&!p.eliminated);
  const spectating=playing&&player.hp<=0&&candidates.length>0;
  if(spectating&&!candidates.some(c=>c.i===spectatorSeat))spectatorSeat=candidates[0].i;
  if(!spectating)spectatorSeat=-1;
  const spectator=$('spectator-banner');
  if(spectator){spectator.hidden=!spectating;if(spectating){
    const observed=run.team[spectatorSeat];
    $('spectator-label').textContent=`Spectating P${spectatorSeat+1} · ${observed.nickname||observed.profile.name}`;
    $('spectator-next').disabled=candidates.length<=1;
    $('spectator-next').hidden=candidates.length<=1;
  }}
  if(playing){sticks[0].control.hidden=player.hp<=0;if(partner)sticks[1].control.hidden=partner.hp<=0;}
  const threat=$('wave-threat');
  if(threat){
    const entry=waveIntro(run.wave,run.config);
    const enraged=run.enemies.find(e=>e.boss&&e.phaseTwo&&e.hp>0);
    const headline=enraged?'Phase II':run.waveEvent?.title??(isRaid()?'Boss':run.wave<20?'New threat':'Wave threat');
    threat.hidden=!playing;
    threat.textContent=globalThis.kotatoCharts?.phaseStatus?.()||`${headline} · ${enraged?waveIntroductions.find(a=>a.type===enraged.type)?.name??entry.name:entry.name}`;
    threat.title=run.waveEvent?.hint??entry.description;
  }
  const team=$('team-status');
  if(team){
    team.hidden=!playing||run.team.length<2;
    const text=run.team.map((p,i)=>`<span class="${p.hp<=0?'downed':''}">${online?globalThis.kotatoOnline?.indicator(p)??'':''}P${i+1} ${safe(p.nickname||p.profile.name)} · ${p.eliminated?'OUT':isCompetitive()?`${p.kills??0} kills`:`${Math.ceil(p.hp)} HP`}</span>`).join('');
    if(team.innerHTML!==text)team.innerHTML=text;
  }
  globalThis.kotatoOnline?.hud(playing,player);
  const raid=$('raid-status');
  if(raid){const boss=run.enemies.find(e=>e.boss);raid.hidden=!playing||!isRaid();raid.textContent=boss?`Raid boss · ${Math.ceil(boss.hp)} / ${boss.maxHp} HP`:'Raid · Defeat the boss before time runs out';}
  const stats=$('live-stats'),button=$('stats-toggle');
  if(button)button.hidden=!playing;
  if(stats){
    if(!playing){stats.hidden=true;button?.setAttribute?.('aria-expanded','false');}
    const seat=spectating?spectatorSeat:mySeat;
    if(stats.hidden)statsSeat=-1;
    else if(statsSeat!==seat||performance.now()>=statsNextPaint){
      // Guests receive fresh player objects every frame. Limit DOM work
      // and keep the chart scroll position stable between updates.
      statsNextPaint=performance.now()+160;
      const other=partner&&globalThis.kotatoCharts?kotatoCharts.live(run.team[1-seat]):'';
      const text=statSheet(run.team[seat])+other;
      if(text!==statsHtml){stats.innerHTML=text;statsHtml=text;}
      if(statsSeat!==seat)stats.scrollTop=0;
      statsSeat=seat;
    }
  }
}

function nextSpectator(){
  if(spectatorSeat<0)return;
  const candidates=run.team.map((p,i)=>p.hp>0&&!p.eliminated?i:-1).filter(i=>i>=0);
  if(candidates.length){spectatorSeat=candidates[(candidates.indexOf(spectatorSeat)+1)%candidates.length];hud();}
}

function setupCard(item, i, kind, details) {
  const locked = item.opens && !item.opens(save);
  const picture = kind === 'class-choice' ? `<canvas class="portrait" data-portrait="${i}" width="188" height="152" aria-hidden="true"></canvas>` : `<canvas class="weapon-portrait" data-weapon-portrait="${i}" width="300" height="200" aria-hidden="true"></canvas>`;
  const intro = `${picture}<strong>${item.name}</strong>${!locked && kind==="class-choice" ? `<small class="mastery-rank">Mastery ${globalThis.kotatoJourney?.level(i)??1}</small>` : ""}${details}`;
  return locked
    ? `<div class="setup-card" aria-disabled="true">${intro}<small>Locked · ${item.locked}</small></div>`
    : `<button class="setup-card" data-${kind}="${i}">${intro}</button>`;
}

function setupIntro(title, description) {
  const player = playerCount === 2 ? ` · PLAYER ${setupPlayer + 1}` : '';
  return `<span class="eyebrow">${onlineIntent || online?.role === 'host' ? 'ONLINE CO-OP' : playerCount === 2 ? 'LOCAL CO-OP' : 'SINGLE PLAYER'}${player}</span><h2>${title}</h2><p>${description}</p>`;
}

function expeditionOptions() {
  if (onlineIntent==='join' || setupPlayer!==0) return '';
  const select=(name,values,chosen)=>`<label>${name}<select data-option="${name.toLowerCase()}">${values.map((value,i)=>`<option value="${name==='Mode'?runModes.indexOf(value):i}" ${i===chosen?'selected':''}>${value.name??value}</option>`).join('')}</select></label>`;
  const modes=online?.role==='host'||playerCount>1?runModes:runModes.filter(m=>m.id!=='raid'&&m.id!=='competitive');
  const chosen=Math.max(0,modes.findIndex(entry=>entry.id===runMode(options)));
  return `<div class="expedition">${select('Difficulty',difficulties,options.difficulty)}${select('Arena',arenas,options.map)}${select('Mode',modes,chosen)}</div><p class="record" id="mode-description">${modes[chosen].description}</p>${globalThis.kotatoWorld?.optionsMarkup()??''}`;
}

function discoveredCount(){
  // Older saves only tracked completed waves. Once migrated, the guide has
  // its own record so raid stages and competitive rounds can't unlock it.
  const count = save.discoveredWave ?? save.wave;
  return Number.isSafeInteger(count) ? minmax(count,0,waveIntroductions.length) : 0;
}

function recordWaveDiscovery(){
  if(isPractice()||isUnrankedRoom())return;
  const previous = discoveredCount();
  save.discoveredWave = previous;
  if (!isSurvival() || !Number.isSafeInteger(run.wave) || run.wave < 0) return;
  const reached = Math.min(waveIntroductions.length,run.wave + 1);
  if (reached <= previous) return;
  save.discoveredWave = reached;
  persist();
}

function knownSpecies(){return guideSpecies.filter(e=>e.wave<=discoveredCount()).length;}
function monsterGuideEntries(){
  return guideSpecies.filter(e=>e.wave<=discoveredCount()).map(entry=>{
    const index=entry.wave-1;
    const bossIndex=bossTypes.indexOf(entry.type),spec=monsterSpecs[entry.type]??{};
    const flags=bossIndex>=0?{boss:true,brute:true,bossIndex}:{...spec};
    const event=waveEventFor(index,{mode:'campaign'});
    const hp=monsterHealth(entry.type,index,1,bossHealthShare(event,bossIndex>=0),true,false);
    const damage=Math.round(contactDamage({...flags,type:entry.type},index)*waveDamage(index,true));
    const kills=Number(save.monsterKills?.[entry.type])||0;
    return {...entry,wave:index+1,category:bossIndex>=0?'Boss':spec.eliteType?'Elite':'Horde',flags,hp,damage,kills};
  });
}

function renderMonsterGuide(){
  const guide=monsterGuideEntries();
  const hint = discoveredCount() === waveIntroductions.length ? '' : `<p>Reach wave ${discoveredCount()+1} in Campaign or Endless to discover ${guide.length?'another':'your first'} monster.</p>`;
  const counts=new Map();
  for(const {category} of guide)counts.set(category,(counts.get(category)??0)+1);
  const tools=guide.length&&combat16?`<div class="guide-tools">
    <div class="guide-motion" role="group" aria-label="Monster animation speed">
      <button type="button" data-guide-speed="1" aria-pressed="true">Normal</button>
      <button type="button" data-guide-speed="0.25" aria-pressed="false">Slow ¼×</button>
      <button type="button" data-guide-speed="0" aria-pressed="false">Pause</button>
    </div>
    <small class="guide-still" hidden></small>
    ${counts.size>1?`<label>Show <select data-guide-filter aria-label="Filter discovered monsters">
      <option value="">All (${guide.length})</option>
      ${Array.from(counts,([category,n])=>`<option value="${category}">${category} (${n})</option>`).join('')}
    </select></label>`:''}
  </div>`:'';
  const mutations=[];
  if(discoveredCount()>=6)mutations.push('Silver plates break as they absorb hits');
  if(discoveredCount()>=9)mutations.push('Fire detonates purple poison');
  if(discoveredCount()>=12)mutations.push('Lit fuses chain into nearby blasts');
  panel.innerHTML=`<div class="guide-head"><div>
      <span class="eyebrow">${guide.length} / ${guideSpecies.length} discovered</span><h2>Monster guide</h2>
    </div><button type="button" data-command="title">Back</button></div>
    ${hint}${tools}
    <div class="monster-guide scroll-grid" role="region" aria-label="Discovered monsters" ${guide.length?'tabindex="0"':'hidden'}>${guide.map((entry,i)=>`<article class="monster-card" data-monster-type="${entry.category.toLowerCase()}">
      <canvas data-monster-portrait="${i}" width="240" height="184" aria-hidden="true"></canvas>
      <span class="eyebrow">Wave ${entry.wave} · ${entry.category}</span>
      <strong>${entry.name}</strong>
      <small><b>${entry.hp} HP · ${entry.damage} ${entry.type==='detonator'?'blast':'contact'} damage</b></small>
      <small>${entry.description}</small>
      ${entry.flags.boss?`<small>Below half health · ${bossMoves[entry.flags.bossIndex]}</small>`:''}
      <strong>${entry.kills.toLocaleString()} eliminated</strong>
    </article>`).join('')}</div>
    ${guide.length?'<small class="guide-note">First encounter on Normal · Solo · No armor</small>':''}
    ${mutations.length?`<small class="guide-note">${mutations.join(' · ')}</small>`:''}`;
  if(combat16){combat16.startGuide(guide);return;}
  for(const canvas of panel.querySelectorAll?.('[data-monster-portrait]')??[]){
    const index=Number(canvas.dataset.monsterPortrait),entry=guide[index];if(!entry)continue;
    const g=canvas.getContext('2d');g.clearRect(0,0,canvas.width,canvas.height);
    drawMonster(g,{...entry.flags,id:index+1,type:entry.type,x:canvas.width*.5,y:canvas.height*.54,r:48,seed:index*.62+.31,face:.1,hp:100,maxHp:100,hit:0,preview:true},1.2);
  }
}

function nextWavePreview(){
  if(isPractice())return '<div class="next-threat"><b>Practice arena</b><small>Free rerolls. Campaign progress stays unchanged.</small></div>';
  if(run.wave+1>=waveLimit())return '';
  const threat=waveIntro(run.wave+1,run.config);
  if(waveIntroductions.findIndex(entry=>entry.type===threat.type)>=discoveredCount()){
    return '<div class="next-threat"><b>Next wave · Unknown threat</b><small>Get ready for a new monster.</small></div>';
  }
  return `<div class="next-threat"><b>Next wave · ${threat.name}</b><small>${threat.description}</small></div>`;
}

function offlineStatus() {
  return `<div class="offline-info"><span id="offline-ready" role="status">Preparing offline play…</span>
    <button type="button" id="offline-retry" data-command="offline-retry" hidden>Retry download</button></div>`;
}

function renderOfflineCopy(loading) {
  const title=loading?'Open offline copy':'Save offline copy';
  panel.innerHTML=`<div class="account-hero"><canvas data-portrait="0" width="188" height="152" aria-hidden="true"></canvas><h1>KOTATO</h1></div>
    <h2>${title}</h2>
    <form class="account-form" id="offline-copy-form">
      <small>${loading?'On the device where you last played, open Profile and choose Save offline copy. Use that file here with the same Kotato email and password.':'Take your levels, unlocks and stats to a new device. Finish syncing first. Runs, videos, history and Practice slots stay here.'}</small>
      ${loading?`<label>Offline copy<input type="file" name="copyFile" accept=".json,application/json" required></label>
      <label>Email<input type="email" name="email" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" required></label>`:''}
      <label>Kotato password<input type="password" name="password" maxlength="256" autocomplete="current-password" required></label>
      ${loading?`<label class="import-progress keep-login"><input type="checkbox" name="keepSignedIn" checked>Keep me signed in on this device</label>
        <small>Use a personal device. The copy stays here. New progress syncs after Kotato verifies your account online.</small>`:'<small>Keep this encrypted file private. Anyone with the file and your original login details can open the copy, even after a password change.</small>'}
      <p id="copy-status" class="account-status" role="status"></p>
      <button type="submit" class="primary">${loading?'Open on this device':'Prepare file'}</button>
      <button type="button" id="save-profile-file" class="primary" hidden>Save to Files</button>
      <button type="button" data-command="${loading?'signin':'profile'}">Back</button>
    </form>`;
  drawPortraits();
}

async function submitOfflineCopy(form) {
  const fields=form.elements,loading=mode==='load-copy',status=$('copy-status');
  if(form.dataset.busy || !['save-copy','load-copy'].includes(mode))return;
  const password=fields.password.value;
  fields.password.value='';
  const file=fields.copyFile?.files?.[0];
  if(loading && (!file||file.size>40000)){status.textContent='Choose your Kotato offline file.';return;}
  form.dataset.busy='1';
  status.textContent=loading?'Opening your copy…':'Protecting your progress…';
  for(const control of fields)control.disabled=true;
  try{
    if(loading){
      const profile=await kotatoAccount.importCopy(await file.text(),fields.email.value,password,fields.keepSignedIn.checked);
      startProfile(profile);
      return;
    }
    const text=await kotatoAccount.exportCopy(password);
    const copy=new File([text],'Kotato-offline.json',{type:'application/json'});
    const button=$('save-profile-file');
    const nativeSave=globalThis.kotatoFileSave;
    const share=nativeSave || (typeof navigator.share==='function' && navigator.canShare?.({files:[copy]}));
    button.hidden=false;
    button.textContent=share?'Save to Files':'Download offline copy';
    status.textContent=share?'Your file is ready. Choose Save to Files and keep it private.':'Your encrypted file is ready.';
    form.querySelector('[type=submit]').hidden=true;
    fields.password.closest('label').hidden=true;
    button.onclick=async()=>{
      try{
        if(nativeSave)nativeSave(text);
        else if(share)await navigator.share({files:[copy]});
        else {
          const link=document.createElement('a');
          const url=URL.createObjectURL(copy);
          link.href=url;link.download=copy.name;
          document.body.appendChild(link);link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(url),60000);
        }
      }catch(error){if(error.name!=='AbortError')status.textContent='Unable to save this file. Try again on your personal device.';}
    };
  }catch(error){status.textContent=error.message || 'Unable to open this offline copy.';}
  finally{for(const control of fields)control.disabled=false;delete form.dataset.busy;}
}

function renderAccount() {
  const hero = `<div class="account-hero"><canvas data-portrait="0" width="188" height="152" aria-hidden="true"></canvas><h1>KOTATO</h1></div>`;
  if (mode === 'welcome') {
    panel.innerHTML = `${hero}
      <p>${joining ? 'Sign in or sign up to join your friend’s room.' : 'Sign in or create your Kotato account. You can play offline and sync when connected.'}</p>
      <div class="account-actions">
        <button data-command="google" class="google-choice">Continue with Google</button>
        <button class="primary" data-command="signin">Sign in</button>
        <button data-command="signup">Sign up</button>
        ${offlineStatus()}
        <a class="connection-check" href="./check.html">Kotato v32 · Check connection</a>
      </div>`;
  } else {
    const signup = mode === 'signup';
    const title = signup ? 'Sign up' : 'Sign in';
    const previous = save.discoveredWave || save.wave || save.totalKills || save.best || save.level > 1 || save.wins || save.movies?.length || save.avatar || save.username || save.rewardMask ||
      save.raidWins || save.competitiveWins || save.onlineWins || save.highestDifficulty || save.revives ||
      [save.mastery,save.monsterKills,save.practice].some(group=>Object.values(group??{}).some(Boolean)) || !save.sound || !save.wide || !save.effects;
    panel.innerHTML = `${hero}<h2>${title}</h2>
      <form id="kotato-login" class="account-form" method="post" novalidate>
        <label>Email<input name="email" type="email" placeholder="you@gmail.com" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="254" aria-describedby="email-hint" required>
          <small id="email-hint" role="status" hidden>Enter your full email address, like you@gmail.com.</small></label>
        <label>Kotato password<input name="password" type="password" autocomplete="${signup?'new-password':'current-password'}" ${signup?'minlength="15"':''} maxlength="256" required></label>
        ${signup ? '<small>Choose a separate Kotato password of at least 15 characters. After signing up, save a recovery code from your profile.</small><small>If cloud saves are unavailable, start on this device. Sign-up will finish when the server reconnects.</small>' : '<small>Use your Kotato password. Offline sign-in works on a device where you’ve saved your profile.</small>'}
        ${signup && previous ? `<label class="import-progress"><input type="checkbox" name="importSave" checked>Include this device’s guest progress and settings (level ${Number(save.level)}, best ${Number(save.best)}).</label>` : ''}
        ${!signup && kotatoAccount.hasPendingRegistration() ? '<label class="import-progress"><input type="checkbox" name="cloudOnly">Open my cloud save instead of a pending device save.</label>' : ''}
        <label class="import-progress keep-login"><input type="checkbox" name="keepSignedIn" checked>Keep me signed in on this device</label>
        <small>Uncheck on a shared device. Sign out from the main menu.</small>
        <p class="account-status" id="account-status" role="status"></p>
        <button type="submit" class="primary">${title}</button>
        ${signup?'<button type="button" data-command="guest-transfer">Transfer old progress</button>':''}
        <a class="connection-check" href="./check.html" id="check-accounts" hidden>Check connection without signing in</a>
        ${!signup?'<button type="button" data-command="load-copy">Open offline copy</button><button type="button" data-command="recover">Forgot password?</button>':''}
        <button type="button" data-command="welcome">Back</button>
      </form>`;
  }
  drawPortraits();
}

function startProfile(profile) {
  if (!profile || !kotatoAccount.signedIn) { show('welcome'); return; }
  save = profile;
  loadouts = [];
  run = freshRun();
  show(joining ? 'multiplayer' : 'title');
  void resumeSession();
}

function checkEmail(field) {
  const valid = kotatoAccount.validEmail(field.value) && !field.validity?.typeMismatch;
  $('email-hint').hidden = valid;
  field.setAttribute('aria-invalid',String(!valid));
  return valid;
}

function accountConnectionMessage(error) {
  const detail = {
    offline:'This device is offline.',
    timeout:'The account server took too long to answer.',
    server:'The account server is temporarily unavailable.',
    blocked:'Access to the account server was denied.',
    invalid:'The account server did not return a valid reply.',
    network:'The game opened, but this browser can’t reach the account server.'
  }[error.reason] || 'Cloud saves are unavailable.';
  return detail+' Your password couldn’t be checked. If you played from a Home Screen icon, open it there. Safari can have a separate save. You can also open an offline copy.';
}

async function submitAccount(form) {
  if (form.dataset.busy || !['signin','signup'].includes(mode)) return;
  const status = $('account-status');
  const action = mode;
  const fields = form.elements;
  const password = fields.password.value;
  const email = fields.email.value;
  if (!checkEmail(fields.email)) {
    fields.email.focus();
    return;
  }
  if (!password || (mode === 'signup' && Array.from(password).length < 15)) {
    status.textContent = mode === 'signup' ? 'Use at least 15 characters for your Kotato password.' : 'Enter your Kotato password.';
    fields.password.focus();
    return;
  }
  form.dataset.busy = 'true';
  delete form.dataset.reconnect;
  status.textContent = action === 'signin' ? 'Loading your progress…' : 'Creating your save…';
  const initial = fields.importSave?.checked ? save : progress(false);
  for (const field of fields) field.disabled = true;
  try {
    const profile = await kotatoAccount.authenticate(action,email,password,initial,form.retrySalt,fields.cloudOnly?.checked,true,!!fields.keepSignedIn?.checked);
    fields.password.value = '';
    startProfile(profile);
  } catch (error) {
    delete form.dataset.busy;
    for (const field of fields) field.disabled = false;
    form.retrySalt = error.retrySalt;
    if (error.status === 401) fields.password.value = '';
    $('check-accounts').hidden = !error.unavailable;
    if (error.unavailable) {
      form.querySelector('[type=submit]').textContent = 'Try again';
      status.textContent = accountConnectionMessage(error);
      if (action==='signin' && error.reason==='offline' && navigator.onLine===false) {
        form.dataset.reconnect='once';
        status.textContent += ' Leave this form open to retry when you reconnect.';
      }
    } else status.textContent = error.message;
  }
}

async function exitProfile() {
  show('signing-out');
  leaveRoom();
  await kotatoAccount.signOut();
  save = progress();
  loadouts = [];
  run = freshRun();
  show('welcome');
}

// Only the account and legacy import screens are available before a profile
// opens. Room invites, restored runs and back buttons use the same gate.
const publicScreens=new Set(['google','welcome','signin','signup','recover','load-copy','restoring','signing-out','guest-transfer']);
function show(next) {
  if (!kotatoAccount.signedIn && !publicScreens.has(next)) next='welcome';
  if (next !== mode) $('overlay').scrollTop = 0;
  mode = next;
  globalThis.kotatoReplay?.screen(mode);
  keys.clear();
  sticks.forEach(resetStick);
  $('overlay').hidden = mode === 'play';
  field.style.cursor=mode==='play'?'crosshair':'';
  if(mode!=='play' && $('focus-help'))$('focus-help').textContent='Attacks automatically';
  sticks.forEach((stick, i) => { stick.control.hidden = mode !== 'play' || i >= (online ? 1 : run.team.length); });
  $('pause').disabled = online?.role === 'guest' ? !['play', 'pause', 'upgrade', 'market'].includes(mode) : !['play', 'pause'].includes(mode);
  $('pause').textContent = online?.role === 'guest' ? 'Leave room' : mode === 'pause' ? 'Resume' : 'Pause';
  $('alert').hidden = true;
  const sharedKeyboard = !online && run.team.length === 2;
  $('keyboard-help').innerHTML = sharedKeyboard ? '<kbd>W A S D</kbd> P1 · <kbd>↑ ↓ ← →</kbd> P2' : '<kbd>W A S D</kbd> or <kbd>↑ ↓ ← →</kbd> to move';
  $('touch-help').textContent = sharedKeyboard ? 'Left stick: P1 · Right stick: P2' : 'Drag the stick to move';
  panel.classList.toggle('wide', ['class', 'weapon', 'market', 'upgrade', 'achievements','leaderboard','bestiary','mastery','profile','movie','controls','weekly'].includes(mode));
  panel.classList.toggle('between', mode === 'market' || mode === 'upgrade');
  const accountScreen = ['welcome','signin','signup'].includes(mode);
  if(mode==='google')globalThis.kotatoGoogle.render();
  const copying = mode==='save-copy'||mode==='load-copy';
  panel.classList.toggle('account', accountScreen||copying||mode==='google');
  if(copying)renderOfflineCopy(mode==='load-copy');
  if (accountScreen) renderAccount();
  if (mode === 'signing-out') panel.innerHTML = '<p role="status">Finishing your save…</p>';
  if (mode === 'title') panel.innerHTML = `<div class="player-head"><div><span class="eyebrow">Quarry survival · v32</span><h1>KOTATO</h1></div>${globalThis.kotatoPrefs?.homeCard()??""}</div><div class="main-menu home-menu">${globalThis.kotatoJourney?.resumeCard()??""}<button class="primary" data-command="solo">Play single player</button><button data-command="multiplayer">Multiplayer <small>Online or local</small></button>${globalThis.kotatoWeekly?.menu()??""}<button data-command="daily">Daily challenge <small>${globalThis.kotatoJourney?.daily().done?"Completed":globalThis.kotatoJourney?.daily().text??""}</small></button><button data-command="mastery">Mastery <small>Cosmetics</small></button><button data-command="friends">Friends</button><button data-command="bestiary">Monster guide <small>${knownSpecies()}/${guideSpecies.length} discovered</small></button><button data-command="achievements">Achievements <small>${achievements.filter(a=>a[2](save)).length}/${achievements.length}</small></button><button data-command="leaderboard">Online leaderboard</button><button data-command="settings">Settings</button><button data-command="movie" class="movie-link">Movie <small>Replays & builds</small></button><button data-command="share">Share Kotato</button><button data-command="credits">Credits</button>${/iPhone|iPad/.test(globalThis.navigator?.userAgent??"")&&!globalThis.navigator?.standalone?`<button data-command="install">Install on iPhone</button>`:""}</div><div class="account-bar"><span id="sync-status" role="status">${kotatoAccount.status}</span><button id="sync-now" data-command="sync-now" ${kotatoAccount.canRetry?'':'hidden'}>Sync now</button><button data-command="signout">Sign out</button></div><p class="record menu-record">Record · ${save.best} eliminated</p>`;
  if (mode==='share') panel.innerHTML = `<h2>Share Kotato</h2>
    <div class="room-entry"><label for="game-url">Game link</label>
    <input id="game-url" value="${quarryRooms.shareURL}" readonly>
    <div class="actions"><button class="primary" data-command="share-link">Share / copy link</button><button data-command="title">Back</button></div>
    <p role="status" class="room-status" id="share-status"></p></div>
    <p>On iPhone, open this link in Safari and choose Share → Add to Home Screen.</p>`;
  if (mode==='bestiary')renderMonsterGuide();
  if (mode==='guest-transfer') globalThis.kotatoTransfer.render();
  if (mode==='achievements') panel.innerHTML=`<h2>Achievements</h2>${globalThis.kotatoCharts?.bossBests()??''}<div class="scroll-grid">${achievements.map(([name,desc,done])=>`<div class="kit-slot"><strong>${done(save)?'✓':'◇'} ${name}</strong><small>${desc}</small></div>`).join('')}</div><button data-command="title">Back</button>`;
  if (mode==='leaderboard') { panel.innerHTML='<h2>Online leaderboard</h2><div id="ranking" role="status">Loading records…</div><button data-command="title">Back</button>'; void loadLeaderboard(); }
  if (mode === 'multiplayer') {
    panel.innerHTML = `<h2>Multiplayer</h2><div class="main-menu"><button class="primary" data-command="create-room">Create private room</button><button data-command="create-public">Create public lobby</button><button data-command="browse-rooms">Browse public lobbies</button><button data-command="friends">Friends</button><button data-command="duo">Local co-op <small>Same device</small></button></div><form class="room-entry" id="join-room"><label for="room-code">Invite link or room code</label><input id="room-code" name="room" autocomplete="off" maxlength="300" value="${joining}"><div class="actions"><button type="submit">Join online room</button><button type="button" data-command="title">Back</button></div></form><p class="room-status" id="room-status" role="status"></p>`;
    $('room-status').textContent = roomMessage || (globalThis.navigator?.onLine === false ? 'Offline · Choose Local co-op to play together on this device.' : '');
  }
  if (mode === 'lobby') panel.innerHTML = `<span class="eyebrow">ONLINE CO-OP</span><h2>${online.role === 'host' ? 'Invite your friends' : 'Waiting for the host'}</h2>${online.role === 'host' ? '<div class="room-entry"><label for="invite-url">Invite link</label><input id="invite-url" readonly><button data-command="friends">Invite friends</button><div class="actions"><button data-command="copy-invite">Share / copy invite</button><button class="primary" data-command="host-start" id="host-start" disabled>Start run</button></div></div>' : `<p>Ready up when you want to start.</p><button data-command="ready">${online.ready?'Not ready':'Ready up'}</button>`}<p class="room-status" id="room-status" role="status"></p><button data-command="title">Leave room</button>`;
  if (mode === 'rooms') { panel.innerHTML='<h2>Public lobbies</h2><div id="room-list" role="status">Loading…</div><div class="actions"><button data-command="browse-rooms">Refresh</button><button data-command="multiplayer">Back</button></div>'; void loadPublicRooms(); }
  if (mode === 'class') panel.innerHTML = `${setupIntro('Choose a character', '38 potatoes with distinct strengths and trade-offs.')}${expeditionOptions()}<div class="setup-grid scroll-grid">${classes.map((card, i) => setupCard(card, i, 'class-choice', `<small>${card.hp+(card.perk==='hp'?card.value:0)} HP · ${card.speed} speed</small><small class="pros">${card.good}</small><small class="cons">${card.bad}</small>${card.perk&&itemLabels[card.perk]?`<small>Passive · ${statLabel(card.perk,card.value)}</small>`:''}`)).join('')}</div><button data-command="setup-back">Back</button>`;
  if (mode === 'weapon') {
    const profile = loadouts[setupPlayer].profile;
    panel.innerHTML = `${setupIntro('Choose a starting weapon', profile.name + ' · ' + profile.good)}<div class="setup-grid scroll-grid">${starterWeaponIds.map(i=>{const item=weapons[i];return setupCard(item, i, 'weapon-choice', `<small>${Math.round(item.damage * profile[item.kind])} damage · ${item.delay.toFixed(2)}s per attack</small><small>${item.description}</small>`)}).join('')}</div><button data-command="setup-back">Back</button>`;
  }
  if (mode === 'settings') panel.innerHTML = `<h2>Settings</h2><div class="settings"><button data-setting="sound" aria-pressed="${save.sound}">Sound <b>${save.sound ? 'On' : 'Off'}</b></button><button data-setting="wide" aria-pressed="${save.wide}">Camera <b>${save.wide ? 'Wide' : 'Close'}</b></button><button data-setting="effects" aria-pressed="${save.effects}">Combat effects <b>${save.effects ? 'Full' : 'Reduced'}</b></button><button data-command="controls">Controls</button><button data-command="display">Display &amp; power</button><button data-command="backups">Cloud save history</button><button data-command="versions">Update history <b>v32</b></button></div>${offlineStatus()}<button data-command="title">Back</button>`;
  if (mode === 'install') panel.innerHTML = '<h2>Install Kotato</h2><p>In Safari, tap Share, choose Add to Home Screen, enable Open as Web App if shown, and tap Add. You can then launch Kotato from its Home Screen icon.</p><button data-command="title">Back</button>';
  if (mode === 'credits') panel.innerHTML = '<div class="credits"><h2>Credits</h2><p>Kotato · Quarry Survival<br>Designed for Kayden.</p><p>Original quarry artwork and characters. The arena-survival format was inspired by <a href="https://store.steampowered.com/app/1942280/Brotato/" target="_blank" rel="noopener">Brotato by Blobfish</a>.</p><button data-command="title">Back</button></div>';
  if (mode === 'pause') panel.innerHTML = `<span class="eyebrow">Quarry survival</span><h2>${online?.role === 'guest' ? 'Host paused the run' : 'Paused'}</h2>${online?'':'<p id="checkpoint-status" role="status"></p>'}<div class="actions">${online?.role !== 'guest' ? '<button class="primary" data-command="resume">Resume</button>' : ''}${run.bossDrill&&online?.role!=='guest'?'<button data-drill="abort">Return to bench</button>':''}${run.course&&online?.role!=='guest'?'<button data-course="abort">Return to bench</button>':''}<button data-command="title">${online ? 'Leave room' : 'Title screen'}</button></div>`;
  if (mode === 'upgrade') renderUpgrades();
  if (mode === 'market') renderMarket();
  if (mode === 'won' || mode === 'lost') panel.innerHTML = `<span class="eyebrow">${run.weekly?'Weekly Cup':isRaid()?'Boss raid':isCompetitive()?'Competitive survival':'Quarry survival'}</span><h2>${resultTitle(mode==='won')}</h2><p>${run.kills} eliminated · Level ${run.level} · Record ${save.best}</p><p class="mastery-rank">${isPractice()?'Practice leaves your campaign records unchanged.':isUnrankedRoom()?'Custom rules · Unranked run. Your records stay unchanged.':globalThis.kotatoJourney?.summary()??''}</p>${mode==='won'&&!isCompetitive()?bossRewardMarkup(online?.role==='guest'?Math.max(0,run.team.findIndex(p=>p.peer===online.id)):0):''}${isCompetitive()?`<div class="score-table">${competitiveStandings().map((r,i)=>`<div><strong>${i+1}. P${r.seat+1} · ${r.name}</strong><span>${r.kills} kills · ${r.waves} waves · ${r.health}% HP</span><small>${Math.round(r.damage)} damage ${r.eliminated?'· Out':''}</small></div>`).join('')}</div>`:''}${run.weekly?'<p id="cup-result" role="status">'+(run.weekly.ticket?'Submitting score…':'Unranked run')+'</p>':''}${globalThis.kotatoCharts?.results()??''}<div class="actions">${online ? '' : run.weekly?'<button class="primary" data-command="weekly">Weekly Cup</button>':'<button class="primary" data-command="retry">Play again</button>'}<button data-command="title">${online ? 'Leave room' : 'Title screen'}</button></div>`;
  if(mode==='title')globalThis.kotatoWorld?.home();
  globalThis.kotatoVisual?.screen(mode);
  if (mode==='friends') globalThis.kotatoFriends?.render();
  globalThis.kotatoOnline?.screen(mode);
  globalThis.kotatoFriends?.screen(mode);
  globalThis.kotatoJourney?.screen(mode);
  globalThis.kotatoPrefs?.screen(mode);
  globalThis.kotatoWeekly?.screen(mode);
  globalThis.refreshUpdateNotice?.();
  if (!['play','signin','signup'].includes(mode)) panel.querySelector(mode==='title'?'.home-menu button':'button')?.focus({ preventScroll: true });
  if (mode === 'lobby') updateLobby();
  if (mode === 'class'||mode==='weapon') drawPortraits();
  if (mode === 'welcome' || mode === 'settings') globalThis.refreshOfflineStatus?.();
  syncMusic();
  hud();
}

// Gameplay and rewards have separate random streams. Rendering never advances either.
function runRandom(stream='combat'){
  if(!run?.weekly)return Math.random();
  const cup=run.weekly;
  let z=cup[stream]=(cup[stream]+0x6d2b79f5)>>>0;
  z=Math.imul(z^(z>>>15),z|1);
  z^=z+Math.imul(z^(z>>>7),z|61);
  return ((z^(z>>>14))>>>0)/4294967296;
}
function beginWave() {
  delete run.courseScores;
  delete run.courseSetup;
  delete run.bossChoice;
  delete run.bossResult;
  if(run.bossBoard)delete run.bossBoard.current;
  for(const p of run.team)p.focusId=0;
  if(run.weekly){
    run.weekly.combat=Math.imul(run.weekly.week,997)+run.wave;
    run.weekly.loot=run.weekly.combat^0x4edac261;
  }
  if(isPractice() && !run.practiceReady){
    run.practiceReady=true;
    run.practiceBuilds=!!globalThis.kotatoPractice;
    run.wave=minmax(Math.floor(run.config.training||0),0,Math.max(0,discoveredCount()-1));
    for(const p of run.team)p.scrap=5000+(run.config.privateRules?.scrap||0);
    openMarket();return;
  }
  paintFloor();
  run.time = waveDuration(run.wave,run.config);
  run.spawnIn = .25;
  run.bossPending = hasBossWave(run.wave,run.config);
  run.waveEvent = waveEventFor(run.wave);
  run.eventTimer = 5;
  run.twinPending = run.waveEvent?.kind==='twin';
  run.hazards=[];
  run.scorches=[];
  globalThis.kotatoWorld?.startWave();
  run.team.forEach((p, i) => {
    if(p.eliminated||p.hp<=0){eliminate(p);return;}
    if(i===0&&!online)p.nickname=globalThis.kotatoOnline?.username()||'';
    Object.assign(p, { x: 1040 + i * 65, y: 825 - i * 38, hp:runMode()==='hardcore'?p.hp:p.maxHp, inv:.5,slowTime:0 });
    p.kit.forEach((slot, j) => { slot.fireIn = j * .08; slot.heat=0;slot.flash=0; });
  });
  for (const pile of ['enemies', 'shots', 'particles', 'warnings', 'drops', 'effects']) run[pile] = [];
  run.props=typeof createProps==='function'?createProps():[];
  run.trades=[];
  recordWaveDiscovery();
  show('play');
  const intro=waveIntro(run.wave,run.config);
  $('alert').textContent = `${isRaid()?'RAID':isCompetitive()?'COMPETITIVE WAVE':'WAVE'} ${run.wave+1} · ${intro.name.toUpperCase()}`;
  if(run.waveEvent)$('alert').textContent=`WAVE ${run.wave+1} · ${run.waveEvent.hint}`;
  $('alert').hidden = false;
  alertLeft = 2;
}

function competitiveComplete(){
  return isCompetitive()&&run.team.length>1&&run.team.filter(p=>!p.eliminated&&p.hp>0).length<=1;
}

function competitiveStandings(){
  return run.team.map((p,seat)=>({
    seat,name:p.profile.name,kills:p.kills??0,waves:p.survivedWaves??0,
    damage:p.damageDealt??0,health:Math.round(minmax(p.hp/Math.max(1,p.maxHp),0,1)*100),
    eliminated:Boolean(p.eliminated||p.hp<=0)
  })).sort((a,b)=>Number(a.eliminated)-Number(b.eliminated)||b.waves-a.waves||b.kills-a.kills||b.health-a.health||a.seat-b.seat);
}

function resultTitle(won){
  if(isPractice())return 'Practice complete';
  if(runMode()==='rush')return `Boss rush · ${run.wave} defeated`;
  if(runMode()==='hardcore')return won?'Hardcore cleared':'Hardcore · Overrun';
  if(isRaid())return won?'Boss raid cleared':'Raid failed';
  if(isCompetitive()){
    const winner=competitiveStandings()[0];
    return winner?`P${winner.seat+1} wins · ${winner.name}`:'Competitive results';
  }
  return won?'Quarry cleared':'Overrun';
}

function recordRunResult(won,seat=0){
  if(isPractice())return;
  if(isUnrankedRoom()){
    // Remember the build without granting records, XP or other progression.
    globalThis.kotatoPrefs?.movieResult(won,seat);
    if(online)save.lastRoomResult=online.match??online.code;
    persist();
    return;
  }
  const mine=run.team[seat];
  const finishSkins=globalThis.kotatoForge?.trackSkins(seat);
  const kills=isCompetitive()?(mine?.kills??0):run.kills;
  save.best=Math.max(save.best,kills);
  // The same profile owns both local players. Online profiles only receive
  // their own eliminations, once, under the normal end-of-run result guard.
  save.monsterKills??={};
  for(const player of online?[mine]:run.team){
    for(const {type} of guideSpecies){
      const count=player?.monsterKills?.[type];
      if(Number.isSafeInteger(count)&&count>0)save.monsterKills[type]=(save.monsterKills[type]??0)+count;
    }
  }
  save.totalKills+=kills;
  globalThis.kotatoJourney?.finish(seat);
  globalThis.kotatoPrefs?.movieResult(won,seat);
  const completed=won&&!isCompetitive()&&Number.isFinite(waveLimit())?waveLimit():run.wave;
  save.wave=Math.max(save.wave,(mine?.survivedWaves??0),completed);
  if(isCompetitive()){
    if(competitiveStandings()[0]?.seat===seat)save.competitiveWins=(save.competitiveWins??0)+1;
  }else if(isRaid()){
    if(won)save.raidWins=(save.raidWins??0)+1;
  }else if(won){
    save.wins++;
    save.highestDifficulty=Math.max(save.highestDifficulty,run.config.difficulty);
    if(online)save.onlineWins++;
  }
  if(online)save.lastRoomResult=online.match??online.code;
  finishSkins?.();
  persist();
}

function finish(won) {
  recordRunResult(won);
  show(won ? 'won' : 'lost');
  if(run.weekly)void globalThis.kotatoWeekly?.finish(won);
  else void submitRecord(won);
}

function rollTier(wave=run.wave,luck=0) {
  const roll=Math.max(0,runRandom('loot')-Math.min(.14,Math.max(0,luck)*.10));
  if(wave>=8&&roll<Math.min(.18,.025+(wave-8)*.009))return 3;
  if(wave>=3&&roll<Math.min(.40,.10+wave*.013))return 2;
  if(roll<Math.min(.78,.22+wave*.022))return 1;
  return 0;
}

function weaponOfferId(id,rank=1) { return rank===1?id:100+id*4+rank-1; }
function weaponForOffer(id) {
  if(!Number.isInteger(id)||id<0||id>=1000)return null;
  const weaponId=id>=100?Math.floor((id-100)/4):id;
  const rank=id>=100?(id-100)%4+1:1;
  return weapons[weaponId]?{id:weaponId,rank}:null;
}

function stock(player) {
  const list = starterWeaponIds.filter(i=>i!==4||run.wave>=6||(!run.weekly&&save.wins)).filter(i=>i<5||weapons[i].price<29||run.wave>=5);
  const pick=list=>list[Math.floor(runRandom('loot')*list.length)];
  const existing=player?.kit.filter(slot=>list.includes(slot.id)&&slot.rank<4)??[];
  const matching = existing.length?pick(existing):null;
  const category=weapons[matching?.id??player?.kit?.[0]?.id??0].kind;
  const compatible=list.filter(id=>weapons[id].kind===category);
  // Offer a build-relevant weapon and a mix of alternatives, with stronger tiers arriving later.
  const offers=[matching&&(run.wave<3||runRandom('loot')<.58)?weaponOfferId(matching.id,matching.rank):weaponOfferId(pick(compatible),rollTier(run.wave,player?.luck)+1)];
  const remaining=list.filter(id=>id!==weaponForOffer(offers[0])?.id);
  for(let i=0;i<2;i++){
    const id=pick(remaining);remaining.splice(remaining.indexOf(id),1);
    offers.push(weaponOfferId(id,rollTier(run.wave,player?.luck)+1));
  }
  const familyA=Math.floor(runRandom('loot')*itemFamilies.length);
  const familyB=(familyA+1+Math.floor(runRandom('loot')*(itemFamilies.length-1)))%itemFamilies.length;
  for(const family of [familyA,familyB])offers.push(1000+family*4+rollTier(run.wave,player?.luck));
  return offers;
}

function offerFor(id){
  if(!Number.isInteger(id))return null;
  if(id>=1000)return items[id-1000]??null;
  const slot=weaponForOffer(id);
  return slot?weapons[slot.id]:null;
}
function priceFor(id,player){
  const offer=offerFor(id);if(!offer)return Infinity;
  const slot=weaponForOffer(id);
  const base=slot?Math.ceil(offer.price*[1,1.65,2.7,4.3][slot.rank-1]):offer.price;
  return player?.profile?.name==='Merchant'?Math.ceil(base*.75):base;
}
const roman = rank => ['I', 'II', 'III', 'IV', 'Evolved'][rank - 1];
const evolutionPrice=45;
function canEvolve(p,i){
  const slot=p.kit[i];
  return slot?.rank===4&&p.scrap>=evolutionPrice&&p.kit.filter((other,j)=>i!==j&&weapons[other.id].kind===weapons[slot.id].kind).length>=2;
}
function resale(slot){return Math.floor((slot.rank===5?weapons[slot.id].price*7:priceFor(weaponOfferId(slot.id,slot.rank)))/2);}
const itemResale = item => Math.floor(item.price / 2);
function saleCount(player,id) {
  const reserved = run.trades?.some(t=>t.from===run.team.indexOf(player) && t.item===id);
  return (player.items[id] ?? 0) - (reserved ? 1 : 0);
}

// Encode both rack positions in the existing room command slot. The host
// derives the result and cost from its current kit, never from the guest.
function forgePlan(player,code) {
  if (!Number.isInteger(code) || code<0 || code>=kitLimit*kitLimit) return null;
  const a=Math.floor(code/kitLimit), b=code%kitLimit;
  const first=player.kit[a], second=player.kit[b];
  if (!first || !second || first.id===second.id || first.rank>4 || second.rank>4) return null;
  const left=weapons[first.id], right=weapons[second.id];
  if (left.recipe || right.recipe) return null;
  const recipe=[left.kind,right.kind].sort().join('+');
  const output=forgedWeapons.find(w=>w.recipe===recipe);
  if(!output)return null;
  const rank=Math.max(first.rank,second.rank);
  return {a,b,rank,id:output.id,price:6+rank*3};
}
function kitAfterForging(player,plan) {
  const kit=player.kit.slice();
  kit[plan.a]={id:plan.id,rank:plan.rank,fireIn:0};
  kit.splice(plan.b,1);
  return kit;
}
const rerollPrice = player => isPractice()?0:4 + (player.rerolls ?? 0) * 3;
const myMarketSeat = () => online?.role==='guest'?run.team.findIndex(p=>p.peer===online.id):shopSeat;
function canTrade(seat){
  if(!run.team[seat]||run.team[seat].eliminated)return false;
  if(!online)return true;
  if(online.role==='guest')return seat===myMarketSeat();
  return seat===0||!online.peers.some(peer=>peer.id===run.team[seat]?.peer);
}
function guestsShopping(){
  return online?.role==='host'?run.team.slice(1).filter(p=>!p.eliminated&&online.peers.some(peer=>peer.id===p.peer)&&!p.marketReady):[];
}
function canEquipGear(player,id){
  if(player?.profile?.name!=='Ghost'||id<1000)return true;
  const item=items[id-1000];return item && item.stat!=='armor' && gearSlots[item.family]!=='armor';
}
function canBuy(player,id){
  if(!offerFor(id)||player.scrap<priceFor(id,player)||!canEquipGear(player,id))return false;
  if(id>=1000||player.kit.length<kitLimit)return true;
  const weapon=weaponForOffer(id);
  return weapon.rank<4&&player.kit.some(slot=>slot.id===weapon.id&&slot.rank===weapon.rank);
}

function openMarket() {
  shopSeat = 0;
  inspectedSlot = 0;
  const old=run.market;
  run.trades=[];run.lastTrade='';tradeDraft={};
  run.market = run.team.map((p,seat) => { p.rerolls = 0; p.marketReady=Boolean(p.eliminated); return stock(p).map((id,i)=>p.locks[i]&&old[seat]?.[i]!=null?old[seat][i]:id); });
  if(run.team[shopSeat]?.eliminated)shopSeat=Math.max(0,run.team.findIndex(p=>!p.eliminated));
  show('market');
}

function statSheet(p) {
  const dps = p.kit.reduce((sum,slot) => sum + weaponDamage(weapons[slot.id],slot.rank,p) / weaponCooldown(weapons[slot.id],slot.rank,p), 0);
  const stats = [
    ['Max health',Math.round(p.maxHp)], ['Base DPS',Math.round(dps)], ['Damage bonus',statValue(p,'damageBonus')],
    ['Armor',statValue(p,'armor')], ['Movement speed',Math.round(p.speed)], ['Attack speed',statValue(p,'haste')],
    ['Critical chance',statValue(p,'crit')], ['Dodge',statValue(p,'dodge')], ['Lifesteal',statValue(p,'lifesteal')],
    ['HP regen/sec',statValue(p,'regen')], ['Range',statValue(p,'range')], ['Luck',statValue(p,'luck')],
    ['Scrap gain',statValue(p,'income')], ['XP gain',statValue(p,'xp')], ['Pickup range',Math.round(p.magnet??0)],
    ['Damage dealt',Math.round(p.damageDealt??0)], ['Kills',p.kills??0], ['Pierce',p.pierce??0]
  ];
  const grid=`<div class="stat-sheet">${stats.map(([name,value])=>`<div class="stat-card"><span>${name}</span><strong>${value}</strong></div>`).join('')}</div>`;
  const chart=globalThis.kotatoCharts?.live(p)??combat16?.stats(p)??'';
  const boss=globalThis.kotatoCharts?.bossPanel(p)??'';
  return boss+(mode==='play'?chart+grid:grid+chart);
}

function bossRewardMarkup(seat){
  const reward=(run.bossRewards??[]).find(r=>r.seat===seat),item=reward&&items[reward.item];
  return item?`<div class="boss-reward" style="--rarity:${tierColors[3]}"><strong>Legendary boss reward</strong><span>${item.name} · ${item.description}</span></div>`:'';
}

function tradeMarkup(seat,editable,pending){
  if(run.team.length<2||isCompetitive())return '';
  const player=run.team[seat],ownItems=Object.keys(player.items).map(Number).filter(id=>items[id]&&player.items[id]>0);
  const targets=run.team.map((p,i)=>({p,i})).filter(({p,i})=>i!==seat&&!p.eliminated&&!p.marketReady);
  const draft=tradeDraft[seat]??{};
  const outgoing=(run.trades??[]).find(t=>t.from===seat);
  const offers=(run.trades??[]).filter(t=>t.to===seat||t.from===seat);
  const available=editable&&!outgoing&&ownItems.length&&targets.length;
  const form=available?`<div class="trade-form"><label>Item<select id="trade-item" data-trade-field="item">${ownItems.map(id=>`<option value="${id}" ${draft.item===id?'selected':''}>${items[id].name} ×${player.items[id]}</option>`).join('')}</select></label><label>Teammate<select id="trade-target" data-trade-field="to">${targets.map(({p,i})=>`<option value="${i}" ${draft.to===i?'selected':''}>P${i+1} · ${p.profile.name}</option>`).join('')}</select></label><label>Price (scrap)<input type="number" id="trade-price" data-trade-field="price" min="0" max="9999" step="1" value="${Math.max(0,Math.min(9999,draft.price??0))}"></label><button data-command="offer-trade">Offer item</button></div>`:'';
  const inbox=offers.map(t=>{const sent=t.from===seat;const other=run.team[sent?t.to:t.from];return `<div class="trade-card"><span>${sent?'To':'From'} P${(sent?t.to:t.from)+1} · ${other.profile.name}</span><strong>${items[t.item].name} · ${t.price?t.price+' scrap':'Gift'}</strong><div class="actions">${sent?`<button data-trade-action="trade-cancel" data-slot="${t.id}" ${!editable||pending?'disabled':''}>Cancel</button>`:`<button class="primary" data-trade-action="trade-accept" data-slot="${t.id}" ${!editable||pending||player.scrap<t.price?'disabled':''}>Accept</button><button data-trade-action="trade-decline" data-slot="${t.id}" ${!editable||pending?'disabled':''}>Decline</button>`}</div></div>`;}).join('');
  return `<section class="trade-inbox"><div class="eyebrow">TEAM ITEM TRADING</div>${form}${inbox||(!available?'<p class="record">Buy an item and wait for a teammate who is still shopping to make an offer.</p>':'')}${run.lastTrade?`<small class="record">${safe(run.lastTrade)}</small>`:''}</section>`;
}

function teamTrade(seat,command){
  if(mode!=='market'||isCompetitive())return false;
  const p=run.team[seat];
  if(!p||p.eliminated||p.marketReady)return false;
  run.trades??=[];
  if(command.op==='trade-offer'){
    const item=items[command.slot],target=run.team[command.to];
    if(!item||!Number.isInteger(command.slot)||!Number.isInteger(command.to)||command.to===seat||!target||!canEquipGear(target,1000+item.id)||target.eliminated||target.marketReady||!Number.isInteger(command.price)||command.price<0||command.price>9999||!(p.items[item.id]>0)||run.trades.some(t=>t.from===seat))return false;
    run.tradeSerial=(run.tradeSerial??0)+1;
    run.trades.push({id:run.tradeSerial,from:seat,to:command.to,item:item.id,price:command.price});
    run.lastTrade=`${p.profile.name} offered ${item.name}.`;
  }else{
    const index=run.trades.findIndex(t=>t.id===command.slot),t=run.trades[index];
    if(!t)return false;
    if(command.op==='trade-accept'){
      const donor=run.team[t.from],item=items[t.item];
      if(t.to!==seat||!donor||donor.eliminated||donor.marketReady||!item||!canEquipGear(p,1000+item.id)||p.scrap<t.price||!removeItem(donor,item))return false;
      p.scrap-=t.price;donor.scrap+=t.price;applyItem(p,item);
      run.lastTrade=`${donor.profile.name} traded ${item.name} to ${p.profile.name}.`;
    }else if(command.op==='trade-cancel'&&t.from===seat)run.lastTrade='Trade offer cancelled.';
    else if(command.op==='trade-decline'&&t.to===seat)run.lastTrade='Trade offer declined.';
    else return false;
    run.trades.splice(index,1);
  }
  renderMarket();hud();return true;
}

function gearIcon(kind, index) {
  return `<canvas class="gear-icon" data-art="${kind}" data-index="${index}" width="160" height="160" aria-hidden="true"></canvas>`;
}

function weaponIcon(slot) {
  return `<canvas class="gun-icon" data-weapon-portrait="${slot.id}" data-rank="${slot.rank}" width="240" height="160" aria-hidden="true"></canvas>`;
}

function scrapPrice(amount) {
  return `<span class="scrap-value"><i aria-hidden="true"></i>${amount}<span class="sr-only"> scrap</span></span>`;
}

function breakHeader(title, player, reroll, disabled) {
  const shop = mode === 'market';
  const cost = shop ? rerollPrice(player) : upgradePrice(player);
  const exit = online?.role === 'guest' ? '<button class="exit-room" data-command="title">Leave room</button>' : isPractice()?'<button class="exit-room" data-command="title">End practice</button>':'';
  return `<div class="break-head">
    <div><span class="wave-cleared">${isPractice()?'Training wave '+(run.wave+1):'Wave '+(run.wave+1)+' cleared'}</span><h2>${title}</h2></div>
    <div class="break-funds">${scrapPrice(player.scrap)}<span aria-hidden="true">Scrap</span></div>
    <button class="roll-button" ${reroll} ${disabled || player.scrap < cost ? 'disabled' : ''}>
      <span aria-hidden="true">↻</span> Reroll ${scrapPrice(cost)}
    </button>${exit}
  </div>`;
}

function playerSheet(player) {
  const profile = Math.max(0, classes.findIndex(c => c.name === player.profile.name));
  const combo = synergyFor(player).label;
  return `<aside class="player-sheet">
    <div class="player-id"><canvas data-portrait="${profile}" data-avatar-seat="${run.team.indexOf(player)}" width="170" height="170" aria-hidden="true"></canvas>
      <div><strong>${classes[profile].name}</strong><span>Level ${run.level}</span></div>
    </div>
    ${combo ? `<div class="combo-bonus">${combo}</div>` : ''}
    ${statSheet(player)}
  </aside>`;
}

function drawBreakArt() {
  drawPortraits();
  for (const canvas of panel.querySelectorAll('[data-art]')) {
    drawGearArt(canvas, canvas.dataset.art, Number(canvas.dataset.index));
  }
}

function weaponDemo(slot) {
  return `<canvas class="weapon-demo" data-demo="${slot.id}" data-rank="${slot.rank}" width="420" height="190" aria-hidden="true"></canvas>`;
}

function weaponComparison(player,slot,projected) {
  const current=player.kit[inspectedSlot];
  const offer=weapons[slot.id], equipped=weapons[current.id];
  const damage=weaponDamage(offer,slot.rank,player,projected)-weaponDamage(equipped,current.rank,player);
  const delay=Number((weaponCooldown(offer,slot.rank,player,projected)-weaponCooldown(equipped,current.rank,player)).toFixed(2));
  const range=Math.round(offer.range*player.range)-Math.round(equipped.range*player.range);
  const diff=(value,label,better=value>0)=>!value?'':`<span class="${better?'gain':'short'}">${value>0?'+':''}${value}${label}</span>`;
  return `<div class="compare-stats">${diff(damage,' dmg')+diff(delay,'s',delay<0)+diff(range,' range') || '<span>Same stats</span>'}</div>`;
}

function offerCard(player, id, index, editable) {
  const offer = offerFor(id);
  if (!offer) return '<div class="sold-card"><span>Sold</span></div>';
  const slot = weaponForOffer(id);
  const tier = slot ? slot.rank - 1 : offer.rank;
  const locked = Boolean(player.locks[index]);
  const affordable = player.scrap >= priceFor(id,player);
  const full = slot && player.kit.length === kitLimit;
  const canFuse = full && slot.rank < 4 && player.kit.some(s => s.id === slot.id && s.rank === slot.rank);
  const name = slot ? `${offer.name} ${roman(slot.rank)}` : itemFamilies[offer.family][0];
  const label = !canEquipGear(player,id)?'No armor':full && !canFuse ? 'Full' : canFuse ? 'Fuse' : 'Buy';
  const preview=canFuse ? {...slot,rank:slot.rank+1} : slot;
  const projected=slot && !full ? synergyFor({...player,kit:[...player.kit,slot]}) : synergyFor(player);
  const effect = slot ? `<b class="offer-damage">${canFuse?'After fusion · ':''}${weaponDamage(offer,preview.rank,player,projected)} damage · ${weaponCooldown(offer,preview.rank,player,projected).toFixed(2)}s</b>
    ${weaponComparison(player,preview,projected)}<small>${offer.description}</small>` :
    `<b>${statLabel(offer.stat,offer.value)}</b>${offer.down ? `<b class="penalty">${statLabel(offer.down,offer.penalty)}</b>` : ''}`;
  return `<article class="goods-card" style="--rarity:${tierColors[tier]}">
    <div class="goods-top"><span class="rarity">${tiers[tier]}</span>
      <button class="lock" aria-label="${locked?'Unlock':'Lock'} ${name}" aria-pressed="${locked}" data-market="lock" data-slot="${index}" ${editable?'':'disabled'}><i aria-hidden="true"></i></button>
    </div>
    <div class="shop-art">${slot ? weaponDemo(slot) : gearIcon('item',offer.family)}</div>
    <div class="goods-info"><strong>${name}</strong>${effect}</div>
    <button class="buy" data-market="buy" data-slot="${index}" ${editable && canBuy(player,id)?'':'disabled'}>
      ${label} <span class="${affordable?'':'short'}">${scrapPrice(priceFor(id,player))}</span>
    </button>
  </article>`;
}

let inspectedSlot = 0;
const legacyMarket=()=>online?.role==='guest' && online.schema<6;
function forgeMarkup(player,editable) {
  if(legacyMarket())return '<small class="forge-help">Ask the host to update Kotato to enable forging and item sales.</small>';
  const first=player.kit[inspectedSlot];
  if (first.rank>4 || weapons[first.id].recipe) return '';
  const plans=player.kit.map((other,index)=>{
    const code=inspectedSlot*kitLimit+index;
    const plan=forgePlan(player,code);
    if(!plan)return '';
    const output=weapons[plan.id];
    const projected=synergyFor({...player,kit:kitAfterForging(player,plan)});
    return `<div class="forge-plan">
      ${weaponDemo(plan)}
      <div><small>+ #${index+1} ${weapons[other.id].name} ${roman(other.rank)}</small>
        <strong>${output.name} ${roman(plan.rank)}</strong>
        <small>${weaponDamage(output,plan.rank,player,projected)} dmg · ${weaponCooldown(output,plan.rank,player,projected).toFixed(2)}s · ${Math.round(output.range*player.range)} range</small>
        <small>${output.description}</small></div>
      <button data-market="combine" data-slot="${code}" ${editable && player.scrap>=plan.price?'':'disabled'}>Combine ${scrapPrice(plan.price)}</button>
    </div>`;
  }).join('');
  if(!plans)return '<small class="forge-help">Fuse matching pairs or combine two different weapons at the forge.</small>';
  return `<h3>Forge · ${weapons[first.id].name} ${roman(first.rank)}</h3>
    <small class="forge-help">Combine consumes both weapons and keeps the higher tier.</small>
    <div class="forge-list">${plans}</div>`;
}
function weaponRack(player, editable) {
  const slot = player.kit[inspectedSlot];
  const weapon = weapons[slot.id];
  const fuse = slot.rank < 4 && player.kit.some((s, i) => i !== inspectedSlot && s.id === slot.id && s.rank === slot.rank);
  const slots = Array.from({length:kitLimit}, (_,i) => {
    const equipped = player.kit[i];
    if (!equipped) return '<div class="rack-empty" aria-label="Empty slot">+</div>';
    return `<button class="rack-slot" style="--rarity:${tierColors[equipped.rank - 1]}" data-inspect="${i}" aria-pressed="${i === inspectedSlot}" aria-label="${weapons[equipped.id].name} ${roman(equipped.rank)}">
      ${weaponIcon(equipped)}<small>${equipped.rank === 5 ? '★' : roman(equipped.rank)}</small>
    </button>`;
  }).join('');
  const actions = `${fuse?`<button data-market="fuse" data-slot="${inspectedSlot}" ${editable?'':'disabled'}>Fuse ↑</button>`:''}
    ${slot.rank===4?`<button data-market="evolve" data-slot="${inspectedSlot}" ${editable && canEvolve(player,inspectedSlot)?'':'disabled'}>Evolve ${scrapPrice(evolutionPrice)}</button>`:''}
    <button data-market="sell" data-slot="${inspectedSlot}" ${editable && player.kit.length>1?'':'disabled'}>Sell +${scrapPrice(resale(slot))}</button>`;
  const owned = Object.entries(player.items).map(([id,count]) => {
    const item = items[id];
    const available = saleCount(player,item.id)>0;
    return `<div class="owned-gear" style="--rarity:${tierColors[item.rank]}">${gearIcon('item',item.family)}
      <div>${item.name} ×${count}<small>${item.description}</small></div>
      <button data-market="sell-item" data-slot="${item.id}" ${editable && available && !legacyMarket()?'':'disabled'}>${available?'Sell +'+scrapPrice(itemResale(item)):'In trade'}</button></div>`;
  }).join('');
  return `<section class="weapon-rack">
    <h3>Weapons <span>${player.kit.length} / ${kitLimit}</span></h3>
    <div class="rack-slots">${slots}</div>
    <div class="inspect-weapon">
      ${weaponDemo(slot)}
      <div><strong>${weapon.name} ${roman(slot.rank)}</strong><small>${weaponDamage(weapon,slot.rank,player)} damage · ${weaponCooldown(weapon,slot.rank,player).toFixed(2)}s · ${Math.round(weapon.range*player.range)} range</small>
        <small>${weapon.description}</small>
        ${globalThis.kotatoForge?.inspect(player,slot)??(slot.rank===4 ? `<small>Evolution requires three weapons of this type and ${evolutionPrice} scrap.</small>` : '')}
      </div>
      <div class="rack-actions">${actions}</div>
    </div>
    ${owned?`<h3>Items</h3><div class="owned-items">${owned}</div>`:''}
    ${forgeMarkup(player,editable)}
  </section>`;
}

function renderMarket() {
  const isGuest = online?.role === 'guest';
  const own = Math.max(0, myMarketSeat());
  const watching = isGuest && run.team[own].eliminated;
  const seat = watching ? Math.max(0,run.team.findIndex(p=>!p.eliminated)) : own;
  const player = run.team[seat];
  if (!player) return;
  const offers = run.market[seat] ?? [];
  inspectedSlot = minmax(inspectedSlot, 0, player.kit.length - 1);
  const equipped = player.kit[inspectedSlot];
  const pending = Boolean(isGuest && online.command);
  const editable = !watching && canTrade(seat) && !player.marketReady && !pending;
  const tabs = !isGuest && run.team.length > 1 ? `<div class="market-nav">${run.team.map((p, i) => `<button data-seat="${i}" aria-pressed="${i === seat}">P${i + 1} · ${safe(p.profile.name)}${p.marketReady?' ✓':''}</button>`).join('')}</div>` : '';
  const waiting = guestsShopping();
  const ready = isGuest
    ? `<button class="primary" data-market="market-ready" data-slot="${globalThis.kotatoBossPractice?.readySlot()??0}" ${pending||watching?'disabled':''}>${watching?'Spectating':player.marketReady?'Ready ✓ · Edit shop':'Ready for next wave'}</button>`
    : `<button class="primary" data-command="next" ${waiting.length?'disabled':''}>${waiting.length?`Waiting for ${waiting.length}`:isPractice()?`Train on wave ${run.wave+1} →`:`Start wave ${run.wave + 2} →`}</button>`;
  const message = watching ? `Spectating P${seat+1} · ${safe(player.nickname||player.profile.name)}` : pending ? 'Confirming with host…' : player.eliminated ? 'You are spectating.' : !canTrade(seat) ? 'This player is shopping on their device.' : '';
  panel.innerHTML = `<div class="intermission shop">
    <div class="choices">
      ${breakHeader('Shop',player,'data-market="reroll" data-slot="0"',!editable || offers.every((_,i)=>player.locks[i]))}
      ${isPractice()?globalThis.kotatoPractice?.courseCard()??'':''}
      ${isPractice()?globalThis.kotatoBossPractice?.card()??'':''}
      ${tabs}${bossRewardMarkup(seat)}${isPractice()?globalThis.kotatoWorld?.bench(player,editable)??'':''}
      ${message ? `<p class="record" role="status">${message}</p>` : ''}
      <div class="compare-label">Compared with <strong>${weapons[equipped.id].name} ${roman(equipped.rank)}</strong> · Select a slot below to change</div>
      <div class="goods">${offers.map((id,i)=>offerCard(player,id,i,editable)).join('')}</div>
      ${weaponRack(player,editable)}
      ${watching?'':tradeMarkup(seat,editable,pending)}
    </div>
    ${playerSheet(player)}
    <div class="proceed">${nextWavePreview()}${ready}</div>
  </div>`;
  drawBreakArt();
  if(isPractice())globalThis.kotatoBossPractice?.paint();
}

function synergyFor(p) {
  const types=p.kit.map(slot=>weapons[slot.id].kind);
  const same=['gun','magic','axe'].find(kind=>types.filter(t=>t===kind).length>=3);
  const families=new Map();
  for(const [id,count] of Object.entries(p.items))families.set(items[id].family,(families.get(items[id].family)??0)+count);
  const sets=[...families.values()].filter(count=>count>=3).length;
  const heavy=types.filter(t=>t==='gun').length>=2&&types.filter(t=>t==='axe').length>=2;
  const arc=types.filter(t=>t==='magic').length>=2&&types.filter(t=>t==='gun').length>=2;
  const hybrid=types.filter(t=>t==='magic').length>=2&&types.filter(t=>t==='axe').length>=2;
  const bonus=heavy||arc||hybrid;
  return {damage:(same?1.18:1)*(bonus?1.12:1),haste:1+Math.min(.32,sets*.08)+(arc ? .10 : 0),label:[same?`${same.toUpperCase()} set +18% damage`:'',bonus?`${heavy?'Siege':arc?'Spellfire':'Runeblade'} combo +12% damage${arc?' · +10% haste':''}`:'',sets?`${sets} item set${sets>1?'s':''} · haste`:'' ].filter(Boolean).join(' · ')};
}

function adjustStat(p,stat,delta){
  if(stat==='armor'&&p.profile.name==='Ghost')return;
  p.rawStats??={};
  const raw=(p.rawStats[stat]??p[stat]??0)+delta;
  p.rawStats[stat]=raw;
  const bounds={maxHp:[8,Infinity],haste:[.3,Infinity],speed:[100,Infinity],crit:[0,.85],dodge:[0,.65],lifesteal:[0,.65],luck:[0,2],range:[.2,Infinity],income:[.15,Infinity],xp:[.2,Infinity],magnet:[20,Infinity]};
  p[stat]=bounds[stat]?minmax(raw,...bounds[stat]):raw;
  if(stat==='maxHp')p.hp=Math.min(p.hp,p.maxHp);
}

function applyItem(p,item) {
  if(!canEquipGear(p,item.id+1000))return;
  p.items[item.id]=(p.items[item.id]??0)+1;
  adjustStat(p,item.stat,item.value);
  if(item.down)adjustStat(p,item.down,item.penalty);
}

function removeItem(p,item){
  if(!(p.items[item.id]>0))return false;
  if(--p.items[item.id]===0)delete p.items[item.id];
  adjustStat(p,item.stat,-item.value);
  if(item.down)adjustStat(p,item.down,-item.penalty);
  return true;
}

function trade(seat, op, i) {
  if (mode !== 'market' || !Number.isInteger(i)) return false;
  const p = run.team[seat];
  if (!p||p.eliminated) return false;
  if(op==='market-ready'){p.marketReady=!p.marketReady;p.readyBoss=isPractice()?i:0;if(p.marketReady)run.trades=(run.trades??[]).filter(t=>t.from!==seat&&t.to!==seat);renderMarket();return true;}
  if(p.marketReady)return false;
  const slot = p.kit[i];
  if (op === 'train-weapon' && isPractice()) {
    if(!globalThis.kotatoWorld?.equip(p,i))return false;
  } else if (op === 'buy') {
    const id = run.market[seat][i];
    if (!canBuy(p,id)) return false;
    p.scrap -= priceFor(id,p);
    if(id>=1000)applyItem(p,items[id-1000]);
    else {
      const purchased=weaponForOffer(id);
      if(p.kit.length<kitLimit)p.kit.push({...purchased,fireIn:0});
      else p.kit.find(slot=>slot.id===purchased.id&&slot.rank===purchased.rank).rank++;
    }
    run.market[seat][i] = null;
    p.locks[i]=false;
  } else if (op === 'sell-item') {
    const item=items[i];
    if(!item || saleCount(p,i)<=0 || !removeItem(p,item))return false;
    p.scrap+=itemResale(item);
  } else if (op === 'combine') {
    const plan=forgePlan(p,i);
    if(!plan || p.scrap<plan.price)return false;
    p.scrap-=plan.price;
    p.kit=kitAfterForging(p,plan);
    if(seat===myMarketSeat())inspectedSlot=plan.a-Number(plan.b<plan.a);
  } else if (op === 'sell' && slot && p.kit.length > 1) {
    p.kit.splice(i, 1);
    p.scrap += resale(slot);
  } else if (op === 'fuse' && slot && slot.rank < 4) {
    const j = p.kit.findIndex((item, index) => index !== i && item.id === slot.id && item.rank === slot.rank);
    if (j < 0) return false;
    slot.rank++;
    p.kit.splice(j, 1);
  } else if(op==='evolve'&&canEvolve(p,i)){
    p.scrap-=evolutionPrice;slot.rank=5;
    globalThis.kotatoForge?.evolve(p,seat,i);
  } else if(op==='lock'&&run.market[seat][i]!=null) {
    p.locks[i]=!p.locks[i];
  } else if (op === 'reroll' && p.scrap >= rerollPrice(p) && run.market[seat].some((_,i)=>!p.locks[i])) {
    p.scrap -= rerollPrice(p);
    p.rerolls++;
    run.market[seat] = stock(p).map((id,i)=>p.locks[i]?run.market[seat][i]:id);
  } else return false;
  renderMarket();
  hud();
  return true;
}

function particles(x, y, color, count, force) {
  if (!save.effects) count = Math.min(count, 2);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * fullCircle;
    const speed = (Math.random() * .8 + .2) * force;
    run.particles.push({ x, y, dx: Math.cos(a) * speed, dy: Math.sin(a) * speed, color, life: .18 + Math.random() * .3 });
  }
}

function createProps(){
  const map=run.config.map??0,wave=run.wave??0;
  let state=((map+1)*2137+(wave+1)*761)>>>0;
  const rng=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const props=[];
  const count=map===1?22:map===2?17:19;
  for(let attempt=0;attempt<count*8&&props.length<count;attempt++){
    const x=150+rng()*(world.w-300),y=130+rng()*(world.h-260);
    if(run.team.some(p=>distance(p,{x,y})<155)||props.some(prop=>distance(prop,{x,y})<95))continue;
    const kind=rng()<(map===1?.65:.40)?'barrel':'crate',r=kind==='barrel'?18:22;
    const hp=kind==='barrel'?9+Math.floor(wave*.5):16+wave;
    props.push({id:`prop-${wave}-${props.length}`,x,y,r,hp,maxHp:hp,kind,angle:(rng()-.5)*.28,hit:0});
  }
  return props;
}

function blastEffect({x,y},radius,color){
  run.effects.push({type:'explosion',x,y,radius,life:.4,color});
  run.scorches??=[];
  run.scorches.push({x,y,radius,life:6,color});
  if(run.scorches.length>14)run.scorches.shift();
}

function damageProp(prop,damage,owner,weaponId){
  if(prop.hp<=0)return;
  prop.hp=Math.max(0,prop.hp-damage);prop.hit=.14;
  const color=prop.kind==='barrel'?'#f1a863':'#ac9373';
  if(prop.hp>0){particles(prop.x,prop.y,color,4,85);return;}
  if(prop.kind==='barrel'){
    const radius=126;
    const force=30+run.wave*3;
    blastEffect(prop,radius,'#ffb25d');
    particles(prop.x,prop.y,'#ffbc6a',25,245);
    for(const enemy of [...run.enemies]){
      if(enemy.hp>0&&distance(enemy,prop)<radius+enemy.r){hitEnemy(enemy,Math.round(force*(enemy.boss?.65:1)),owner,false,weaponId);if(!enemy.boss&&enemy.hp>0){const a=Math.atan2(enemy.y-prop.y,enemy.x-prop.x);move(enemy,Math.cos(a)*42,Math.sin(a)*42);}}
    }
    for(const other of run.props??[])if(other!==prop&&other.hp>0&&distance(other,prop)<radius)damageProp(other,force,owner,weaponId);
    if(!owner)for(const p of run.team)if(p.hp>0&&distance(p,prop)<radius*.68)hurtPlayer(p,8+run.wave*.3);
  }else{
    run.effects.push({type:'death',x:prop.x,y:prop.y,radius:prop.r,life:.48,color,variant:'crate'});
    particles(prop.x,prop.y,color,14,170);
  }
}

// One unmistakable new species arrives on every campaign wave, while creatures
// introduced earlier continue to appear in later mixed packs.
const waveIntroductions=[
  ['crawler','Crawler','Large-eyed little quarry scavengers swarm on foot.'],
  ['runner','Quickfoot','Fast hunters chase down moving fighters.'],
  ['brute','Rock Brute','Heavy bodies take more hits and hit harder.'],
  ['shooter','Needleback','Ranged creatures strafe and fire needle bolts.'],
  ['warden','Sump Warden','A boss unleashes rings and fans of projectiles.'],
  ['splitter','The Splitter','Breaks into two smaller, faster offspring when killed.'],
  ['charger','Horn Charger','A horned elite rushes forward to trample fighters.'],
  ['burrower','The Burrower','Tunnels under shots and lunges up from the ground.'],
  ['bulwark','Shieldback','An armored elite refreshes its protective shell.'],
  ['hive','Cinder Hive','A boss summons helpers while firing radial barrages.'],
  ['shaman','Root Shaman','A support elite heals nearby monsters.'],
  ['spitter','Acid Spitter','A ranged elite fans out seven bolts.'],
  ['stalker','Briar Stalker','A swift flanker weaves around the edge of the group.'],
  ['detonator','Volatile Pod','Detonates at close range and sets off neighboring pods.'],
  ['titan','Gravel Titan','A stone boss mixes heavy charges with piercing volleys.'],
  ['leech','Sump Leech','A biting predator restores its own health on contact.'],
  ['sentinel','Spine Sentinel','A planted shooter alternates needles and radial fire.'],
  ['wisp','Pale Wisp','A floating hunter fires slow-inducing energy orbs.'],
  ['broodling','Brood Mother','A large monster summons little hunters at marked locations.'],
  ['maw','Quarry Maw','The final boss alternates dense rings and focused volleys.'],
].map(([type,name,description])=>({type,name,description}));
const guideSpecies=[
  ...waveIntroductions.map((entry,index)=>({...entry,wave:index+1})),
  ...(combat16?.arrivals??[])
].sort((a,b)=>a.wave-b.wave);
const bossTypes=['warden','hive','titan','maw'];
const bossMoves=[
  'A second, slower ring closes the gaps between bolts.',
  'Flanking hunters join the attack as the hive sprays venom.',
  'Rockfalls target your last position before each charge.',
  'Alternating spiral volleys bend toward the edges of the arena.'
];
const monsterSpecs={
  ...combat16?.specs,
  crawler:{r:16,hp:11,speed:151,weight:10},
  runner:{r:13,hp:8,speed:194,weight:7,runner:true},
  brute:{r:25,hp:27,speed:113,weight:5,brute:true},
  shooter:{r:16,hp:12,speed:140,weight:4,shooter:true,volley:2.1},
  splitter:{r:18,hp:16,speed:147,weight:4,splitter:true},
  charger:{r:25,hp:47,speed:129,weight:2,brute:true,eliteType:'charger',volley:2.8},
  burrower:{r:19,hp:29,speed:126,weight:4,volley:3.4},
  bulwark:{r:28,hp:64,speed:102,weight:2,brute:true,eliteType:'bulwark',volley:4},
  shaman:{r:24,hp:48,speed:118,weight:2,brute:true,eliteType:'shaman',volley:3.4},
  spitter:{r:22,hp:46,speed:126,weight:2,brute:true,eliteType:'spitter',shooter:true,volley:2.3},
  stalker:{r:15,hp:17,speed:205,weight:5,runner:true},
  detonator:{r:22,hp:24,speed:154,weight:3},
  leech:{r:20,hp:32,speed:175,weight:4},
  sentinel:{r:23,hp:37,speed:99,weight:3,shooter:true,volley:2.6},
  wisp:{r:14,hp:19,speed:184,weight:4,shooter:true,volley:1.8},
  broodling:{r:29,hp:46,speed:110,weight:2,brute:true,volley:4.5},
};

function waveEventFor(wave,config=run?.config??options){
  if(!isSurvival(config))return null;
  const stage=wave%20+1;
  if([4,11,18].includes(stage))return {kind:'swarm',title:'Swarm',hint:'Swarm · Dodge the packs'};
  if([7,13,19].includes(stage))return {kind:'quake',title:'Survival',hint:'Survive the cave-in · Stay mobile'};
  if(stage===15)return {kind:'twin',title:'Double boss',hint:'Double boss · Defeat both'};
  return null;
}

function waveIntro(wave=run.wave,config=run.config){
  const intro=waveIntroductions[isRaid(config)?(wave%4+1)*5-1:wave%waveIntroductions.length];
  const bossIndex=bossTypes.indexOf(intro.type);
  return bossIndex<0?intro:{...intro,bossIndex};
}

function normalSpawnTypes(wave=run.wave,config=run.config){
  const end=isRaid(config)?Math.min(20,(wave+1)*5):Math.min(20,wave+1);
  return guideSpecies.filter(e=>e.wave<=end&&monsterSpecs[e.type]).map(e=>e.type);
}

function spawnSpecies(){
  const intro=waveIntro();
  const pending=run.warnings.some(w=>w.type===intro.type);
  if(monsterSpecs[intro.type]&&run.introSpawnWave!==run.wave&&!pending)return intro.type;
  const debut=combat16?.arrivals.find(a=>a.wave===run.wave+1);
  const debutDue=debut&&isSurvival()&&run.specialDebut!==run.wave&&!run.warnings.some(w=>w.type===debut.type);
  if(debutDue&&monsterSpecs[debut.type].unique)return debut.type;
  if(monsterSpecs[intro.type]&&runRandom()<.29)return intro.type;
  if(debutDue)return debut.type;
  // Only one of each specialist may be active, including pending X marks.
  const eligible=normalSpawnTypes().filter(type=>!monsterSpecs[type].unique||
    !(run.warnings.some(w=>w.type===type)||run.enemies.some(e=>e.type===type&&e.hp>0)));
  let roll=runRandom()*eligible.reduce((sum,type)=>sum+monsterSpecs[type].weight,0);
  return eligible.find(type=>(roll-=monsterSpecs[type].weight)<=0)??eligible[0]??'crawler';
}

function spawnRadius(type){return monsterSpecs[type]?.r??41;}

function safeSpawn(point,r,preview=true,ignore=null){
  if(point.x<r+32||point.y<r+32||point.x>world.w-r-32||point.y>world.h-r-32)return false;
  const clearance=preview?Math.max(170,r+115):r+23;
  if(run.team.some(p=>p.hp>0&&distance(p,point)<clearance+p.r))return false;
  if((run.props??[]).some(prop=>prop.hp>0&&distance(prop,point)<r+prop.r+12))return false;
  if(run.enemies.some(e=>e.hp>0&&distance(e,point)<r+e.r+8))return false;
  return !preview||!run.warnings.some(w=>w!==ignore&&distance(w,point)<r+(w.r??16)+15);
}

function findSpawnPoint(type,preferred=null,ignore=null){
  const party=run.team.filter(p=>p.hp>0),r=spawnRadius(type);
  if(!party.length)return null;
  const anchor=preferred??party[Math.floor(runRandom()*party.length)];
  if(preferred&&safeSpawn(preferred,r,true,ignore))return {x:preferred.x,y:preferred.y};
  // Choose points in the fighters' vicinity, with a whole-map fallback when crowded.
  for(let i=0;i<64;i++){
    const a=runRandom()*fullCircle;
    const range=preferred?75+runRandom()*200:190+runRandom()*230;
    const point=i<40?{x:anchor.x+Math.cos(a)*range,y:anchor.y+Math.sin(a)*range}:
      {x:r+40+runRandom()*(world.w-2*(r+40)),y:r+40+runRandom()*(world.h-2*(r+40))};
    if(safeSpawn(point,r,true,ignore))return point;
  }
  return null;
}

function queueSlime(requested=null,preferred=null){
  const type=requested??spawnSpecies(),bossIndex=bossTypes.indexOf(type);
  if(run.warnings.length>=(bossIndex>=0?34:30))return false;
  const point=findSpawnPoint(type,preferred);
  if(!point)return false;
  const duration=bossIndex>=0?1.1:.85+runRandom()*.22;
  run.warnings.push({id:++run.serial,...point,r:spawnRadius(type),type,time:duration,duration,...(bossIndex>=0?{bossIndex}:{})});
  return true;
}

// Zero-based waves. Give new kits three waves to get going, hit full
// pressure at the Hive, then taper to a fixed ceiling at the Maw.
function wavePressure(wave,survival,difficulty=1){
  if(!survival||difficulty===0)return 0;
  return minmax(wave-2,0,7)/7+minmax(wave-9,0,10)*.05;
}

function queuePack(amount,flank){
  // During surges, two hunters close in from opposite sides. They use
  // ordinary slots, full X marks and the same spawn clearance checks.
  if(flank&&amount>=4){
    const party=run.team.filter(p=>p.hp>0);
    if(!party.length)return;
    const p=party[Math.floor(runRandom()*party.length)],a=runRandom()*fullCircle;
    const dx=Math.cos(a)*310,dy=Math.sin(a)*310;
    const hunter=run.wave>=12?'stalker':run.wave>=6?'charger':'runner';
    queueSlime('runner',{x:p.x-dx,y:p.y-dy});
    queueSlime(hunter,{x:p.x+dx,y:p.y+dy});
    amount-=2;
  }
  for(let i=0;i<amount;i++)queueSlime();
}

function monsterHealth(type,wave,players,hpScale,survival,raid,difficulty=1){
  const pressure=wavePressure(wave,survival,difficulty);
  // Let everyone build a kit before the first boss. Pressure rises fastest
  // between the first two bosses, then tapers as the mixed packs get denser.
  if(bossTypes.includes(type)){
    const bossScale=survival?1+minmax(wave-4,0,7)*.25:1;
    return Math.round((raid?540+wave*350:(350+wave*105)*bossScale)*(1+(players-1)*.52)*hpScale*(1+.38*pressure));
  }
  const spec=monsterSpecs[type]??monsterSpecs.crawler;
  if(raid)wave=wave*3+3;
  const growth=survival?minmax(wave-2,0,8)+.2*Math.max(0,wave-10):0;
  const toughness=wave*2.6+wave*wave*.105+2*growth*growth;
  const partyScale=1+(players-1)*.4*Math.min(1,growth*.2);
  return Math.round((spec.hp+toughness*(spec.eliteType?1.65:1))*hpScale*partyScale*(1+.18*pressure));
}

function bossHealthShare(event,boss,twin=false){
  return boss&&event?.kind==='twin' ? (twin ? .42 : .72) : 1;
}

function spawnSlime(warning){
  const type=warning.type??spawnSpecies(),bossIndex=bossTypes.indexOf(type),boss=bossIndex>=0;
  if(!boss&&run.enemies.length>=140)return false;
  const tuning=difficulties[run.config.difficulty];
  const wave=isRaid()?run.wave*3+3:run.wave;
  const spec=monsterSpecs[type]??monsterSpecs.crawler;
  const r=spawnRadius(type),x=warning.x,y=warning.y;
  const survival=isSurvival();
  const pace=survival?Math.min(75,wave*6):Math.min(68,wave*2.6);
  const elite=Boolean(spec.eliteType);
  const share=bossHealthShare(run.waveEvent,boss,warning.twin);
  const rules=run.config.privateRules;
  const pressure=wavePressure(run.wave,survival,run.config.difficulty);
  const hp=monsterHealth(type,run.wave,run.team.length,tuning.hp*share*((rules?.health??100)/100),survival,isRaid(),run.config.difficulty);
  const baseSpeed=boss?[104,96,126,112][bossIndex]:spec.speed+pace+runRandom()*12;
  const hardcoreSpeed=runMode()==='hardcore'?1.09+run.wave*.008:1;
  const speed=baseSpeed*tuning.speed*hardcoreSpeed*((rules?.speed??100)/100)*(1+(boss ? .23 : .248)*pressure);
  const enemy={id:++run.serial,type,x,y,r,hp,maxHp:hp,speed,hit:0,seed:runRandom()*fullCircle,
    brute:boss||Boolean(spec.brute),runner:Boolean(spec.runner),elite:!boss&&elite,shooter:!boss&&Boolean(spec.shooter),splitter:!boss&&Boolean(spec.splitter),eliteType:boss?null:spec.eliteType??null,
    eliteShield:type==='bulwark'?Math.ceil(hp*.24):0,face:0,volley:boss?1.8:1.15+runRandom()*1.2,sprint:0,spawnMark:.4,spawnX:x,spawnY:y};
  if(type==='burrower')enemy.eliteShield=Math.ceil(hp*.12);
  if(type==='detonator')enemy.fuse=-1;
  // Keep each species' debut unmutated so its normal silhouette is learnable.
  if(survival&&wave>=5&&!boss&&!elite&&type!=='detonator'&&type!==waveIntro().type){
    const mutations=wave>=11?['armor','poison','explosive']:wave>=8?['armor','poison']:['armor'];
    if(enemy.seed/fullCircle<Math.min(.16,.07+.006*(wave-5))){
      enemy.mutation=mutations[enemy.id%mutations.length];
      if(enemy.mutation==='armor')enemy.eliteShield=Math.ceil(hp*.32);
    }
  }
  if(boss){
    Object.assign(enemy,{boss:true,bossIndex});
    globalThis.kotatoCharts?.bossStart(type,true);
    if(warning.twin)run.twinPending=false;
    else run.bossPending=false;
    $('alert').textContent=waveIntroductions.find(intro=>intro.type===type).name.toUpperCase();
    $('alert').hidden=false;alertLeft=2.5;
  }
  if(combat16){
    combat16.decorate(enemy,warning,wave,survival);
    if(combat16.arrivals.some(a=>a.type===type&&a.wave===run.wave+1))run.specialDebut=run.wave;
  }
  globalThis.kotatoWorld?.onSpawn(enemy);
  run.enemies.push(enemy);
  if(type===waveIntro().type)run.introSpawnWave=run.wave;
  return true;
}

function direction(i) {
  if (online?.role === 'host' && i > 0) {
    const peer = online.peers.find(peer => peer.id === run.team[i].peer);
    if (!peer || performance.now() - online.lastSeen > 1000) return [0, 0];
    const length = Math.max(1, Math.hypot(peer.x, peer.y));
    return [peer.x / length, peer.y / length];
  }
  const solo = Boolean(online) || run.team.length === 1;
  const input = sticks[i];
  const pad = globalThis.kotatoPrefs?.pad(i);
  const has = (key, arrow) => (i === 0 && keys.has(key)) || ((solo || i === 1) && keys.has(arrow));
  const x = Number(has('KeyD', 'ArrowRight')) - Number(has('KeyA', 'ArrowLeft')) + input.x + (pad?.[0]||0);
  const y = Number(has('KeyS', 'ArrowDown')) - Number(has('KeyW', 'ArrowUp')) + input.y + (pad?.[1]||0);
  const length = Math.max(1, Math.hypot(x, y));
  return [x / length, y / length];
}

function teamCenter() {
  const alive = run.team.filter(p => p.hp > 0);
  const party = alive.length ? alive : run.team;
  return { x: party.reduce((n, p) => n + p.x, 0) / party.length, y: party.reduce((n, p) => n + p.y, 0) / party.length };
}

function move(actor, dx, dy) {
  actor.x=minmax(actor.x+dx,actor.r+24,world.w-actor.r-24);
  actor.y=minmax(actor.y+dy,actor.r+24,world.h-actor.r-24);
}

function weaponDamage(weapon, rank, player, synergy = synergyFor(player)) {
  const power=player.profile.name==='Berserker'?1+.9*(1-player.hp/player.maxHp):player.rollPower??1;
  const flatEffect = ['spread', 'cone','flame'].includes(weapon.pattern) ? .45 : weapon.pattern === 'burst' ? .65 : ['minigun','twin','torch','saw'].includes(weapon.pattern)?.32:1;
  return Math.max(1, Math.round((weapon.damage * player.profile[weapon.kind] * (1 + .58 * (rank - 1)) * synergy.damage + player.damageBonus * flatEffect)*(rank>=5?1.14:1)*power));
}

function weaponCooldown(weapon, rank, player, synergy = synergyFor(player)) {
  return Math.max(.065, weapon.delay*(rank>=5?.84:1) / (player.haste * synergy.haste * (1 + (rank - 1) * .12)));
}

// Per-player totals survive sales, fusions, room snapshots and checkpoints.
// A swing, beam or single pellet can score one contact, even if it pierces
// or chains. Breakables count because the weapons deliberately target them.
function recordWeaponUse(p,id,connected=false) {
  if(!p.weaponAccuracy)p.partialAccuracy=true;
  const byWeapon=p.weaponAccuracy??={};
  const counts=byWeapon[id]??=[0,0];
  counts[0]++;
  if(connected)counts[1]++;
}

// A lock belongs to a seat. The pointer is local, but the host decides
// which living enemy the requested ID refers to and resolves every hit.
function focusEnemy(id) {
  return id ? run.enemies.find(e=>e.id===id && e.hp>0 && !(e.underground>0)) : null;
}
function focusPlayers() {
  const seats=online ? [online.role==='guest'?run.team.find(p=>p.peer===online.id):run.team[0]] : run.team;
  return seats.filter(p=>p?.hp>0 && !p.eliminated);
}
function aimEnemy(p,origin,range) {
  let nearest=focusEnemy(p.focusId);
  if(nearest && distance(origin,nearest)<range)return nearest;
  nearest=null;
  for(const e of run.enemies){
    if(e.hp<=0 || e.underground>0)continue;
    const d=distance(origin,e);
    if(d<range){nearest=e;range=d;}
  }
  return nearest;
}
function focusInputSeats(){
  if(mode!=='play'||spectatorSeat>=0||(online?.role==='guest'&&!online.focusFire))return [];
  return focusPlayers();
}
function setFocus(players,id) {
  for(const p of players)p.focusId=id;
  if(online?.role==='guest'){online.focusId=id;void roomTick(online);}
}
function cycleFocus(step){
  const players=focusInputSeats();
  if(!players.length)return;
  if(!step){setFocus(players,0);return;}
  // Stable spawn order prevents a moving crowd from shuffling the cycle.
  // Starting a new lock prioritizes the closest visible boss, then an elite.
  const candidates=run.enemies.filter(e=>e.hp>0 && !(e.underground>0) && visibleActor(e,0));
  if(!candidates.length){setFocus(players,0);return;}
  const rank=e=>e.boss?0:e.elite?1:2;
  candidates.sort((a,b)=>rank(a)-rank(b)||a.id-b.id);
  const current=candidates.findIndex(e=>e.id===players[0].focusId);
  if(current>=0){
    setFocus(players,candidates[(current+step+candidates.length)%candidates.length].id);
    return;
  }
  const first=nearestFighter(candidates.filter(e=>rank(e)===rank(candidates[0])),players[0]);
  setFocus(players,first.id);
}
function selectFocus(event) {
  if(event.button>0||event.defaultPrevented)return;
  const players=focusInputSeats();
  if(!players.length)return;
  const rect=field.getBoundingClientRect();
  const x=view.x+(event.clientX-(rect.left||0)-(view.shakeX||0))/view.scale;
  const y=view.y+(event.clientY-(rect.top||0)-(view.shakeY||0))/view.scale;
  const touch=event.pointerType==='touch';
  let chosen=0,best=Infinity;
  for(const e of run.enemies){
    if(e.hp<=0||e.underground>0)continue;
    const d=Math.hypot(x-e.x,y-e.y);
    // Prioritize an actual body over the forgiving touch margin of a neighbor.
    if(d>Math.max(e.r+(touch?7:3)/view.scale,(touch?23:10)/view.scale))continue;
    const score=d/e.r-(e.boss && d<=e.r?.35:0);
    if(score<best){chosen=e.id;best=score;}
  }
  setFocus(players,players[0].focusId===chosen?0:chosen);
}
field.addEventListener('pointerdown',selectFocus);

function drawFocus(now) {
  const players=focusPlayers(),e=focusEnemy(players[0]?.focusId);
  const help=$('focus-help');
  if(!e){
    const hint=online?.role==='guest'&&!online.focusFire?'Auto fire':globalThis.kotatoPrefs?.usingPad?.()?kotatoPrefs.padHint(false):run?.course?'Tap a bullseye to focus':'Tap a monster to focus fire';
    if(help && help.textContent!==hint)help.textContent=hint;
    return;
  }
  const active=players.some(p=>p.kit.some(slot=>distance(p,e)<weapons[slot.id].range*p.range) ||
    (p.turret?.remaining>0&&distance(p.turret,e)<510));
  const hint=!active?'Out of range · Move closer':globalThis.kotatoPrefs?.usingPad?.()?kotatoPrefs.padHint(true):'Locked · Tap ground to clear';
  if(help && help.textContent!==hint)help.textContent=hint;
  const unit=1/view.scale;
  const pulse=save.effects&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?Math.sin(now*.006)*1.2:0;
  ctx.save();
  ctx.translate(e.x,e.y);ctx.scale(unit,unit);
  paintFocusSight(ctx,e.r*view.scale,active,pulse);
  ctx.restore();
}

// Both the preview and the arena use CSS pixels. Only the gap and stroke
// scale with the setting, so even the smallest sight clears a boss's face.
function paintFocusSight(g,bodyRadius,active,pulse=0){
  const options=globalThis.kotatoPrefs?.sight?.();
  const size=options?.scale??1;
  const radius=Math.max(18*size,bodyRadius*1.1+8*size)+pulse;
  const color=active?(options?.color??'#ffcd4b'):'#b2b8b9';
  g.save();
  g.lineCap='round';g.lineJoin='round';g.beginPath();
  for(let i=0;i<4;i++){
    g.moveTo(radius*Math.cos(.37),-radius*Math.sin(.37));
    g.arc(0,0,radius,-.37,.37);
    if(active){g.moveTo(radius-4*size,0);g.lineTo(radius+5*size,0);}
    g.rotate(Math.PI/2);
  }
  g.strokeStyle='#18130f';g.lineWidth=2.9+2.6*size;g.stroke();
  g.strokeStyle=color;g.lineWidth=2.6*size;g.stroke();
  g.beginPath();g.moveTo(-5*size,-radius-12*size);g.lineTo(5*size,-radius-12*size);g.lineTo(0,-radius-6*size);g.closePath();
  g.strokeStyle='#18130f';g.lineWidth=3;g.stroke();
  g.fillStyle=active?color:'#18130f';g.fill();
  if(!active){g.strokeStyle=color;g.lineWidth=1.3;g.stroke();}
  g.restore();
}

// Aim at the target's current position, then offer only a brief nudge.
// Misses come from movement and range, never a hidden chance to do no damage.
function aimShot(shot,target) {
  const dx=target.x-shot.x,dy=target.y-shot.y;
  const distance=Math.hypot(dx,dy);
  if(distance<.001)return;
  const speed=Math.hypot(shot.dx,shot.dy);
  shot.dx=dx*speed/distance;shot.dy=dy*speed/distance;
}
function assistShot(shot,target,dt){
  const x=target.x-shot.x,y=target.y-shot.y;
  const dot=x*shot.dx+y*shot.dy;
  if(dot<0)return false;
  const seconds=Math.min(dt,shot.assistLeft??0);
  if(seconds>0){
    const error=Math.atan2(shot.dx*y-shot.dy*x,dot);
    const turn=minmax(error*(1-Math.exp(-13*seconds)),-1.25*seconds,1.25*seconds);
    const c=Math.cos(turn),s=Math.sin(turn),dx=shot.dx;
    shot.dx=dx*c-shot.dy*s;
    shot.dy=dx*s+shot.dy*c;
    shot.assistLeft-=seconds;
  }
  return true;
}
function launchPlayerShot(p,shot,target) {
  if(p.focusId && target?.id===p.focusId){
    shot.focusId=target.id;
    shot.assistLeft=.18;
    aimShot(shot,target);
  }
  recordWeaponUse(p,shot.weaponId);
  // This flag travels with the projectile so reconnects do not grant an
  // extra hit. Projectiles from older saves have no corresponding attempt.
  shot.pendingHit=1;
  run.shots.push(shot);
}

function attack(p, slot, dt) {
  slot.flash=Math.max(0,(slot.flash??0)-dt);
  slot.heat=Math.max(0,(slot.heat??0)-dt*.4);
  slot.fireIn -= dt;
  if (slot.fireIn > 0) return;
  const weapon = weapons[slot.id];
  const synergy=synergyFor(p);
  let range = weapon.range*p.range;
  let nearest=aimEnemy(p,p,range);
  if(!nearest)for(const prop of run.props??[]){
    const d=distance(p,prop);if(prop.hp>0&&d<range){nearest=prop;range=d;}
  }
  if (!nearest) return;
  const critical = runRandom() < Math.min(.92,p.crit);
  const damage = Math.round(weaponDamage(weapon, slot.rank, p, synergy) * (critical ? p.profile.name==='Assassin'?3:1.8 : 1));
  p.facing = Math.atan2(nearest.y - p.y, nearest.x - p.x);
  const mount=weaponMount(p.kit.indexOf(slot),p.kit.length);
  const origin={x:p.x+mount.x*1.19,y:p.y+mount.y*1.19};
  slot.angle=Math.atan2(nearest.y-origin.y,nearest.x-origin.x);
  slot.flash=.12;
  if(weapon.kind==='gun'&&!['laser','flame','cone','burst','blast','torch','plasma'].includes(weapon.pattern)&&weapon.name!=='Solar Drill'&&run.effects.length<150){
    run.effects.push({type:'case',x:origin.x,y:origin.y,angle:slot.angle+(Math.cos(slot.angle)<0?1:-1)*1.92,life:.48});
  }
  slot.fireIn = weaponCooldown(weapon, slot.rank, p, synergy);
  if(weapon.pattern==='minigun'){
    slot.heat=Math.min(1,slot.heat+.18);slot.fireIn=Math.max(.045,slot.fireIn*(1-slot.heat*.24));
  }
  p.weapon = weapon;
  p.recoil = weapon.kind === 'axe' ? .17 : .09;
  if(combat16?.improvedAttack(p,slot,weapon,nearest,origin,damage,critical))return;
  if (weapon.kind === 'axe') {
    const halfArc = weapon.pattern==='pulse'?Math.PI:['wide','katana'].includes(weapon.pattern)?1.54:.95;
    const arc=Math.min(Math.PI,halfArc+(slot.rank>=5?.35:0));
    run.effects.push({ type: 'arc', x: p.x, y: p.y, angle: p.facing, radius: weapon.range*p.range, halfArc:arc, life: .18, evolved:slot.rank>=5 });
    let hit = false, struckProp = false;
    for (const enemy of [...run.enemies]) {
      if (enemy.hp <= 0 || enemy.underground>0 || distance(p, enemy) > weapon.range*p.range) continue;
      const radial = Math.atan2(enemy.y - p.y, enemy.x - p.x) - p.facing;
      if (Math.abs(Math.atan2(Math.sin(radial), Math.cos(radial))) > arc) continue;
      hit = true;
      hitEnemy(enemy, damage,p,critical,slot.id);
      if (!enemy.boss&&!enemy.courseTarget) move(enemy, Math.cos(p.facing) * (weapon.pattern === 'pulse' ? 20 : 12), Math.sin(p.facing) * (weapon.pattern === 'pulse' ? 20 : 12));
    }
    for(const prop of run.props??[]){
      if(prop.hp<=0||distance(p,prop)>weapon.range*p.range)continue;
      const radial=Math.atan2(prop.y-p.y,prop.x-p.x)-p.facing;
      if(Math.abs(Math.atan2(Math.sin(radial),Math.cos(radial)))<=arc){
        struckProp=true;
        damageProp(prop,damage,p,slot.id);
      }
    }
    recordWeaponUse(p,slot.id,hit||struckProp);
    if (hit && slot.id === 4 && p.hp>0 && !p.eliminated) p.hp = Math.min(p.maxHp, p.hp + healing(p,1));
    return;
  }
  if(weapon.pattern==='laser'){
    const length=weapon.range*p.range,tx=origin.x+Math.cos(slot.angle)*length,ty=origin.y+Math.sin(slot.angle)*length;
    run.effects.push({type:'beam',x:origin.x,y:origin.y,tx,ty,life:.18,color:slot.rank>=5?'#d9b3ff':'#76d9ff',evolved:slot.rank>=5});
    let power=damage;
    const contacts=shotContacts({x:tx,y:ty,hitIds:[]},origin.x,origin.y,[...run.enemies,...(run.props??[])]);
    recordWeaponUse(p,slot.id,contacts.length>0);
    for(const target of contacts){
      if(target.hp<=0)continue;
      if(target.kind==='barrel'||target.kind==='crate')damageProp(target,power,p,slot.id);else hitEnemy(target,power,p,critical,slot.id);
      power=Math.max(Math.round(damage*.55),Math.round(power*.88));
    }
    return;
  }
  const offsets = weapon.pattern==='spread'?[-.19, 0, .19]:['cone','flame'].includes(weapon.pattern)?[-.29, 0, .29]:weapon.pattern==='burst'?[-.055,.055]:weapon.pattern==='orbit'?[0,fullCircle/3,-fullCircle/3]:weapon.pattern==='minigun'?[(runRandom()-.5)*(.12-slot.heat*.055)]:[0];
  for (const offset of offsets) {
    const angle = slot.angle + (nearest.id===p.focusId && p.focusId ? minmax(offset,-.18,.18) : offset);
    const speed = weapon.pattern==='flame'?500:weapon.pattern === 'cone' ? 570 : weapon.pattern === 'pierce'||weapon.pattern==='minigun' ? 940 : weapon.kind === 'magic' ? 620 : 825;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed;
    const muzzle = Math.min(23, distance(origin,nearest)/2) / speed;
    launchPlayerShot(p,{ id: ++run.serial, x: origin.x + dx * muzzle, y: origin.y + dy * muzzle, dx, dy,
      ammo:weapon.name==='Solar Drill'?'drill':weapon.name==='Ash Cannon'?'cannon':undefined,
      damage, weaponId:slot.id, magic:weapon.kind==='magic', pattern:weapon.pattern, owner:run.team.indexOf(p), pierce:Math.max(0,Math.floor(p.pierce)+(weapon.pattern==='pierce'?2:weapon.pattern==='flame'?1:0)+(slot.rank>=5?1:0)), hitIds:[], critical, life: weapon.range*p.range / speed,evolved:slot.rank>=5 },nearest);
  }
}

function combatNumber(x, y, value) {
  if ((save.effects||online) && run.effects.length < 160) run.effects.push({ type:'number', x, y, value, life:.55 });
}

function damageSlime(enemy, damage, critical = false, owner = null, weaponId) {
  if (enemy.hp <= 0) return;
  if(owner){
    const dealt=Math.min(enemy.hp+(enemy.eliteShield||0),damage);
    if(combat16)combat16.tally(owner,weaponId,dealt);
    else owner.damageDealt=(owner.damageDealt??0)+dealt;
  }
  if(enemy.courseTarget){
    enemy.hit=.1;
    particles(enemy.x,enemy.y,'#ffe19c',2,60);
    return;
  }
  if(enemy.eliteShield>0){
    enemy.plateMax??=enemy.eliteShield;
    const blocked=Math.min(enemy.eliteShield,damage);enemy.eliteShield-=blocked;damage-=blocked;
    if(enemy.eliteShield<=0)combat16?.shatter(enemy);
    if(damage<=0){enemy.hit=.12;combatNumber(enemy.x,enemy.y-14,'SHIELD');return;}
  }
  if(enemy.boss&&owner)globalThis.kotatoCharts?.bossHit(enemy,owner,weaponId,Math.min(enemy.hp,damage));
  enemy.hp -= damage;
  enemy.hit = critical ? .19 : .11;
  if (damage >= 1) combatNumber(enemy.x, enemy.y-14, critical ? `CRIT ${Math.round(damage)}` : Math.round(damage));
  particles(enemy.x, enemy.y, enemy.hp <= 0 ? '#79bf4e' : critical ? '#ffec9b' : '#ccdf89', enemy.hp <= 0 ? 12 : critical ? 7 : 3, critical ? 150 : 105);
  if(enemy.hp>0&&enemy.boss&&!enemy.phaseTwo&&enemy.hp<enemy.maxHp*.5){
    enemy.phaseTwo=true;
    globalThis.kotatoCharts?.bossPhaseTwo?.();
    enemy.volleyPhase=0;
    enemy.volley=.95;
    run.effects.push({type:'elite',x:enemy.x,y:enemy.y,radius:enemy.r*2.4,life:.6,color:'#ff674a'});
    combatNumber(enemy.x,enemy.y-enemy.r*1.7,'PHASE II');
  }
  if (enemy.hp > 0) return;
  if(enemy.boss)globalThis.kotatoCharts?.bossDefeated();
  run.kills++;
  if(owner){
    owner.kills=(owner.kills??0)+1;
    const type=monsterType(enemy);
    owner.monsterKills??={};
    owner.monsterKills[type]=(owner.monsterKills[type]??0)+1;
  }
  combat16?.kill(enemy,owner,weaponId,critical);
  const luck=Math.min(.9,Math.max(0,owner?.luck??0));
  const bonus=runRandom()<luck*.25?1:0;
  const survival=isSurvival();
  const reward=survival?(enemy.boss?10:enemy.elite?3:enemy.brute?2:1):(enemy.boss?20:enemy.elite?8:enemy.brute?3:1);
  if(!run.bossDrill)run.drops.push({ x: enemy.x, y: enemy.y, type: 'xp', value: reward+bonus });
  if(run.effects.length<200)run.effects.push({type:'death',x:enemy.x,y:enemy.y,radius:enemy.r,life:.5,
    species:monsterType(enemy),seed:Math.floor((enemy.seed??0)*2)*.5,dir:Math.cos(enemy.face??0)<0?-1:1,
    color:enemy.boss?'#8cdb67':enemy.elite?'#c8d86a':'#79bf4e',variant:enemy.eliteType??(enemy.boss?'boss':'slime')});
  if(enemy.splitter&&run.enemies.length<135)for(let i=0;i<2;i++){
    if(queueSlime('runner',{x:enemy.x+(i*2-1)*34,y:enemy.y+16}))run.warnings.at(-1).offspring=true;
  }
  if (runRandom() < (survival ? .07+luck*.16 : .13+luck*.23)) run.drops.push({ x: enemy.x + 15, y: enemy.y - 10, type: 'heal' });
}

function igniteEnemy(enemy, power, duration, player, weaponId){
  if(enemy.hp<=0||power<=0)return;
  if(!(enemy.burnTime>0))enemy.burnTick=.5;
  if(power>=(enemy.burn??0)||!(enemy.burnTime>0)){
    enemy.burn=power;enemy.burnWeapon=weaponId;enemy.burnOwner=player?run.team.indexOf(player):-1;
  }
  enemy.burnTime=Math.max(enemy.burnTime??0,duration);
}

function healing(p,n){return p.profile.name==='Berserker'?n*.5:n;}
function hitEnemy(enemy,damage,player,critical,weaponId) {
  if (enemy.hp <= 0 || enemy.underground>0) return;
  damageSlime(enemy,damage,critical,player,weaponId);
  combat16?.chemistry(enemy,player,weaponId);
  if (!player) return;
  if (enemy.hp > 0 && player.burn > 0) igniteEnemy(enemy,player.burn,2,player,weaponId);
  if (player.hp > 0 && player.hp < player.maxHp && player.lifesteal > 0 && !(player.leechDelay > 0) && runRandom() < player.lifesteal) {
    player.hp = Math.min(player.maxHp, player.hp + healing(player,critical?2:1));
    player.leechDelay = .11;
  }
}

function waveDamage(wave,survival,difficulty=1){
  return survival ? (1+minmax(wave-4,0,5)*.2)*(1+.13*wavePressure(wave,survival,difficulty)) : 1;
}
function contactDamage(e,wave){
  if(e.type==='detonator')return 12+wave*.42;
  return (e.boss?13+Math.floor(wave*.45):e.brute?8+Math.floor(wave*.48):5+Math.floor(wave*.35))*(['charger','juggernaut'].includes(e.eliteType)&&e.sprint>0?1.45:1)*(1+(e.meals??0)*.12);
}

function eliminate(p) {
  if(!p.eliminated)p.knockouts=(p.knockouts??0)+1;
  p.eliminated=true;
  p.hp=0;
  p.marketReady=true;
  p.upgradePoints=0;
  p.upgradeOffers=[];
  p.signal=null;
  p.focusId=0;
}

function hurtPlayer(p,damage,e) {
  if (p.hp <= 0 || p.inv > 0) return;
  if (runRandom() < p.dodge) {
    p.inv = .24;
    combatNumber(p.x,p.y-30,'DODGE');
    return;
  }
  const pressure = waveDamage(run.wave,isSurvival(),run.config.difficulty);
  const scaled = damage * pressure * difficulties[run.config.difficulty].damage*(runMode()==='hardcore'?1.16:1);
  const armorMultiplier = p.armor >= 0 ? 100 / (100 + p.armor * 7) : 1 + Math.min(.75, -p.armor * .07);
  const received = Math.max(1, Math.round(scaled * armorMultiplier));
  p.hp = Math.max(0, p.hp - received);
  if(run.bossDrill?.noHit && !run.bossDrill.hitSeat)run.bossDrill.hitSeat=run.team.indexOf(p)+1;
  if(e?.frost)p.slowTime=Math.max(p.slowTime??0,1.5);
  if(e?.venom)p.venomTime=2.35;
  p.inv = .62;
  if(p.hp===0)eliminate(p);
  combatNumber(p.x,p.y-30,`-${received}`);
  if(e?.affix==='frost')p.slowTime=1.1;
  if(e&&p.thorns>0)damageSlime(e,p.thorns,false,p,-2);
  particles(p.x,p.y,'#e59b70',9,120);
}

function gainXp(value) {
  run.xp += value;
  while (run.xp >= xpTarget()) {
    run.xp -= xpTarget();
    run.level++;
    run.picks++;
    run.team.forEach(p=>{if(!p.eliminated&&p.hp>0)p.upgradePoints=(p.upgradePoints??0)+1;});
    $('alert').textContent=`LEVEL ${run.level} · BODY UPGRADE EARNED`;
    $('alert').hidden=false; alertLeft=2;
    if (!isPractice() && !isUnrankedRoom() && run.level > save.level) { save.level = run.level; persist(); }
  }
}

function clearWave() {
  for(const p of run.team)p.focusId=0;
  if(!isPractice()&&!isUnrankedRoom()) { save.wave = Math.max(save.wave, run.wave + 1); persist(); }
  run.bossRewards=[];
  if(hasBossWave(run.wave)&&!run.bossPending&&!run.enemies.some(e=>e.boss&&e.hp>0)){
    const rewards=items.filter(item=>item.rank===3&&!item.down);
    run.team.forEach((p,seat)=>{
      if(p.eliminated||p.hp<=0)return;
      const eligible=rewards.filter(item=>canEquipGear(p,item.id+1000));
      const item=eligible[Math.floor(runRandom('loot')*eligible.length)];
      if(item){applyItem(p,item);run.bossRewards.push({seat,item:item.id});}
    });
  }
  run.team.forEach(p=>{
    if(p.hp>0)p.survivedWaves=Math.max(p.survivedWaves??0,run.wave+1);
    if(p.eliminated||p.hp<=0){
      eliminate(p);
      return;
    }
    const reward=isRaid()?38+run.wave*14:9+run.wave*2;
    p.scrap+=Math.round(reward*p.income);
  });
  run.picks=Math.max(0,...run.team.map(p=>p.upgradePoints??0));
  if((isRaid()||isCompetitive())&&run.wave>=waveLimit()-1){finish(true);return;}
  if(competitiveComplete()){finish(true);return;}
  if (run.picks) {
    run.team.forEach(p=>{p.upgradeRolls=0;p.upgradeOffers=p.upgradePoints?rollUpgrades(run.wave,p.luck,p):[];});
    upgradeSeat=run.team[0]?.upgradePoints?0:Math.max(0,run.team.findIndex(p=>p.upgradePoints>0));show('upgrade');
  }
  else if (run.wave>=waveLimit()-1) finish(true);
  else openMarket();
}

function myUpgradeSeat() {
  return online?.role==='guest' ? run.team.findIndex(p=>p.peer===online.id) : upgradeSeat;
}

function canChooseUpgrade(seat) {
  if(!run.team[seat]||run.team[seat].eliminated)return false;
  if (!online) return true;
  if (online.role==='guest') return seat===myUpgradeSeat();
  return seat===0 || !online.peers.some(peer=>peer.id===run.team[seat]?.peer);
}

function rollUpgrades(wave=run.wave,luck=0,player) {
  const choices=upgrades.map((_,id)=>id).filter(id=>player?.profile.name!=='Ghost'||upgrades[id].stat!=='armor');
  const offers=[];
  for(let i=0;i<4;i++){
    const id=choices.splice(Math.floor(runRandom('loot')*choices.length),1)[0];
    offers.push({id,rank:rollTier(wave,luck)});
  }
  return offers;
}

function upgradePrice(p){return 3+(p.upgradeRolls??0)*2+Math.floor(run.wave/4);}
function upgradeValue(offer){
  const upgrade=upgrades[offer.id];const value=upgrade.value*upgradeMultipliers[offer.rank];
  return ['maxHp','damageBonus','speed'].includes(upgrade.stat)?Math.round(value):value;
}

function rerollUpgrade(seat){
  const p=run.team[seat];
  if(mode!=='upgrade'||!p?.upgradePoints||p.eliminated||p.scrap<upgradePrice(p))return false;
  p.scrap-=upgradePrice(p);p.upgradeRolls++;p.upgradeOffers=rollUpgrades(run.wave,p.luck,p);renderUpgrades();hud();return true;
}

function statValue(player, stat) {
  const relative = ['haste','range','xp','income'].includes(stat);
  const value = (player[stat] ?? 0) - (relative ? 1 : 0);
  if (percentStats.has(stat)) return `${Number((value * 100).toFixed(2))}%`;
  return Number(value.toFixed(2));
}

function upgradeCard(player, offer, allowed) {
  const part = upgrades[offer.id];
  const preview = {...player, rawStats:{...player.rawStats}};
  adjustStat(preview, part.stat, upgradeValue(offer));
  const gain = Number((preview[part.stat] - player[part.stat]).toFixed(6));
  const level = player.bodyLevels?.[offer.id] ?? 0;
  return `<button class="pick-card" data-upgrade="${offer.id}" style="--rarity:${tierColors[offer.rank]}" ${allowed?'':'disabled'}>
    <span class="rarity">${tiers[offer.rank]}</span>
    <span class="shop-art">${gearIcon('upgrade',offer.id)}</span>
    <strong>${part.name}</strong>
    <span class="gain">${gain ? statLabel(part.stat,gain) : itemLabels[part.stat]+' capped'}</span>
    <span class="compare">${statValue(player,part.stat)} <span>→</span> <b>${statValue(preview,part.stat)}</b></span>
    <small>Rank ${level} → ${level+1}</small>
  </button>`;
}

function renderUpgrades() {
  const own = Math.max(0,myUpgradeSeat());
  const watching=online?.role==='guest'&&run.team[own].eliminated;
  const seat = watching?Math.max(0,run.team.findIndex(p=>!p.eliminated&&p.upgradePoints>0)):own;
  const player = run.team[seat];
  const pending = Boolean(online?.role === 'guest' && online.command);
  const allowed = !watching && canChooseUpgrade(seat) && !pending && player.upgradePoints > 0;
  const tabs = run.team.length > 1 ? `<div class="market-nav">${run.team.map((p,i)=>`<button data-upgrade-seat="${i}" aria-pressed="${i===seat}" ${online?.role==='guest'&&i!==seat?'disabled':''}>P${i+1} · ${safe(p.profile.name)} · ${p.upgradePoints??0} left</button>`).join('')}</div>` : '';
  const action = watching ? `Spectating P${seat+1} · ${safe(player.nickname||player.profile.name)}` : pending ? 'Confirming with host…' : !player.upgradePoints ? 'Waiting for teammates to choose.' : !allowed ? 'Waiting for this player to choose.' : 'Choose one upgrade';
  const choices = (player.upgradeOffers ?? []).map(offer => upgradeCard(player, offer, allowed)).join('');
  panel.innerHTML = `<div class="intermission level-up">
    <div class="choices">
      ${breakHeader('Level up!',player,'data-upgrade-reroll="0"',!allowed)}
      ${tabs}${bossRewardMarkup(seat)}
      <div class="pick-guide" role="status"><strong>${action}</strong><span>${player.upgradePoints} pick${player.upgradePoints===1?'':'s'} left</span></div>
      <div class="pick-grid">${choices}</div>
    </div>
    ${playerSheet(player)}
  </div>`;
  drawBreakArt();
}

function chooseUpgrade(seat,i) {
  const p=run.team[seat];const upgrade=upgrades[i];
  const offer=p?.upgradeOffers?.find(choice=>choice.id===i);
  if(mode!=='upgrade'||!p||p.eliminated||!upgrade||!offer||!p.upgradePoints)return false;
  const stat=upgrade.stat,value=upgradeValue(offer);
  const hpBefore=p.maxHp;adjustStat(p,stat,value);
  if(stat==='maxHp')p.hp=Math.min(p.maxHp,p.hp+p.maxHp-hpBefore);
  p.bodyLevels??=Array(upgrades.length).fill(0);p.bodyLevels[i]=(p.bodyLevels[i]??0)+1;p.upgradePoints--;
  globalThis.kotatoPractice?.track(p,i,offer.rank);
  p.upgradeOffers=p.upgradePoints?rollUpgrades(run.wave,p.luck,p):[];p.upgradeRolls=0;
  run.picks=Math.max(...run.team.map(player=>player.upgradePoints??0));
  if(!run.picks){if(run.wave>=waveLimit()-1)finish(true);else openMarket();}
  else { if(!online&&!p.upgradePoints)upgradeSeat=run.team.findIndex(player=>player.upgradePoints>0);renderUpgrades();hud(); }
  return true;
}

function steerEnemy(enemy, player, dt, length) {
  let speed = enemy.speed * (enemy.sprint > 0 ? enemy.type==='burrower'?2.3:2.65 : 1) * (enemy.hit > 0 ? .86 : 1)*(enemy.slowTime>0?.53:1);
  const advance = enemy.fuse>=0&&enemy.type==='detonator'?.15:enemy.shooter ? length > 250 ? 1 : length < 150 ? -.65 : 0 : 1;
  let dx = (player.x - enemy.x) / length * advance;
  let dy = (player.y - enemy.y) / length * advance;
  if (enemy.shooter && length <= 250) {
    const side = enemy.seed > Math.PI ? 1 : -1;
    const strafe=enemy.type==='sentinel'?.09:enemy.type==='wisp'?.86:.48;
    dx += Math.sin(enemy.face) * side * strafe;
    dy -= Math.cos(enemy.face) * side * strafe;
  }
  if(enemy.type==='stalker'&&length>65){
    enemy.weave=(enemy.weave??enemy.seed)+dt*3.2;
    const sway=Math.sin(enemy.weave)*.72;
    dx+=Math.sin(enemy.face)*sway;dy-=Math.cos(enemy.face)*sway;
  }
  if(enemy.type==='razorwing'&&enemy.slip>0){
    enemy.slip=Math.max(0,enemy.slip-dt);
    dx=Math.cos(enemy.slipAngle);dy=Math.sin(enemy.slipAngle);
    speed*=2.1;
  }
  // Keep the pack readable and leave gaps to dodge through as it closes in.
  if (!enemy.boss) {
    for (const neighbor of run.enemies) {
      if (neighbor === enemy || neighbor.hp <= 0) continue;
      const x = enemy.x - neighbor.x;
      const y = enemy.y - neighbor.y;
      const spacing = (enemy.r + neighbor.r) * 1.03;
      const squared = x*x + y*y;
      if (squared > .01 && squared < spacing*spacing) {
        const gap = Math.sqrt(squared);
        const push = (1 - gap / spacing) * .58;
        dx += x / gap * push;
        dy += y / gap * push;
      }
    }
  }
  const magnitude = Math.max(1, Math.hypot(dx, dy));
  dx = dx / magnitude * speed * dt;
  dy = dy / magnitude * speed * dt;
  move(enemy, dx, dy);
}

function enemyVolley(enemy, player) {
  const phase = enemy.volleyPhase = (enemy.volleyPhase ?? 0) + 1;
  let count = 1, spread = .20, speed = 265, damage = 5 + Math.floor(run.wave*.22), radial = false, slow=0;
  if(combat16?.specialVolley(enemy))return;
  if(enemy.type==='broodling'){
    for(let i=0;i<2;i++)queueSlime('runner',{x:enemy.x+(i*2-1)*65,y:enemy.y+45});
    run.effects.push({type:'elite',x:enemy.x,y:enemy.y,radius:68,life:.6,color:'#ddbd67',variant:'broodling'});return;
  }
  if(enemy.type==='sentinel'){radial=phase%2===0;count=radial?8:3;spread=.18;speed=280;damage+=1;}
  if(enemy.type==='wisp'){count=phase%2===0?3:1;spread=.29;speed=235;damage=Math.max(3,damage-2);slow=1.8;}
  if (enemy.elite&&enemy.eliteType) {
    if(enemy.eliteType==='charger'){enemy.sprint=.50;return;}
    if(enemy.eliteType==='bulwark'){
      enemy.eliteShield=Math.max(enemy.eliteShield??0,Math.ceil(enemy.maxHp*.19));
      run.effects.push({type:'elite',x:enemy.x,y:enemy.y,radius:enemy.r+9,life:.6,color:'#9fbbe5',variant:'bulwark'});return;
    }
    if(enemy.eliteType==='shaman'){
      for(const ally of run.enemies)if(ally!==enemy&&!ally.boss&&ally.hp>0&&distance(ally,enemy)<155)ally.hp=Math.min(ally.maxHp??ally.hp,ally.hp+Math.max(2,Math.round((ally.maxHp??ally.hp)*.17)));
      run.effects.push({type:'elite',x:enemy.x,y:enemy.y,radius:155,life:.6,color:'#a9f18e',variant:'shaman'});return;
    }
    count = enemy.eliteType==='spitter'?7:5; spread = .23; speed = 245; damage += 2;
  }
  if (enemy.boss) {
    damage = 9 + Math.floor(run.wave*.30);
    if (enemy.bossIndex === 0) { radial = phase%2===1; count = radial ? 12 : 5; speed = 255; }
    if (enemy.bossIndex === 1) { radial = true; count = 9; speed = 240; for(let i=0;i<2;i++)queueSlime('crawler',{x:enemy.x+(i*2-1)*60,y:enemy.y+35}); }
    if (enemy.bossIndex === 2) { count = 5; spread = .23; speed = 315; enemy.sprint=.49; }
    if (enemy.bossIndex === 3) { radial = phase%3!==0; count = radial ? 16 : 7; spread = .17; speed = 280 + phase%2*35; }
    if(enemy.phaseTwo){
      if(enemy.bossIndex===0){radial=true;count=9;}
      if(enemy.bossIndex===1){
        radial=false;count=7;spread=.27;slow=.8;
        if(phase%2)queueSlime('runner');
      }
      if(enemy.bossIndex===2)warnHazard('rock',player,83,1.2);
      if(enemy.bossIndex===3){radial=true;count=15;speed=242;}
    }
  }
  speed*=1+wavePressure(run.wave,isSurvival(),run.config.difficulty)*(enemy.boss ? .18 : .145);
  const aim = Math.atan2(player.y-enemy.y,player.x-enemy.x);
  const launch=(angle,velocity)=>{
    const shot={id:++run.serial,x:enemy.x,y:enemy.y,dx:Math.cos(angle)*velocity,dy:Math.sin(angle)*velocity,damage,hostile:true,life:2.6,slow};
    if(enemy.phaseTwo&&enemy.bossIndex===3)shot.curve=phase%2 ? .89 : -.89;
    run.shots.push(shot);
  };
  for (let i = 0; i < count; i++) {
    const angle = radial ? aim + (i + phase*.5) * fullCircle / count : aim + (i-(count-1)/2)*spread;
    launch(angle,speed);
    if(enemy.phaseTwo&&enemy.bossIndex===0)launch(angle+Math.PI/count,speed*.68);
  }
}

function shotContacts(shot, fromX, fromY, targets) {
  const width = shot.pattern==='torch'?11:shot.pattern==='plasma'?10:shot.pattern==='blast' && !shot.magic ? 8 : 4;
  const dx = shot.x-fromX, dy = shot.y-fromY;
  const lengthSquared = dx*dx+dy*dy || 1;
  const hits = [];
  for (const target of targets) {
    if (target.hp <= 0 || target.underground>0 || shot.hitIds?.includes(target.id)) continue;
    const offsetX = target.x-fromX, offsetY = target.y-fromY;
    const at = minmax((offsetX*dx+offsetY*dy)/lengthSquared,0,1);
    const x = offsetX-dx*at, y = offsetY-dy*at;
    if (x*x+y*y < (target.r+width)**2) hits.push({target,at});
  }
  return hits.sort((a,b)=>a.at-b.at).map(hit=>hit.target);
}

function nearestFighter(party, point) {
  return party.reduce((nearest, player)=>!nearest||distance(player,point)<distance(nearest,point)?player:nearest,null);
}

function collectSalvage(player, value) {
  if(run.bossDrill)return;
  // Larger waves and extra teammates produce far more drops. Bank the
  // fractional rewards so every pickup still counts toward the next upgrade.
  const survival=isSurvival();
  if (survival) value /= 1.8 + run.wave*.4;
  const xpShare = survival ? .7 / (1 + (run.team.length-1)*.4) : 1;
  run.xpFraction += value * player.xp * xpShare;
  const xp = Math.floor(run.xpFraction+1e-7);
  gainXp(xp);
  run.xpFraction = Math.max(0,run.xpFraction-xp);
  player.scrapFraction = (player.scrapFraction ?? 0) + value * player.income;
  const scrap = Math.floor(player.scrapFraction+1e-7);
  player.scrap += scrap;
  player.scrapFraction = Math.max(0,player.scrapFraction-scrap);
}

function bankLeftoverSalvage(party) {
  for (const drop of run.drops) {
    if (drop.type !== 'xp') continue;
    const player = nearestFighter(party,drop);
    if (player) collectSalvage(player,drop.value*.5);
  }
  run.drops = [];
}

function warnHazard(kind,{x,y},radius,delay){
  run.hazards??=[];
  if(run.hazards.length<16)run.hazards.push({kind,x,y,radius,time:delay,delay});
}

function updateHazards(dt){
  if(!run.hazards?.length)return;
  run.hazards=run.hazards.filter(h=>{
    h.time-=dt;
    if(h.time>0)return true;
    const poison=h.kind==='poison';
    if(!poison)blastEffect(h,h.radius,h.kind==='rock'?'#ffce8c':'#fd7841');
    if(h.tick===undefined||h.time<=h.tick){
      for(const p of run.team)if(p.hp>0&&distance(h,p)<h.radius+p.r*.4)hurtPlayer(p,poison?2:h.kind==='rock'?7:9);
      h.tick=h.time-.85;
    }
    return poison&&h.time> -2.3;
  });
}

function updateWaveEvent(dt){
  if(!run.waveEvent||run.time<2&&!run.twinPending)return;
  if(run.twinPending&&run.time<waveDuration(run.wave)*.55&&!run.warnings.some(w=>w.twin)){
    if(queueSlime('warden'))run.warnings[run.warnings.length-1].twin=true;
  }
  run.eventTimer-=dt;
  if(run.eventTimer>0)return;
  if(run.waveEvent.kind==='swarm'){
    const count=Math.min(6+run.team.length*2,130-run.enemies.length-run.warnings.length);
    for(let i=0;i<count;i++)queueSlime('crawler');
    run.eventTimer=7;
  }else if(run.waveEvent.kind==='quake'){
    for(const player of run.team)if(player.hp>0)warnHazard('rock',player,72,1.25);
    run.eventTimer=4.8;
  }
}

// Redirect the projectile itself so guests can see and follow each successive hit.
function rebound(shot,hit){
  shot.bounces??=(shot.pattern==='chain'?2:1)+(shot.evolved?1:0);
  if(!shot.bounces)return false;
  shot.hitIds??=[];
  const candidates=run.enemies.filter(e=>e!==hit&&e.hp>0&&!(e.underground>0)&&!shot.hitIds.includes(e.id)&&distance(e,hit)<138);
  const next=nearestFighter(candidates,hit);
  if(!next)return false;
  const angle=Math.atan2(next.y-hit.y,next.x-hit.x),speed=820;
  shot.bounces--;
  shot.hitIds.push(hit.id);
  shot.x=hit.x;shot.y=hit.y;
  shot.dx=Math.cos(angle)*speed;shot.dy=Math.sin(angle)*speed;
  shot.life=distance(hit,next)/speed+.092;
  shot.damage=Math.ceil(shot.damage*.74);
  run.effects.push({type:'link',x:hit.x,y:hit.y,tx:next.x,ty:next.y,life:.17,color:'#f071cd'});
  return true;
}

// The guest follows the same curved trajectory between host updates.
function advanceShot(shot,dt){
  let locked;
  if(shot.focusId && !shot.hostile){
    if(run.team[shot.owner]?.focusId===shot.focusId)locked=focusEnemy(shot.focusId);
    if(!locked||!assistShot(shot,locked,dt)){
      locked=null;
      delete shot.focusId;
    }
  }
  if(shot.curve){
    const a=shot.curve*dt,c=Math.cos(a),s=Math.sin(a),dx=shot.dx;
    shot.dx=dx*c-shot.dy*s;shot.dy=dx*s+shot.dy*c;
  }
  shot.x+=shot.dx*dt;
  shot.y+=shot.dy*dt;
  return locked;
}

function fight(dt) {
  // Only simulated play advances the clock, even if the wave timer reaches zero.
  const bossFight=run.bossBoard?.current;
  if(Number.isFinite(bossFight?.elapsed)&&!bossFight.clearMs)bossFight.elapsed+=dt;
  const tuning=difficulties[run.config.difficulty];
  const pressure=wavePressure(run.wave,isSurvival(),run.config.difficulty);
  const raid=isRaid(),duration=waveDuration(run.wave,run.config);
  for(const prop of run.props??[])prop.hit=Math.max(0,(prop.hit??0)-dt);
  run.team.forEach((p, i) => {
    if (p.eliminated||p.hp<=0) {
      if(!p.eliminated||p.hp!==0)eliminate(p);
      return;
    }
    if(run.course&&run.time===0)return;
    p.slowTime=Math.max(0,(p.slowTime??0)-dt);
    const [x, y] = direction(i);
    p.stride += Math.hypot(x, y) * dt * 14;
    p.inv -= dt;
    p.leechDelay = Math.max(0,(p.leechDelay??0)-dt);
    p.hp=Math.min(p.maxHp,p.hp+healing(p,Math.max(0,p.regen))*dt);
    p.recoil = Math.max(0, p.recoil - dt);
    const speed=p.speed*(p.slowTime>0?.72:1);
    if(globalThis.kotatoWorld)kotatoWorld.advance(p,i,x*speed,y*speed,dt);
    else move(p, x * speed * dt, y * speed * dt);
  });
  run.time = Math.max(0, run.time - dt);
  if(run.course)kotatoPractice.stepCourse(dt);
  globalThis.kotatoWorld?.igniteVents();
  updateWaveEvent(dt);
  updateHazards(dt);
  if(run.bossPending&&run.time<(raid?duration-1.0:duration*.72)&&!run.warnings.some(w=>bossTypes.includes(w.type))){
    queueSlime(waveIntro().type);
  }
  run.spawnIn -= dt;
  if (!run.course && !run.bossDrill && run.spawnIn <= 0 && run.enemies.length+run.warnings.length < 130) {
    const progress = 1-run.time/duration;
    const surge = progress < .10 ? 1.35 : progress > .62 && progress < .87 ? 1.45 : 1;
    const batch = Math.max(2,Math.round((2+run.wave*.24+(run.team.length-1)*.95+(raid?1.8:0))*tuning.density*surge));
    const amount = Math.min(run.time ? 16 : 5,batch,140-run.enemies.length-run.warnings.length);
    queuePack(amount,pressure>0&&run.wave>=5&&surge>1);
    const interval=run.wave===0 && isSurvival()?1.1:Math.max(.45,.95-run.wave*.022);
    // Give the first three waves their usual pace. By the Hive, packs arrive
    // about 3.5% more often than v31. Keep the same minimum gap in Endless.
    const delay=Math.max(.45/1.375,interval/(1+.475*pressure));
    run.spawnIn = delay*(run.time ? 1 : 1.7)*(runMode()==='hardcore'?.86-run.wave*.012:1);
  }
  run.warnings = run.warnings.filter(w => {
    w.time -= dt;
    if(w.time>0)return true;
    if(!safeSpawn(w,w.r??spawnRadius(w.type),false,w)){
      const point=findSpawnPoint(w.type,null,w);
      if(point)Object.assign(w,point,{time:w.duration??.95});else w.time=.22;
      return true;
    }
    if(spawnSlime(w))return false;
    w.time=.18;
    return true;
  });
  for (const e of run.enemies) {
    if(e.hp<=0)continue;
    e.spawnMark=Math.max(0,(e.spawnMark??0)-dt);
    e.hit -= dt;
    if(e.courseTarget)continue;
    e.slowTime=Math.max(0,(e.slowTime??0)-dt);
    if(e.poisonTime>0)e.poisonTime-=dt;
    if(e.burnTime>0){e.burnTime-=dt;e.burnTick-=dt;if(e.burnTick<=0){damageSlime(e,e.burn*.5,false,run.team[e.burnOwner],e.burnWeapon);e.burnTick=.5;if(e.hp<=0)continue;}}
    const p = nearestFighter(run.team.filter(actor => actor.hp > 0),e);
    if (!p) break;
    const length = distance(e, p) || 1;
    e.face = Math.atan2(p.y - e.y, p.x - e.x);
    if(e.type==='detonator'){
      if(e.fuse<0&&length<84)e.fuse=.72;
      if(e.fuse>=0&&(e.fuse-=dt)<=0){
        e.hp=0;
        combat16?.detonate(e,null,undefined,'contact');
        continue;
      }
    }
    e.sprint = Math.max(0,(e.sprint??0)-dt);
    const special=combat16?.specialMovement(e,p,length,dt);
    if(special)continue;
    if(!(e.type==='juggernaut'&&e.sprint>0))steerEnemy(e,p,dt,length);
    if(e.hp<=0)continue;
    if(e.boss||e.eliteType||e.shooter||monsterSpecs[e.type]?.volley){
      e.volley -= dt;
      if (e.volley <= 0 && (e.boss||length<610)) {
        e.volley = e.boss?[1.85,2.8,2.5,1.6][e.bossIndex]:monsterSpecs[e.type]?.volley??(e.eliteType==='bulwark'?4:e.eliteType==='shaman'?3.4:e.eliteType==='charger'?2.8:e.elite?2.3:2.1);
        if(e.phaseTwo)e.volley*=.91;
        if(e.boss)e.volley/=1+pressure*(e.phaseTwo ? .55 : .35);
        else if(e.shooter)e.volley/=1+pressure*.30;
        enemyVolley(e,p);
      }
    }
    if(e.type!=='detonator'&&e.spawnMark<=0&&distance(e,p)<e.r+p.r&&p.inv<=0){
      const damage=contactDamage(e,run.wave);
      const before=p.hp;
      hurtPlayer(p,damage,e);
      if(e.type==='leech'&&e.hp>0&&p.hp<before)e.hp=Math.min(e.maxHp,e.hp+Math.ceil((before-p.hp)*2.2));
    }
  }
  const alive = run.team.filter(p => p.hp > 0);
  if (!alive.length) {
    if(run.bossDrill)kotatoBossPractice.check(dt);
    else finish(false);
    return;
  }
  if(!run.course||run.time>0){
    for (const p of alive) for (const slot of p.kit) { if(p.hp<=0||p.eliminated)break;attack(p, slot, dt); }
  }
  let needles;
  run.shots = run.shots.filter(shot => {
    const fromX=shot.x,fromY=shot.y;
    const locked=advanceShot(shot,dt);
    shot.life -= dt;
    if (shot.hostile) {
      const target = shotContacts(shot,fromX,fromY,[...alive,...(run.props??[])])[0];
      if(target){
        if(target.kind==='barrel'||target.kind==='crate')damageProp(target,shot.damage,null);
        else {const before=target.hp;hurtPlayer(target,shot.damage);if(shot.slow>0&&target.hp<before)target.slowTime=Math.max(target.slowTime??0,shot.slow);}
      }
      // A direct hit or a solid obstacle destroys the seed before it opens.
      if(!target&&shot.life<=0&&shot.ammo==='seed')combat16?.splitSeed(shot,needles??=[]);
      return !target && shot.life > 0;
    }
    const owner=run.team[shot.owner];
    combat16?.lightPool(shot,owner);
    // A focused projectile can pass through a crowd to the boss. Solid
    // props still absorb shots. Piercing and ricochets resume after contact.
    const targets=locked?[locked,...(run.props??[])]:[...run.enemies,...(run.props??[])];
    for (const hit of shotContacts(shot,fromX,fromY,targets)) {
      if (hit.hp <= 0) continue;
      if(hit===locked)delete shot.focusId;
      if(shot.pendingHit){
        const counts=owner?.weaponAccuracy?.[shot.weaponId];
        if(counts)counts[1]++;
        shot.pendingHit=0;
      }
      const prop=hit.kind==='barrel'||hit.kind==='crate';
      if(prop)damageProp(hit,shot.damage,owner,shot.weaponId);else hitEnemy(hit,shot.damage,owner,shot.critical,shot.weaponId);
      if(!prop&&['flame','torch','cone'].includes(shot.pattern))igniteEnemy(hit,Math.max(4,shot.damage*.8),2.2,owner,shot.weaponId);
      if(!prop&&shot.pattern==='burst')igniteEnemy(hit,Math.max(2,shot.damage*.15),1.2,owner,shot.weaponId);
      if(shot.pattern==='plasma'){combat16?.plasma(shot,hit,owner);return false;}
      if (shot.pattern==='blast') {
        const radius = shot.evolved?112:83;
        blastEffect(hit,radius,shot.magic?'#ca84fc':'#ff883f');
        run.enemies.filter(e=>e!==hit&&e.hp>0&&distance(e,hit)<radius).forEach(e=>hitEnemy(e,Math.round(shot.damage*.65),owner,false,shot.weaponId));
        for(const other of run.props??[])if(other!==hit&&other.hp>0&&distance(other,hit)<radius)damageProp(other,Math.round(shot.damage*.65),owner,shot.weaponId);
      } else if (shot.magic&&!prop&&rebound(shot,hit))return true;
      if (!(shot.pierce > 0)) return false;
      shot.pierce--;
      (shot.hitIds??=[]).push(hit.id);
      shot.damage = Math.max(1,Math.round(shot.damage*.82));
    }
    return shot.life>0;
  });
  if(needles)run.shots.push(...needles);
  run.enemies = run.enemies.filter(e => e.hp > 0);
  for(const p of run.team)if(p.focusId&&!focusEnemy(p.focusId))p.focusId=0;
  const collectors = run.team.filter(p=>p.hp>0);
  run.drops = run.drops.filter(drop => {
    const candidates = drop.type==='heal' ? collectors.filter(actor=>actor.hp<actor.maxHp) : collectors;
    const p = nearestFighter(candidates,drop);
    if (!p) return true;
    const d = distance(drop, p);
    if (d < p.r + 6) {
      if (drop.type === 'xp') collectSalvage(p,drop.value);
      else p.hp = Math.min(p.maxHp, p.hp + healing(p,5));
      return false;
    }
    if (d < p.magnet) {
      const pull = Math.min(1, 345 * dt / d);
      drop.x += (p.x - drop.x) * pull;
      drop.y += (p.y - drop.y) * pull;
    }
    return true;
  });
  run.particles = run.particles.filter(q => {
    q.x += q.dx * dt;
    q.y += q.dy * dt;
    q.life -= dt;
    return q.life > 0;
  });
  run.effects = run.effects.filter(effect => { effect.life -= dt; return effect.life > 0; });
  if(run.scorches?.length)run.scorches=run.scorches.filter(mark=>(mark.life-=dt)>0);
  if(run.effects.length>240)run.effects.splice(0,run.effects.length-240);
  if(run.shots.length>420)run.shots.splice(0,run.shots.length-420);
  if (run.drops.length > 550 && collectors.length) {
    const overflow = run.drops.splice(0,run.drops.length-550);
    for (const drop of overflow) if (drop.type==='xp') collectSalvage(nearestFighter(collectors,drop),drop.value*.5);
  }
  alertLeft -= dt;
  if (alertLeft <= 0) $('alert').hidden = true;
  if(run.bossDrill){kotatoBossPractice.check(dt);return;}
  if(run.course){
    if(run.time===0)kotatoPractice.finishCourse();
    return;
  }
  const bossAlive=run.enemies.some(e => e.boss && e.hp > 0);
  if (!collectors.length) finish(false);
  else if(isCompetitive()&&competitiveComplete())finish(true);
  else if(raid&&run.time===0&&(bossAlive||run.bossPending))finish(false);
  else if(!run.bossPending&&!run.twinPending&&!bossAlive&&(raid||run.time===0)){
    bankLeftoverSalvage(collectors);
    clearWave();
  }
}

function box(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function ellipse(g, color, x, y, rx, ry) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, fullCircle);
  g.fill();
}

function castShadow(g,x,y,rx,ry,lift=0) {
  if(save.effects){
    globalThis.kotatoWorld?.shadow(g,x,y,rx,ry,lift);
    ellipse(g,'#17191120',x+4+lift*.25,y+5+lift*.18,rx*1.28,ry*1.32);
    ellipse(g,'#11130d55',x+3+lift*.25,y+3+lift*.18,rx*1.1,ry*1.1);
  }
  ellipse(g,'#14150fb9',x,y,rx,ry);
}

function glow(g,x,y,radius,color,opacity=.32) {
  if(!save.effects||radius<=0||opacity<=0)return;
  g.save();g.globalAlpha=opacity;
  const light=g.createRadialGradient(x,y,0,x,y,radius);
  light.addColorStop(0,color);light.addColorStop(.29,color);light.addColorStop(1,'transparent');
  g.fillStyle=light;g.fillRect(x-radius,y-radius,radius*2,radius*2);g.restore();
}

function visibleActor(p,radius=80) {
  return p.x+radius>=view.x&&p.x-radius<=view.x+view.w&&p.y+radius>=view.y&&p.y-radius<=view.y+view.h;
}

function paintFloor() {
  const g = floor.getContext('2d');
  box(g, '#3e3930', 0, 0, world.w, world.h);
  if (stone.complete && stone.naturalWidth && stone.naturalHeight) {
    const scale=Math.max(world.w/stone.naturalWidth,world.h/stone.naturalHeight);
    const width=stone.naturalWidth*scale,height=stone.naturalHeight*scale;
    g.drawImage(stone,(world.w-width)/2,(world.h-height)/2,width,height);
  }
  const arena=arenas[run?.config?.map??0];
  box(g, arena.tint, 0, 0, world.w, world.h);
  let seed = 204;
  function rand() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
  for (let i = 0; i < 145; i++) {
    const x = rand() * world.w;
    const y = rand() * world.h;
    const size = 2 + rand() * (i < 26 ? 22 : 5);
    g.save();
    g.translate(x, y);
    g.rotate(rand() * fullCircle);
    ellipse(g, '#201d18a5', 2, 3, size, size * .57);
    g.beginPath();
    g.moveTo(-size, 0); g.lineTo(-size * .5, -size * .51); g.lineTo(size * .4, -size * .62);
    g.lineTo(size * .84, .2 * size); g.lineTo(size * .38, size * .39); g.lineTo(-size * .66, size * .42);
    g.closePath(); g.fillStyle = i % 3 ? '#665d4e' : '#82735e'; g.fill();
    g.restore();
  }
  // Old drill scratches and broken seams are baked into the floor once per arena.
  for(let i=0;i<46;i++){
    const x=65+rand()*(world.w-130),y=65+rand()*(world.h-130),length=9+rand()*45;
    const angle=rand()*fullCircle;
    g.save();g.translate(x,y);g.rotate(angle);
    g.beginPath();g.moveTo(0,0);g.lineTo(length*.27,-3);g.lineTo(length*.47,3);g.lineTo(length*.72,-2);g.lineTo(length,0);
    g.strokeStyle='#201b18a8';g.lineWidth=1.4;g.stroke();
    g.translate(0,1.5);g.strokeStyle='#a79a791f';g.lineWidth=1;g.stroke();g.restore();
  }
  if(arena.kind==='factory'){
    for(let x=275;x<world.w-150;x+=420){box(g,'#332e2bb0',x,95,18,world.h-190);box(g,'#b1765070',x+4,100,2,world.h-200);}
    for(let y=375;y<world.h-100;y+=420)box(g,'#2b302cac',85,y,world.w-170,8);
  }
  if(arena.kind==='desert'){for(let i=0;i<50;i++){const x=rand()*world.w,y=rand()*world.h;ellipse(g,'#bb875018',x,y,32+rand()*100,14+rand()*40);}}
  globalThis.kotatoWorld?.paint(g,arena.kind,rand);
  g.strokeStyle = arena.edge;
  g.lineWidth = 3;
  g.strokeRect(23, 23, world.w - 46, world.h - 46);
  g.strokeStyle = '#1e1b16';
  g.lineWidth = 29;
  g.strokeRect(7, 7, world.w - 14, world.h - 14);
}

const specialistLabels=new Map(guideSpecies.filter(entry=>monsterSpecs[entry.type]?.unique)
  .map(entry=>[entry.type,entry.name.toUpperCase()]));
function drawSpawnMark(mark,now,arrived=false){
  if(!Number.isFinite(mark.x)||!Number.isFinite(mark.y)||!visibleActor(mark,80))return;
  const radius=mark.r??16;
  // A fixed-aspect, outlined X remains visible over the floor even on small screens.
  const extent=Math.max(radius*.96+8,11/Math.max(.3,view.scale));
  const pulse=save.effects&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?(.85+.15*Math.sin(now*.009)):1;
  ctx.save();ctx.translate(mark.x,mark.y);ctx.globalAlpha=arrived?minmax(mark.time/.4,.2,.8):pulse;
  const path=()=>{ctx.beginPath();ctx.moveTo(-extent,-extent);ctx.lineTo(extent,extent);ctx.moveTo(extent,-extent);ctx.lineTo(-extent,extent);};
  ctx.lineCap='round';ctx.lineJoin='round';path();ctx.strokeStyle='#271819';ctx.lineWidth=Math.max(6,6/Math.max(.3,view.scale));ctx.stroke();
  path();ctx.strokeStyle=globalThis.kotatoAccess?.spawn??(Number.isInteger(mark.bossIndex)?'#ff9959':'#fb5356');ctx.lineWidth=Math.max(3,3.1/Math.max(.3,view.scale));ctx.stroke();
  path();ctx.strokeStyle=globalThis.kotatoAccess?.spawn??'#ffd5b9';ctx.lineWidth=Math.max(1,1/Math.max(.3,view.scale));ctx.stroke();
  if(!arrived&&specialistLabels.has(mark.type)){
    const label=specialistLabels.get(mark.type);
    const unit=1/Math.max(.3,view.scale),y=-extent-6*unit;
    ctx.font='bold '+11*unit+'px Consolas,monospace';ctx.textAlign='center';
    ctx.lineWidth=3*unit;ctx.strokeStyle='#181717';ctx.strokeText(label,0,y);
    ctx.fillStyle=globalThis.kotatoAccess?.spawn??monsterArt[mark.type].accent;ctx.fillText(label,0,y);
  }
  ctx.restore();
}

function drawProp(prop) {
  if(prop.hp<=0)return;
  const r=prop.r??14,barrel=prop.kind==='barrel';
  ctx.save();ctx.translate(prop.x,prop.y);castShadow(ctx,1,r*.65,r*1.02,r*.65,r);
  ctx.rotate(prop.angle??0);
  if(barrel){
    const body=ctx.createLinearGradient(-r,0,r,0);
    body.addColorStop(0,'#432e25');body.addColorStop(.35,prop.hit>0?'#ffca79':'#a74b31');body.addColorStop(.72,'#7e321f');body.addColorStop(1,'#38231a');
    box(ctx,'#211d18',-r,-r*1.05,r*2,r*2);box(ctx,body,-r+2,-r,r*2-4,r*1.9);
    for(const y of [-r*.49,r*.49]){box(ctx,'#332b23',-r-1,y-2,r*2+2,4);box(ctx,'#938778',-r,y-2,r*2,1.5);}
    ellipse(ctx,'#2e291e',0,-r,r,r*.32);ellipse(ctx,'#9c6245',0,-r,r*.78,r*.21);
    ellipse(ctx,'#484233',r*.46,-r,r*.16,r*.11);
    ctx.fillStyle='#e8c58c';ctx.beginPath();ctx.moveTo(0,-r*.40);ctx.lineTo(r*.42,r*.34);ctx.lineTo(-r*.42,r*.34);ctx.closePath();ctx.fill();
    ctx.fillStyle='#541f17';ctx.beginPath();ctx.moveTo(0,-r*.18);ctx.lineTo(r*.14,r*.15);ctx.lineTo(-r*.07,r*.21);ctx.lineTo(-r*.17,r*.04);ctx.closePath();ctx.fill();
    if(prop.hp<prop.maxHp*.4){ellipse(ctx,'#ffbb71',r*.62,-r*.7,2,2);glow(ctx,r*.62,-r*.7,r*.9,'#ff883a',.52);}
  }else {
    // Reinforced salvage blocks are flat, solid quarry debris, with no lid or opening.
    box(ctx,'#25241e',-r,-r,r*2,r*2);box(ctx,prop.hit>0?'#bfac81':'#7a7253',-r+2,-r+2,r*2-4,r*2-4);
    box(ctx,'#403e32',-r*.72,-r*.75,r*1.44,r*1.48);box(ctx,'#8e8566',-r*.70,-r*.71,r*1.40,r*.25);
    ctx.strokeStyle='#c4aa75';ctx.lineWidth=2;ctx.strokeRect(-r*.8,-r*.8,r*1.6,r*1.6);
    ctx.beginPath();ctx.moveTo(-r*.56,-r*.47);ctx.lineTo(r*.42,r*.5);ctx.moveTo(r*.56,-r*.47);ctx.lineTo(-r*.42,r*.5);ctx.strokeStyle='#766c50';ctx.stroke();
    if(prop.hp<prop.maxHp*.6){ctx.beginPath();ctx.moveTo(-r*.6,r*.64);ctx.lineTo(-1,2);ctx.lineTo(-3,-2);ctx.lineTo(r*.6,-r*.2);ctx.strokeStyle='#2b261c';ctx.lineWidth=2;ctx.stroke();}
  }
  ctx.restore();
  if(prop.hp<prop.maxHp){box(ctx,'#201c15',prop.x-r,prop.y-r-7,r*2,3);box(ctx,'#d2a76c',prop.x-r,prop.y-r-7,r*2*minmax(prop.hp/prop.maxHp,0,1),2);}
}

// Normalized monster art is baked once per species (two variants for common enemies).
// The torso, grasping arms and planted feet can move independently.
const monsterSprites = new Map();
const monsterUnit = 48;
const monsterCanvasSize = 192;
const monsterArt = {
  ...combat16?.art,
  crawler: {skin:['#c2d27a','#668c46','#294c34'],eye:'#ffd981',bone:'#d0d6af',shape:[[-1.05,.53],[-1.19,.08],[-.98,-.44],[-.77,-.89],[-.32,-.83],[.02,-1.04],[.46,-.87],[.83,-.66],[1.13,-.23],[1.08,.40],[.63,.86],[.18,.90],[-.44,.83]],rough:.42},
  runner: {skin:['#c1d77b','#73994a','#355434'],eye:'#ffb94c',bone:'#d9d8a5',shape:[[-.88,.65],[-.98,.21],[-.77,-.41],[-.52,-.92],[-.04,-1.11],[.44,-.95],[.77,-.44],[.99,.13],[.87,.60],[.43,1.01],[-.10,.91],[-.54,.93]],rough:.36},
  shooter: {skin:['#b0d1a4','#4b8260','#24483f'],eye:'#c4ff8c',bone:'#d3ceae',shape:[[-1.11,.61],[-1.04,.03],[-1.23,-.36],[-.87,-.83],[-.39,-.99],[.11,-.88],[.70,-.92],[1.11,-.50],[1.15,.05],[.98,.56],[.48,.90],[-.24,.89],[-.70,.86]],rough:.49},
  splitter: {skin:['#d1d69b','#78945a','#38473c'],eye:'#f5e49a',bone:'#d6ddbb',shape:[[-1.1,.53],[-1.18,-.11],[-.96,-.68],[-.48,-.99],[-.05,-.68],[.33,-1.02],[.84,-.86],[1.18,-.32],[1.17,.28],[.89,.79],[.44,.92],[-.05,.70],[-.55,.91],[-.99,.76]],rough:.45},
  brute: {skin:['#aab99c','#55774d','#2d4233'],eye:'#ffca72',bone:'#d7c7a1',shape:[[-1.22,.49],[-1.28,-.07],[-.96,-.65],[-.68,-1.03],[-.25,-.94],[.35,-1.08],[.83,-.77],[1.25,-.31],[1.26,.40],[.87,.81],[.33,.91],[-.28,1.0],[-.86,.81]],rough:.18},
  charger: {skin:['#bfd19b','#6b8752','#344432'],eye:'#ffb669',bone:'#e4b584',shape:[[-1.04,.64],[-1.17,.14],[-.92,-.57],[-.60,-1.0],[0,-1.15],[.65,-.95],[1.10,-.41],[1.14,.22],[.92,.68],[.36,.97],[-.28,1.0]],rough:.20},
  bulwark: {skin:['#a8bfb5','#668781','#30483e'],eye:'#baffd1',bone:'#cbd1c5',shape:[[-1.27,.70],[-1.34,.02],[-1.13,-.54],[-.74,-.91],[-.33,-1.07],[.42,-1.03],[.93,-.84],[1.31,-.31],[1.34,.55],[.81,.92],[-.65,.95]],rough:.09},
  shaman: {skin:['#b4ca9d','#577f63','#263e38'],eye:'#ecb8ff',bone:'#dbd0bb',shape:[[-.99,.69],[-1.18,.09],[-.84,-.46],[-.69,-.84],[-.25,-1.11],[.08,-1.34],[.48,-1.03],[.84,-.70],[1.16,.13],[.98,.68],[.54,1.0],[-.39,1.0]],rough:.30},
  spitter: {skin:['#b9ce66','#7e9a37','#334b21'],eye:'#e5ff9c',bone:'#d9d5a7',shape:[[-1.09,.70],[-1.31,.26],[-1.27,-.20],[-1.04,-.72],[-.48,-.92],[-.15,-1.12],[.27,-.84],[.74,-.96],[1.16,-.61],[1.34,.05],[1.23,.63],[.68,.94],[.04,1.06],[-.59,.94]],rough:.48},
  burrower:{waveArt:true,skin:['#b4c397','#739053','#364e32'],eye:'#ffd98a',bone:'#ded8a8',accent:'#9eaf70',shape:[[-1.07,.51],[-1.12,-.04],[-.90,-.61],[-.45,-.91],[.04,-.97],[.63,-.82],[1.09,-.38],[1.13,.20],[.83,.73],[.15,.93],[-.53,.86]],rough:.12,limbs:'legs',crest:'spikes',texture:'rock',face:'mask'},
  stalker:{waveArt:true,skin:['#8eae83','#4b774a','#243d31'],eye:'#ffbc66',bone:'#e3cfa2',accent:'#9bb06f',shape:[[-.79,.68],[-.98,.13],[-.79,-.57],[-.33,-.99],[.12,-1.12],[.57,-.85],[.84,-.35],[.93,.25],[.63,.78],[.11,1.13],[-.37,.95]],rough:.10,limbs:'pincers',crest:'blades',texture:'scales',face:'fangs'},
  detonator:{waveArt:true,skin:['#cdd183','#958646','#504e30'],eye:'#ffb966',bone:'#e2d0a4',accent:'#ed9942',shape:[[-1.02,.59],[-1.12,.02],[-1.04,-.55],[-.56,-.95],[.03,-1.05],[.66,-.85],[1.08,-.38],[1.17,.12],[.97,.63],[.45,.94],[-.12,1.03],[-.58,.87]],rough:.42,limbs:'heavy',crest:'pods',texture:'veins',face:'detonator'},
  leech:{waveArt:true,skin:['#a2c09c','#608b5d','#2e5142'],eye:'#ecdf99',bone:'#dccd9f',accent:'#b2cb85',shape:[[-.70,.57],[-.89,.10],[-.80,-.50],[-.46,-.92],[.10,-1.08],[.60,-.82],[.83,-.31],[.79,.34],[.54,.91],[-.01,1.19],[-.48,.96]],rough:.43,limbs:'tendrils',crest:'fin',texture:'scales',face:'sucker'},
  sentinel:{waveArt:true,skin:['#afd1ae','#799790','#3c5950'],eye:'#bbebfa',bone:'#c6d8bc',accent:'#9ad8d9',shape:[[-1.04,.66],[-1.08,-.17],[-.70,-.84],[-.19,-1.01],[.35,-.99],[.88,-.70],[1.06,-.05],[.96,.62],[.49,.94],[-.54,.87]],rough:.05,limbs:'heavy',crest:'cowl',texture:'plates',face:'sentinel'},
  wisp:{waveArt:true,skin:['#d2e5b5','#82aa8c','#385d54'],eye:'#e4fdd1',bone:'#e0efce',accent:'#b6e6ca',shape:[[-.74,.43],[-.94,-.15],[-.79,-.68],[-.38,-.97],[.10,-1.03],[.61,-.82],[.82,-.32],[.72,.25],[.46,.66],[.13,.98],[-.17,1.14],[-.31,.75],[-.57,.78]],rough:.52,limbs:null,crest:'fin',texture:'veins',face:'wisp'},
  broodling:{waveArt:true,skin:['#d5d4a0','#86a454','#3d5835'],eye:'#ffeda0',bone:'#dddcaf',accent:'#d7e38b',shape:[[-1.05,.49],[-1.13,-.15],[-.85,-.72],[-.42,-.99],[-.02,-.83],[.42,-1.02],[.93,-.65],[1.11,-.12],[.98,.54],[.58,.93],[.04,.96],[-.48,.91]],rough:.45,limbs:'pincers',crest:'cap',texture:'growths',face:'many'},
  warden: {skin:['#90a78a','#3e6447','#1c362c'],eye:'#ffcb69',bone:'#c7c29a',shape:[[-1.32,.68],[-1.43,.03],[-1.12,-.62],[-.90,-.99],[-.32,-1.18],[.22,-1.05],[.66,-1.13],[1.18,-.59],[1.43,.10],[1.29,.63],[.81,.97],[.11,1.10],[-.65,1.01]],rough:.12},
  hive: {skin:['#d8ca86','#8c8550','#493d38'],eye:'#ffb451',bone:'#e1c894',shape:[[-1.15,.76],[-1.33,.12],[-1.27,-.40],[-.94,-.87],[-.46,-1.08],[.05,-1.25],[.52,-1.11],[1.03,-.82],[1.30,-.26],[1.26,.39],[.95,.81],[.35,1.04],[-.36,1.04]],rough:.32},
  titan: {skin:['#c0d0af','#819382','#415b47'],eye:'#d9ff90',bone:'#d6dbc1',shape:[[-1.38,.72],[-1.42,.01],[-1.26,-.70],[-.91,-1.08],[-.49,-1.39],[-.05,-1.13],[.35,-.95],[.78,-1.1],[1.19,-.63],[1.4,-.12],[1.35,.66],[.81,.95],[.09,1.11],[-.87,.98]],rough:.01},
  maw: {skin:['#aac396','#57724d','#303e30'],eye:'#ffcc85',bone:'#eadab6',shape:[[-1.32,.60],[-1.40,.02],[-1.07,-.58],[-.82,-.99],[-.35,-.92],[.05,-1.16],[.52,-.96],[.89,-1.01],[1.2,-.50],[1.40,.10],[1.20,.73],[.66,1.00],[.05,1.05],[-.58,.98]],rough:.25}
};

function monsterType(e) {
  if(typeof e.type==='string'&&Object.hasOwn(monsterArt,e.type))return e.type;
  if(e.boss)return ['warden','hive','titan','maw'][e.bossIndex??0]??'warden';
  if(e.elite)return ['charger','bulwark','shaman','spitter'].includes(e.eliteType)?e.eliteType:'brute';
  return e.shooter?'shooter':e.splitter?'splitter':e.runner?'runner':e.brute?'brute':'crawler';
}

function monsterContour(g,points,round=.12){
  const edge=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const first=edge(points[0],points[1],round);
  g.beginPath();g.moveTo(first[0],first[1]);
  for(let i=1;i<=points.length;i++){
    const here=points[i%points.length],prior=points[(i-1)%points.length],after=points[(i+1)%points.length];
    const from=edge(here,prior,round),to=edge(here,after,round);
    g.lineTo(from[0],from[1]);g.quadraticCurveTo(here[0],here[1],to[0],to[1]);
  }
  g.closePath();
}

function monsterSurface(g,points,palette,round=.12,stroke='#192922'){
  const color=g.createLinearGradient(-1,-1.15,.8,1);
  color.addColorStop(0,palette[0]);color.addColorStop(.40,palette[1]);color.addColorStop(1,palette[2]);
  monsterContour(g,points,round);g.fillStyle=color;g.fill();g.strokeStyle=stroke;g.lineWidth=.073;g.stroke();
}

function monsterClaw(g,x,y,side,size,palette,long=false){
  g.save();g.translate(x,y);g.scale(side*size,size);
  const arm=long?[[-.35,-.43],[.18,-.62],[.67,-.39],[.93,.03],[.91,.43],[.58,.61],[.28,.38],[.05,.63],[-.29,.24]]:
    [[-.46,-.42],[.16,-.59],[.55,-.4],[.73,.05],[.57,.47],[.14,.55],[-.32,.30]];
  monsterSurface(g,arm,palette,.33);
  ellipse(g,'#c8dfa347',.05,-.32,.28,.09);
  for(let i=0;i<2;i++){
    const cx=.24+i*.26;
    monsterContour(g,[[cx-.14,.26],[cx+.19,.30],[cx+.07,.76],[cx-.07,.54]],.13);
    g.fillStyle='#c9c9a3';g.fill();g.lineWidth=.045;g.strokeStyle='#344331';g.stroke();
  }
  g.restore();
}

function monsterHorn(g,x,y,side,length,width,color){
  g.save();g.translate(x,y);g.scale(side*width,length);
  monsterContour(g,[[-.46,.14],[-.61,-.30],[-.34,-.82],[.29,-1.15],[.50,-.86],[.24,-.39],[.48,.10]],.12);
  const gradient=g.createLinearGradient(-.55,-.9,.48,.05);
  gradient.addColorStop(0,'#e6d7a5');gradient.addColorStop(.52,color);gradient.addColorStop(1,'#46543b');
  g.fillStyle=gradient;g.fill();g.strokeStyle='#28372b';g.lineWidth=.09;g.stroke();
  g.strokeStyle='#4c593d99';g.lineWidth=.10;
  for(const height of [-.26,-.54,-.78]){g.beginPath();g.moveTo(-.31,height);g.quadraticCurveTo(.03,height-.09,.31,height);g.stroke();}
  g.restore();
}

function monsterSac(g,x,y,rx,ry,inner){
  const fill=g.createRadialGradient(x-rx*.35,y-ry*.40,.04,x,y,Math.max(rx,ry));
  fill.addColorStop(0,'#eff7b6');fill.addColorStop(.34,inner);fill.addColorStop(1,'#335a30');
  ellipse(g,'#203c31',x,y,rx*1.12,ry*1.12);
  ellipse(g,fill,x,y,rx,ry);
  g.strokeStyle='#ecf7b35e';g.lineWidth=.052;g.beginPath();g.moveTo(x-rx*.55,y-ry*.22);g.quadraticCurveTo(x-rx*.58,y-ry*.80,x+rx*.35,y-ry*.65);g.stroke();
  ellipse(g,'#eef9d6a3',x-rx*.31,y-ry*.39,rx*.16,ry*.10);
}

function monsterPlate(g,points,palette){
  monsterSurface(g,points,palette,.06,'#263b31');
  g.strokeStyle='#e2edbb88';g.lineWidth=.041;g.beginPath();g.moveTo(points[0][0],points[0][1]);
  for(const point of points.slice(1,3))g.lineTo(point[0],point[1]);g.stroke();
}

function monsterEye(g,x,y,size,color,side=1){
  g.save();g.translate(x,y);g.scale(side*size,size);
  monsterContour(g,[[-.39,-.08],[-.12,-.23],[.32,-.04],[.36,.12],[.08,.24],[-.32,.16]],.30);
  g.fillStyle='#182923';g.fill();
  g.strokeStyle='#1a2920';g.lineWidth=.065;g.stroke();
  ellipse(g,color,.025,.015,.20,.145);
  ellipse(g,'#232d1e',.055,.015,.067,.143);
  ellipse(g,'#fff5bd',-.045,-.055,.057,.051);
  g.strokeStyle='#1e3529';g.lineWidth=.085;g.beginPath();g.moveTo(-.4,-.21);g.lineTo(.02,-.20);g.lineTo(.33,-.05);g.stroke();
  g.restore();
}

function monsterJaw(g,x,y,width,height,bone,fangs=5){
  g.save();g.translate(x,y);g.scale(width,height);
  monsterContour(g,[[-.66,-.01],[-.44,-.22],[-.13,-.11],[.35,-.21],[.65,-.08],[.65,.35],[.35,.57],[-.12,.63],[-.55,.40]],.27);
  g.fillStyle='#46503b';g.fill();g.strokeStyle='#25382a';g.lineWidth=.075;g.stroke();
  monsterContour(g,[[-.59,.04],[-.32,-.11],[-.02,-.04],[.35,-.10],[.56,.04],[.55,.35],[.27,.50],[-.21,.52],[-.44,.29]],.25);
  const voidColor=g.createLinearGradient(0,-.13,0,.6);voidColor.addColorStop(0,'#101b16');voidColor.addColorStop(1,'#402e2b');
  g.fillStyle=voidColor;g.fill();
  ellipse(g,'#865746',.04,.40,.28,.12);
  for(let i=0;i<fangs;i++){
    const xx=-.47+i*.94/(fangs-1);
    monsterContour(g,[[xx-.10,-.05],[xx+.095,-.055],[xx+.015,.22+(i%2)*.08]],.05);
    g.fillStyle=bone;g.fill();g.lineWidth=.021;g.strokeStyle='#4b5037';g.stroke();
  }
  for(const xx of [-.34,.34]){
    monsterContour(g,[[xx-.09,.40],[xx+.11,.43],[xx+.025,.20]],.06);g.fillStyle=bone;g.fill();
  }
  g.strokeStyle='#a9c86c94';g.lineWidth=.036;g.beginPath();g.moveTo(-.48,.31);g.quadraticCurveTo(-.24,.36,-.08,.26);g.stroke();
  g.restore();
}

function waveMonsterShard(g,x,y,width,height,palette,lean=0){
  const points=[[x-width*.60,y],[x-width*.35+lean*.25,y-height*.63],[x+lean,y-height],[x+width*.60+lean*.22,y-height*.35],[x+width*.38,y+.04]];
  monsterPlate(g,points,palette);
  g.strokeStyle=palette[0];g.lineWidth=.052;g.beginPath();g.moveTo(x+lean,y-height);g.lineTo(x-width*.12,y-.04);g.stroke();
}

function waveMonsterOrb(g,x,y,rx,ry,color){
  ellipse(g,'#23372e',x,y,rx*1.12,ry*1.12);
  const grad=g.createRadialGradient(x-rx*.33,y-ry*.26,rx*.08,x,y,Math.max(rx,ry));
  grad.addColorStop(0,'#f5f5c7');grad.addColorStop(.31,color);grad.addColorStop(1,'#33533a');
  ellipse(g,grad,x,y,rx,ry);
  ellipse(g,'#ffffff77',x-rx*.26,y-ry*.28,rx*.15,ry*.10);
}

function waveMonsterLimb(g,side,y,size,art,kind){
  g.save();g.translate(side*.75,y);g.scale(side*size,size);
  if(kind==='legs'){
    monsterSurface(g,[[-.34,-.22],[.24,-.46],[.60,-.19],[.59,.27],[.88,.60],[.65,.62],[.32,.42],[.25,.08],[-.21,.25]],art.skin,.20);
    monsterContour(g,[[.70,.46],[.94,.59],[.84,.78],[.57,.63]],.06);g.fillStyle=art.bone;g.fill();g.strokeStyle='#263e2b';g.lineWidth=.05;g.stroke();
  }else if(kind==='pincers'){
    monsterSurface(g,[[-.38,-.29],[.16,-.43],[.63,-.38],[.93,-.04],[.69,.08],[.51,-.03],[.40,.15],[.82,.35],[.72,.56],[.35,.49],[-.15,.31]],art.skin,.13);
    g.strokeStyle=art.skin[0];g.lineWidth=.065;g.beginPath();g.moveTo(.27,-.28);g.lineTo(.54,-.26);g.lineTo(.66,-.14);g.stroke();
  }else if(kind==='tendrils'){
    g.strokeStyle='#233d2a';g.lineWidth=.23;g.lineCap='round';g.beginPath();g.moveTo(-.35,-.10);g.quadraticCurveTo(.28,-.53,.45,.02);g.quadraticCurveTo(.60,.49,.92,.25);g.stroke();
    g.strokeStyle=art.skin[1];g.lineWidth=.15;g.stroke();g.strokeStyle=art.skin[0];g.lineWidth=.052;g.stroke();
  }else monsterClaw(g,.15,0,1,.82,art.skin,kind==='heavy');
  g.restore();
}

function waveMonsterCrest(g,art){
  const accent=art.accent??art.eye, crest=art.crest;
  if(crest==='blades'){
    waveMonsterShard(g,-.57,-.65,.53,.80,['#c2d298','#688654','#2f4a34'],-.38);
    waveMonsterShard(g,.58,-.66,.53,.76,['#c2d298','#688654','#2f4a34'],.39);
    monsterPlate(g,[[-.26,-.95],[.03,-1.22],[.30,-.89],[.06,-.68]],['#b4c68d','#567a48','#2d4a32']);
  }else if(crest==='spikes'){
    const colors=art.skin;
    for(const [x,y,h,w,lean] of [[-.73,-.65,.53,.29,-.08],[-.29,-.93,.53,.36,-.04],[.18,-.99,.64,.36,.10],[.66,-.72,.47,.32,.16]])waveMonsterShard(g,x,y,w,h,colors,lean);
  }else if(crest==='pods'){
    waveMonsterOrb(g,-.56,-.83,.34,.37,accent);waveMonsterOrb(g,.57,-.83,.35,.35,accent);waveMonsterOrb(g,0,-1.10,.37,.41,accent);
  }else if(crest==='fin'){
    monsterPlate(g,[[-.95,-.44],[-.71,-.99],[-.26,-1.29],[.05,-.87],[.39,-1.29],[.84,-.91],[.97,-.46],[.36,-.57]],['#bfda99',accent,art.skin[2]]);
    g.strokeStyle='#d1e2af';g.lineWidth=.055;g.beginPath();g.moveTo(-.24,-1.18);g.lineTo(-.41,-.66);g.moveTo(.39,-1.18);g.lineTo(.49,-.65);g.stroke();
  }else if(crest==='cap'){
    monsterSurface(g,[[-1.0,-.53],[-.94,-.97],[-.52,-1.19],[-.09,-1.29],[.48,-1.18],[.89,-.88],[1.02,-.54],[.34,-.67],[-.41,-.62]],['#d3d9a0',accent,art.skin[2]],.42);
    for(const [x,y] of [[-.58,-.91],[-.18,-1.09],[.31,-1.03],[.66,-.84]])ellipse(g,'#ece2ad8c',x,y,.12,.08);
    g.strokeStyle='#6d8253';g.lineWidth=.08;g.beginPath();g.moveTo(-.91,-.55);g.quadraticCurveTo(0,-.79,.94,-.57);g.stroke();
  }else if(crest==='cowl'){
    monsterSurface(g,[[-1.0,-.45],[-.69,-1.04],[-.17,-1.32],[.38,-1.21],[.88,-.77],[1.05,-.30],[.58,-.49],[.30,-.85],[-.3,-.89],[-.62,-.45]],['#9db294',accent,art.skin[2]],.21);
  }
}

function waveMonsterCarapace(g,art){
  const texture=art.texture,accent=art.accent??art.skin[0];
  if(texture==='plates'||texture==='rock'){
    const pal=[art.skin[0],art.skin[1],art.skin[2]];
    monsterPlate(g,[[-.81,-.71],[-.49,-.94],[-.12,-.79],[-.22,-.48],[-.57,-.40]],pal);
    monsterPlate(g,[[.02,-.80],[.44,-.94],[.80,-.60],[.59,-.36],[.19,-.47]],pal);
    for(const s of [-1,1])monsterPlate(g,[[s*.68,.02],[s*.95,-.21],[s*1.06,.06],[s*.89,.58],[s*.61,.43]],pal);
    if(texture==='rock'){
      g.strokeStyle='#47634b';g.lineWidth=.07;g.beginPath();g.moveTo(-.47,-.91);g.lineTo(-.51,-.68);g.lineTo(-.34,-.56);g.moveTo(.8,-.59);g.lineTo(.59,-.63);g.lineTo(.48,-.39);g.stroke();
      g.strokeStyle='#d8dfbb66';g.lineWidth=.04;g.beginPath();g.moveTo(-.83,.35);g.lineTo(-.70,.19);g.lineTo(-.57,.22);g.stroke();
    }
  }else if(texture==='veins'){
    g.strokeStyle=accent;g.lineWidth=.075;
    for(const s of [-1,1]){g.beginPath();g.moveTo(s*.73,-.57);g.lineTo(s*.81,-.21);g.lineTo(s*.59,.11);g.lineTo(s*.83,.48);g.stroke();}
    for(const s of [-1,1]){ellipse(g,'#425c3b',s*.66,.48,.09,.12);ellipse(g,accent,s*.66,.46,.045,.06);}
  }else if(texture==='scales'){
    g.strokeStyle='#456643';g.lineWidth=.054;
    for(const s of [-1,1])for(let j=0;j<3;j++){
      const x=s*(.65+.06*(j%2)),y=-.65+j*.29;
      g.beginPath();g.moveTo(x-.11,y);g.quadraticCurveTo(x,y+.16,x+.12,y);g.stroke();
    }
  }else if(texture==='growths'){
    for(const [x,y,r] of [[-.70,-.38,.22],[.71,-.55,.19],[-.85,.13,.15],[.67,.54,.16]])waveMonsterOrb(g,x,y,r,r*.78,accent);
  }
}

function waveMonsterMouth(g,art){
  const accent=art.accent??art.eye;
  switch(art.face){
    case 'detonator':
      monsterEye(g,-.38,-.37,.80,art.eye,1);monsterEye(g,.38,-.37,.80,art.eye,-1);
      ellipse(g,'#574331',0,.22,.59,.57);waveMonsterOrb(g,0,.22,.47,.46,accent);
      for(let i=0;i<4;i++){
        const a=i*fullCircle/4+.55;
        g.strokeStyle='#78452b';g.lineWidth=.075;g.beginPath();g.moveTo(Math.cos(a)*.49,.22+Math.sin(a)*.49);g.lineTo(Math.cos(a+.15)*.27,.22+Math.sin(a+.15)*.28);g.stroke();
      }
      ellipse(g,'#fff2ca95',-.08,.09,.14,.11);ellipse(g,'#fff1b177',.08,.25,.075,.052);break;
    case 'sentinel':
      monsterPlate(g,[[-.58,-.49],[.02,-.66],[.59,-.45],[.46,.02],[-.45,.06]],['#d2dcc8','#8da997','#405e4c']);
      ellipse(g,'#224337',0,-.22,.40,.27);
      waveMonsterOrb(g,0,-.22,.29,.19,'#89d6dc');
      monsterPlate(g,[[-.45,.16],[-.24,.02],[.31,.02],[.46,.18],[.40,.72],[-.40,.72]],['#b0cbb3','#78988c','#405d52']);
      box(g,'#263c34',-.29,.27,.58,.29);ellipse(g,'#79999a',0,.42,.22,.11);ellipse(g,'#c4f5f3',0,.40,.11,.065);break;
    case 'wisp':
      ellipse(g,'#527e67b0',0,-.08,.60,.40);
      for(const s of [-1,1]){
        ellipse(g,'#dff5cb',s*.25,-.17,.19,.225);ellipse(g,'#426646',s*.25,-.14,.068,.135);ellipse(g,'#fffedb',s*.25-.055,-.22,.05,.06);
      }
      g.strokeStyle='#d0f1c480';g.lineWidth=.055;g.beginPath();g.moveTo(-.38,.30);g.quadraticCurveTo(-.16,.53,-.29,.81);g.moveTo(.31,.31);g.quadraticCurveTo(.08,.66,.24,.92);g.stroke();break;
    case 'mask':
      monsterPlate(g,[[-.53,-.52],[.05,-.70],[.54,-.48],[.44,.43],[0,.73],[-.43,.40]],['#cbcfab','#8c9b77','#40583e']);
      for(const s of [-1,1])monsterEye(g,s*.26,-.18,.70,art.eye,-s);
      for(const s of [-1,0,1])box(g,'#3b543f',s*.18-.056,.14,.11,.32);break;
    case 'fangs':
      monsterEye(g,-.38,-.32,.94,art.eye,1);monsterEye(g,.38,-.32,.94,art.eye,-1);
      monsterJaw(g,0,.12,1.08,1.16,art.bone,6);
      monsterHorn(g,-.57,.59,-1,.40,.32,art.bone);monsterHorn(g,.57,.59,1,.40,.32,art.bone);break;
    case 'sucker':
      monsterEye(g,-.38,-.28,.84,art.eye,1);monsterEye(g,.38,-.28,.84,art.eye,-1);
      ellipse(g,'#243926',0,.31,.54,.43);ellipse(g,accent,0,.31,.42,.32);ellipse(g,'#172c22',0,.31,.32,.23);
      for(let i=0;i<7;i++){
        const a=i*fullCircle/7;
        const x=Math.cos(a),y=Math.sin(a);
        monsterContour(g,[[x*.39-y*.06,.31+y*.29+x*.04],[x*.39+y*.06,.31+y*.29-x*.04],[x*.22,.31+y*.15]],.05);g.fillStyle=art.bone;g.fill();
      }break;
    case 'many':
      monsterEye(g,-.49,-.21,.84,art.eye,1);monsterEye(g,.49,-.21,.84,art.eye,-1);monsterEye(g,0,-.50,.66,art.eye,1);
      monsterJaw(g,0,.18,.94,.93,art.bone,6);break;
    default:
      monsterEye(g,-.35,-.21,1,art.eye,1);monsterEye(g,.35,-.21,1,art.eye,-1);monsterJaw(g,0,.16,1,1,art.bone,5);
  }
}

function paintWaveMonster(g,art,variant){
  g.save();
  waveMonsterCrest(g,art);
  monsterSurface(g,art.shape,art.skin,art.rough??.26);
  g.save();monsterContour(g,art.shape,art.rough??.26);g.clip();
  ellipse(g,'#e1edb333',-.24,-.62,.53,.29);
  ellipse(g,'#28422d65',0,.73,.74,.23);
  for(let i=0;i<8;i++){
    const angle=(i*.77+variant*.47)*Math.PI;
    const x=Math.cos(angle)*(.66+(i%3)*.07),y=Math.sin(angle)*.73;
    ellipse(g,'#29482f90',x,y,.055,.035);ellipse(g,'#d2e2a653',x-.015,y-.025,.033,.018);
  }
  g.restore();
  waveMonsterCarapace(g,art);waveMonsterMouth(g,art);
  combat16?.eliteTrim(g,art);
  g.restore();
}

function finishMonsterSprite(canvas){
  const flash=document.createElement('canvas');flash.width=flash.height=monsterCanvasSize;
  const h=flash.getContext('2d');h.drawImage(canvas,0,0);h.globalCompositeOperation='source-atop';h.fillStyle='#e4ffc2';h.fillRect(0,0,monsterCanvasSize,monsterCanvasSize);h.globalCompositeOperation='source-over';
  return {canvas,flash};
}

function buildMonsterSprite(type,variant){
  const art=monsterArt[type],canvas=document.createElement('canvas');
  canvas.width=canvas.height=monsterCanvasSize;
  const g=canvas.getContext('2d');
  g.translate(monsterCanvasSize/2,monsterCanvasSize/2);g.scale(monsterUnit*.94,monsterUnit);
  if(art.waveArt){paintWaveMonster(g,art,variant);return finishMonsterSprite(canvas);}
  const [light,mid,shadow]=art.skin;
  const armored=['brute','bulwark','warden','titan'].includes(type);
  const toxin=['shooter','spitter','hive'].includes(type);
  const large=['warden','hive','titan','maw'].includes(type);
  const fast=type==='runner'||type==='charger';

  // The horns and growths stay attached to the torso.
  for(const side of [-1,1]){
    if(type==='charger'||type==='maw')monsterHorn(g,side*.62,-.80,side,large?.66:.61,.51,art.bone);
    else if(type==='warden')monsterHorn(g,side*.94,-.59,side,.84,.57,'#849a65');
    else if(type==='runner')monsterHorn(g,side*.53,-.64,side,.48,.35,'#84995d');
    if(toxin&&type!=='spitter')monsterSac(g,side*.96,-.45,large?.36:.31,large?.56:.42,type==='hive'?'#dba85a':'#a5cf63');
    if(type==='spitter')monsterSac(g,side*.98,-.62,.41,.54,'#bce849');
  }
  if(type==='spitter'){
    monsterSac(g,-.36,-1.04,.47,.48,'#c7f153');monsterSac(g,.46,-1.12,.41,.43,'#d4f35b');
    monsterSac(g,.01,-1.26,.43,.50,'#b9e93b');
  }
  if(type==='warden'){
    for(const [x,y,length] of [[-.57,-.86,.63],[0,-1.07,.67],[.51,-.84,.52]])monsterHorn(g,x,y,x<0?-1:1,length,.36,'#71865b');
    // Jagged growths across the shell give the Warden its unmistakable crown.
    monsterPlate(g,[[-1.18,-.44],[-1.45,-.77],[-1.26,-.87],[-.92,-.67],[-.86,-.30]],['#9aad86','#526e51','#304a39']);
    monsterPlate(g,[[.92,-.64],[1.37,-.90],[1.53,-.59],[1.24,-.43],[1.04,-.30]],['#9eae86','#577352','#2b4835']);
  }
  if(type==='titan'){
    // Irregular quarry-stone skyline rather than a pair of horns.
    monsterPlate(g,[[-1.26,-.58],[-1.13,-1.25],[-.77,-1.66],[-.36,-1.42],[-.58,-.79]],['#c9d7b5','#829483','#405743']);
    monsterPlate(g,[[-.65,-.91],[-.22,-1.58],[.21,-1.37],[.39,-.89]],['#d0dbc0','#8c9c88','#50634b']);
    monsterPlate(g,[[.31,-.82],[.79,-1.48],[1.02,-1.26],[1.17,-.6]],['#b8c8ac','#768b77','#465b48']);
  }
  if(type==='shaman'||type==='hive'){
    for(const [x,y,length] of [[-.49,-.76,.45],[0,-1.07,.44],[.48,-.79,.52]]){
      if(type==='hive')monsterHorn(g,x,y,x<0?-1:1,length,.30,'#bf8752');
      else {
        monsterContour(g,[[x-.21,y+.18],[x-.10,y-length],[x+.12,y-length*.60],[x+.25,y+.10]],.04);
        g.fillStyle='#9b8fb0';g.fill();g.lineWidth=.055;g.strokeStyle='#3a4743';g.stroke();
        g.strokeStyle='#d9c6e9';g.lineWidth=.055;g.beginPath();g.moveTo(x-.08,y-length*.80);g.lineTo(x+.03,y-length*.18);g.stroke();
      }
    }
  }

  monsterSurface(g,art.shape,art.skin,art.rough);
  // Internal strata, pores, skin folds and scratches are baked into the sprite.
  g.save();monsterContour(g,art.shape,art.rough);g.clip();
  ellipse(g,'#dce8a62d',-.29,-.53,.63,.45);
  ellipse(g,'#233f2e85',.16,.72,.83,.28);
  g.strokeStyle='#d6dda875';g.lineWidth=.052;g.beginPath();g.moveTo(-.92,-.13);g.quadraticCurveTo(-1.04,-.61,-.50,-.73);g.stroke();
  let randomSeed=(type.charCodeAt(0)*153+type.length*31+variant*3571)>>>0;
  const rand=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};
  for(let n=0;n<(large?37:25);n++){
    const x=rand()*2.2-1.1,y=rand()*2.1-1.05,r=.029+rand()*.065;
    if(Math.abs(x)<.66&&y>-.33&&y<.58)continue;
    ellipse(g,'#263e2c73',x,y,r,r*.7);
    ellipse(g,'#d6e6aa3b',x-r*.17,y-r*.38,r*.62,r*.24);
  }
  g.strokeStyle='#2948358a';g.lineWidth=.046;
  for(let i=0;i<5;i++){
    const x=-.77+rand()*1.55,y=.48+rand()*.38;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x-.12,y-.11,x+.11,y-.13);g.stroke();
  }
  if(armored||type==='splitter'){
    const crackX=variant===0?-.18:.34;
    g.strokeStyle='#294133';g.lineWidth=.066;g.beginPath();g.moveTo(crackX,-1.01);g.lineTo(crackX-.07,-.70);g.lineTo(crackX+.14,-.55);g.lineTo(crackX+.02,-.38);g.stroke();
    g.strokeStyle='#dce1a954';g.lineWidth=.035;g.translate(.045,0);g.stroke();g.translate(-.045,0);
  }
  g.restore();

  // Each species carries different anatomy. Keep the central face legible.
  if(type==='warden'){
    const carapace=['#718768','#3c5d46','#263e31'];
    monsterPlate(g,[[-1.02,-.47],[-.75,-1.02],[-.12,-1.08],[-.31,-.56],[-.64,-.38]],carapace);
    monsterPlate(g,[[.06,-1.07],[.72,-.95],[1.03,-.48],[.63,-.49],[.27,-.31]],carapace);
    monsterPlate(g,[[-.96,-.10],[-1.26,.05],[-1.18,.50],[-.82,.73],[-.59,.47]],carapace);
    monsterPlate(g,[[.94,-.09],[1.27,.07],[1.17,.56],[.72,.76],[.57,.38]],carapace);
    g.strokeStyle='#d1ac5f';g.lineWidth=.086;g.beginPath();g.moveTo(-.74,-.81);g.lineTo(-.43,-.73);g.lineTo(-.25,-.53);g.moveTo(.26,-.76);g.lineTo(.53,-.71);g.lineTo(.76,-.47);g.stroke();
    ellipse(g,'#c0ad63',-.96,.25,.10,.07);ellipse(g,'#c0ad63',.96,.25,.10,.07);
  }else if(type==='titan'){
    const stone=['#c6d4b4','#8a9b83','#556b51'];
    monsterPlate(g,[[-1.32,-.15],[-1.25,-.67],[-.91,-1.05],[-.54,-1.24],[-.43,-.70],[-.65,-.22],[-.95,.18]],stone);
    monsterPlate(g,[[-.46,-1.26],[-.08,-1.18],[.22,-.80],[.03,-.53],[-.39,-.63]],['#dbe1c2','#9aa98a','#627759']);
    monsterPlate(g,[[.28,-1.01],[.79,-1.12],[1.15,-.55],[.85,-.28],[.36,-.45]],stone);
    monsterPlate(g,[[-1.20,.22],[-.90,-.14],[-.58,.16],[-.66,.82],[-1.07,.85]],stone);
    monsterPlate(g,[[.65,.01],[1.18,-.16],[1.29,.37],[1.07,.77],[.57,.66]],stone);
    g.strokeStyle='#436749';g.lineWidth=.075;g.beginPath();g.moveTo(-.93,-.94);g.lineTo(-.87,-.70);g.lineTo(-.59,-.63);g.lineTo(-.71,-.39);g.moveTo(.78,-1.02);g.lineTo(.71,-.83);g.lineTo(.96,-.63);g.stroke();
  }else if(armored||type==='charger'){
    const plate=[light,mid,shadow];
    monsterPlate(g,[[-.79,-.61],[-.48,-.92],[-.18,-.87],[-.13,-.54],[-.46,-.40],[-.77,-.45]],plate);
    monsterPlate(g,[[.13,-.59],[.33,-.89],[.77,-.72],[.91,-.40],[.61,-.36],[.31,-.41]],plate);
    for(const side of [-1,1])monsterPlate(g,[[side*.73,.00],[side*1.02,-.16],[side*1.17,.13],[side*.99,.68],[side*.68,.48]],plate);
    if(type==='bulwark'){
      monsterPlate(g,[[-.38,-.95],[-.20,-1.14],[.21,-1.10],[.44,-.80],[.11,-.57],[-.34,-.69]],[ '#b8c3b1','#83968c','#43594b']);
      for(const x of [-.96,.92])ellipse(g,'#d0dfb9',x,.25,.075,.055);
    }
  }else if(fast){
    for(let i=0;i<3;i++){
      const y=-.78+i*.14;
      monsterPlate(g,[[-.38,y-.11],[0,y-.19],[.40,y-.10],[.24,y+.055],[-.23,y+.075]],[light,mid,shadow]);
    }
  }
  if(toxin){
    for(const side of [-1,1]){
      monsterSac(g,side*.73,-.51,type==='spitter'?.35:large?.28:.23,type==='spitter'?.33:.24,type==='hive'?'#e7ad58':type==='spitter'?'#c8ed52':'#b7d977');
      g.strokeStyle='#273d32';g.lineWidth=.07;
      for(let i=0;i<3;i++){const y=.33+i*.14;g.beginPath();g.moveTo(side*.64,y);g.lineTo(side*.87,y-.06);g.stroke();}
    }
    if(type==='spitter'){
      g.strokeStyle='#b1dc52';g.lineWidth=.07;g.beginPath();g.moveTo(-.76,-.37);g.quadraticCurveTo(-.91,.21,-.40,.54);g.moveTo(.75,-.37);g.quadraticCurveTo(.93,.18,.42,.56);g.stroke();
      g.strokeStyle='#e0f7a1';g.lineWidth=.025;g.beginPath();g.moveTo(-.78,-.27);g.lineTo(-.77,.14);g.moveTo(.79,-.28);g.lineTo(.83,.08);g.stroke();
    }
  }
  if(type==='splitter'){
    g.strokeStyle='#3c5740';g.lineWidth=.14;g.beginPath();g.moveTo(-.03,-.78);g.quadraticCurveTo(.21,-.35,-.03,.12);g.quadraticCurveTo(-.16,.46,.02,.81);g.stroke();
    g.strokeStyle='#c6d39c';g.lineWidth=.041;g.translate(.07,.01);g.stroke();g.translate(-.07,-.01);
  }
  if(type==='shaman'){
    monsterPlate(g,[[-.60,-.71],[-.32,-.97],[0,-.80],[.31,-.97],[.63,-.64],[.27,-.39],[-.28,-.38]],[ '#c8c3a4','#777f65','#3c5340']);
    ellipse(g,'#443857',0,-.62,.20,.19);ellipse(g,'#dfb9eb',0,-.64,.11,.10);
    g.strokeStyle='#d2b3e5a1';g.lineWidth=.045;g.beginPath();g.moveTo(-.29,-.65);g.lineTo(-.17,-.49);g.lineTo(-.33,-.40);g.moveTo(.29,-.65);g.lineTo(.17,-.49);g.lineTo(.33,-.40);g.stroke();
  }
  if(type==='maw'||type==='hive'){
    monsterEye(g,-.63,-.56,.51,art.eye,1);monsterEye(g,.63,-.55,.51,art.eye,-1);
  }

  if(type==='splitter'){
    for(const side of [-1,1]){
      monsterEye(g,side*.55,-.12,.61,art.eye,side);monsterEye(g,side*.25,-.20,.50,art.eye,-side);
      monsterJaw(g,side*.47,.27,.53,.68,art.bone,4);
    }
  }else if(type==='titan'){
    monsterEye(g,.01,-.16,1.68,art.eye,1);
    // Single lens and blocky grinding teeth distinguish the ancient stone giant.
    monsterContour(g,[[-.59,.09],[-.37,.01],[.37,.04],[.61,.22],[.51,.64],[.12,.80],[-.43,.64]],.035);
    g.fillStyle='#26392d';g.fill();g.strokeStyle='#a5b49a';g.lineWidth=.12;g.stroke();
    for(let i=0;i<4;i++){
      const x=-.43+i*.24,y=.15+(i%2)*.035;
      monsterPlate(g,[[x-.075,y],[x+.14,y-.025],[x+.10,y+.29],[x-.09,y+.22]],[ '#e4e9cf','#b8c6a8','#60765f']);
    }
    for(let i=0;i<3;i++){
      const x=-.30+i*.28;
      monsterPlate(g,[[x-.10,.53],[x+.11,.45],[x+.13,.68],[x-.07,.69]],[ '#bfcbb1','#879e80','#4d684e']);
    }
  }else{
    monsterEye(g,-.39,-.18,type==='maw'?.74:.91,art.eye,1);
    monsterEye(g,.42,-.22,type==='maw'?.74:.91,art.eye,-1);
    if(type==='spitter'){
      ellipse(g,'#263a23',0,.38,.64,.44);ellipse(g,'#a0c73d',0,.38,.51,.33);ellipse(g,'#203e25',0,.38,.40,.255);
      ellipse(g,'#c4ef57',.055,.44,.25,.13);
      ellipse(g,'#f0ffa0',-.10,.41,.13,.052);
      for(const side of [-1,1]){
        ellipse(g,'#badf56',side*.30,.66,.095,.12);ellipse(g,'#edff95',side*.30-.025,.62,.028,.028);
      }
      monsterSac(g,.02,.84,.10,.12,'#d5f25b');
    }else if(type==='shooter'){
      ellipse(g,'#334738',0,.35,type==='spitter'?.57:.48,.34);
      ellipse(g,'#172c25',0,.35,.42,.23);ellipse(g,'#76a449',0,.39,.28,.13);
      monsterSac(g,.02,.37,.15,.10,'#c4e17a');
      for(const x of [-.39,.39]){monsterContour(g,[[x-.10,.15],[x+.10,.17],[x,.45]],.08);g.fillStyle=art.bone;g.fill();}
    }else{
      const broad=type==='maw'?1.37:type==='warden'?1.24:large?1.11:fast?.89:1;
      monsterJaw(g,.01,type==='maw'?.12:.17,broad,type==='maw'?1.38:type==='warden'?1.17:1,art.bone,type==='maw'?8:large?7:5);
    }
    if(armored||type==='maw'){
      monsterHorn(g,-.66,.51,-1,type==='warden'?.52:.37,type==='warden'?.35:.26,art.bone);monsterHorn(g,.65,.47,1,type==='warden'?.57:.39,type==='warden'?.36:.27,art.bone);
    }
  }
  return finishMonsterSprite(canvas);
}

function getMonsterSprite(type,seed){
  const common=['crawler','runner','shooter','splitter','brute'].includes(type);
  const variant=common?Math.abs(Math.floor((seed??0)*2))%2:0;
  const key=type+':'+variant;
  if(!monsterSprites.has(key)){
    const sprite=buildMonsterSprite(type,variant);
    sprite.parts=buildMonsterLimbs(type);
    monsterSprites.set(key,sprite);
  }
  return monsterSprites.get(key);
}

// Length is one complete left/right stride, measured in body radii.
const monsterGaits={
  scuttle:{length:3.55,rate:16,spread:.71,lift:.28,bob:.075,rock:.095,arm:.32},
  bound:  {length:4.65,rate:19,spread:.51,lift:.46,bob:.20,rock:.115,arm:.52},
  lumber: {length:3.75,rate:7.5,spread:.61,lift:.35,bob:.145,rock:.16,arm:.37},
  shuffle:{length:3.95,rate:11,spread:.52,lift:.27,bob:.10,rock:.105,arm:.28},
  crawl:  {length:4.65,rate:10,spread:.60,lift:0,bob:.05,rock:.14,arm:.47},
  hover:  {length:6.2,rate:4,spread:0,lift:0,bob:0,rock:.08,arm:0}
};
const monsterLocomotion={
  crawler:'scuttle',splitter:'scuttle',burrower:'scuttle',broodling:'scuttle',queen:'scuttle',hive:'scuttle',
  runner:'bound',stalker:'bound',
  brute:'lumber',charger:'lumber',bulwark:'lumber',juggernaut:'lumber',warden:'lumber',titan:'lumber',maw:'lumber',
  shooter:'shuffle',shaman:'shuffle',spitter:'shuffle',sentinel:'shuffle',detonator:'shuffle',
  leech:'crawl',devourer:'crawl',wisp:'hover',razorwing:'hover',embersmith:'lumber',thornburst:'shuffle'
};

function buildMonsterLimbs(type){
  const art=monsterArt[type],kind=monsterLocomotion[type],gait=monsterGaits[kind]??monsterGaits.shuffle;
  const heavy=kind==='lumber',scuttles=kind==='scuttle',runner=kind==='bound';
  const wide=bossTypes.includes(type)||type==='juggernaut'||type==='bulwark';
  // Bake gradients, joints and claws only once. The left side mirrors the right.
  function layer(paint){
    const img=document.createElement('canvas');
    img.width=img.height=96;
    const g=img.getContext('2d');
    g.translate(48,48);g.scale(48,48);paint(g);
    return img;
  }
  const arm=kind==='hover'?null:layer(g=>{
    if(art.limbs){
      g.translate(-.75,0);
      waveMonsterLimb(g,1,0,art.limbs==='tendrils'?.88:heavy?.84:.75,art,art.limbs);
    }else if(scuttles){
      g.translate(-.75,0);waveMonsterLimb(g,1,0,.77,art,'legs');
    }else monsterClaw(g,0,0,1,heavy?.81:runner?.65:.54,art.skin,heavy||runner);
  });
  const foot=kind==='hover'||kind==='crawl'?null:layer(g=>{
    // Ankle, bent hock, knuckle ridge and individual ivory nails.
    const hide=art.skin;
    monsterSurface(g,[[-.24,-.74],[.13,-.73],[.27,-.52],[.17,-.17],[.04,-.04],[-.23,-.14],[-.28,-.38]],hide,.24);
    if(scuttles){
      monsterSurface(g,[[-.23,-.4],[.14,-.54],[.39,-.42],[.52,-.12],[.37,-.03],[.23,-.25],[-.21,-.17]],hide,.15);
      monsterPlate(g,[[.31,-.18],[.52,-.26],[.66,.04],[.39,-.01]],[hide[0],art.bone,hide[2]]);
      return;
    }
    monsterSurface(g,[[-.30,-.03],[-.29,-.24],[-.13,-.40],[.12,-.36],[.31,-.27],[.42,-.08],[.27,.025],[-.17,.035]],hide,.21);
    if(heavy)monsterPlate(g,[[-.29,-.27],[-.16,-.49],[.13,-.5],[.30,-.33],[.17,-.22],[-.11,-.19]],hide);
    for(let i=0;i<(heavy?3:2);i++){
      const x=-.16+i*(heavy?.195:.29);
      monsterSurface(g,[[x,-.14],[x+.13,-.18],[x+.19,.045],[x+.02,.02]],['#fff4c9',art.bone,'#746b48'],.11,'#283222');
    }
  });
  return {gait,kind,arm,foot,shoulder:wide?1.08:runner?.69:heavy?.89:scuttles?.82:.88,
    footSize:heavy?1.14:runner?.94:1};
}

// Display-only state. Guests receive replacement enemies on each network update.
// Preserve their foot contact phase between packets without adding data to saves.
const monsterSteps=new WeakMap();
function monsterPose(e,time,r,parts){
  const seed=e.seed??0,{gait,kind}=parts,preview=e.preview||e.id==null;
  const animated=save.effects&&!steadyPreviews?.matches&&(!e.preview||e.livePreview);
  let s=monsterSteps.get(e);
  if(!s){
    s={x:e.x,y:e.y,last:time,clock:0,phase:seed,weight:0,dx:0,dy:0,lean:0};
    monsterSteps.set(e,s);
  }
  const face=Math.cos(e.face??0);
  if(!animated){
    s.x=e.x;s.y=e.y;s.last=time;s.weight=0;s.dx=s.dy=s.lean=0;
    s.step=s.swing=s.limp=0;s.lift=-.08;s.roll=0;s.sway=0;
    return s;
  }
  if(preview){
    s.clock=time;s.phase=time*gait.rate+seed;s.weight=1;s.dx=.55;s.dy=.45;s.lean=.04;
  }else{
    const dt=time-s.last,mx=e.x-s.x,my=e.y-s.y;
    s.x=e.x;s.y=e.y;s.last=time;
    if(mode==='play'&&dt>0&&dt<.32&&!online?.waiting&&!online?.failures){
      const dist=Math.hypot(mx,my),speed=dist/dt;
      const blend=1-Math.exp(-dt*17),moving=dist>.001&&speed<1600;
      s.weight+=((moving?Math.min(1,speed/Math.max(34,(e.speed??100)*.55)):0)-s.weight)*blend;
      if(moving){
        s.dx+=(mx/dist-s.dx)*blend;s.dy+=(my/dist-s.dy)*blend;
        const previous=s.phase;
        s.phase+=Math.min(dist*fullCircle/(r*gait.length),dt*(kind==='bound'?26:20));
        // A half-stride ends as one foot touches down. This uses the same
        // interpolated walk for local players and for replacement room frames.
        if(run.config.map===5 && kind!=='hover' && e.hp>0 && !(e.spawnMark>0)){
          const step=Math.floor(s.phase/Math.PI);
          if(step*Math.PI>previous)globalThis.kotatoVisual?.iceStep(e,parts,s,step%2?1:-1);
        }
      }
      s.lean+=(face*.065+s.dx*(e.sprint>0?.19:.055)-s.lean)*blend;
      s.clock+=dt;
    }
  }
  const hurt=e.hp>0&&e.maxHp>0?minmax((.38-e.hp/e.maxHp)/.26,0,1):0;
  const badSide=Math.sin(seed*5)<0?-1:1;
  // A sore leg spends less time bearing weight. The shoulder on that side drops.
  const a=s.phase+.33*hurt*badSide*Math.sin(s.phase);
  const step=Math.sin(a),swing=Math.cos(a),breath=Math.sin(s.clock*3.25+seed);
  const limp=hurt*badSide,load=hurt*(.5+.5*badSide*step);
  s.step=step*s.weight;s.swing=swing*s.weight;s.limp=limp;
  // Transfer the torso over the weight-bearing leg as the other knee rises.
  s.sway=s.step*(kind==='crawl'?.18:kind==='lumber'?-.115:-.07)+.065*limp;
  s.roll=s.lean-gait.rock*s.step+limp*.18-breath*.021;
  const rebound=kind==='lumber'?Math.sqrt(Math.abs(step)):step*step;
  s.lift=-.075-gait.bob*rebound*s.weight+.025*breath+.105*load;
  if(kind==='hover'){
    s.lift=-.22+.155*Math.sin(s.clock*4.2+seed)+.14*hurt;
    s.roll+=.09*Math.sin(s.clock*3.3+seed);
  }
  if(e.hit>0){
    const recoil=Math.min(1,e.hit*8);
    s.lift-=.08*recoil;s.roll-=face*.13*recoil;
  }
  return s;
}

function drawMonsterLimbs(g,r,parts,s,fall=0){
  if(!parts.arm)return;
  const {arm,foot,shoulder,footSize,gait,kind}=parts;
  const crab=kind==='scuttle',heavy=kind==='lumber';
  g.save();
  g.scale(r,r);
  for(let side=-1;side<=1;side+=2){
    const step=side*s.step,swing=side*s.swing;
    const sore=Math.max(0,s.limp*side);
    const lift=Math.max(0,step)*(1-.58*sore);
    // During contact the paw travels backward relative to the body. On the
    // return stroke the ankle curls, clears the ground, then plants again.
    if(foot){
      const x=side*(gait.spread+lift*.10+.13*fall)-s.dx*swing*.37;
      const y=1.095-gait.lift*lift-s.dy*swing*.165-.12*fall;
      if(heavy&&lift<.32&&!fall)ellipse(g,'#11130ec4',x,y-.012,.49,.094);
      g.save();g.translate(x,y);g.scale(side*footSize,footSize);
      g.rotate(-lift*.38+fall*.53);
      g.drawImage(foot,-1,-1,2,2);
      g.restore();
    }
    const reach=crab?.18:heavy?.105:.14;
    const x=side*(shoulder+.055*step+.14*fall)+s.sway+s.dx*swing*reach;
    const y=(crab?.34:heavy?.37:.31)+s.lift+side*s.roll*.52+step*reach+.12*fall;
    g.save();g.translate(x,y);g.scale(side,1);
    g.rotate((crab?.18:0)+swing*gait.arm+sore*.38+fall*(crab?.24:.64));
    g.drawImage(arm,-1,-1,2,2);
    g.restore();
  }
  g.restore();
}

// A defeated enemy has already left the simulation. Let its knees fold and
// its head tip over on the ground layer, behind loot, characters and bullets.
function drawMonsterSlump(g,effect,progress){
  if(!effect.species||!Object.hasOwn(monsterArt,effect.species)||!save.effects||steadyPreviews?.matches||progress>=1)return;
  const sprite=getMonsterSprite(effect.species,effect.seed),r=effect.radius??16;
  const dir=effect.dir===-1?-1:1;
  const t=minmax(progress/.64,0,1),fall=t*t*(3-2*t);
  const impact=Math.max(0,1-Math.abs(progress-.62)*7);
  const pose={sway:dir*.14*fall,lift:-.06+.23*fall,roll:0,limp:0,step:0,swing:0,dx:0,dy:0};
  g.save();
  g.translate(effect.x,effect.y);
  g.globalAlpha*=.86*minmax((1-progress)/.55,0,1);
  ellipse(g,'#16201ca8',0,.78*r,r*(1+.19*impact),r*.39);
  drawMonsterLimbs(g,r,sprite.parts,pose,fall);
  g.translate(dir*r*.31*fall,r*(pose.lift+.13*impact-.095*Math.sin(Math.PI*t*2)));
  g.rotate(dir*(.09+fall*1.02+.055*impact));
  const d=r*monsterCanvasSize/monsterUnit*(1-.14*fall);
  g.drawImage(sprite.canvas,-d/2,-d/2,d,d);
  if(['queen','devourer','juggernaut'].includes(effect.species)){
    g.scale(1-.14*fall,1-.14*fall);
    combat16?.monsterDetail(g,{type:effect.species,r},0);
  }
  g.restore();
}

// Accept arbitrary canvas contexts so the field guide can show the exact in-game art.
function drawMonster(g,e,time=0){
  const r=e.r??16,seed=e.seed??0,type=monsterType(e),sprite=getMonsterSprite(type,seed);
  const preview=Boolean(e.preview);
  const eliteTone=monsterSpecs[type]?.unique?monsterArt[type].accent:
    {charger:'#e2a45e',bulwark:'#a4c6c5',shaman:'#c6a3df',spitter:'#b6eb78'}[e.eliteType];
  const tone=e.phaseTwo?'#ff7349':e.boss?'#f0ba70':eliteTone??'#d3c181';
  g.save();g.translate(e.x,e.y);
  if(e.underground>0){combat16?.drawTunnel(g,e,time);g.restore();return;}
  const pose=monsterPose(e,time,r,sprite.parts);
  if(type==='wisp')castShadow(g,2,r*.69,r*(.79+pose.lift*.28),r*.38,r*.6);
  else castShadow(g,0,r*.83,r*1.08,r*.43,r*.25);
  // Elite markings stay constant throughout the attack cycle.
  if(!preview&&(e.boss||e.elite)){
    if(e.boss)glow(g,0,0,r*1.95,tone,.23);
    g.strokeStyle=tone;g.lineWidth=e.boss?2.3:1.5;g.beginPath();g.arc(0,0,r*1.41,0,fullCircle);g.stroke();
    if(e.phaseTwo){
      g.save();g.rotate(save.effects?time*.64:0);
      for(let i=0;i<8;i++){
        g.rotate(fullCircle/8);
        weaponShape(g,[[-6,-r*1.35],[0,-r*1.60],[6,-r*1.35]],'#ffb35a','#8f371d');
      }
      g.restore();
    }
  }
  if(!preview&&e.slowTime>0){g.strokeStyle='#80c3d8b8';g.lineWidth=2;g.beginPath();g.arc(0,r*.12,r*1.12,0,fullCircle);g.stroke();}
  drawMonsterLimbs(g,r,sprite.parts,pose);
  g.save();
  g.translate(r*pose.sway,r*pose.lift);
  g.rotate(pose.roll);
  const diameter=r*monsterCanvasSize/monsterUnit;
  g.drawImage(sprite.canvas,-diameter/2,-diameter/2,diameter,diameter);
  if(!preview&&e.hit>0){
    const alpha=g.globalAlpha;g.globalAlpha=alpha*minmax(e.hit*3.7,.14,.65);
    g.drawImage(sprite.flash,-diameter/2,-diameter/2,diameter,diameter);g.globalAlpha=alpha;
  }
  if(!preview&&e.hp>0&&Number.isFinite(e.maxHp)&&e.hp<e.maxHp*.36){
    g.strokeStyle='#483b2cbc';g.lineWidth=Math.max(1,r*.07);g.beginPath();g.moveTo(-r*.73,-r*.31);g.lineTo(-r*.53,-r*.09);g.lineTo(-r*.62,r*.12);g.stroke();
  }
  combat16?.monsterDetail(g,e,time);
  g.restore();
  if(!preview&&e.mutation){
    g.save();g.translate(0,-r*.9);g.scale(r/19,r/19);
    if(e.mutation==='armor'&&e.eliteShield>0){
      weaponShape(g,[[-10,-6],[0,-9],[10,-6],[8,3],[0,9],[-8,3]],'#7d98ae','#192532',2);
      weaponLine(g,[[-7,-4],[0,-6],[7,-4]],'#e6fcff',2);
      weaponLine(g,[[0,-5],[0,5]],'#afcada',2);
    }else if(e.mutation==='poison'){
      for(let i=-1;i<=1;i++){
        const h=(save.effects?Math.sin(time*4+seed+i)*2:0)+Math.abs(i)*4;
        ellipse(g,'#342038',i*8,h,5,6);ellipse(g,'#cb72ed',i*8,h,3.5,4.5);
        ellipse(g,'#ffe3ff',i*8-1,h-2,1.3,1.3);
      }
    }else if(e.mutation==='explosive'){
      weaponLine(g,[[0,1],[1,-5],[6,-7]],'#fba052',3);
      ellipse(g,'#3e211b',0,4,8,7);ellipse(g,'#e85526',0,4,6,5);
      ellipse(g,'#ffe0a1',6,-7,3,3);ellipse(g,'#ffd786',-2,2,2,1.5);
    }
    g.restore();
  }
  if(!preview&&e.burnTime>0){
    for(let i=0;i<3;i++){
      const x=Math.sin(seed+i*4.4)*r*.90,y=-r*.34-r*.54*Math.abs(Math.sin(time*7+i+seed));
      ellipse(g,'#df7039bd',x,y,r*.13,r*.33);ellipse(g,'#ffe08ecb',x,y+r*.05,r*.07,r*.17);
    }
  }
  if(!preview&&!e.boss&&e.elite){
    const barY=-r*1.64-5,barW=r*2.25;
    box(g,'#172820',-barW/2,barY,barW,6);
    box(g,tone,-barW/2+1,barY+1,(barW-2)*minmax(e.hp/(e.maxHp??e.hp??1),0,1),4);
  }
  g.restore();
}

function drawSlime(e,time){
  if(e.courseTarget&&globalThis.kotatoPractice)return kotatoPractice.drawTarget(ctx,e);
  drawMonster(ctx,e,time);
}

// Original quarry outfit designs. Each character keeps a distinct silhouette, mineral and kit.
const avatarOutfits = Object.fromEntries([
  ['Quarryhand','earth','miner',0,'#76b6b7'],['Ranger','earth','scope',1,'#91c9ad'],['Chopper','earth','bandana',2,'#efa878'],['Basalt','slate','basalt',3,'#9bd4d8'],['Hexroot','moss','hood',4,'#bba3e2'],['Cinder','ember','embers',5,'#f9b455'],
  ['Rivet','ore','monocle',6,'#b7d3c3'],['Mire','moss','reed',7,'#c1d887'],['Sprinter','sand','runner',8,'#b6dc9a'],['Gravel','slate','gravel',9,'#c4cdae'],['Lantern','earth','lamp',10,'#ffda8e'],['Rust','ore','rust',11,'#e5a46a'],
  ['Thistle','moss','thistle',12,'#d5bede'],['Copper','ore','copper',13,'#e6c17d'],['Bramble','moss','bramble',14,'#ded7ab'],['Vesper','slate','vesper',15,'#ab9de3'],['Tallow','sand','candle',16,'#f0dc8b'],['Silt','sand','silt',17,'#b6c8bd'],
  ['Charcoal','ember','coal',18,'#ff9652'],['Flint','slate','flint',19,'#9ad8e3'],['Husk','sand','shell',20,'#e4d2ab'],['Quicksand','sand','wrap',21,'#dcbb80'],['Ochre','ore','ochre',22,'#ffdb9e'],['Moonroot','slate','moon',23,'#bed6ff'],
  ['Ashen','ember','scar',24,'#f5b090'],['Grit','slate','grit',25,'#bdc4a1'],['Brass','ore','brass',26,'#f6d78f'],['Pale Ore','sand','mask',27,'#d3e6b6'],['Overburden','earth','pack',28,'#c1d299'],['Blackglass','glass','crown',29,'#d6a5ed'],
  ['Vampire','slate','vampire',30,'#f64a53'],['Tank','slate','tank',31,'#a8cc92'],['Assassin','glass','assassin',32,'#d3b1fb'],['Engineer','ore','engineer',33,'#b8e2e4'],
  ['Merchant','sand','merchant',34,'#f3da91'],['Berserker','ember','berserker',35,'#f48827'],['Gambler','earth','gambler',36,'#8cd596'],['Ghost','glass','ghost',37,'#b5ffeb']
].map(([name,material,gear,seed,eye])=>[name,{material,gear,seed,eye}]));

const avatarMaterials = {
  earth:['#f5d7ac','#67452d','#442c20'],ore:['#f3d5b0','#73503a','#4c3126'],slate:['#e3e1cf','#4d4f47','#32342e'],
  moss:['#d9ddb1','#526040','#2d3d29'],sand:['#f8e6c1','#856e48','#51422c'],ember:['#efb079','#624333','#372723'],glass:['#ddcef0','#4d465d','#292630']
};

function avatarPoly(g,points,fill,edge=null,line=1){
  g.beginPath();g.moveTo(...points[0]);for(const point of points.slice(1))g.lineTo(...point);g.closePath();g.fillStyle=fill;g.fill();
  if(edge){g.strokeStyle=edge;g.lineWidth=line;g.stroke();}
}

function avatarLine(g,points,color,width=1){
  g.beginPath();g.moveTo(...points[0]);for(const point of points.slice(1))g.lineTo(...point);g.strokeStyle=color;g.lineWidth=width;g.stroke();
}

function avatarBolt(g,x,y,r=1.7){
  ellipse(g,'#302a23',x,y,r+0.5,r+0.5);ellipse(g,'#a79d85',x,y,r,r);ellipse(g,'#f2e1ba',x-.5,y-.5,r*.45,r*.45);
}

function avatarOutline(g,outfit){
  const a=outfit.seed%5-2,b=outfit.seed%3-1;
  // Rounded tubers have subtly irregular shoulders and a wider, softly curved lower half.
  g.beginPath();g.moveTo(-24,7+a);
  g.bezierCurveTo(-27,-8,-20-b,-23+a,-7,-25);
  g.bezierCurveTo(6,-29+b,21+a,-21,25,-9);
  g.bezierCurveTo(29,5+b,23,17,13,23);
  g.bezierCurveTo(2,28+a,-12,26,-20,18);
  g.quadraticCurveTo(-25,14,-24,7+a);
  g.closePath();
}

const avatarPores = Object.values(avatarOutfits).map(({seed})=>Array.from({length:19},(_,i)=>{
  const angle=(i*2.399963+seed*.83),distance=16+(Math.sin(i*8.61+seed)*.5+.5)*7;
  return [Math.cos(angle)*distance,Math.sin(angle)*distance,.55+(i%4)*.32];
}));

function avatarCrack(g,points,material){
  const hot=material==='ember'||material==='glass';
  avatarLine(g,points,hot?'#342526':'#4b3428',2.05);
  avatarLine(g,points.map(([x,y])=>[x-.48,y-.45]),hot?(material==='ember'?'#ffad64':'#c39bea'):'#e7c99a88',.75);
}

function drawAvatarSkin(g,profile,outfit,cosmetic){
  const [light,shadow,deep,tint=profile.tint]=globalThis.kotatoForge?.palette(cosmetic)??avatarMaterials[outfit.material];
  const skin=g.createRadialGradient(-12,-18,1,0,0,38);
  skin.addColorStop(0,light);skin.addColorStop(.40,tint);skin.addColorStop(.82,shadow);skin.addColorStop(1,deep);
  avatarOutline(g,outfit);g.fillStyle=skin;g.fill();g.save();g.clip();
  // Soft irregular shading makes the surface feel like a weathered tuber.
  ellipse(g,'#f7dfac20',-11,-14,13,9);
  ellipse(g,'#29241c27',14,18,15,9);
  if(outfit.material==='slate'||outfit.material==='glass'){
    avatarPoly(g,[[-25,-7],[-18,-15],[-12,-5],[-20,4]],'#d9d8c921');avatarPoly(g,[[9,-22],[19,-14],[13,-9],[5,-15]],'#f3dfdf24');avatarPoly(g,[[21,8],[25,3],[17,20],[6,24],[12,17]],'#24242f35');
    avatarLine(g,[[-23,-7],[-18,-15],[-13,-5]],'#e2e2d151',.75);
  }
  if(outfit.material==='moss'){
    for(let i=0;i<6;i++){const [x,y,r]=avatarPores[outfit.seed][i];ellipse(g,'#4f693eb0',x,y,r*2.9,r*2.1);ellipse(g,'#bac7858a',x-1,y-.7,r*1.3,r*.8);}
  }
  for(const [x,y,r] of avatarPores[outfit.seed].slice(0,save.effects?19:10)){
    ellipse(g,'#473c285c',x,y,r*1.5,r*.8);ellipse(g,'#fff1c15c',x-r*.18,y+r*.72,r*.74,r*.38);
  }
  const offset=outfit.seed%7-3;
  avatarCrack(g,[[4+offset,-26],[1+offset,-20],[8+offset,-16],[4+offset,-11]],outfit.material);
  avatarLine(g,[[1+offset,-20],[-4+offset,-18],[-7+offset,-14]],'#4c32268a',1);
  if(['slate','glass','ember'].includes(outfit.material)||outfit.gear==='scar')avatarCrack(g,[[-23,7],[-18,10],[-19,15],[-13,19]],outfit.material);
  g.restore();avatarOutline(g,outfit);g.strokeStyle='#282219';g.lineWidth=2.5;g.stroke();
  g.strokeStyle='#f8dfab91';g.lineWidth=1.05;g.beginPath();g.moveTo(-22,-3);g.quadraticCurveTo(-22,-17,-8,-22);g.stroke();
}

function avatarHeadband(g,accent,gear){
  const fabric=g.createLinearGradient(0,-20,0,-4);fabric.addColorStop(0,'#d4bca17d');fabric.addColorStop(.35,accent);fabric.addColorStop(1,'#302b25');
  g.beginPath();g.moveTo(-24,-12);g.quadraticCurveTo(-2,-24,23,-13);g.lineTo(25,-6);g.quadraticCurveTo(0,-16,-25,-4);g.closePath();g.fillStyle=fabric;g.fill();g.strokeStyle='#30271e';g.lineWidth=1.6;g.stroke();
  g.beginPath();g.moveTo(-22,-10);g.quadraticCurveTo(-2,-20,22,-11);g.strokeStyle='#e4c9a07d';g.lineWidth=.8;g.stroke();
  for(const x of [-17,-12,13,18])avatarLine(g,[[x,-13],[x+1,-10]],'#d3c4a28f',.75);
  if(gear==='bandana'||gear==='runner'||gear==='wrap'){
    avatarPoly(g,[[20,-9],[25,-6],[24,-1],[28,2],[25,5],[20,-3]],accent,'#392b20',1.2);ellipse(g,accent,23,-7,2.6,3.3);
  }
}

function avatarAdornment(g,profile,outfit,accent){
  const gear=outfit.gear;
  if(outfit.seed>=30){globalThis.kotatoWorld?.attire(g,gear,accent);return;}
  if(['hood','vesper'].includes(gear)){
    g.beginPath();g.moveTo(-25,-6);g.bezierCurveTo(-24,-20,-11,-26,-1,-27);g.bezierCurveTo(15,-28,26,-17,25,-5);
    g.quadraticCurveTo(25,13,18,18);g.lineTo(16,10);g.quadraticCurveTo(19,-9,10,-15);g.quadraticCurveTo(-1,-22,-13,-15);g.quadraticCurveTo(-20,-8,-17,16);g.lineTo(-22,13);g.quadraticCurveTo(-25,4,-25,-6);g.closePath();
    g.fillStyle=accent;g.fill();g.strokeStyle='#30261f';g.lineWidth=1.8;g.stroke();
    g.beginPath();g.moveTo(-23,-6);g.bezierCurveTo(-20,-21,-7,-25,0,-25);g.quadraticCurveTo(19,-23,23,-8);g.strokeStyle='#c2b3bd85';g.lineWidth=1.1;g.stroke();
    avatarLine(g,[[-25,0],[-21,13],[-19,16]],'#20202aa8',1.5);
    if(gear==='vesper')avatarPoly(g,[[-10,-22],[0,-27],[10,-22],[0,-17]],'#ddbacf','#3f324c');
  }else if(['basalt','gravel','shell','grit','rust','brass','pack'].includes(gear)){
    const metal=gear==='brass'?'#cb9e53':gear==='rust'?'#ad6540':accent;
    for(const side of [-1,1]){
      g.save();g.scale(side,1);avatarPoly(g,[[-27,-9],[-20,-16],[-14,-11],[-16,8],[-22,17],[-28,13]],'#312c25','#211e18',1.7);
      avatarPoly(g,[[-25,-9],[-20,-13],[-16,-10],[-18,7],[-23,13],[-26,10]],metal);avatarLine(g,[[-25,-8],[-20,-12],[-17,-10]],'#eadbb59f',1.2);
      avatarBolt(g,-22,-8,1.25);avatarBolt(g,-22,10,1.2);avatarLine(g,[[-24,1],[-20,3],[-21,6]],'#40372b',1);g.restore();
    }
    if(['basalt','grit','gravel'].includes(gear))avatarPoly(g,[[-14,-22],[-6,-28],[1,-24],[8,-27],[17,-21],[10,-16],[-7,-17]],metal,'#32342a',1.6);
  }else if(['reed','thistle','bramble','embers','coal','crown'].includes(gear)){
    const count=gear==='reed'?6:gear==='bramble'?5:3;
    for(let i=0;i<count;i++){
      const x=-14+i*28/(count-1),h=4.5+((i+outfit.seed)%3)*1.8;
      const base=-20+Math.abs(x)*.11,tip=base-h;
      avatarPoly(g,[[x-4.0,base],[x-1.5,tip+1],[x+2,tip],[x+4,base]],accent,'#372e20',1.2);
      avatarPoly(g,[[x-3,base-1],[x-.5,tip+2],[x+1,base-2]],gear==='embers'||gear==='coal'?'#ffce70':'#ead7b260');
      if(gear==='reed')ellipse(g,'#9fb874',x+1,tip+2,3.4,1.8);
      if(gear==='thistle')ellipse(g,'#bb8dbf',x+1,tip,.95,2.1);
    }
    if(gear==='crown'){
      avatarPoly(g,[[-16,-23],[-8,-27],[0,-24],[8,-29],[16,-23],[13,-18],[-13,-18]],'#5b496f','#2d2434',1.6);
      avatarPoly(g,[[-2,-25],[1,-29],[4,-25],[1,-21]],'#dcc0ed');
    }
  }else if(['miner','lamp','ochre','candle','moon'].includes(gear)){
    avatarHeadband(g,accent,gear);
    const x=gear==='miner'?-8:gear==='ochre'?9:0;
    ellipse(g,'#322b21',x,-20,6.8,6.2);ellipse(g,gear==='moon'?'#687d9c':'#9c743b',x,-20,5.6,4.9);
    ellipse(g,gear==='moon'?'#bcd9f5':'#ffdda0',x,-20,3.8,3.4);ellipse(g,'#fff1c5',x-1.3,-21.3,1.45,1.05);
    if(gear==='moon')ellipse(g,'#5c6a86',x+1.7,-21,2.9,2.9);
    if(gear==='candle')avatarPoly(g,[[x-2,-24],[x,-29],[x+3,-25]],'#ffd798','#8b6540');
    avatarBolt(g,x-4.8,-19,1.05);avatarBolt(g,x+4.8,-19,1.05);
  }else if(['bandana','runner','silt','wrap','scar','mask'].includes(gear))avatarHeadband(g,accent,gear);
}

function drawAvatarFace(g,profile,outfit,actor,now,accent){
  const gear=outfit.gear,attacking=Boolean(actor&&actor.recoil>.045),hurt=Boolean(actor&&actor.inv>.45);
  const strained=Boolean(actor&&actor.hp>0&&actor.hp<actor.maxHp*.35);
  // Tough miners, marksmen and spellcasters have different resting expressions.
  const warrior=['basalt','bandana','scar','grit','gravel','bramble','shell','rust','pack'].includes(gear);
  const stern=['hood','vesper','moon','crown','silt','wrap'].includes(gear);
  const marksman=['scope','monocle','flint','copper','brass','runner'].includes(gear);
  const fierce=['embers','coal'].includes(gear);
  const focused=attacking||strained||warrior||stern||marksman||fierce;
  const blink=actor&&Math.sin(now*.002+actor.x*.01)>.994&&!hurt;
  const gaze=actor?Math.cos(actor.facing??0)*1.35:0;
  for(const eye of [-8.8,9.2]){
    const height=focused?3.7:4.45;
    ellipse(g,'#78573b65',eye,-1,5.15,4.8);ellipse(g,'#27221c',eye,-2,4.45,blink?.95:height);
    if(!blink){
      ellipse(g,'#d5c4a9',eye,-2.1,3.1,height*.68);
      ellipse(g,outfit.eye,eye+gaze,-2.15,2.1,height*.58);
      ellipse(g,'#241f19',eye+gaze+.25,-2.1,1.35,height*.47);ellipse(g,'#fff5d5',eye+gaze-.85,-3.35,.66,.7);
    }
  }
  g.strokeStyle='#423326';g.lineWidth=1.85;g.beginPath();
  if(warrior||fierce||hurt||strained){g.moveTo(-15,-10);g.lineTo(-3,-5);g.moveTo(4,-5);g.lineTo(15,-10);}
  else if(focused){g.moveTo(-15,-8.5);g.lineTo(-3,-6.5);g.moveTo(4,-6.5);g.lineTo(15,-8.5);}
  else{g.moveTo(-15,-8);g.quadraticCurveTo(-8,-11,-3,-7);g.moveTo(4,-7);g.quadraticCurveTo(10,-10,15,-8);}g.stroke();
  ellipse(g,'#b88e5a9f',.7,2.8,2.9,2);ellipse(g,'#ead6a875',.1,2.1,1.65,.7);
  if(['scope','copper','monocle','flint'].includes(gear)){
    avatarLine(g,[[-23,-5],[-16,-5],[16,-5],[23,-5]],'#302e27',4);
    for(const eye of gear==='monocle'?[-8.8]:[-8.8,9.2]){
      ellipse(g,'#252a26',eye,-2.1,7.1,6);ellipse(g,accent,eye,-2.1,6,5);ellipse(g,'#273a31',eye,-2.1,4.9,4.1);
      ellipse(g,'#75b6ba',eye+gaze*.45,-2,3.5,3.3);ellipse(g,'#d3ebd7',eye-1.55,-3.5,1.6,1.25);
      avatarBolt(g,eye-5.3,-1.5,.85);avatarBolt(g,eye+5.3,-1.5,.85);
    }
    if(gear==='flint')avatarLine(g,[[-16,-7],[0,-8],[17,-6]],'#b4e0d8',1.1);
  }
  if(gear==='mask'){
    avatarPoly(g,[[-15,3],[-10,7],[10,7],[15,3],[14,15],[6,20],[-7,20],[-15,14]],'#343c35','#282820',1.6);
    avatarPoly(g,[[-13,8],[-8,10],[8,10],[13,8],[12,14],[6,17],[-6,17],[-12,14]],accent);
    for(let i=-8;i<=8;i+=4)box(g,'#34352d',i-1,11,1.8,4.5);avatarBolt(g,-13,9,1.1);avatarBolt(g,13,9,1.1);return;
  }
  const grimace=strained||hurt||warrior;
  g.beginPath();
  if(grimace){
    g.moveTo(-13.5,7.4);g.quadraticCurveTo(0,3.7,13.5,6.8);g.lineTo(11.5,12.7);g.quadraticCurveTo(0,14.4,-12,12.1);
  }else if(fierce||attacking){
    g.moveTo(-13.5,7.5);g.quadraticCurveTo(-3,3.5,13.5,5.2);g.quadraticCurveTo(10,19,0,18);g.quadraticCurveTo(-11,18,-13.5,7.5);
  }else if(stern){
    g.moveTo(-13,8.5);g.quadraticCurveTo(-3,6,4,7.1);g.quadraticCurveTo(11,6.6,13,7.6);g.quadraticCurveTo(7,11.7,-1,12.1);g.quadraticCurveTo(-8,12,-13,8.5);
  }else if(marksman){
    g.moveTo(-13,7);g.quadraticCurveTo(0,8.3,13.5,5.8);g.quadraticCurveTo(10.8,15.3,1,15);g.quadraticCurveTo(-8,14.1,-13,7);
  }else{
    g.moveTo(-13,7.3);g.quadraticCurveTo(0,8.2,13,5.9);g.quadraticCurveTo(11,17,0,17.5);g.quadraticCurveTo(-10,17,-13,7.3);
  }
  g.closePath();
  g.fillStyle='#372522';g.fill();g.strokeStyle='#5a3b31';g.lineWidth=1;g.stroke();g.save();g.clip();
  if(grimace){
    avatarPoly(g,[[-12,7.7],[0,5.7],[12,7.2],[11,10.2],[-11,10.3]],'#ede0bb');
    avatarPoly(g,[[-11,11.3],[11,11.3],[10,13],[-10,13]],'#d1bc94');
    for(const x of [-7,-2,3,8])avatarLine(g,[[x,6.3],[x-.25,13]],'#6f5943',.8);
  }else if(stern&&!attacking){
    avatarLine(g,[[-10,9],[0,9.3],[10,8.5]],'#bda386',.85);
  }else{
    ellipse(g,'#915947',2,marksman?14:15.4,5.7,2.45);
    avatarPoly(g,[[-11,6.5],[-4,8.3],[3,7.7],[12,5.4],[11,11],[-3,12],[-11,10]],'#ede0bb');
    for(const x of [-6,-1,4,8])avatarLine(g,[[x,7],[x-.2,11.2]],'#927a59',.75);
    if(fierce||gear==='thistle'){
      avatarPoly(g,[[-10,6.8],[-7,7],[-8,14]],'#f8e5bc');avatarPoly(g,[[7,6],[10,6],[9,12]],'#f8e5bc');
    }
  }
  g.restore();
  if(grimace||stern||marksman)avatarLine(g,[[-7,14],[0,15],[8,13.9]],'#efc48e64',.8);
  else avatarLine(g,[[-8,15.1],[0,18],[8,15.7]],'#efc48e55',.8);
  ellipse(g,'#915e4a55',-17,3.9,3.7,1.5);ellipse(g,'#915e4a55',18,4.5,3.9,1.6);
  if(gear==='scar'||['slate','ember'].includes(outfit.material))avatarCrack(g,[[16,-10],[14,-4],[18,0],[17,4]],outfit.material);
}

// Read equipment from the same inventory as the stat sheet so that gifts,
// sales, reconnects and guest snapshots can't leave a stale costume behind.
const gearSlots = [
  'charm','boots','helmet','armor','boots','lens','charm','helmet',
  'boots','lens','charm','belt','charm','armor','helmet','armor',
  'lens','boots','boots','belt','lens','charm','armor','belt',
  'helmet','armor','belt','lens','charm'
];
function visibleGear(actor){
  const worn={};
  if(!actor?.items)return worn;
  for(const id in actor.items){
    const item=items[id],slot=gearSlots[item?.family];
    if(slot && actor.items[id]>0 && (!worn[slot] || worn[slot].rank<item.rank))worn[slot]=item;
  }
  return worn;
}

function drawGearLayers(g,{helmet,armor,charm,lens,belt}){
  const ink='#221d1a';
  if(helmet){
    const steel=helmet.family===7?'#607749':helmet.family===2?'#647582':'#94523b';
    avatarPoly(g,[[-21,-13],[-18,-24],[-10,-29],[7,-30],[16,-26],[21,-14],[11,-12],[-16,-10]],steel,ink,2);
    avatarPoly(g,[[-16,-24],[-9,-28],[6,-29],[14,-25],[3,-26],[-11,-24],[-17,-17]],'#eff5d979');
    avatarPoly(g,[[-4,-30],[3,-30],[6,-13],[-3,-13]],'#414141',ink);
    avatarPoly(g,[[-23,-15],[-2,-17],[20,-16],[24,-12],[0,-12],[-22,-10]],tierColors[helmet.rank],ink,1.5);
    avatarBolt(g,-15,-13,1.2);avatarBolt(g,14,-14,1.2);avatarBolt(g,0,-20,3);
  }
  if(armor){
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      avatarPoly(g,[[17,1],[23,-1],[29,3],[31,12],[25,17],[16,12]],'#58616a',ink,1.8);
      avatarPoly(g,[[17,1],[23,-2],[29,2],[31,8],[25,6],[17,7]],tierColors[armor.rank],ink,1);
      if(armor.family===13)avatarPoly(g,[[23,2],[28,-6],[27,3]],'#f2cc92',ink);
      avatarBolt(g,22,10,1.7);avatarLine(g,[[26,9],[29,10]],'#bbc3c2',1.4);g.restore();
    }
  }
  if(lens){
    avatarLine(g,[[14,-3],[23,-6]],ink,4);avatarLine(g,[[15,-3],[22,-5]],tierColors[lens.rank],1.8);
    g.beginPath();g.arc(8.5,-1,6.6,0,fullCircle);g.lineWidth=3.6;g.strokeStyle=ink;g.stroke();
    g.lineWidth=1.9;g.strokeStyle=tierColors[lens.rank];g.stroke();
    ellipse(g,lens.family===5?'#ef414554':'#89d9ff60',8.5,-1,5.6,5.6);
    avatarLine(g,[[4.8,-2],[7.2,-4.5]],'#fffede',1.4);
  }
  if(belt){
    avatarPoly(g,[[-18,16],[-4,20],[9,19],[18,15],[15,22],[2,25],[-13,23]],'#5d4029',ink,1.4);
    avatarPoly(g,[[-17,16],[-9,18],[-10,25],[-18,23]],tierColors[belt.rank],ink,1.4);
    avatarBolt(g,-14,20,1.3);avatarBolt(g,12,20,1.3);
  }
  if(charm){
    const chain=[[-18,11],[-13,17],[0,22],[13,17],[18,11]];
    avatarLine(g,chain,ink,2.8);avatarLine(g,chain,'#e8bd77',1.1);
    avatarPoly(g,[[-5,21],[0,18],[5,21],[3,26],[0,28],[-4,25]],tierColors[charm.rank],ink,1.5);
    ellipse(g,charm.family===6?'#9f2941':'#386662',0,22.5,2.2,2.6);
    ellipse(g,'#faf9ca',-.7,21.8,.9,.9);
  }
}

function drawBody(g,profile,stride=0,actor=null,now=0,worn=visibleGear(actor),cosmetic=actor?.cosmetic){
  const outfit=avatarOutfits[profile.name]??avatarOutfits.Quarryhand;
  const [,width,height,accent]=characterLooks[outfit.seed]??characterLooks[0];
  const hurt=Boolean(actor&&actor.inv>.45),sway=actor&&save.effects?Math.sin(stride)*.045:0;
  g.save();g.rotate(.09+sway-(hurt?.06:0));g.scale(width,height);
  drawAvatarSkin(g,profile,outfit,cosmetic);
  g.save();g.scale(.95,.95);avatarAdornment(g,profile,outfit,accent);g.restore();
  g.save();g.translate(0,1);g.scale(.92,.92);drawAvatarFace(g,profile,outfit,actor,now,accent);g.restore();
  globalThis.kotatoWorld?.face(g,outfit.gear,actor,now);
  drawGearLayers(g,worn);
  if(actor&&actor.hp>0&&actor.hp<actor.maxHp*.35){avatarCrack(g,[[-19,-2],[-15,1],[-18,5],[-15,9]],outfit.material);avatarLine(g,[[19,12],[17,15]],'#f4c18a7e',.8);}
  g.restore();
}

function drawAvatarLimbs(g,profile,stride=0,boots=null,customHands=false){
  const outfit=avatarOutfits[profile.name]??avatarOutfits.Quarryhand;
  const [,width,,accent]=characterLooks[outfit.seed]??characterLooks[0];
  const step=Math.sin(stride)*1.9,phase=Math.sin(stride)*1.3;
  const armX=23.5*width,bootX=10*width;
  for(const side of [-1,1]){
    g.save();g.translate(side*bootX,24+side*step);g.scale(side*.78,.78);
    avatarPoly(g,[[-6,-6],[5,-5],[7,0],[11,3],[10,7],[-7,7],[-9,4]],'#32271f','#211d18',1.4);
    avatarPoly(g,[[-5,-4],[4,-4],[6,1],[10,3],[8,4],[-6,4]],outfit.material==='slate'?'#605e50':accent);
    avatarLine(g,[[-6,5],[9,5]],'#bc9a6d',1);avatarLine(g,[[-4,-1],[1,1]],'#c4b28e',.9);avatarBolt(g,3,-2,1.1);
    if(boots){
      avatarPoly(g,[[-7,-2],[7,-5],[13,2],[13,8],[-8,8]],boots.family===18?'#5f676b':'#9d5d32','#221f19',2);
      avatarPoly(g,[[-7,5],[5,4],[8,0],[12,2],[13,7],[-7,7]],tierColors[boots.rank],'#221f19',1.1);
      avatarBolt(g,3,1,1.6);
    }
    g.restore();
    if(customHands)continue;
    g.save();g.translate(side*armX,8+side*phase);g.scale(side*.77,.77);
    ellipse(g,'#211e18',.3,2.5,6.7,8.7);ellipse(g,'#48372a',1,2.5,5.5,7.4);
    avatarPoly(g,[[-2,-7],[3,-5],[5,0],[3,4],[-3,2]],accent);avatarLine(g,[[-3,-1],[4,0]],'#dec39b85',1.1);
    ellipse(g,'#58482f',2,5.7,4.4,3.3);avatarLine(g,[[0,4.8],[1,8]],'#292820',.65);avatarLine(g,[[3,4.5],[3.8,7.9]],'#292820',.65);g.restore();
  }
}

let weaponDemos=[],lastDemoDraw=0;
const steadyPreviews=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
function paintWeaponDemo(canvas,now,still){
  const g=canvas.getContext('2d');
  const id=Number(canvas.dataset.demo ?? canvas.dataset.weaponPortrait);
  const w=weapons[id],rank=Number(canvas.dataset.rank)||1;
  if(!w)return;
  const {pattern,kind,name}=w;
  const cycle=Math.max(.50,w.delay*1.5);
  const phase=still ? .24 : (now/1000/cycle+id*.14)%1;
  const recoil=Math.max(0,1-phase*4);
  const scale=Math.min(canvas.width/79,canvas.height/41);
  g.clearRect(0,0,canvas.width,canvas.height);
  g.save();g.translate(canvas.width*.5,canvas.height*.5);g.scale(scale,scale);
  if(kind==='axe'){
    g.translate(-12,0);
    const arc=pattern==='pulse'?Math.PI:.65;
    const swing=Math.min(1,phase*2.7);
    const angle=-.27+.55*(phase<.37?swing:(1-phase)/.63);
    g.globalAlpha=Math.max(.10,1-phase*1.4);
    g.beginPath();g.arc(0,0,pattern==='pulse'?9+swing*10:31,-arc,arc);
    g.strokeStyle='#ff7850';g.lineWidth=2.4;g.stroke();
    g.strokeStyle='#fff1c7';g.lineWidth=.9;g.stroke();g.globalAlpha=1;
    g.rotate(angle);drawWeaponGraphic(g,w,{rank,flash:0,fireIn:1-phase,cycle:1});
  }else{
    g.translate(-19-recoil*3,1);
    drawWeaponGraphic(g,w,{rank,flash:.12*recoil,fireIn:1-phase,cycle:1});
    const {muzzle}=weaponArt(name);
    g.translate(muzzle,0);
    if(pattern==='laser'){
      g.globalAlpha=Math.max(0,1-phase*1.6);
      weaponLine(g,[[0,0],[52,0]],'#7bd8f2',5);
      weaponLine(g,[[0,0],[52,0]],'#effffd',1.5);
    }else{
      const ammo=name==='Ash Cannon'?'cannon':name==='Solar Drill'?'drill':undefined;
      const tile=ammoSprite(ammoKind({magic:kind==='magic',pattern,ammo}));
      const angles=pattern==='twin'?[-.085,.085]:pattern==='spread'?[-.24,0,.24]:pattern==='burst'?[-.10,.10]:
        pattern==='cone'||pattern==='flame'?[-.32,0,.32]:pattern==='orbit'?[0,fullCircle/3,-fullCircle/3]:[0];
      g.globalAlpha=minmax((.9-phase)*4,0,1);
      for(const angle of angles){
        g.save();g.rotate(angle);g.translate(4+phase*(pattern==='orbit'?23:53),0);
        const size=angles.length>1 ? .32 : .46;g.scale(size,size);
        g.drawImage(tile,-44,-16,68,32);g.restore();
      }
    }
  }
  g.restore();
}

function drawWeaponDemos(now,initial=false){
  const still=!save.effects||steadyPreviews?.matches;
  if(!initial && (still||now-lastDemoDraw<42))return;
  lastDemoDraw=now;
  for(const canvas of weaponDemos)paintWeaponDemo(canvas,now,still);
}

function drawPortraits(){
  weaponDemos=panel.querySelectorAll?.(mode==='weapon'?'[data-weapon-portrait]':'[data-demo]')??[];
  drawWeaponDemos(performance.now(),true);
  for(const canvas of panel.querySelectorAll?.('[data-portrait]')??[]){
    const g=canvas.getContext('2d'),profile=classes[Number(canvas.dataset.portrait)];if(!profile)continue;
    const scale=Math.min(canvas.width/72,canvas.height/73);
    g.clearRect(0,0,canvas.width,canvas.height);g.save();g.translate(canvas.width/2,canvas.height*.49);g.scale(scale,scale);
    const actor=run?.team?.[Number(canvas.dataset.avatarSeat)],worn=visibleGear(actor);
    const cosmetic=Number(canvas.dataset.stylePreview ?? actor?.cosmetic ?? globalThis.kotatoJourney?.chosen(Number(canvas.dataset.portrait)) ?? 0);
    ellipse(g,'#13110d88',2,25,28,7);drawAvatarLimbs(g,profile,0,worn.boots);drawBody(g,profile,0,actor,0,worn,cosmetic);
    globalThis.kotatoJourney?.drawStyle(g,cosmetic);
    g.restore();
  }
  if(mode==='weapon')return;
  for(const canvas of panel.querySelectorAll?.('[data-weapon-portrait]')??[]){
    const g=canvas.getContext('2d'),id=Number(canvas.dataset.weaponPortrait),weapon=weapons[id];if(!weapon)continue;
    const scale=Math.min(canvas.width/68,canvas.height/43);
    g.clearRect(0,0,canvas.width,canvas.height);g.save();g.translate(canvas.width*.35,canvas.height*.5);g.rotate(-.17);g.scale(scale,scale);
    drawWeaponGraphic(g,weapon,{rank:Number(canvas.dataset.rank)||1,flash:0});g.restore();
  }
}

const weaponMountLayouts=[[],
  [[0,-60]],
  [[-43,-50],[43,-50]],
  [[-73,-22],[0,-72],[73,-22]],
  [[-84,-8],[-40,-75],[40,-75],[84,-8]],
  [[-89,0],[-64,-62],[0,-94],[64,-62],[89,0]],
  [[-94,0],[-80,-65],[-43,-106],[43,-106],[80,-65],[94,0]]
];
function weaponMount(index,count=kitLimit) {
  const [x,y]=weaponMountLayouts[count]?.[index]??weaponMountLayouts[kitLimit][index]??[0,-60];
  return {x,y};
}

function mountedWeaponScale(count){return count<=2?1.68:1.56;}

function drawWeaponRack(g,count){
  if(!count)return;
  const mounts=Array.from({length:count},(_,i)=>weaponMount(i,count));
  if(count===1){weaponLine(g,[[0,-23],[0,mounts[0].y]],'#262b22',6);weaponLine(g,[[0,-23],[0,mounts[0].y]],'#a59877',2.2);return;}
  // A curved rail passes through every socket and wraps into the shoulders.
  // Draw the avatar over the center of the assembly to protect its silhouette.
  const points=[{x:-22,y:-7},...mounts,{x:22,y:-7}];
  g.beginPath();g.moveTo(points[0].x,points[0].y);
  for(let i=0;i<points.length-1;i++){
    const previous=points[i-1]??points[i],a=points[i],b=points[i+1],next=points[i+2]??b;
    g.bezierCurveTo(a.x+(b.x-previous.x)/6,a.y+(b.y-previous.y)/6,b.x-(next.x-a.x)/6,b.y-(next.y-a.y)/6,b.x,b.y);
  }
  g.strokeStyle='#292c23';g.lineWidth=6;g.stroke();g.strokeStyle='#a59877';g.lineWidth=2.2;g.stroke();
}

function weaponShape(g,points,color,edge='#241e19',width=1.3){
  g.beginPath();g.moveTo(points[0][0],points[0][1]);
  for(const [x,y] of points.slice(1))g.lineTo(x,y);
  g.closePath();g.fillStyle=color;g.fill();g.strokeStyle=edge;g.lineWidth=width;g.stroke();
}

function weaponLine(g,points,color,width=1.6){
  g.beginPath();g.moveTo(points[0][0],points[0][1]);
  for(const [x,y] of points.slice(1))g.lineTo(x,y);
  g.strokeStyle=color;g.lineWidth=width;g.stroke();
}

function weaponMetal(g,x,y,width,height,color,highlight='#bfc0b0'){
  box(g,'#26251f',x-1,y-1,width+2,height+2);box(g,color,x,y,width,height);
  box(g,highlight,x+.5,y+.5,width-1,Math.min(1.6,height*.35));
  box(g,'#282b244d',x+.5,y+height-2,width-1,1.5);
}

function weaponPin(g,x,y){ellipse(g,'#302c24',x,y,1.8,1.8);ellipse(g,'#d5c5a0',x-.25,y-.35,.7,.7);}

function weaponHandle(g,end=20,color='#9e7148'){
  weaponMetal(g,-13,-2.7,end+13,5.4,color,'#d1af74');
  box(g,'#493327',-13,-2,13,4);
  for(let x=-11;x<1;x+=3)weaponLine(g,[[x,-2.2],[x+1.5,2.2]],'#b49b7d',1);
  weaponMetal(g,-14,-3.4,3,6.8,'#706959','#c4b68c');
}

function weaponCrystal(g,x,y,r,color='#d381ac'){
  weaponShape(g,[[x-r,y],[x-2,y-r],[x+r,y-2],[x+r*.65,y+r*.82],[x-3,y+r]],color,'#3d2b38');
  weaponShape(g,[[x-r+1,y],[x-2,y-r+1],[x+1,y]],'#f3e6c0','#f3e6c0',.5);
  weaponLine(g,[[x+1,y],[x+r-1,y-2]],'#fff2d7',.9);
}

function buildWeaponModel(g,name){
  // Each silhouette stays compact at avatar scale. Large barrels and blade
  // heads have distinct shapes, while edges and fittings provide finer detail.
  const muzzle16=combat16?.model(g,name);
  if(muzzle16!==undefined)return muzzle16;
  switch(name){
    case 'Quake Maul':
      weaponHandle(g,21,'#6a6352');
      weaponShape(g,[[10,-13],[17,-11],[26,-13],[31,-8],[30,8],[25,13],[18,11],[11,14],[8,7],[13,0],[8,-7]],'#575e65');
      for(const side of [-1,1]){
        g.save();g.scale(1,side);
        weaponMetal(g,9,9,20,6,'#8a969d','#e4e4d5');
        weaponLine(g,[[13,11],[19,11],[22,13],[26,12]],'#43423e',1.3);g.restore();
      }
      weaponMetal(g,16,-8,8,16,'#b17e46','#e9c17a');weaponCrystal(g,20,0,5,'#ec7945');return 31;
    case 'Harpoon Rifle':
      weaponShape(g,[[-16,-4],[-5,-3],[2,-6],[12,-5],[10,3],[3,4],[0,12],[-7,11],[-6,3],[-16,6]],'#815537');
      weaponMetal(g,-9,-6,25,9,'#58656d');weaponMetal(g,9,-2,20,4,'#a6986b');
      weaponShape(g,[[23,-7],[37,0],[23,7],[26,1]],'#afc0c6');
      weaponLine(g,[[25,-5],[34,0],[28,0]],'#f5ede1',1.4);
      weaponMetal(g,-2,-10,13,4,'#607074');weaponMetal(g,8,-11,4,6,'#b98245');
      ellipse(g,'#2d3331',5,5,6,6);ellipse(g,'#bc7540',5,5,4.6,4.6);weaponPin(g,5,5);return 36;
    case 'Moonblade':
      weaponHandle(g,14,'#525086');
      weaponShape(g,[[5,-5],[15,-7],[26,-11],[34,-16],[32,-6],[26,1],[13,6],[6,5]],'#7584b8');
      weaponShape(g,[[8,4],[18,0],[26,-4],[33,-13],[30,-4],[23,2],[14,5]],'#bde9ec','#e8ffff',.9);
      weaponShape(g,[[2,-10],[9,-13],[6,-6],[7,6],[12,9],[4,10],[-1,2]],'#e4ba76');
      weaponCrystal(g,5,0,4.3,'#8e82de');return 33;
    case 'Siege Mortar':
      weaponShape(g,[[-15,-5],[11,-5],[15,8],[3,11],[-10,8],[-15,4]],'#495655');
      weaponMetal(g,-10,-9,38,18,'#5a6559','#9da492');weaponMetal(g,25,-11,7,22,'#7a857e');
      for(const x of [-7,-2,3])weaponMetal(g,x,-10,2.5,20,'#af6a36','#ecbb6f');
      weaponMetal(g,10,-4,12,8,'#403d36','#666861');
      for(const x of [12,16,20])box(g,'#e99a45',x,-2,1.5,4);
      weaponShape(g,[[-12,8],[1,9],[-4,15],[-11,13]],'#785133');weaponPin(g,28,0);return 32;
    case 'Hex Volley':
      weaponShape(g,[[-13,-5],[4,-4],[9,6],[-1,6],[-7,14],[-14,10],[-9,3]],'#614676');
      for(const side of [-1,0,1]){
        g.save();g.rotate(side*.34);weaponMetal(g,1,-3,23,6,'#775687','#deac99');
        weaponMetal(g,18,-4,4,8,'#b68948','#ffe0a5');weaponCrystal(g,26,0,4.4,'#e669b2');g.restore();
      }
      weaponCrystal(g,1,0,6,'#ce66cb');return 30;
    case 'Triune Orb':
      weaponHandle(g,17,'#4e4676');
      ellipse(g,'#312739',17,0,12.5,12.5);ellipse(g,'#ba8d52',17,0,11.3,11.3);
      ellipse(g,'#44354b',17,0,9,9);weaponCrystal(g,17,0,6.2,'#99caf5');
      for(let i=0;i<3;i++){
        g.save();g.translate(17,0);g.rotate(i*fullCircle/3);weaponCrystal(g,12,0,4.8,'#cb77ae');g.restore();
      }
      return 31;
    case 'Cinder Pistol':
      weaponShape(g,[[-11,2],[-1,1],[1,7],[-3,15],[-11,13],[-8,5]],'#8c6040');
      weaponLine(g,[[-8,5],[-7,8],[-10,12]],'#cda16b',1.4);
      weaponMetal(g,-12,-5,26,7,'#69746d','#c8c9b3');weaponMetal(g,-5,-8,22,4,'#a0a89d','#dcd7bd');
      weaponMetal(g,14,-4,5,5,'#696c5b','#b6b6a2');weaponMetal(g,18,-4,3,7,'#3c4035','#7d8175');
      weaponLine(g,[[-1,5],[5,5],[6,9],[0,10]],'#463f34',1.8);box(g,'#393c32',6,-7,5,2);weaponPin(g,-7,-2);return 21;
    case 'Hex Wand':
      weaponShape(g,[[-14,-2],[-5,-5],[6,-2],[14,-5],[16,-1],[7,3],[-5,1],[-13,4]],'#8f7048');
      weaponLine(g,[[-12,-1],[-5,-3],[6,-.5],[12,-3]],'#e2c28c',1.3);
      weaponShape(g,[[12,-5],[16,-12],[20,-10],[17,-4],[23,1],[20,6],[14,3]],'#68543c');
      weaponCrystal(g,22,-1,7,'#de8c7f');ellipse(g,'#eee2c0',-10,0,2.1,2.1);return 23;
    case 'Grave Axe':
      weaponHandle(g,21,'#a27851');
      weaponShape(g,[[13,-3],[16,-13],[26,-12],[31,-7],[30,1],[25,9],[18,11],[17,4]],'#696d65');
      weaponShape(g,[[26,-11],[31,-7],[30,1],[25,9],[21,9],[26,0]],'#cec9b9','#a39d8e',.8);
      weaponPin(g,20,-3);weaponLine(g,[[17,-8],[22,-9],[23,-6]],'#bfc2af',1.2);return 29;
    case 'Scattergun':
      weaponShape(g,[[-17,-7],[-8,-5],[-2,-3],[-2,4],[-11,6],[-16,8]],'#875c39');
      weaponLine(g,[[-15,-3],[-9,-2],[-4,1]],'#d8ad72',1.3);
      weaponMetal(g,-4,-5,15,10,'#757a68');weaponMetal(g,9,-5.5,20,4,'#5c635a','#bbbda9');weaponMetal(g,9,0.5,20,3.5,'#687068');weaponMetal(g,27,-7,4,13,'#444a3e','#8c9988');
      weaponMetal(g,10,4,11,4,'#9c734b','#d1af7b');for(let x=11;x<20;x+=2.5)weaponLine(g,[[x,4],[x,8]],'#664c34',.8);weaponLine(g,[[0,5],[5,9],[9,6]],'#4f493a',1.8);return 31;
    case 'Eternal Axe':
      weaponHandle(g,24,'#8a6253');
      weaponShape(g,[[12,-3],[15,-11],[21,-15],[30,-12],[33,-4],[27,0],[33,4],[29,13],[21,15],[15,10],[12,3]],'#5b4755');
      weaponShape(g,[[21,-15],[30,-12],[33,-4],[28,-2],[25,-9]],'#bea2c7','#735c7e',.8);
      weaponShape(g,[[21,15],[29,13],[33,4],[28,2],[25,9]],'#bea2c7','#735c7e',.8);weaponCrystal(g,21,0,4,'#d484b4');return 31;
    case 'Ember Projector':
      weaponShape(g,[[-11,-8],[8,-8],[13,-4],[13,6],[8,11],[-13,8],[-14,-4]],'#98733f');
      weaponMetal(g,-11,-6,19,9,'#4c5747','#a4ad88');weaponPin(g,-8,-3);weaponPin(g,5,-3);box(g,'#ecad67',-6,-2,9,3);
      for(let x=-10;x<8;x+=4)box(g,'#352e25',x,5,2,4);
      weaponShape(g,[[11,-4],[22,-7],[26,-6],[26,6],[22,7],[11,4]],'#9b5838');weaponMetal(g,24,-7,4,14,'#49493b','#bd9770');return 28;
    case 'Iron Saber':
      weaponHandle(g,3,'#69624b');weaponMetal(g,1,-8,4,16,'#aa8555','#e1c086');
      weaponShape(g,[[5,-5],[25,-5],[34,-2],[28,5],[5,5]],'#a6c0bd','#354844');
      weaponShape(g,[[6,-5],[25,-5],[34,-2],[7,-1]],'#d2ddd5','#94a7a4',.6);
      weaponLine(g,[[9,2],[23,2],[29,-1]],'#667e7b',1);return 33;
    case 'Skull Staff':
      weaponHandle(g,18,'#9b7860');weaponShape(g,[[11,-5],[16,-10],[25,-10],[30,-5],[29,5],[24,10],[15,9],[12,4]],'#d1c5a5');
      weaponShape(g,[[13,-7],[8,-13],[13,-15],[20,-9]],'#ab936b');weaponShape(g,[[23,-9],[28,-15],[32,-13],[29,-6]],'#ab936b');
      ellipse(g,'#40352b',18,-2,3,3);ellipse(g,'#40352b',25,-2,3,3);ellipse(g,'#f5a384',18,-2,1.2,1.2);ellipse(g,'#f5a384',25,-2,1.2,1.2);
      box(g,'#5f4b36',17,5,10,2);for(let x=18;x<27;x+=3)box(g,'#eadabd',x,5,1.6,3);return 25;
    case 'Rebar Rifle':
      weaponShape(g,[[-17,-7],[-7,-5],[1,-3],[1,5],[-9,6],[-15,10]],'#6b785b');
      weaponMetal(g,-17,-7,3,15,'#444e41','#a0aa85');weaponMetal(g,-3,-6,16,11,'#767e73');weaponMetal(g,12,-3,20,6,'#545d53','#bfc4ac');
      weaponMetal(g,6,-10,11,4,'#333a31','#a1b9a4');weaponMetal(g,15,-10,4,5,'#48554a','#87a48e');box(g,'#becf9b',17,-9,2,3);weaponMetal(g,29,-4.5,5,9,'#383e32','#a5aa94');
      weaponShape(g,[[2,5],[9,5],[8,11],[4,12],[2,9]],'#514737');for(let x=16;x<27;x+=4)box(g,'#a5a99a',x,-3,1.3,4);weaponPin(g,1,-2);return 34;
    case 'Cinder Bow':
      weaponLine(g,[[-11,-13],[2,-11],[8,-5],[10,0],[8,5],[2,11],[-11,13]],'#3a291d',4.6);
      weaponLine(g,[[-11,-13],[2,-11],[8,-5],[10,0],[8,5],[2,11],[-11,13]],'#bc8150',2.6);
      weaponLine(g,[[-11,-13],[-17,0],[-11,13]],'#d9d5b0',1.25);weaponMetal(g,7,-3,5,6,'#6a4932','#ddab6a');
      weaponLine(g,[[-17,0],[30,0]],'#caad77',1.6);weaponShape(g,[[30,-3],[36,0],[30,3]],'#e5b582');
      weaponShape(g,[[-14,-1],[-18,-7],[-11,-3],[-7,-1]],'#c9684c','#694538',.6);weaponShape(g,[[-14,1],[-18,7],[-11,3],[-7,1]],'#c9684c','#694538',.6);return 36;
    case 'Sump Hammer':
      weaponHandle(g,24,'#9a704d');weaponShape(g,[[13,-13],[18,-15],[29,-15],[33,-10],[33,10],[29,15],[18,15],[13,12]],'#626d6c');
      weaponMetal(g,16,-11,13,22,'#9aa39a','#e3e3c7');weaponMetal(g,14,-13,17,4,'#58645d','#abb4a3');weaponMetal(g,14,9,17,4,'#4a5651','#98a395');
      box(g,'#865c39',21,-10,5,20);for(const y of [-8,7])weaponPin(g,18,y);return 31;
    case 'Night Scythe':
      weaponHandle(g,25,'#624d40');weaponMetal(g,15,-4,8,8,'#9a968b','#d7ccb1');
      g.beginPath();g.moveTo(18,-3);g.quadraticCurveTo(19,-13,28,-15);g.quadraticCurveTo(38,-13,36,0);g.quadraticCurveTo(34,-7,28,-6);g.quadraticCurveTo(24,-5,22,3);g.closePath();
      g.fillStyle='#596c80';g.fill();g.strokeStyle='#24303a';g.lineWidth=1.4;g.stroke();
      g.beginPath();g.moveTo(28,-15);g.quadraticCurveTo(38,-13,36,0);g.quadraticCurveTo(33,-11,28,-11);g.strokeStyle='#b8ced7';g.lineWidth=1.3;g.stroke();weaponPin(g,20,0);return 35;
    case 'Quarry Mortar':
      weaponShape(g,[[-15,-8],[-7,-12],[12,-12],[22,-7],[29,-5],[29,8],[18,11],[-7,10],[-15,6]],'#6c7260');
      weaponMetal(g,-11,-8,30,14,'#848b74','#c7c9aa');weaponShape(g,[[18,-10],[30,-12],[34,-9],[34,9],[30,12],[18,10]],'#4b5548');
      ellipse(g,'#262b23',32,0,4,8);ellipse(g,'#aaa890',32,0,2.5,6);ellipse(g,'#272b23',33,0,1.8,4.3);weaponMetal(g,-10,7,13,6,'#685e45','#ad9d6c');weaponPin(g,-7,-5);weaponPin(g,8,-5);return 34;
    case 'Blood Lantern':
      weaponHandle(g,10,'#765343');weaponShape(g,[[5,-3],[13,-9],[23,-9],[30,-2],[27,4],[9,4]],'#5b4435');
      weaponLine(g,[[11,2],[10,6],[10,13],[28,13],[29,6],[26,2]],'#503a30',2.4);
      ellipse(g,'#673340',19,7,8,8);ellipse(g,'#de777d',19,7,5.6,6.5);ellipse(g,'#ffd0a5',18,5,2,3.2);
      weaponLine(g,[[14,-1],[12,12],[25,12],[24,-1]],'#916c54',1.4);weaponMetal(g,12,13,15,2,'#5e4435');return 19;
    case 'Ash Cannon':
      weaponShape(g,[[-17,-6],[-10,-10],[3,-9],[5,-13],[19,-13],[23,-8],[31,-8],[35,-3],[35,5],[31,10],[4,10],[0,14],[-9,10],[-14,3]],'#5d5b55');
      weaponMetal(g,-13,-6,24,13,'#929185','#c5bfaa');weaponMetal(g,12,-10,14,18,'#505850','#838c7f');weaponMetal(g,25,-8,10,16,'#696b5e','#b0ac98');
      for(const y of [-3,3])box(g,'#292f28',29,y-1.5,6,3);weaponPin(g,-7,-3);weaponPin(g,8,3);return 35;
    case 'Grave Scepter':
      weaponHandle(g,17,'#a28454');weaponShape(g,[[9,0],[19,-11],[28,-9],[33,0],[28,10],[19,11]],'#9f844f');
      weaponShape(g,[[18,-8],[15,-14],[21,-12],[24,-8],[28,-13],[33,-12],[30,-5]],'#c6a868');
      weaponCrystal(g,23,0,8,'#8ebdaf');weaponPin(g,13,0);weaponLine(g,[[24,9],[21,14],[16,11]],'#dfc78d',1.8);return 30;
    case 'Basalt Cleaver':
      weaponHandle(g,18,'#854d3c');weaponShape(g,[[12,-4],[15,-12],[22,-15],[33,-13],[36,-7],[33,0],[35,5],[28,12],[17,12],[13,4]],'#504b42');
      weaponShape(g,[[30,-13],[35,-7],[32,0],[35,5],[28,12],[26,7],[28,1],[27,-4]],'#9c9c89','#6f7165',.8);
      weaponLine(g,[[17,-8],[25,-9],[22,0],[29,1],[23,8]],'#bc6b54',1.35);weaponPin(g,17,0);return 35;
    case 'Solar Drill':
      weaponShape(g,[[-14,-8],[-5,-11],[9,-10],[15,-5],[15,6],[5,10],[-12,8]],'#777b42');
      weaponMetal(g,-11,-6,23,12,'#a7a35a','#e5d893');for(let x=-9;x<10;x+=6)box(g,'#625d37',x,-7,3,14);
      weaponMetal(g,10,-7,7,14,'#596155','#bbbca4');weaponShape(g,[[17,-6],[35,0],[17,6]],'#9aaca9','#344440');
      for(let i=0;i<4;i++)weaponLine(g,[[18+i*4,-5+i*1.2],[22+i*4,3-i*.7]],'#dbe7cc',1.15);weaponPin(g,-11,-3);return 35;
    case 'Obsidian Crown':
      weaponHandle(g,14,'#70506c');weaponShape(g,[[9,-5],[15,-8],[18,-2],[19,-15],[24,-8],[30,-14],[30,-3],[35,0],[30,6],[24,13],[19,7],[15,10]],'#66517b');
      weaponShape(g,[[17,-6],[23,-9],[28,-4],[29,3],[23,8],[17,4]],'#ab8ecb');weaponCrystal(g,23,0,5,'#d4abf4');weaponPin(g,15,-2);return 31;
    case 'Rotary Minigun':
      weaponMetal(g,-12,-7,23,14,'#747e70','#c8c8b4');weaponShape(g,[[-14,-10],[-12,-15],[-2,-15],[3,-10],[3,5],[-10,5]],'#424c40');
      ellipse(g,'#342e23',-4,6,8,9);ellipse(g,'#a89165',-4,6,6,7);ellipse(g,'#584e36',-4,6,3.5,4.5);
      for(const y of [-5,0,5])weaponMetal(g,9,y-1.4,23,2.8,'#9eaaa1','#d4d6c0');
      weaponMetal(g,15,-8,4,16,'#767d70','#b8bca5');weaponMetal(g,29,-8,6,17,'#4b554a','#c4c6af');for(const y of [-5,0,5])box(g,'#262c25',34,y-1,2,2);return 36;
    case 'Laser Cannon':
      weaponShape(g,[[-16,-7],[-9,-13],[9,-13],[16,-9],[24,-9],[32,-5],[35,0],[32,6],[24,10],[14,9],[8,13],[-14,11]],'#566877');
      weaponMetal(g,-13,-9,25,18,'#71858a','#a5bcc2');weaponMetal(g,-10,-6,17,12,'#293e4a','#7496a3');
      for(const x of [-7,-2,3]){weaponMetal(g,x,-10,3,20,'#557c82','#97d4d4');box(g,'#8ce6ed',x+.5,-4,2,8);}
      weaponMetal(g,14,-7,13,14,'#344f5d','#9cb9c0');weaponShape(g,[[26,-6],[34,-4],[34,4],[26,6]],'#96e8ef');ellipse(g,'#e8fbf5',33,0,2,2);return 34;
    case 'Quarry Katana':
      weaponHandle(g,3,'#645241');weaponLine(g,[[-12,-1],[-8,2],[-3,-1],[0,2]],'#e2ce9f',1.2);
      ellipse(g,'#3a342d',4,0,3,6.8);ellipse(g,'#ccaf7e',4,0,1.8,5.3);
      g.beginPath();g.moveTo(7,-3.6);g.quadraticCurveTo(23,-4.5,36,-10);g.lineTo(33,-2);g.quadraticCurveTo(22,5,7,3.5);g.closePath();g.fillStyle='#a6c4c6';g.fill();g.strokeStyle='#3b5051';g.lineWidth=1.3;g.stroke();
      g.beginPath();g.moveTo(8,-2.7);g.quadraticCurveTo(23,-3.4,34,-8);g.strokeStyle='#edf3dc';g.lineWidth=1.3;g.stroke();return 35;
    case 'Kiln Flamethrower':
      weaponShape(g,[[-14,-7],[-5,-11],[6,-9],[14,-5],[14,6],[-12,9]],'#8a6c48');
      weaponMetal(g,-7,-5,21,9,'#726e55','#b7ae85');
      ellipse(g,'#422b22',-8,7,6.5,8);ellipse(g,'#bb6d44',-8,6.5,5,6.7);ellipse(g,'#422b22',4,8,6.5,8);ellipse(g,'#ba724b',4,7.5,5,6.7);
      weaponLine(g,[[-8,0],[-8,-7],[8,-7],[11,-3]],'#d8aa78',1.8);weaponLine(g,[[4,0],[4,-3],[14,-3]],'#d7ab6a',1.5);
      weaponMetal(g,13,-3,19,6,'#a3a096','#dad3b6');for(const x of [17,21,25,29])box(g,'#615347',x,-4,1.5,8);
      weaponMetal(g,30,-5,5,10,'#915b3c','#ddb688');return 35;
    default:
      weaponMetal(g,-11,-5,31,10,'#777b70');return 21;
  }
}

const weaponArtCache=new Map();
function weaponArt(name){
  if(weaponArtCache.has(name))return weaponArtCache.get(name);
  const sprite=document.createElement('canvas'),density=4;
  sprite.width=58*density;sprite.height=38*density;
  const art=sprite.getContext('2d');art.translate(19*density,19*density);art.scale(density,density);
  const muzzle=buildWeaponModel(art,name),entry={sprite,muzzle};weaponArtCache.set(name,entry);return entry;
}

function drawWeaponGraphic(g,w,slot){
  const {sprite,muzzle}=weaponArt(w.name);g.drawImage(sprite,-19,-19,58,38);
  combat16?.reload(g,w,slot,muzzle);
  if(slot.evolved||slot.rank>4){
    if(globalThis.kotatoForge)globalThis.kotatoForge.power(g,w,slot,muzzle);
    else {ellipse(g,'#382847',-7,-4.5,3,3);ellipse(g,'#e3baf2',-7,-4.5,1.7,1.7);}
  }
  if(slot.flash>.04){
    const flare=minmax(slot.flash/.12,0,1),flashColor=w.pattern==='laser'?'#90ebf5':w.pattern==='flame'?'#f2a456':'#ffad6b';
    if(w.kind==='magic'||w.name==='Cinder Bow'){glow(g,muzzle,0,9+flare*5,w.kind==='magic'?'#e0a4cf':flashColor,.5);ellipse(g,'#ffe9c8',muzzle,0,2+flare,2+flare);}
    else if(w.kind==='gun'){
      if(save.effects){
        g.save();g.translate(muzzle,0);g.scale(flare,flare);
        weaponShape(g,[[0,-3],[8,-9],[6,-3],[24,0],[6,3],[8,9],[0,3]],flashColor,'#ff8d4899');
        g.restore();
      }
      if(w.pattern==='flame'||w.pattern==='cone')ellipse(g,'#e5683878',muzzle+5,0,7+flare*3,5+flare);
      ellipse(g,flashColor,muzzle+3,0,5*flare+2,3*flare+1);g.fillStyle='#fff0c8';g.beginPath();g.moveTo(muzzle,-2.5);g.lineTo(muzzle+10*flare,-4);g.lineTo(muzzle+7*flare,0);g.lineTo(muzzle+11*flare,4);g.lineTo(muzzle,2.5);g.closePath();g.fill();
    }else if(w.kind==='axe'&&save.effects)glow(g,muzzle,0,7,'#eee0c7',flare*.32);
  }
}

function drawMountedWeapon(g, slot, index, facing, count=kitLimit){
  const w=weapons[slot.id];if(!w)return;
  const mount=weaponMount(index,count),angle=slot.angle??facing,scale=mountedWeaponScale(count);
  g.save();g.translate(mount.x,mount.y);
  ellipse(g,'#171811e8',0,0,13,11);g.strokeStyle=tierColors[slot.rank-1]??'#ffd28b';g.lineWidth=slot.rank>4?3:2;g.beginPath();g.arc(0,0,11,0,fullCircle);g.stroke();
  g.rotate(angle);
  const kick=minmax((slot.flash??0)/.12,0,1);
  const recoil=save.effects?kick*kick*(['spread','blast'].includes(w.pattern)?13:9):kick*3;
  if(save.effects&&w.kind==='gun')g.rotate((Math.cos(angle)<0?1:-1)*kick*.11);
  g.scale(scale,scale);
  // Center even long models over their socket so aiming down cannot hide eyes.
  g.translate(-7.5-recoil,0);
  drawWeaponGraphic(g,w,slot);g.restore();
}

function drawPotato(p, large=false, now=0) {
  ctx.save();ctx.translate(p.x,p.y);
  const scale=large?2.18:1.19;
  ctx.scale(scale,scale);
  castShadow(ctx,2,21,27,10,20);
  if(large)globalThis.kotatoWorld?.idle(p,now);
  drawWeaponRack(ctx,p.kit.length);
  p.kit.forEach((slot,i)=>drawMountedWeapon(ctx,slot,i,p.facing,p.kit.length));
  const worn=visibleGear(p);
  drawAvatarLimbs(ctx,p.profile,p.stride,worn.boots);
  drawBody(ctx,p.profile,p.stride,p,now,worn);
  globalThis.kotatoJourney?.drawStyle(ctx,p.cosmetic,now);
  ctx.restore();
}
function radar() {
  const w = view.w < 720 ? 99 : 130;
  const h = w * world.h / world.w;
  const x = view.w - w - 16;
  const y = 16;
  box(ctx, '#181a15e8', x - 4, y - 4, w + 8, h + 8);
  ctx.strokeStyle = '#797965'; ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  for(const warning of run.warnings){
    const sx=x+warning.x*w/world.w,sy=y+warning.y*h/world.h;
    ctx.strokeStyle='#f66a63';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(sx-2,sy-2);ctx.lineTo(sx+2,sy+2);ctx.moveTo(sx+2,sy-2);ctx.lineTo(sx-2,sy+2);ctx.stroke();
  }
  for (const e of run.enemies) ellipse(ctx, '#9aab55', x + e.x * w / world.w, y + e.y * h / world.h, 1, 1);
  run.team.forEach((p, i) => { if (p.hp > 0) ellipse(ctx, i ? '#9dedb1' : '#ffdfa8', x + p.x * w / world.w, y + p.y * h / world.h, 3, 3); });
}

function resize() {
  const r = field.getBoundingClientRect();
  view.dpi = Math.min(devicePixelRatio || 1, globalThis.kotatoPrefs?.pixelLimit()??2);
  field.width = Math.round(r.width * view.dpi);
  field.height = Math.round(r.height * view.dpi);
  view.width = r.width;
  view.height = r.height;
}

function effectProgress(effect,now,duration){
  // Guest snapshots arrive in steps. Between snapshots interpolate the visual
  // lifetime without modifying the authoritative room state.
  const elapsed=online?.role==='guest'&&online.lastSeen>0?minmax((now-online.lastSeen)/1000,0,.12):0;
  return 1-minmax(((effect.life??duration)-elapsed)/duration,0,1);
}

function drawBattleEffect(effect,now){
  const {x,y,type}=effect;
  if(combat16?.drawEffect(effect,now))return;
  if(!save.effects&&(type==='case'||type==='number'))return;
  if(type!=='beam'&&type!=='link'&&!visibleActor(effect,(effect.radius??60)+36))return;
  ctx.save();
  if(type==='number'){
    const value=String(effect.value),crit=value.startsWith('CRIT'),injury=value.startsWith('-'),progress=effectProgress(effect,now,.55);
    if(crit&&progress<.46){
      const pulse=progress/.46;
      ctx.save();ctx.translate(x,y+14);ctx.globalAlpha=1-pulse;
      glow(ctx,0,0,34,'#ffc642',.52);
      for(let i=0;i<8;i++){
        ctx.rotate(fullCircle/8);
        const r=5+pulse*18;
        weaponShape(ctx,[[r,-2],[r+(i%2?11:20),0],[r,2]],'#fffbd6','#f4a546',1);
      }
      ctx.restore();
    }
    const size=crit?23+6*Math.max(0,1-progress*2):injury?17:14;
    ctx.globalAlpha=minmax((1-progress)*1.65,0,1);ctx.font=`bold ${size}px Consolas,monospace`;ctx.textAlign='center';
    ctx.strokeStyle=crit?'#572413':'#282117';ctx.lineWidth=crit?4:2;
    const yy=y-progress*(crit?39:21);ctx.strokeText(value,x,yy);
    ctx.fillStyle=crit?'#fff09c':injury?'#ff735e':value==='DODGE'?'#b2e5ee':'#ffdf9c';ctx.fillText(value,x,yy);
  }else if(type==='case'){
    const progress=effectProgress(effect,now,.48),travel=progress*46;
    ctx.translate(x+Math.cos(effect.angle)*travel,y+Math.sin(effect.angle)*travel+progress*(108*progress-58));
    ctx.rotate(effect.angle+progress*13);ctx.globalAlpha=Math.min(1,(1-progress)*4);
    box(ctx,'#422813',-5,-2.6,10,5.2);box(ctx,'#e9a047',-4,-1.8,8,3.6);
    box(ctx,'#fff1a6',-3,-1.8,7,1.5);box(ctx,'#f5c963',-5,-2.5,1.5,5);
  }else if(type==='death'){
    const progress=effectProgress(effect,now,.5),r=effect.radius??15,color=effect.color??'#8bc653';
    ctx.globalAlpha=(1-progress)*.76;ellipse(ctx,'#263722',x,y+r*.18,r*(1+progress*.48),r*.48);ellipse(ctx,color,x,y+r*.15,r*(.82+progress*.28),r*Math.max(.08,.67*(1-progress)));
    if(effect.species){
      ctx.globalAlpha=1;
      drawMonsterSlump(ctx,effect,progress);
      ctx.globalAlpha=(1-progress)*.76;
    }
    if(save.effects){
      const count=effect.variant==='boss'?13:7;
      for(let i=0;i<count;i++){
        const phase=i*2.39996+x*.017+y*.013,travel=r*(.42+progress*(1.5+i*.095));
        const px=x+Math.cos(phase)*travel,py=y+Math.sin(phase)*travel*.85-progress*(1-progress)*r*1.9;
        const size=r*(.17+i%3*.065)*Math.max(.18,1-progress*.75);
        ctx.save();ctx.translate(px,py);ctx.rotate(phase+progress*3.2);box(ctx,i%3?color:'#cee5a9',-size,-size*.5,size*1.9,size);ctx.restore();
      }
    }
  }else if(type==='explosion'||type==='elite'){
    const duration=type==='elite'?.6:.4;
    const progress=effectProgress(effect,now,duration),radius=effect.radius??85,tone=effect.color??(type==='explosion'?'#ff9d55':'#ffe0a1');
    const r=radius*(.22+progress*.86);
    if(type==='explosion'&&save.effects){
      combat16?.explosion(effect,progress);
      glow(ctx,x,y,radius*(.55+progress*.48),tone,(1-progress)*.6);
      for(let i=0;i<6;i++){
        const a=fullCircle*i/6+y*.033,travel=radius*(.15+progress*.42),s=radius*(.11+progress*.19);
        const px=x+Math.cos(a)*travel,py=y+Math.sin(a)*travel-progress*radius*.37;
        ctx.globalAlpha=Math.sin(Math.PI*progress)*.55;
        ellipse(ctx,'#423937',px,py,s,s*.91);
        ellipse(ctx,'#85756d',px,py-s*.25,s*.8,s*.63);
      }
      for(let i=0;i<10;i++){
        const a=i*2.39996+x*.048,travel=radius*(.1+progress*(.55+i*.045)),s=radius*.07*(1-progress)+1.5;
        ctx.save();ctx.globalAlpha=1-progress;
        ctx.translate(x+Math.cos(a)*travel,y+Math.sin(a)*travel-progress*(1-progress)*radius*1.2);
        ctx.rotate(a+progress*10);box(ctx,i%3?'#483b2d':'#ffbf60',-s,-s*.5,s*2,s);
        box(ctx,'#ffe3a1',-s,-s*.5,s*1.7,1.4);ctx.restore();
      }
      ctx.globalAlpha=(1-progress)*.75;ellipse(ctx,'#ffe1a1',x,y,radius*(.12+.2*(1-progress)),radius*(.08+.2*(1-progress)));
    }
    ctx.globalAlpha=(1-progress)*.9;ctx.strokeStyle=tone;ctx.lineWidth=6*(1-progress)+1;ctx.beginPath();ctx.arc(x,y,r,0,fullCircle);ctx.stroke();
    ctx.strokeStyle=tone;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r*.77,0,fullCircle);ctx.stroke();
  }else if(type==='beam'){
    if(!Number.isFinite(effect.tx)||!Number.isFinite(effect.ty)){ctx.restore();return;}
    const tone=effect.color??'#9bf2ff',progress=effectProgress(effect,now,.18),width=Math.max(.15,1-progress);
    if(save.effects){ctx.globalAlpha=.23*(1-progress);ctx.strokeStyle=tone;ctx.lineWidth=14*width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(effect.tx,effect.ty);ctx.stroke();}
    ctx.globalAlpha=1-progress*.6;ctx.strokeStyle=tone;ctx.lineWidth=5*Math.max(.2,1-progress);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(effect.tx,effect.ty);ctx.stroke();
    ctx.strokeStyle='#f2fbf6';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(effect.tx,effect.ty);ctx.stroke();
  }else if(type==='arc'){
    const progress=effectProgress(effect,now,.20),tone=effect.color??'#f85b70';
    ctx.globalAlpha=(1-progress)*.35;ctx.strokeStyle=tone;ctx.lineWidth=12;
    ctx.beginPath();ctx.arc(x,y,effect.radius*.84,effect.angle-effect.halfArc,effect.angle+effect.halfArc);ctx.stroke();
    ctx.globalAlpha=1-progress*.9;ctx.strokeStyle='#f9b5a0';ctx.lineWidth=3.2;ctx.beginPath();ctx.arc(x,y,effect.radius*.9,effect.angle-effect.halfArc,effect.angle+effect.halfArc);ctx.stroke();
  }else if(type==='link'&&Number.isFinite(effect.tx)&&Number.isFinite(effect.ty)){
    const progress=effectProgress(effect,now,.17);ctx.globalAlpha=1-progress;ctx.strokeStyle=effect.color??'#f85b70';ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo((x+effect.tx)/2+8,(y+effect.ty)/2-12);ctx.lineTo(effect.tx,effect.ty);ctx.stroke();
  }
  ctx.restore();
}

// Paint the ammunition once at double resolution. Even a full minigun
// loadout only rotates and blits a single small sprite per round each frame.
const ammoSprites = new Map();
function ammoSprite(kind){
  if(ammoSprites.has(kind))return ammoSprites.get(kind);
  const tile=document.createElement('canvas');
  tile.width=136;tile.height=64;
  const g=tile.getContext('2d');
  g.scale(2,2);g.translate(44,16);g.lineJoin='round';
  const poly=(color,points,outline=0)=>{
    g.beginPath();g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath();g.fillStyle=color;g.fill();
    if(outline){g.strokeStyle='#241419';g.lineWidth=outline;g.stroke();}
  };
  if(kind==='plasma'){
    ellipse(g,'#133043',-2,0,16,12);
    ellipse(g,'#32aac9',-1,0,14,10);
    ellipse(g,'#adfbff',2,0,10,8);
    ellipse(g,'#ffffff',4,-1,6,4);
    weaponLine(g,[[-26,-2],[-16,-9],[-11,-4],[-2,-8],[8,-1]],'#cbfbff',1.7);
    weaponLine(g,[[-30,5],[-15,2],[-10,8],[-1,4]],'#80d7ff',2.2);
  }else if(kind==='mortar'){
    // Swept steel fins, brass collar, a painted warhead and recessed nozzle.
    poly('#697784',[-16,-11,-11,-11,0,-4,0,4,-11,11,-16,11,-13,0],2.5);
    poly('#c9d4ca',[-14,-10,-11,-10,-5,-6,-13,-7]);
    poly('#424452',[-17,-5,-8,-4,-8,4,-17,5],2);
    box(g,'#ffbb56',-17,-3,2,6);
    poly('#bd3237',[-12,-6,-7,-8,5,-8,11,-6,19,0,11,6,5,8,-7,8,-12,6],2.5);
    poly('#651c32',[-11,2,14,1,8,6,-7,7,-11,5]);
    poly('#ff8165',[-10,-5,4,-7,10,-5,8,-3,-10,-2]);
    poly('#f7c66c',[7,-7,12,-5,19,0,12,5,7,7],1.6);
    poly('#fff1b5',[9,-5,12,-4,16,-1,9,-2]);
    box(g,'#352a2c',-8,-8,5,16);box(g,'#f2ad44',-7,-7,3,14);
    box(g,'#fff4a4',-7,-6,3,4);
    poly('#fff2c0',[-1,-4,5,0,-1,4,1,0]);
  }else if(kind==='arrow'){
    poly('#d69a52',[-18,-2,10,-2,10,2,-18,2],2);
    poly('#f7514a',[-21,-6,-13,-5,-7,0,-13,5,-21,6,-16,0],1.7);
    poly('#d1dce2',[4,-7,18,0,4,7,7,0],2);
    poly('#788692',[7,0,17,0,5,6]);box(g,'#ffd78a',1,-3,3,6);
  }else if(kind==='drill'){
    poly('#ffb444',[-9,-6,0,-6,14,0,0,6,-9,6],2);
    for(let i=0;i<3;i++)poly('#613a2a',[-8+i*5,-5+i,-5+i*5,-5+i,-1+i*5,5-i,-4+i*5,5-i]);
    box(g,'#fff3b5',-7,-4,12,1.7);
  }else if(kind==='fire'){
    poly('#e64020',[-20,1,-10,-3,-14,-8,1,-5,6,-2,7,2,2,7,-13,7,-8,4]);
    ellipse(g,'#ff952b',-2,0,8,5);ellipse(g,'#fff79b',1,0,4,3);
  }else if(kind==='razor'){
    poly('#3db2a7',[-8,-8,1,-5,9,0,1,5,-8,8,-2,0],2);
    poly('#dcffdf',[-6,-6,1,-4,8,0,1,4,-6,6,3,0]);
  }else if(kind==='seed'){
    for(let i=0;i<6;i++){
      g.rotate(fullCircle/6);
      poly('#da82af',[5,-3,11,0,5,3],1.7);
    }
    ellipse(g,'#2b3524',0,0,7,7);ellipse(g,'#9bd558',0,0,5.5,5.5);
    ellipse(g,'#ecffbd',-1,-1,3,3);
  }else if(kind==='thorn'){
    poly('#cbed79',[-10,-4,10,0,-10,4,-7,0],2);
    poly('#fff9da',[-7,-2,9,0,-7,1]);
  }else if(kind==='venom'||kind==='slime'){
    const acid=kind==='venom';
    ellipse(g,'#102b20',0,0,8.5,8.5);ellipse(g,acid?'#53d1b8':'#9aca46',0,0,6.6,6.6);
    ellipse(g,acid?'#167a81':'#477f37',1,2,4,3);ellipse(g,'#edffaf',-2,-2,2.5,2);
    ellipse(g,'#f8ffcb',3,-2,1,1);
  }else if(kind==='hex'||kind==='orb'||kind==='crystal'){
    const red=kind==='hex';
    if(kind==='crystal')g.scale(1.4,1.4);
    poly(red?'#da164c':'#8b40df',[-14,0,-5,-3,-3,-8,3,-5,10,0,3,5,-3,8,-5,3],2);
    poly(red?'#ff7789':'#da92ff',[-10,0,0,-4,8,0,0,4]);
    poly('#fff5d2',[-6,0,-1,-1,0,-5,1,-1,6,0,1,1,0,5,-1,1]);
  }else{
    const rapid=kind==='rapid', heavy=kind==='cannon';
    if(kind==='pellet')g.scale(.62,.8);
    if(rapid)g.scale(.88,.66);
    if(heavy)g.scale(1.36,1.35);
    if(kind==='pierce')g.scale(1.55,.85);
    poly(rapid?'#f18c32':'#ed3548',[-9,-4,3,-4,10,0,3,4,-9,4],2);
    poly('#842436',[-7,1,8,0,3,3,-7,3]);
    box(g,'#ffd678',-8,-4,2.5,8);box(g,'#fff4ce',-4,-3,7,2);
    if(heavy||kind==='pierce')poly('#e9d8b7',[2,-4,10,0,2,4],1);
  }
  ammoSprites.set(kind,tile);
  return tile;
}

function ammoKind(shot){
  const {pattern}=shot;
  if(shot.hostile&&(shot.ammo==='seed'||shot.ammo==='razor'||shot.ammo==='thorn'))return shot.ammo;
  return shot.hostile ? (shot.slow?'venom':'slime')
    :pattern==='plasma'?'plasma':pattern==='torch'?'fire':pattern==='twin'?'rapid'
    :shot.magic ? (pattern==='blast'?'crystal':pattern==='orbit'?'orb':'hex')
    :pattern==='blast'?'mortar':pattern==='burst'?'arrow':pattern==='spread'?'pellet'
    :pattern==='minigun'?'rapid':pattern==='flame'||pattern==='cone'?'fire'
    :shot.ammo==='drill'||shot.ammo==='cannon'?shot.ammo:pattern==='pierce'?'pierce':'round';
}
function drawShot(shot,now=0){
  if(!visibleActor(shot,58))return;
  const {x,y,dx,dy}=shot;
  const kind=ammoKind(shot);
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
  if(shot.evolved)ctx.scale(1.12,1.12);
  if(kind==='mortar'){
    const tip=-35-6*Math.sin(shot.life*63+shot.id);
    ctx.fillStyle='#f85323';ctx.beginPath();ctx.moveTo(-15,-4.5);ctx.lineTo(-28,-3);
    ctx.lineTo(tip,0);ctx.lineTo(-29,3);ctx.lineTo(-15,4.5);ctx.fill();
    ellipse(ctx,'#ffdc62',-22,0,9,3);ellipse(ctx,'#fff4bf',-19,0,5.5,1.9);
    if(save.effects){
      ellipse(ctx,'#b0a79888',tip-5,-1,5,4);
      ellipse(ctx,'#82786d55',tip-13,2,7,5);
    }
  }else if(save.effects){
    ctx.fillStyle=shot.hostile?'#9bdb613d':shot.magic?'#bd3fc48f':kind==='rapid'?'#ffab3e8f':'#f5264388';
    ctx.beginPath();ctx.moveTo(0,-3.7);ctx.lineTo(shot.hostile?-17:-33,0);ctx.lineTo(0,3.7);ctx.fill();
  }
  if(kind==='arrow'){
    const flicker=save.effects?Math.sin(now*.04+shot.id)*4:0;
    weaponShape(ctx,[[-34+flicker,-5],[-19,-4],[-26,-9],[8,-3],[10,3],[-20,7],[-16,4],[-39-flicker,2],[-24,0]],'#fb5220','#842d1b');
    ellipse(ctx,'#ffc542',-7,0,18,3.5);ellipse(ctx,'#fff7c2',4,0,9,3);
  }
  ctx.drawImage(ammoSprite(kind),-44,-16,68,32);
  if(shot.hostile)globalThis.kotatoAccess?.enemyShot(ctx);
  if(kind==='drill'&&save.effects){
    const phase=now*.044+shot.id;
    for(let i=0;i<4;i++){
      const x=-8+i*4.2;
      weaponLine(ctx,[[x,4*Math.sin(phase)],[x+2,4*Math.sin(phase+1.2)],[x+4,3*Math.sin(phase+2.4)]],'#fff5b8',1.9);
    }
  }
  ctx.restore();
}

function drawGroundEffects(){
  if(save.effects)for(const mark of run.scorches??[]){
    if(!visibleActor(mark,mark.radius))continue;
    ctx.save();ctx.translate(mark.x,mark.y);ctx.scale(mark.radius,mark.radius);
    ctx.globalAlpha=Math.min(.56,mark.life*.22);
    combat16?.impact(mark);
    ellipse(ctx,'#1f15108a',0,0,.65,.5);ellipse(ctx,'#140f0cd9',0,0,.43,.34);
    for(let i=0;i<7;i++){
      ctx.rotate(2.4);
      weaponLine(ctx,[[.19,0],[.46,.12],[.52,.03],[.63+i*.03,.08]],'#1b1611',.025);
    }
    ctx.restore();
  }
  for(const h of run.hazards??[]){
    if(!visibleActor(h,h.radius+12))continue;
    if(h.time>0||h.kind!=='poison')continue;
    ctx.save();ctx.translate(h.x,h.y);
    ctx.globalAlpha=.62;
    ellipse(ctx,'#9937b4',0,0,h.radius,h.radius);
    ctx.globalAlpha=.87;
    globalThis.kotatoAccess?.poison(ctx,h.radius);
    for(let i=0;i<6;i++){
      const radius=3+2*Math.sin(i+(save.effects?h.time*5:0));
      ellipse(ctx,'#fbe0ff',Math.cos(i*2.4)*h.radius*.7,Math.sin(i*2.4)*h.radius*.7,radius,radius);
    }
    ctx.restore();
  }
}

function draw(now) {
  if(globalThis.kotatoPrefs?.drawFrame(now)===false){requestAnimationFrame(draw);return;}
  globalThis.kotatoForge?.tick(now);
  if(mode==='play')combat16?.listen();
  if(mode==='won')globalThis.kotatoVisual?.celebrate(now);
  if(mode==='bestiary')combat16?.animateGuide(now);
  if(mode==='weapon'||mode==='market')drawWeaponDemos(now);
  else if(weaponDemos.length)weaponDemos=[];
  const p = run.team[0];
  const observed=mode==='play'&&typeof spectatorSeat!=='undefined'&&spectatorSeat>=0?run.team[spectatorSeat]:null;
  const watching=Boolean(observed?.hp>0);
  const center = run.course?.center??(watching?observed:teamCenter());
  const active = run.team.filter(p => p.hp > 0);
  const desired = save.wide ? minmax(view.width / 1310, .43, 1) : minmax(view.width / 1030, .64, 1.18);
  const span = (key, margin) => Math.max(...active.map(p => p[key])) - Math.min(...active.map(p => p[key])) + margin;
  view.scale = !watching&&active.length > 1 ? Math.min(desired, view.width / span('x', 340), view.height / span('y', 290)) : desired;
  if(run.course)view.scale=Math.min(1.36,view.width/650,view.height/520);
  view.w = view.width / view.scale;
  view.h = view.height / view.scale;
  const portraitShift = view.w < 700 ? 0 : view.w * .2;
  const focusX = mode === 'title' ? p.x - portraitShift : center.x;
  const focusY = mode === 'title' && view.w < 1000 ? p.y + view.h * .15 : center.y;
  view.x = minmax(focusX - view.w / 2, 0, Math.max(0, world.w - view.w));
  view.y = minmax(focusY - view.h / 2, 0, Math.max(0, world.h - view.h));
  const scale = view.dpi * view.scale;
  let shake=0;
  if(mode==='play'&&save.effects&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    const mine=online?.role==='guest'?run.team.find(actor=>actor.peer===online.id)??p:p;
    for(const effect of run.effects)if(effect.type==='explosion'&&distance(watching?observed:mine,effect)<360)shake=Math.max(shake,effect.life*13);
    if(mine.inv>.48)shake=Math.max(shake,(mine.inv-.48)*12);
  }
  view.shakeX=Math.sin(now*.09)*shake;
  view.shakeY=Math.cos(now*.11)*shake;
  ctx.setTransform(scale, 0, 0, scale, -view.x * scale+view.shakeX*view.dpi, -view.y * scale+view.shakeY*view.dpi);
  ctx.drawImage(floor, 0, 0);
  globalThis.kotatoVisual?.iceTracks(ctx,now/1000);
  globalThis.kotatoWorld?.floorLight(now);
  if(mode==='play')globalThis.kotatoVisual?.weather(now);
  drawGroundEffects();
  if(run.course)globalThis.kotatoPractice?.drawCourse(ctx);
  for(const effect of run.effects)if(effect.type==='death'&&effect.species)drawBattleEffect(effect,now);
  for(const warning of run.warnings)drawSpawnMark(warning,now);
  for(const enemy of run.enemies)if(enemy.spawnMark>0)drawSpawnMark({x:enemy.spawnX??enemy.x,y:enemy.spawnY??enemy.y,r:enemy.r,time:enemy.spawnMark,bossIndex:enemy.boss?enemy.bossIndex:undefined},now,true);
  for(const prop of run.props??[])if(visibleActor(prop,32))drawProp(prop);
  if (mode === 'title') {
    drawSlime({ x: p.x + 154, y: p.y - 93, r: 31, seed: 4 }, now / 1000);
    drawSlime({ x: p.x + 226, y: p.y + 66, r: 25, seed: 1, brute: true }, now / 1000);
  }
  for (const drop of run.drops) {
    if(!visibleActor(drop,12))continue;
    if(globalThis.kotatoAccess?.pickup(ctx,drop))continue;
    if (drop.type === 'xp') {
      ellipse(ctx,'#17191378',drop.x,drop.y+4,5,2);
      ctx.save(); ctx.translate(drop.x, drop.y + Math.sin(now / 240 + drop.x) * 1.8); ctx.rotate(Math.PI / 4);
      box(ctx, '#203019', -5, -5, 10, 10);
      box(ctx, '#b9ed83', -3, -3, 6, 6);box(ctx,'#eaffc8',-2,-2,2,2);
      ctx.restore();
    } else {
      box(ctx, '#352e20', drop.x - 6, drop.y - 6, 12, 12);
      box(ctx, '#f7c997', drop.x - 1, drop.y - 4, 2, 8);
      box(ctx, '#f7c997', drop.x - 4, drop.y - 1, 8, 2);
    }
  }
  for (const e of run.enemies) if(visibleActor(e,(e.r??15)*2+16))drawSlime(e, now / 1000);
  run.team.forEach((player, i) => {
    if(!visibleActor(player,105))return;
    ctx.globalAlpha = player.hp <= 0 ? .32 : player.inv > 0 && mode === 'play' ? .64 : 1;
    drawPotato(player, mode === 'title',now);
    if(player.hp<=0){
      ctx.globalAlpha=1;ctx.font='bold 15px Consolas,monospace';ctx.textAlign='center';ctx.strokeStyle='#2d2119';ctx.lineWidth=3;ctx.strokeText('OUT',player.x,player.y+48);ctx.fillStyle='#ffbc92';ctx.fillText('OUT',player.x,player.y+48);
    }
    if ((run.team.length > 1 || player.nickname) && mode === 'play'&&player.hp>0) {
      if(globalThis.kotatoOnline)kotatoOnline.drawLabel(ctx,player,i);
      else {
        ctx.fillStyle = i ? '#b8e994' : '#f8d3a0'; ctx.font = 'bold 12px Consolas, monospace'; ctx.textAlign = 'center';
        ctx.fillText(`P${i + 1} · ${player.profile.name}`, player.x, player.y + 48);
      }
    }
  });
  ctx.globalAlpha = 1;
  for (const shot of run.shots) drawShot(shot,now);
  for (const effect of run.effects) if(effect.type!=='death'||!effect.species)drawBattleEffect(effect,now);
  for (const q of run.particles) if(visibleActor(q,5))box(ctx,q.color,q.x,q.y,2,2);
  if (mode === 'play') { drawFocus(now); ctx.setTransform(scale, 0, 0, scale, 0, 0); radar(); globalThis.kotatoReplay?.capture(now); }
  requestAnimationFrame(draw);
}

function resetStick(stick) {
  stick.id = null;
  stick.x = 0;
  stick.y = 0;
  stick.thumb.style.transform = '';
}

function updateStick(stick, event) {
  const r = stick.control.getBoundingClientRect();
  const x = event.clientX - r.left - r.width / 2;
  const y = event.clientY - r.top - r.height / 2;
  const travel=Math.max(15,r.width*.27);
  const divisor = Math.max(travel, Math.hypot(x, y));
  stick.x = x / divisor;
  stick.y = y / divisor;
  stick.thumb.style.transform = `translate(${stick.x * travel}px, ${stick.y * travel}px)`;
}

for (const stick of sticks) {
  stick.control.addEventListener('pointerdown', event => {
    if (stick.id !== null) return;
    stick.id = event.pointerId;
    stick.control.setPointerCapture(event.pointerId);
    updateStick(stick, event);
  });
  stick.control.addEventListener('pointermove', event => { if (stick.id === event.pointerId) updateStick(stick, event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.control.addEventListener(type, event => { if (stick.id === event.pointerId) resetStick(stick); });
  }
}

function setup(count) {
  playerCount = count;
  setupPlayer = 0;
  if(count===1&&online?.role!=='host'&&(runMode(options)==='raid'||isCompetitive(options))){options.mode='campaign';options.endless=false;}
  loadouts = Array.from({ length: count }, () => ({}));
  show('class');
}

function updateLobby() {
  if (mode !== 'lobby' || !online) return;
  globalThis.kotatoOnline?.lobby(online);
  if (online.role === 'host') {
    $('invite-url').value = quarryRooms.invite(online.code);
    const ready=online.peers.filter(p=>p.ready).length;
    $('room-status').textContent = roomMessage || `${Math.min(4, online.peers.length + 1)} / 4 players · ${ready}/${online.peers.length} guests ready`;
    $('host-start').disabled = !!online.pendingRules||!online.peers.length||ready!==online.peers.length;
  } else $('room-status').textContent = roomMessage || (online.ready?'Ready. Waiting for the host.':'Joined. Choose Ready up when you are ready.');
}

function saveSession(){
  if(!online)return;
  const {code,key,id,role,ready,sequence,command,match,again,gear,rules,ruleRevision}=online;
  try { sessionStorage.setItem('kotato-room',JSON.stringify({owner:kotatoAccount.owner,code,key,id,role,ready,sequence,command,match,again,gear,rules,ruleRevision})); }
  catch { /* Signed-in players can recover their seat from the server. */ }
}

function rememberSeat(room){
  if (!kotatoAccount.signedIn || room.saved || room.saving || room.nextRemember>performance.now()) return;
  room.saving=true;
  void kotatoAccount.social('remember',{room:room.code,roomKey:room.key,peer:room.id})
    .then(()=>{room.saved=true;}).catch(()=>{room.nextRemember=performance.now()+30000;})
    .finally(()=>{room.saving=false;});
}

async function makeRoom(publicRoom=false) {
  if (roomBusy) return;
  roomBusy = true;
  $('room-status').textContent = 'Creating room…';
  try {
    const joined = await quarryRooms.request('create', {public:publicRoom,protocol:globalThis.kotatoOnline?.protocol});
    if (mode !== 'multiplayer') { void quarryRooms.request('leave', { code: joined.code }, joined.key, true).catch(() => {}); return; }
    online = { ...joined, role: 'host', peers: [], lastSeen: 0, sequence: 0, started: false };
    saveSession();
    roomMessage = '';
    show('lobby');
    void roomTick(online);
  } catch (error) {
    if (mode === 'multiplayer') $('room-status').textContent = error.message;
  } finally { roomBusy = false; }
}

async function joinRoom() {
  if (roomBusy) return;
  roomBusy = true;
  const control = panel.querySelector('button:not(:disabled)');
  if (control) control.disabled = true;
  try {
    const joined = await quarryRooms.request('join', { code: joining,protocol:globalThis.kotatoOnline?.protocol,nickname:globalThis.kotatoOnline?.username(),
      profile: classes.indexOf(loadouts[0].profile), weapon: weapons.indexOf(loadouts[0].weapon), cosmetic:loadouts[0].cosmetic??0 });
    if (mode !== 'weapon' || onlineIntent !== 'join') {
      void quarryRooms.request('leave', { code: joined.code, id: joined.id }, joined.key, true).catch(() => {});
      return;
    }
    online = { ...joined, role: 'guest', lastSeen: 0, sequence: 0, ready:false };
    saveSession();
    roomMessage = '';
    show('lobby');
    void roomTick(online);
  } catch (error) {
    roomMessage = error.message;
    show('multiplayer');
    $('room-status').textContent = roomMessage;
  } finally { roomBusy = false; }
}

function connection(text) {
  $('connection').hidden = !text;
  $('connection').textContent = text;
}

function leaveRoom(send = true) {
  const room = online;
  online = null;
  globalThis.kotatoChat?.reset();
  onlineIntent = '';
  joining = '';
  try{sessionStorage.removeItem('kotato-room');}catch{}
  connection('');
  if (!room) return;
  if (send) void quarryRooms.request('leave', { code: room.code, id: room.id }, room.key, true).catch(() => {});
  if (new URLSearchParams(location.search).has('room')) history.replaceState(null, '', location.pathname);
}

async function shareGame() {
  const input = $('game-url');
  const status = $('share-status');
  if (navigator.share) {
    try {
      await navigator.share({title:'Play Kotato', url:input.value});
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  input.select();
  try {
    await navigator.clipboard.writeText(input.value);
    status.textContent = 'Game link copied.';
  } catch {
    status.textContent = 'Copy the selected game link.';
  }
}

function copyInvite() {
  const input = $('invite-url');
  if (navigator.share && (navigator.standalone || /iPhone|iPad/.test(navigator.userAgent))) {
    navigator.share({ title: 'Join my Kotato room', url: input.value }).catch(() => {
      input.select();
    });
    return;
  }
  input.select();
  navigator.clipboard?.writeText(input.value).then(() => {
    if (mode === 'lobby') { roomMessage = 'Invite link copied.'; updateLobby(); }
  }).catch(() => {});
}

function roomFrame(room) {
  return { schema:globalThis.kotatoOnline?.protocol??6,focusFire:true,seq: ++room.sequence, mode, run: { ...run, particles: run.particles.slice(-12),
    warnings: run.warnings.map(w => ({...w})) } };
}

function receiveFrame(room, frame) {
  if (!frame || frame.seq <= (room.received ?? 0)) return true;
  if(![5,6,7].includes(frame.schema)&&!(room.role==='host'&&[2,3,4].includes(frame.schema))){connection('This room uses a different Kotato version. Ask the host to refresh.');return false;}
  room.received = frame.seq;
  room.schema = frame.schema;
  const previousTeam = run.team;
  const previousEnemies = new Map(run.enemies.map(e => [e.id, e]));
  const marketKey=state=>JSON.stringify([state.market,state.trades,state.lastTrade,state.courseScores,state.courseSetup,state.bossChoice,state.bossResult,state.team.map(p=>[p.kit,p.scrap,p.items,p.tiers,p.locks,p.marketReady,p.rerolls,p.eliminated])]);
  const previousMarket = mode === 'market' ? marketKey(run) : '';
  const upgradeKey=state=>JSON.stringify(state.team.map(p=>[p.upgradePoints,p.bodyLevels,p.upgradeOffers,p.upgradeRolls,p.scrap]));
  const previousUpgrades=mode==='upgrade'?upgradeKey(run):'';
  const next = frame.run;
  if (!next?.team?.length || next.team.some(p=>!Array.isArray(p.kit)||p.kit.some(slot=>!weapons[slot.id]))) {
    connection('This room uses a different Kotato version. Reopen the updated game.');
    return false;
  }
  next.config=normalizeConfig(next.config);
  globalThis.kotatoPrivate?.markRun(next,room);
  next.props??=[];next.trades??=[];next.tradeSerial??=0;
  next.team.forEach(p=>{p.upgradePoints??=next.picks??0;p.bodyLevels??=Array(upgrades.length).fill(0);p.profile.look=classes.find(c=>c.name===p.profile.name)?.look??characterLooks[0];p.luck??=0;p.kills??=0;p.damageDealt??=0;p.knockouts??=0;p.survivedWaves??=0;p.eliminated??=false;p.upgradeRolls??=0;p.upgradeOffers??=p.upgradePoints?rollUpgrades(next.wave,p.luck,p):[];p.marketReady??=false;p.slowTime??=0;});
  for(const member of next.team) {
    if(member.eliminated||member.hp<=0)eliminate(member);
    globalThis.kotatoOnline?.sanitize(member);
  }
  const changedMap=next.config.map!==run.config.map;
  next.warnings=(next.warnings??[]).filter(w=>Number.isFinite(w.x)&&Number.isFinite(w.y)&&typeof w.type==='string');
  if(frame.schema<5){
    delete next.rallySpent;
    next.effects=(next.effects??[]).filter(e=>!['kick','ability','rally'].includes(e.type));
    for(const p of next.team){delete p.kickCooldown;delete p.abilityTime;delete p.abilityKind;delete p.wardTime;delete p.wardPower;}
  }
  if (frame.mode === 'play' && mode === 'play' && next.wave === run.wave) {
    const blend = (item, previous) => {
      if (!previous) return;
      item.targetX = item.x;
      item.targetY = item.y;
      item.x = previous.x;
      item.y = previous.y;
    };
    next.team.forEach((p, i) => blend(p, previousTeam[i]));
    next.enemies.forEach(e => {
      const previous=previousEnemies.get(e.id);
      blend(e,previous);
      const gait=monsterSteps.get(previous);
      if(gait)monsterSteps.set(e,gait);
    });
  }
  if(room.role==='guest'&&mode==='market'&&frame.mode==='market'&&next.wave===run.wave)
    globalThis.kotatoForge?.syncEvolutions(previousTeam,next.team);
  if(room.role==='guest'){
    // Keep the newest local tap during the round trip. IDs are tied to the
    // live wave and are never restored from a previous match or from storage.
    room.focusFire=frame.focusFire===true;
    const mine=next.team.find(p=>p.peer===room.id);
    if(!room.focusFire||!['play','pause'].includes(frame.mode)||next.wave!==run.wave||
      !mine||mine.eliminated||mine.hp<=0||!next.enemies.some(e=>e.id===room.focusId&&e.hp>0&&!(e.underground>0)))room.focusId=0;
    if(mine)mine.focusId=room.focusId;
  }
  run = next;
  globalThis.kotatoCharts?.claimBests();
  if(changedMap)paintFloor();
  // A guest or a returning host may first receive the shop or results
  // instead of the frame where the wave started.
  if (['play','pause','market','upgrade','won','lost'].includes(frame.mode)) recordWaveDiscovery();
  if(!isPractice()&&!isUnrankedRoom()&&room.role==='guest'&&(run.wave>save.wave||run.level>save.level)){save.wave=Math.max(save.wave,run.wave);save.level=Math.max(save.level,run.level);persist();}
  room.sequence=Math.max(room.sequence??0,run.ack[room.id]??0);
  const acknowledged=Boolean(room.command && run.ack[room.id] >= room.command.seq);
  if (acknowledged) { room.command = null; saveSession(); }
  if (mode !== frame.mode) {
    if (['won', 'lost'].includes(frame.mode) && room.role==='guest' && save.lastRoomResult!==(room.match??room.code)) {
      recordRunResult(frame.mode==='won',Math.max(0,run.team.findIndex(p=>p.peer===room.id)));
      void submitRecord(frame.mode==='won');
    }
    show(frame.mode);
  } else {
    hud();
    if (mode === 'market' && (acknowledged||previousMarket !== marketKey(run))) renderMarket();
    if (mode === 'upgrade' && (acknowledged||previousUpgrades !== upgradeKey(run))) renderUpgrades();
    if(!isPractice()&&!isUnrankedRoom()&&(mode==='market'||mode==='upgrade'||mode==='play')){ save.wave=Math.max(save.wave,run.wave);save.level=Math.max(save.level,run.level); }
  }
  return true;
}

async function roomTick(room) {
  if (!room || online !== room || room.polling) return;
  room.polling=true;
  const requestStart=performance.now();
  if (room.retryTimer) clearTimeout(room.retryTimer);
  try {
    if(globalThis.navigator?.onLine===false) throw new Error('Offline');
    if (room.role === 'host') {
      if(room.started)globalThis.kotatoOnline?.relay(room);
      const out = await quarryRooms.request('host', { code: room.code, match:room.match,rematch:room.again===true,resume:room.restoring, frame: room.started ? roomFrame(room) : null }, room.key);
      if (online !== room) return;
      const previousPeers=room.peers.map(p=>p.id).join(',');
      room.peers = out.peers;
      globalThis.kotatoOnline?.syncMatch(room,out);
      if (room.restoring && out.frame) {
        if (!receiveFrame(room,out.frame)) {
          leaveRoom(false);
          roomMessage='Update Kotato to reconnect to this run.';
          show('multiplayer');
          return;
        }
        room.started=true;
        room.sequence=out.frame.seq;
      }
      if(previousPeers!==room.peers.map(p=>p.id).join(',')){
        if(mode==='upgrade')renderUpgrades();
        if(mode==='market')renderMarket();
      }
      if (room.started) {
        for (const peer of out.peers) {
          const c = peer.action;
          const seat = run.team.findIndex(p => p.peer === peer.id);
          if(seat>0 && mode==='play'){
            const member=run.team[seat];
            member.focusId=member.hp>0 && !member.eliminated && focusEnemy(peer.focusId) ? peer.focusId : 0;
          }
          if (c && seat > 0 && c.seq > (run.ack[peer.id] ?? 0)) {
            run.ack[peer.id] = c.seq;
            if(c.op.startsWith('trade-'))teamTrade(seat,c);
            else if(c.op==='train-loadout')globalThis.kotatoPractice?.apply(seat,c.build);
            else if(c.op==='upgrade')chooseUpgrade(seat,c.slot);
            else if(c.op==='upgrade-reroll')rerollUpgrade(seat);
            else trade(seat, c.op, c.slot);
          }
        }
      } else updateLobby();
      connection('');
    } else {
      const [x, y] = mode === 'play' && run.team.some(p=>p.peer===room.id && p.hp>0&&!p.eliminated) ? direction(0) : [0, 0];
      const out = await quarryRooms.request('peer', { code: room.code, id: room.id, x, y, ready:room.ready,command: room.command,...globalThis.kotatoOnline?.peerData(room) }, room.key);
      if (online !== room) return;
      globalThis.kotatoOnline?.syncMatch(room,out);
      if(receiveFrame(room, out.frame))connection(out.connected ? '' : 'Waiting for the host to reconnect…');
      room.waiting=!out.connected;
    }
    room.restoring=false;
    room.failures=0;
    rememberSeat(room);
    room.lastSeen = performance.now();
    globalThis.kotatoOnline?.sample(room,room.lastSeen-requestStart);
  } catch (error) {
    if (online !== room) return;
    if ([401, 410].includes(error.status)) {
      leaveRoom(false);
      roomMessage = error.message;
      run = freshRun();
      show('multiplayer');
      $('room-status').textContent = roomMessage;
      return;
    }
    room.failures=(room.failures??0)+1;
    saveSession();
    connection('Connection lost · Reconnecting to your room…');
  } finally {
    room.polling=false;
    const delay=room.failures ? Math.min(8000,500*2**Math.min(4,room.failures-1)) : mode === 'play' ? 105 : mode === 'market' ? 180 : 480;
    if (online === room) room.retryTimer=setTimeout(() => roomTick(room),delay);
  }
}

async function startHostedRun() {
  const room = online;
  if (!room || roomBusy || room.pendingRules || room.started) return;
  roomBusy = true;
  try {
    const out = await quarryRooms.request('host', { code: room.code, match:room.match,ruleRevision:room.ruleRevision,seal: true }, room.key);
    if (online !== room) return;
    globalThis.kotatoPrivate?.sync(room,out);
    const guests = out.peers.slice(0, 3);
    if (!guests.length||!out.started) { room.peers = guests; onlineIntent = ''; show('lobby'); return; }
    const party = [loadouts[0], ...guests.map(p => ({ profile: classes[p.profile], weapon: weapons[p.weapon], cosmetic:p.cosmetic??0 }))];
    run = freshRun(party);
    globalThis.kotatoPrivate?.start(run,out);
    guests.forEach((p, i) => { run.team[i + 1].peer = p.id; });
    room.match=out.match??room.code;
    room.peers=guests;
    room.started = true;
    globalThis.kotatoOnline?.relay(room);
    saveSession();
    onlineIntent = '';
    beginWave();
  } catch (error) {
    if (online === room) connection(error.message);
  } finally { roomBusy = false; }
}

async function resumeSession(ticket){
  let old=ticket;
  if (!old) try{old=JSON.parse(sessionStorage.getItem('kotato-room'));}catch{return false;}
  if(!old||(old.owner??'guest')!==kotatoAccount.owner||!['host','guest'].includes(old.role)||(joining&&joining!==old.code))return false;
  online={...old,peers:[],sequence:old.sequence??0,lastSeen:0,started:false,restoring:true};
  roomMessage='';
  saveSession();
  show('lobby');
  connection('Reconnecting to your room…');
  await roomTick(online);
  return true;
}

addEventListener('online',()=>{
  if(online)void roomTick(online);
  const form=$('kotato-login');
  if(mode==='signin' && !document.hidden && form?.dataset?.reconnect==='once' && !form.dataset.busy) {
    delete form.dataset.reconnect;
    void submitAccount(form);
  }
});
addEventListener('pageshow',()=>{if(online)void roomTick(online);});

function safe(text){return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function loadLeaderboard(){try{const out=await quarryRooms.request('leaderboard',{});if(mode!=='leaderboard')return;$('ranking').innerHTML=out.records.length?`<div class="kit">${out.records.map((r,i)=>`<div class="kit-slot"><b>${i+1}. ${safe(r.label)}</b><small>Wave ${r.wave} · ${r.kills} kills</small><small>${difficulties[r.difficulty]?.name} · ${safe(r.game_mode)}</small></div>`).join('')}</div>`:'No scores yet.';}catch{if(mode==='leaderboard')$('ranking').textContent='Leaderboard unavailable.';}}
async function loadPublicRooms(){
  try{
    const out=await quarryRooms.request('lobbies',{protocol:globalThis.kotatoOnline?.protocol});
    if(mode!=='rooms')return;
    $('room-list').innerHTML=out.rooms.length?out.rooms.filter(r=>/^[a-f0-9]{12}$/.test(r.code)).map(r=>`<button class="setup-card" data-public-code="${r.code}">Room ${r.code.slice(0,6)} · ${r.players}/4 players</button>`).join(''):'No public lobbies yet.';
  }catch{if(mode==='rooms')$('room-list').textContent='Public rooms unavailable.';}
}
async function submitRecord(won){
  if(isRaid()||isCompetitive()||isPractice()||isUnrankedRoom())return;
  if(!globalThis.crypto?.getRandomValues)return;
  if(!save.boardId){save.boardId=kotatoAccount.uuid();persist();}
  const mine=online?.role==='guest'?run.team.find(p=>p.peer===online.id):run.team[0];
  try{await quarryRooms.request('score',{id:save.boardId,label:`${mine?.profile.name??'Quarryhand'}-${save.boardId.slice(0,4)}`,wave:won?campaignWaves:run.wave+1,kills:run.kills,difficulty:run.config.difficulty,mode:online?'online':run.team.length>1?'local':'solo'});}catch{}
}

function pause() {
  if (online?.role === 'guest') { leaveRoom(); run = freshRun(); show('title'); return; }
  if (mode === 'play') show('pause');
  else if (mode === 'pause') show('play');
}

const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
addEventListener('keydown', event => {
  const code=globalThis.kotatoPrefs?kotatoPrefs.keyCode(event):event.code;
  if (code === 'Escape' && !event.repeat && online?.role !== 'guest') pause();
  if (mode === 'play' && movement.has(code)) { keys.add(code); event.preventDefault(); }
});
addEventListener('keyup', event => keys.delete(globalThis.kotatoPrefs?kotatoPrefs.mapKey(event.code):event.code));
function loseFocus() {
  keys.clear();
  sticks.forEach(resetStick);
  if (!online && mode === 'play') show('pause');
}
addEventListener('blur', loseFocus);
document.addEventListener('visibilitychange', () => { if (document.hidden) loseFocus(); });
addEventListener('pagehide', () => saveSession());
$('pause').addEventListener('click', pause);
$('spectator-next')?.addEventListener('click',nextSpectator);
$('stats-toggle')?.addEventListener('click',()=>{const box=$('live-stats');box.hidden=!box.hidden;$('stats-toggle').setAttribute?.('aria-expanded',String(!box.hidden));hud();});

function requestTradeCommand(command){
  const seat=myMarketSeat();if(!canTrade(seat))return;
  if(online?.role==='guest'){
    if(!online.command){online.command={...command,seq:++online.sequence};saveSession();renderMarket();}
  }else teamTrade(seat,command);
}
panel.addEventListener('input', event => {
  globalThis.kotatoPrefs?.input(event.target);
  const field = event.target;
  const form = field.form;
  if (form?.id !== 'kotato-login' || form.dataset.busy) return;
  delete form.dataset.reconnect;
  $('account-status').textContent = '';
  $('check-accounts').hidden = true;
  form.querySelector('[type=submit]').textContent = mode === 'signup' ? 'Sign up' : 'Sign in';
  if (field.name === 'email') {
    form.retrySalt = undefined;
    if (!$('email-hint').hidden) checkEmail(field);
  }
});
panel.addEventListener('focusout', event => {
  const field = event.target;
  if (field.form?.id === 'kotato-login' && field.name === 'email' && field.value) checkEmail(field);
});
panel.addEventListener('submit', event => {
  if(event.target.id==='offline-copy-form'){event.preventDefault();void submitOfflineCopy(event.target);return;}
  if(event.target.id==='recover-form'){event.preventDefault();void globalThis.kotatoPrefs?.submitRecovery(event.target);return;}
  if (event.target.id === 'kotato-login') {
    event.preventDefault();
    if (mode === 'signin' || mode === 'signup') void submitAccount(event.target);
    return;
  }
  if (event.target.id !== 'join-room' || !kotatoAccount.signedIn) return;
  event.preventDefault();
  joining = quarryRooms.codeFrom($('room-code').value);
  if (!joining) { $('room-status').textContent = 'Paste a Kotato invite link or enter its 12-character room code.'; return; }
  onlineIntent = 'join';
  setup(1);
});
panel.addEventListener('click', event => {
  const control = event.target.closest('button');
  if (!control) return;
  if (control.type === 'submit' && control.closest('form')) return;
  if(control.dataset.command==='google' && mode==='welcome'){show('google');globalThis.kotatoGoogle.open();return;}
  if (['signin','signup','welcome','load-copy','save-copy'].includes(control.dataset.command)) {
    show(control.dataset.command);
    return;
  }
  if (control.dataset.command === 'guest-transfer' && mode==='signup' && !kotatoAccount.signedIn) {
    if (!control.form?.dataset.busy) show('guest-transfer');
    return;
  }
  if (!kotatoAccount.signedIn && !['recover','offline-retry'].includes(control.dataset.command)) return;
  if (control.dataset.command === 'sync-now') { void kotatoAccount.flush(); return; }
  if (control.dataset.command === 'offline-retry') { void globalThis.retryOfflineInstall?.(); return; }
  if (control.dataset.command === 'signout') { void exitProfile(); return; }
  combat16?.enableAudio();
  if (!soundtrack&&typeof Audio==='function') {soundtrack=new Audio();soundtrack.loop=true;soundtrack.volume=.24;}
  const { command, upgrade, upgradeReroll, upgradeSeat: chosenSeat, classChoice, weaponChoice, setting, market, slot, seat,publicCode,tradeAction } = control.dataset;
  if (globalThis.kotatoWeekly?.handle(control)) return;
  if (globalThis.kotatoOnline?.handle(control)) return;
  if (globalThis.kotatoPrefs?.handle(control)) return;
  if (globalThis.kotatoBossPractice?.handle(control)) return;
  if (globalThis.kotatoPractice?.handle(control)) return;
  if (globalThis.kotatoJourney?.handle(control)) return;
  if (command === 'solo' || command === 'duo') {
    onlineIntent = '';
    const count = command === 'duo' ? 2 : 1;
    if (globalThis.kotatoJourney) kotatoJourney.chooseRun(count);
    else setup(count);
  }
  if (command === 'multiplayer') { roomMessage = ''; show('multiplayer'); }
  if (command === 'create-room') void makeRoom();
  if (command === 'create-public') void makeRoom(true);
  if (command === 'browse-rooms') show('rooms');
  if (publicCode&&mode==='rooms') {joining=publicCode;onlineIntent='join';setup(1);}
  if(command==='ready'&&online?.role==='guest'){roomMessage='';online.ready=!online.ready;saveSession();show('lobby');}
  if (command === 'copy-invite') copyInvite();
  if (command === 'share') show('share');
  if (command === 'share-link') void shareGame();
  if (command === 'host-start' && online?.role === 'host' && !online.pendingRules && online.peers.length&&online.peers.every(p=>p.ready)) { onlineIntent = 'host'; setup(1); }
  if (classChoice !== undefined && mode === 'class') {
    const profile = classes[Number(classChoice)];
    if (!profile || (profile.opens && !profile.opens(save))) return;
    loadouts[setupPlayer].profile = profile;
    if(setupPlayer===0)globalThis.kotatoWorld?.remember(Number(classChoice));
    loadouts[setupPlayer].cosmetic = globalThis.kotatoJourney?.chosen(Number(classChoice)) ?? 0;
    show('weapon');
  }
  if (weaponChoice !== undefined && mode === 'weapon') {
    const weapon = weapons[Number(weaponChoice)];
    if (!weapon || weapon.recipe || (weapon.opens && !weapon.opens(save))) return;
    loadouts[setupPlayer].weapon = weapon;
    if (onlineIntent === 'join') void joinRoom();
    else if (onlineIntent === 'change') globalThis.kotatoOnline?.selectLoadout();
    else if (onlineIntent === 'host') void startHostedRun();
    else if (setupPlayer + 1 < playerCount) { setupPlayer++; show('class'); }
    else { run = freshRun(loadouts); beginWave(); }
  }
  if (command === 'setup-back') {
    if (mode === 'weapon') show('class');
    else if (setupPlayer > 0) { setupPlayer--; show('weapon'); }
    else if (onlineIntent === 'host') { onlineIntent = ''; show('lobby'); }
    else if (onlineIntent === 'change') { onlineIntent = ''; show('lobby'); }
    else if (onlineIntent === 'join') { onlineIntent = ''; show('multiplayer'); }
    else show('title');
  }
  if (['settings','credits','achievements','leaderboard','install','bestiary','friends','daily','mastery','backups'].includes(command)) show(command);
  if (mode === 'settings' && ['sound', 'wide', 'effects'].includes(setting)) {
    save[setting] = !save[setting];
    syncMusic();
    persist();
    show('settings');
    panel.querySelector(`[data-setting="${setting}"]`)?.focus({ preventScroll: true });
  }
  if (command === 'retry') { run = freshRun(loadouts); beginWave(); }
  if (command === 'title') { leaveRoom(); run = freshRun(); show('title'); }
  if (command === 'resume') show('play');
  if(mode==='market'&&command==='offer-trade')requestTradeCommand({op:'trade-offer',slot:Number($('trade-item')?.value),to:Number($('trade-target')?.value),price:Number($('trade-price')?.value)});
  if(mode==='market'&&tradeAction)requestTradeCommand({op:tradeAction,slot:Number(slot)});
  if(chosenSeat!==undefined&&mode==='upgrade'&&online?.role!=='guest'){upgradeSeat=Number(chosenSeat);renderUpgrades();}
  if(upgrade!==undefined&&mode==='upgrade'&&canChooseUpgrade(myUpgradeSeat())){
    if(online?.role==='guest'){if(!online.command){online.command={op:'upgrade',slot:Number(upgrade),seq:++online.sequence};saveSession();renderUpgrades();}}
    else chooseUpgrade(myUpgradeSeat(),Number(upgrade));
  }
  if(upgradeReroll!==undefined&&mode==='upgrade'&&canChooseUpgrade(myUpgradeSeat())){
    if(online?.role==='guest'){if(!online.command){online.command={op:'upgrade-reroll',slot:0,seq:++online.sequence};saveSession();renderUpgrades();}}
    else rerollUpgrade(myUpgradeSeat());
  }
  if (seat !== undefined && mode === 'market' && online?.role !== 'guest') { shopSeat = Number(seat); inspectedSlot = 0; renderMarket(); }
  if (control.dataset.inspect !== undefined && mode === 'market') {
    inspectedSlot = Number(control.dataset.inspect);
    renderMarket();
    panel.querySelector(`[data-inspect="${inspectedSlot}"]`)?.focus({preventScroll:true});
  }
  if (market && mode === 'market') {
    if (online?.role === 'guest') {
      if (legacyMarket() && (market==='sell-item' || market==='combine'))return;
      if (!online.command && market==='combine') {
        const plan=forgePlan(run.team[myMarketSeat()],Number(slot));
        if(plan)inspectedSlot=plan.a-Number(plan.b<plan.a);
      }
      if (!online.command) {online.command = { op: market, slot: Number(slot), seq: ++online.sequence };saveSession();renderMarket();}
    } else if(canTrade(shopSeat))trade(shopSeat, market, Number(slot));
  }
  if (command === 'next' && mode === 'market' && online?.role !== 'guest'&&!guestsShopping().length) {
    if(!isPractice())run.wave++;
    else for(const p of run.team)if(!p.eliminated)p.scrap=5000;
    beginWave();
  }
});
panel.addEventListener('change', event=>{
  globalThis.kotatoPrefs?.change(event.target);
  if(globalThis.kotatoPractice?.change(event.target))return;
  if(mode==='market' && isPractice() && event.target.dataset.trainingSeat!==undefined){globalThis.kotatoWorld?.selectTraining(event.target);return;}
  const field=event.target.dataset.tradeField;
  if(mode==='market'&&field){const seat=myMarketSeat();tradeDraft[seat]??={};tradeDraft[seat][field]=Number(event.target.value);return;}
  const key=event.target.dataset.option,value=Number(event.target.value);
  if(key==='difficulty')options.difficulty=minmax(value,0,4);
  if(key==='arena'){options.map=minmax(value,0,arenas.length-1);globalThis.kotatoWorld?.optionsChanged();}
  if(key==='training')options.training=value;
  if(key==='mode'){
    const selected=runModes[value]?.id;
    if(selected){options.mode=selected;options.endless=selected==='endless';const description=$('mode-description');if(description)description.textContent=runModes[value].description;globalThis.kotatoWorld?.optionsChanged();}
  }
});
panel.addEventListener('input',event=>{if(mode==='market'&&event.target.dataset.tradeField==='price'){const seat=myMarketSeat();tradeDraft[seat]??={};tradeDraft[seat].price=Number(event.target.value);}});

globalThis.kotatoOnline?.bind();
globalThis.kotatoJourney?.bind();
globalThis.kotatoPrefs?.bind();
run = freshRun();
paintFloor();
stone.addEventListener('load', paintFloor);
stone.src = 'quarry-floor.jpg';
resize();
new ResizeObserver(resize).observe(field);
joining = quarryRooms.codeFrom(location.search);
if (globalThis.kotatoDevice?.current()) {
  show('restoring');
  panel.innerHTML='<span class="eyebrow">Kotato</span><h2 role="status">Opening your save…</h2>';
  void kotatoAccount.restore().then(profile=>profile ? startProfile(profile) : show('welcome'));
} else show('welcome');
let previous = performance.now();
let hudTimer = 0;
setInterval(() => {
  const now = performance.now();
  const elapsed = Math.min(.12, (now - previous) / 1000);
  previous = now;
  if (mode !== 'play') return;
  if (online?.failures || online?.waiting) return;
  if (online?.role === 'guest') {
    const blend = Math.min(1, elapsed * 13);
    for (const actor of [...run.team, ...run.enemies]) {
      if (actor.targetX === undefined) continue;
      actor.x += (actor.targetX - actor.x) * blend;
      actor.y += (actor.targetY - actor.y) * blend;
    }
    for(const shot of run.shots)advanceShot(shot,elapsed);
    for(const player of run.team)for(const slot of player.kit){
      slot.flash=Math.max(0,(slot.flash??0)-elapsed);
      if(slot.fireIn>0)slot.fireIn-=elapsed;
    }
    return;
  }
  if(run.course?.challenge){
    // Resolve the same number of weapon cooldowns on fast and slow screens.
    const tick=1/60,course=run.course;
    course.lag=(course.lag||0)+elapsed;
    while(mode==='play'&&run.course===course&&course.lag>=tick){
      course.lag-=tick;
      fight(tick);
    }
  }else{
    const steps = Math.max(1, Math.ceil(elapsed * 60));
    for (let i = 0; i < steps && mode === 'play'; i++) fight(elapsed / steps);
  }
  hudTimer += elapsed;
  if (hudTimer > .06) { hud(); hudTimer = 0; }
}, 1000 / 60);
requestAnimationFrame(draw);
