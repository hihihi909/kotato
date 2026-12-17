'use strict';

const $ = id => document.getElementById(id);
const canvas = $('arena');
const ctx = canvas.getContext('2d');
const panel = $('panel');
const overlay = $('overlay');
const totalWaves = 20;
const bounds = { w: 1000, h: 680 };
const keys = new Set();
const joystick = { id: null, x: 0, y: 0 };
const twoPi = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const choose = values => values[Math.floor(Math.random() * values.length)];
const ratio = (a, b) => `${clamp(a / b, 0, 1) * 100}%`;

const arsenal = {
  bolt: { name: 'Pip Popper', icon: '⌁', text: 'Rapid single shots', damage: 11, delay: .46, range: 345, cost: 16, color: '#ffe295' },
  saw: { name: 'Root Whip', icon: '◈', text: 'Sweeps nearby spores', damage: 18, delay: .63, range: 116, cost: 18, color: '#bff982' },
  fork: { name: 'Glowcap', icon: '⋔', text: 'Chains between enemies', damage: 10, delay: .70, range: 240, cost: 22, color: '#a4e6ff' },
  scatter: { name: 'Thorn Fan', icon: '✺', text: 'Five short-range thorns', damage: 6, delay: .82, range: 260, cost: 21, color: '#ffad78' },
  rail: { name: 'Bramble Lance', icon: '⟶', text: 'Pierces a line of spores', damage: 22, delay: .92, range: 465, cost: 25, color: '#e2c1ff' },
  mortar: { name: 'Puff Bomb', icon: '⊙', text: 'Bursts over a cluster', damage: 16, delay: 1.03, range: 320, cost: 26, color: '#fabe82' },
};

const pilots = [
  { name: 'Ember', icon: 'ϟ', text: 'Kills charge a rapid-fire burst', weapon: 'bolt', hp: 34, speed: 225, armor: 0, damage: 1, color: '#f0ad63', trigger: 'kills', meter: 'HEAT' },
  { name: 'Tuff', icon: '◈', text: 'Taking hits charges a healing shockwave', weapon: 'saw', hp: 48, speed: 193, armor: 1, damage: 1.06, color: '#dcb486', trigger: 'hurt', meter: 'ROOT PRESSURE' },
  { name: 'Zip', icon: '»', text: 'Moving charges a sprint and slows nearby enemies', weapon: 'scatter', hp: 31, speed: 238, armor: 0, damage: 1, color: '#c0dd85', trigger: 'move', meter: 'STRIDE' },
  { name: 'Mallow', icon: '⋔', text: 'Picking up seeds charges a seed burst', weapon: 'fork', hp: 32, speed: 218, armor: 0, damage: 1.12, color: '#e1a9e4', trigger: 'seeds', meter: 'BLOOM' },
];

const mods = [
  { name: 'Thick Skin', icon: '▣', text: '+7 max health', apply: p => { p.maxHp += 7; p.hp += 7; } },
  { name: 'Pepper Flake', icon: 'ϟ', text: '+17% weapon damage', apply: p => { p.damage += .17; } },
  { name: 'Buzz Bean', icon: '⟳', text: '+14% attack speed', apply: p => { p.fireRate += .14; } },
  { name: 'Wind Root', icon: '»', text: '+19 move speed', apply: p => { p.speed += 19; } },
  { name: 'Bark Wrap', icon: '◆', text: 'Absorb 1 damage per hit', apply: p => { p.armor += 1; } },
  { name: 'Pollen Pull', icon: '⊕', text: '+30 pickup radius', apply: p => { p.magnet += 30; } },
  { name: 'Dew Drop', icon: '✚', text: 'Recover 0.65 health per second', apply: p => { p.regen += .65; } },
  { name: 'Far Sight', icon: '◎', text: '+15% weapon range', apply: p => { p.range += .15; } },
];

const enemiesByType = {
  crawler: { name: 'Crawler', hp: 9, speed: 69, r: 13, damage: 5, color: '#dd7767', scrap: 2 },
  runner: { name: 'Skitter', hp: 8, speed: 119, r: 10, damage: 5, color: '#e4b367', scrap: 2 },
  tank: { name: 'Loader', hp: 34, speed: 49, r: 21, damage: 9, color: '#a691c6', scrap: 4 },
  sentry: { name: 'Sentry', hp: 21, speed: 61, r: 15, damage: 6, color: '#80bdb4', scrap: 4 },
  burr: { name: 'Burr', hp: 54, speed: 91, r: 18, damage: 10, color: '#ff8fa7', scrap: 6 },
  boss: { name: '', hp: 230, speed: 56, r: 35, damage: 12, color: '#ee895e', scrap: 24 },
};
const bosses = {
  5: { name: 'Ramroot', pattern: 'charge', color: '#ffa566', hp: 385, interval: 2.15 },
  10: { name: 'Sporebell', pattern: 'spiral', color: '#d7a7ff', hp: 880, interval: 1.88 },
  15: { name: 'Broodcap', pattern: 'brood', color: '#9dd898', hp: 1670, interval: 1.82 },
  20: { name: 'The Gloam King', pattern: 'crown', color: '#fa7e99', hp: 3300, interval: 1.48 },
};

function readSave() {
  try {
    const saved = JSON.parse(localStorage.getItem('kotato-v1'));
    return { best: Number(saved?.best) || 0, wins: Number(saved?.wins) || 0, muted: saved?.muted === true };
  } catch { return { best: 0, wins: 0, muted: false }; }
}

const save = readSave();
function persist() {
  try { localStorage.setItem('kotato-v1', JSON.stringify(save)); } catch { /* Storage can be disabled. */ }
}

let audio;
function activateAudio() {
  if (save.muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function tone(from, to, duration, volume = .04, type = 'triangle') {
  if (save.muted || audio?.state !== 'running') return;
  const time = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, time);
  oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(.001, time + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(time);
  oscillator.stop(time + duration);
}

let mode = 'title';
let choice = 0;
let run;
let flashTime = 0;
let bannerTime = 0;
let shotSound = 0;

function makeRun(pilot) {
  return {
    wave: 1, time: miniRules.waveDuration(1), elapsed: 0, spawn: 0, kills: 0, scrap: 0, xp: 0, level: 1, picks: 0,
    rerolls: 0, offers: [], upgradeOptions: [], notice: '',
    player: { x: bounds.w / 2, y: bounds.h / 2, r: 16, hp: pilot.hp, maxHp: pilot.hp, speed: pilot.speed,
      armor: pilot.armor, damage: pilot.damage, color: pilot.color, inv: 0, pilot, charge: 0, boost: 0, procs: 0,
      aim: -Math.PI / 2, fireRate: 1, magnet: 83, regen: 0, range: 1 },
    weapons: [{ type: pilot.weapon, rank: 1, cooldown: 0 }], enemies: [], shots: [], loot: [], effects: [],
  };
}

function announce(message) {
  $('banner').textContent = message;
  $('banner').hidden = false;
  bannerTime = 2.4;
}

function setMode(next) {
  mode = next;
  keys.clear();
  clearStick();
  overlay.hidden = mode === 'battle';
  $('touch').hidden = mode !== 'battle';
  $('pause').disabled = !['battle', 'paused'].includes(mode);
  $('pause').lastElementChild.textContent = mode === 'paused' ? 'Resume' : 'Pause';
  $('pause').setAttribute('aria-label', mode === 'paused' ? 'Resume' : 'Pause');
  if (!overlay.hidden) $('banner').hidden = true;
  renderPanel();
  updateHud();
}

function startWave() {
  const r = run;
  const p = r.player;
  r.time = miniRules.waveDuration(r.wave);
  r.elapsed = 0;
  r.spawn = .2;
  r.enemies = [];
  r.shots = [];
  r.loot = [];
  r.effects = [];
  Object.assign(p, { x: bounds.w / 2, y: bounds.h / 2, hp: p.maxHp, inv: .7, charge: 0, boost: 0, procs: 0 });
  r.weapons.forEach(weapon => { weapon.cooldown = 0; });
  r.bossArrival = bosses[r.wave] ? (r.wave === totalWaves ? .7 : r.time * .48) : null;
  flashTime = 0;
  setMode('battle');
  announce(bosses[r.wave]?.name || `WAVE ${String(r.wave).padStart(2, '0')}`);
  tone(220, 440, .22, .09);
}

function xpTarget() { return 11 + (run.level - 1) * 6; }

function updateHud() {
  const p = run.player;
  const seconds = Math.max(0, Math.ceil(run.time));
  $('hp').textContent = `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`;
  $('health-bar').style.width = ratio(p.hp, p.maxHp);
  $('wave').textContent = `WAVE ${String(run.wave).padStart(2, '0')} / ${totalWaves}`;
  $('timer').textContent = !seconds && bosses[run.wave] && run.enemies.some(e => e.type === 'boss') ? 'BOSS' : `00:${String(seconds).padStart(2, '0')}`;
  $('scrap').textContent = run.scrap;
  $('level').textContent = `LV ${run.level}`;
  $('xp-bar').style.width = ratio(run.xp, xpTarget());
  $('passive-label').textContent = p.boost > 0 ? `${p.pilot.meter} ACTIVE` : p.pilot.meter;
  $('passive-bar').style.width = p.boost > 0 ? ratio(p.boost, 4) : ratio(p.charge, chargeTarget());
}

function card(entry, attributes, cost = '') {
  return `<button type="button" class="card" ${attributes}><span class="icon" aria-hidden="true">${entry.icon}</span><b>${entry.name}</b><small>${entry.text}</small>${cost ? `<b class="price">${cost}</b>` : ''}</button>`;
}

function renderPanel() {
  panel.classList.toggle('hero', mode === 'title');
  if (mode === 'battle') return;
  if (mode === 'title') {
    panel.innerHTML = `<div class="hero-main"><div class="hero-copy"><div class="eyebrow">SPORE SIEGE</div><h1>KOTATO</h1><p>Outlast the spore swarm. Spend your seeds between waves and take down the Gloam King.</p></div><canvas class="hero-art" id="hero-art" width="420" height="320" aria-label="Illustration of the selected Kotato"></canvas></div>
      <div class="hero-bottom"><h3>CHOOSE YOUR KOTATO</h3><div class="grid characters">${pilots.map((pilot, i) => card(pilot, `data-pilot="${i}" aria-pressed="${choice === i}"`)).join('')}</div>
      <div class="actions"><button type="button" class="primary" data-action="start">Start run →</button><span class="record">BEST ${save.best} / ${totalWaves}${save.wins ? ` · WINS ${save.wins}` : ''}</span></div></div>`;
    drawHero();
  }
  if (mode === 'paused') {
    panel.innerHTML = `<div class="eyebrow">WAVE ${run.wave}</div><h2>Paused</h2><div class="actions"><button type="button" class="primary" data-action="resume">Resume</button><button type="button" data-action="title">End run</button></div>`;
  }
  if (mode === 'upgrade') {
    panel.innerHTML = `<div class="eyebrow">LEVEL ${run.level} · ${run.picks} UPGRADE${run.picks === 1 ? '' : 'S'} TO CHOOSE</div><h2>Grow stronger</h2><div class="grid">${run.upgradeOptions.map((mod, i) => card(mod, `data-upgrade="${i}"`)).join('')}</div>`;
  }
  if (mode === 'shop') {
    panel.innerHTML = `<div class="eyebrow">WAVE ${run.wave} CLEARED · ${run.scrap} SEEDS</div><h2>Seed market</h2><p>Fuse two weapons of the same type and rank, or keep both to fire them independently.</p>
      <div class="grid shop">${run.offers.map((offer, i) => card(offer, `data-buy="${i}"${offer.sold || !canBuy(offer) ? ' disabled' : ''}`, offer.sold ? 'Sold' : `${offer.cost} seeds`)).join('')}</div>
      <div class="rack"><h3>WEAPON RACK · ${run.weapons.length} / ${miniRules.maxSlots}</h3><div class="loadout">${run.weapons.map((w, i) => `<div class="slot"><b>${arsenal[w.type].name} ${rankName(w.rank)}</b><button type="button" data-sell="${i}" ${run.weapons.length === 1 ? 'disabled' : ''}>Sell +${salePrice(w)}</button>${miniRules.canFuse(run.weapons, w.type, w.rank) ? `<button type="button" data-fuse="${i}">Fuse → ${rankName(w.rank + 1)}</button>` : ''}</div>`).join('')}</div></div>
      <div class="actions"><button type="button" class="primary" data-action="next">Start wave ${run.wave + 1} →</button><button type="button" data-action="reroll" ${run.scrap < rerollPrice() ? 'disabled' : ''}>Reroll · ${rerollPrice()}</button><span class="record" role="status">${run.notice}</span></div>`;
  }
  if (mode === 'lost' || mode === 'won') {
    const won = mode === 'won';
    panel.innerHTML = `<div class="eyebrow">${won ? `ALL ${totalWaves} WAVES CLEARED` : `WAVE ${run.wave} / ${totalWaves}`}</div><h2>${won ? 'Gloam King defeated' : 'Overgrown'}</h2><p>${run.kills} enemies defeated · Level ${run.level} · Best ${save.best} / ${totalWaves}</p><div class="actions"><button type="button" class="primary" data-action="start">Play again →</button><button type="button" data-action="title">Choose Kotato</button></div>`;
  }
  panel.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

function canBuy(offer) {
  return run.scrap >= offer.cost && (offer.mod || run.weapons.length < miniRules.maxSlots);
}

function rankName(rank) { return ['I', 'II', 'III', 'IV'][rank - 1]; }

function buy(offer) {
  if (!offer || offer.sold || !canBuy(offer)) return;
  if (!offer.mod && !miniRules.addWeapon(run.weapons, arsenal, offer.type, offer.rank)) return;
  run.scrap -= offer.cost;
  offer.sold = true;
  run.notice = `${offer.name} installed`;
  if (offer.mod) offer.mod.apply(run.player);
  tone(420, 730, .14, .07);
  renderPanel();
  updateHud();
}

function rerollPrice() { return 6 + run.rerolls * 4; }
function salePrice(w) { return Math.round(miniRules.price(arsenal[w.type], w.rank) * .52); }

function sample(values, count) {
  const pool = [...values];
  return Array.from({ length: count }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
}

function makeOffers() {
  const types = Object.keys(arsenal);
  const relevant = choose(run.weapons);
  const guaranteed = relevant.rank < miniRules.maxRank ? relevant.type : choose(types);
  const weaponTypes = [guaranteed, ...sample(types.filter(type => type !== guaranteed), 2)];
  run.offers = weaponTypes.map((type, i) => {
    const item = arsenal[type];
    const rank = i === 0 && type === relevant.type ? relevant.rank : miniRules.rollRank(run.wave);
    return { ...item, type, rank, name: `${item.name} ${rankName(rank)}`, cost: miniRules.price(item, rank) };
  });
  const mod = choose(mods);
  run.offers.push({ ...mod, mod, cost: 19 });
}

function debrief() {
  run.scrap += run.loot.length;
  run.loot = [];
  save.best = Math.max(save.best, run.wave);
  if (run.wave === totalWaves) {
    save.wins++;
    persist();
    setMode('won');
    tone(310, 740, .6, .13);
    return;
  }
  persist();
  run.scrap += 12 + run.wave * 3;
  run.rerolls = 0;
  run.notice = '';
  makeOffers();
  if (run.picks) offerUpgrades();
  else setMode('shop');
  tone(330, 640, .28, .08);
}

function offerUpgrades() {
  run.upgradeOptions = sample(mods, 3);
  setMode('upgrade');
}

panel.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  activateAudio();
  const { pilot, action, upgrade, buy: offer, sell, fuse } = button.dataset;
  if (pilot !== undefined) {
    choice = Number(pilot);
    run = makeRun(pilots[choice]);
    renderPanel();
    panel.querySelector(`[data-pilot="${choice}"]`).focus();
    updateHud();
  }
  if (action === 'start') { run = makeRun(pilots[choice]); startWave(); }
  if (action === 'title') { run = makeRun(pilots[choice]); setMode('title'); }
  if (action === 'resume') setMode('battle');
  if (action === 'next') { run.wave++; startWave(); }
  if (offer !== undefined) buy(run.offers[Number(offer)]);
  if (action === 'reroll' && run.scrap >= rerollPrice()) {
    run.scrap -= rerollPrice();
    run.rerolls++;
    run.notice = 'Stock refreshed';
    makeOffers();
    renderPanel();
    updateHud();
  }
  if (sell !== undefined && run.weapons.length > 1) {
    const [w] = run.weapons.splice(Number(sell), 1);
    run.scrap += salePrice(w);
    run.notice = `${arsenal[w.type].name} sold`;
    renderPanel();
    updateHud();
  }
  if (fuse !== undefined) {
    const weapon = run.weapons[Number(fuse)];
    if (!weapon || !miniRules.fuseWeapons(run.weapons, weapon.type, weapon.rank)) return;
    run.notice = `${arsenal[weapon.type].name} fused to ${rankName(weapon.rank + 1)}`;
    tone(330, 780, .22, .08);
    renderPanel();
  }
  if (upgrade !== undefined) {
    run.upgradeOptions[Number(upgrade)].apply(run.player);
    run.picks--;
    if (run.picks) offerUpgrades();
    else setMode('shop');
  }
});

function spawnEnemy(type) {
  const edge = Math.floor(Math.random() * 4);
  const x = edge < 2 ? 28 + Math.random() * (bounds.w - 56) : edge === 2 ? 28 : bounds.w - 28;
  const y = edge >= 2 ? 28 + Math.random() * (bounds.h - 56) : edge === 0 ? 29 : bounds.h - 29;
  const spec = type === 'boss' ? { ...enemiesByType.boss, ...bosses[run.wave] } : enemiesByType[type];
  const stage = run.wave - 1;
  const hp = type === 'boss' ? spec.hp : Math.round(spec.hp * (1 + stage * .14 + stage ** 2 * .004));
  run.enemies.push({ ...spec, type, x, y, hp, maxHp: hp, shotTimer: 1.6, arrival: type === 'boss' ? .95 : .58,
    heading: 0, hit: 0, attack: 0, rush: 0, windup: 0, rushAngle: 0, slow: 0, seed: Math.random() * twoPi, dead: false });
}

function spawnGroup() {
  const wave = run.wave;
  const pool = ['crawler', 'crawler', 'crawler'];
  if (wave >= 2) pool.push('runner', 'runner');
  if (wave >= 3) pool.push('tank');
  if (wave >= 4) pool.push('sentry');
  if (wave >= 8) pool.push('burr');
  const count = miniRules.spawnGroupSize(wave);
  for (let i = 0; i < count; i++) {
    const elite = wave >= 13 && i === count - 1;
    spawnEnemy(elite ? choose(['burr', 'tank', 'sentry']) : choose(pool));
  }
}

function sparks(x, y, color, amount) {
  for (let i = 0; i < amount; i++) {
    const a = Math.random() * twoPi;
    const speed = 22 + Math.random() * 133;
    run.effects.push({ kind: 'spark', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: .32, max: .32, color });
  }
}

function ring(x, y, radius, color) {
  run.effects.push({ kind: 'ring', x, y, radius, life: .27, max: .27, color });
}

// Kotato's original passives use Squaretato's movement-only design as inspiration.
function chargeTarget() {
  return 100 + run.player.procs * 24;
}

function chargePassive(trigger, amount) {
  const p = run.player;
  if (mode !== 'battle' || p.pilot.trigger !== trigger || p.boost > 0) return;
  p.charge += amount;
  if (p.charge < chargeTarget()) return;
  p.charge = 0;
  p.procs++;
  p.boost = 4;
  const radius = p.pilot.trigger === 'move' ? 210 : 140;
  ring(p.x, p.y, radius, p.color);
  announce(`${p.pilot.meter} ACTIVE`);
  tone(370, 750, .25, .075);
  if (trigger === 'hurt') {
    p.hp = Math.min(p.maxHp, p.hp + 12);
    for (const e of run.enemies) {
      if (distance(p, e) < radius) hurtEnemy(e, 24 * p.damage, p.color);
    }
  }
  if (trigger === 'move') {
    for (const e of run.enemies) {
      if (distance(p, e) < radius) e.slow = 4;
    }
  }
  if (trigger === 'seeds') {
    for (let i = 0; i < 12; i++) shoot(p.x, p.y, i * twoPi / 12, 440, .8,
      { color: p.color, damage: 17 * p.damage, r: 5, pierce: 3 });
  }
}

function hurtEnemy(enemy, amount, color) {
  if (enemy.dead || enemy.arrival > 0) return;
  enemy.hp -= amount;
  enemy.hit = .13;
  sparks(enemy.x, enemy.y, color, 2);
  run.effects.push({ kind: 'number', x: enemy.x, y: enemy.y - enemy.r, text: Math.round(amount), life: .45, max: .45, color });
  if (enemy.hp > 0) return;
  enemy.dead = true;
  run.kills++;
  chargePassive('kills', 21);
  run.loot.push({ x: enemy.x, y: enemy.y, value: enemy.scrap, repair: Math.random() < .07 });
  sparks(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 28 : 7);
  if (enemy.type === 'boss') {
    ring(enemy.x, enemy.y, 100, '#ffd094');
    run.time = 0;
    tone(130, 56, .32, .08, 'sawtooth');
  }
}

function damagePlayer(amount) {
  const p = run.player;
  if (p.inv > 0) return;
  const damage = Math.max(1, amount - p.armor);
  p.hp -= damage;
  p.inv = .58;
  flashTime = .23;
  sparks(p.x, p.y, '#ffa58c', 8);
  tone(135, 60, .14, .09, 'square');
  if (p.hp <= 0) setMode('lost');
  else chargePassive('hurt', damage * 6);
}

function shoot(x, y, angle, speed, life, specs) {
  run.shots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life, ...specs });
}

function shootWeapon(weapon, targets, dt) {
  weapon.cooldown -= dt;
  if (weapon.cooldown > 0) return;
  const p = run.player;
  const item = arsenal[weapon.type];
  const hot = p.pilot.trigger === 'kills' && p.boost > 0;
  const { damage, cooldown, range } = miniRules.stats(item, weapon.rank, p, hot ? 1.29 : 1, hot ? 1.75 : 1);
  const target = targets.find(entry => entry.dist <= range);
  if (!target) return;
  const enemy = target.enemy;
  const angle = Math.atan2(enemy.y - p.y, enemy.x - p.x);
  p.aim = angle;
  const specs = { color: item.color, damage, r: 4, pierce: 1 };
  weapon.cooldown = cooldown;
  switch (weapon.type) {
    case 'saw':
      ring(p.x, p.y, range, item.color);
      targets.filter(entry => entry.dist <= range).forEach(entry => hurtEnemy(entry.enemy, damage, item.color));
      break;
    case 'fork': {
      const chained = targets.filter(entry => entry.dist <= range).slice(0, 2 + weapon.rank);
      let source = p;
      for (const entry of chained) {
        run.effects.push({ kind: 'arc', x: source.x, y: source.y, tx: entry.enemy.x, ty: entry.enemy.y, life: .18, max: .18, color: item.color });
        hurtEnemy(entry.enemy, damage, item.color);
        source = entry.enemy;
      }
      break;
    }
    case 'scatter':
      for (let i = -2; i <= 2; i++) shoot(p.x, p.y, angle + i * .16, 530, range / 530, specs);
      break;
    case 'rail':
      shoot(p.x, p.y, angle, 890, range / 890, { ...specs, r: 5, pierce: 2 + weapon.rank });
      break;
    case 'mortar':
      shoot(p.x, p.y, angle, 355, target.dist / 355, { ...specs, r: 7, blast: 69 + 10 * weapon.rank });
      break;
    default:
      shoot(p.x, p.y, angle, 640, range / 640, specs);
  }
  if (shotSound <= 0) {
    tone(230 + weapon.rank * 52, 100, .08, .022, 'square');
    shotSound = .085;
  }
}

function moveEnemy(e, dt) {
  e.arrival -= dt;
  if (e.arrival > 0 || e.dead) return;
  const p = run.player;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const length = Math.hypot(dx, dy) || 1;
  e.heading = Math.atan2(dy, dx);
  const isBoss = e.type === 'boss';
  const isSentry = e.type === 'sentry';
  const isBurr = e.type === 'burr';
  const approach = isSentry ? (length > 225 ? 1 : length < 150 ? -.65 : 0) : 1;
  e.slow -= dt;
  const move = e.speed * dt * approach * (1 + run.wave * .021) * (e.slow > 0 ? .46 : 1);
  if (e.windup > 0) {
    e.windup -= dt;
    if (e.windup <= 0) e.rush = .52;
  } else {
    const rushing = e.rush > 0;
    const vx = rushing ? Math.cos(e.rushAngle) * 420 * dt : dx / length * move;
    const vy = rushing ? Math.sin(e.rushAngle) * 420 * dt : dy / length * move;
    e.x = clamp(e.x + vx, 19, bounds.w - 19);
    e.y = clamp(e.y + vy, 19, bounds.h - 19);
    e.rush -= dt;
  }
  e.hit -= dt;
  e.shotTimer -= dt;
  if ((isBoss || (isSentry && length < 320) || (isBurr && length < 265)) && e.shotTimer <= 0) {
    e.shotTimer = isBoss ? e.interval : isBurr ? 1.85 : 2.35;
    const pattern = e.pattern === 'crown' ? ['charge', 'spiral', 'brood', 'spiral'][e.attack % 4] : e.pattern;
    if (pattern === 'charge') {
      e.windup = .66;
      e.rushAngle = e.heading;
    }
    if (pattern === 'brood' && run.enemies.length < 104) {
      for (let i = 0; i < 3; i++) {
        spawnEnemy(i === 0 ? 'tank' : 'runner');
        const add = run.enemies.at(-1);
        add.x = clamp(e.x + (i - 1) * 44, 30, bounds.w - 30);
        add.y = clamp(e.y + 45, 30, bounds.h - 30);
      }
    }
    const volley = pattern === 'spiral' ? (run.wave === totalWaves ? 20 : 15) : isBurr ? 3 : isSentry ? 1 : 0;
    for (let i = 0; i < volley; i++) {
      const angle = isBurr ? e.heading + (i - 1) * .20 : e.heading + i * twoPi / volley + (isBoss ? e.attack * .26 : 0);
      const speed = isBoss ? 170 + run.wave * 2.5 : 212 + run.wave * 1.5;
      shoot(e.x + Math.cos(angle) * e.r, e.y + Math.sin(angle) * e.r, angle, speed, 3.1,
        { hostile: true, r: isBoss ? 6 : 5, color: '#ff966d', damage: (isBoss ? 8 : 5) + Math.floor(run.wave / 5) });
    }
    e.attack++;
    ring(e.x, e.y, e.r + 12, '#ee895e');
  }
  if (length < e.r + p.r) damagePlayer(e.damage + Math.floor(run.wave / 5));
}

function pushEnemies(enemies) {
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (a.arrival > 0 || a.dead) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (b.arrival > 0 || b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minimum = (a.r + b.r) * .76;
      if (Math.abs(dx) >= minimum || Math.abs(dy) >= minimum) continue;
      const length = Math.hypot(dx, dy) || 1;
      const shift = Math.max(0, (minimum - length) * .28);
      a.x -= dx / length * shift;
      a.y -= dy / length * shift;
      b.x += dx / length * shift;
      b.y += dy / length * shift;
    }
  }
}

function moveShot(shot, dt) {
  shot.life -= dt;
  shot.x += shot.vx * dt;
  shot.y += shot.vy * dt;
  if (shot.hostile) {
    if (distance(shot, run.player) < shot.r + run.player.r) {
      damagePlayer(shot.damage);
      return false;
    }
  } else if (shot.blast) {
    if (shot.life <= 0) {
      ring(shot.x, shot.y, shot.blast, shot.color);
      sparks(shot.x, shot.y, shot.color, 9);
      run.enemies.filter(e => distance(e, shot) < e.r + shot.blast).forEach(e => hurtEnemy(e, shot.damage, shot.color));
      return false;
    }
  } else {
    shot.hit ??= new Set();
    for (const e of run.enemies) {
      if (e.dead || e.arrival > 0 || shot.hit.has(e) || distance(e, shot) >= e.r + shot.r) continue;
      hurtEnemy(e, shot.damage, shot.color);
      shot.hit.add(e);
      shot.pierce--;
      if (!shot.pierce) return false;
    }
  }
  return shot.life > 0 && shot.x > -20 && shot.y > -20 && shot.x < bounds.w + 20 && shot.y < bounds.h + 20;
}

function collect(drop) {
  run.scrap += drop.value;
  run.xp += drop.value;
  chargePassive('seeds', drop.value * 9);
  while (run.xp >= xpTarget()) {
    run.xp -= xpTarget();
    run.level++;
    run.picks++;
  }
  if (drop.repair) run.player.hp = Math.min(run.player.maxHp, run.player.hp + 5);
}

function moveLoot(drop, dt) {
  const p = run.player;
  const dist = distance(p, drop);
  if (dist <= p.r + 7) {
    collect(drop);
    tone(drop.repair ? 360 : 550, 820, .07, .024);
    return false;
  }
  if (dist <= p.magnet) {
    const pull = Math.min(1, 380 * dt / dist);
    drop.x += (p.x - drop.x) * pull;
    drop.y += (p.y - drop.y) * pull;
  }
  return true;
}

function direction() {
  const x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + joystick.x;
  const y = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp')) + joystick.y;
  const length = Math.max(1, Math.hypot(x, y));
  return [x / length, y / length];
}

function update(dt) {
  const r = run;
  const p = r.player;
  r.elapsed += dt;
  r.time = Math.max(0, r.time - dt);
  if (r.bossArrival !== null && r.elapsed >= r.bossArrival) {
    spawnEnemy('boss');
    r.bossArrival = null;
    announce(bosses[r.wave].name);
  }
  shotSound -= dt;
  flashTime = Math.max(0, flashTime - dt);
  bannerTime -= dt;
  if (bannerTime <= 0) $('banner').hidden = true;
  p.inv -= dt;
  p.boost = Math.max(0, p.boost - dt);
  p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
  const [x, y] = direction();
  const sprint = p.pilot.trigger === 'move' && p.boost > 0;
  const speed = p.speed * (sprint ? 1.33 : 1);
  const oldX = p.x;
  const oldY = p.y;
  p.x += x * speed * dt;
  p.y += y * speed * dt;
  p.x = clamp(p.x, 29, bounds.w - 29);
  p.y = clamp(p.y, 29, bounds.h - 29);
  chargePassive('move', Math.hypot(p.x - oldX, p.y - oldY) * .073);
  r.spawn -= dt;
  const overtime = r.time <= 0 && r.enemies.some(e => e.type === 'boss' && !e.dead);
  if (r.spawn <= 0 && (r.time > 0 || overtime) && r.enemies.length < 120) {
    spawnGroup();
    r.spawn = miniRules.spawnInterval(r.wave) * (overtime ? 2.2 : r.elapsed > 12 ? .79 : 1);
  }
  for (const e of r.enemies) {
    moveEnemy(e, dt);
    if (mode !== 'battle') return;
  }
  pushEnemies(r.enemies);
  const targets = r.enemies.filter(e => !e.dead && e.arrival <= 0).map(enemy => ({ enemy, dist: distance(p, enemy) })).sort((a, b) => a.dist - b.dist);
  r.weapons.forEach(w => shootWeapon(w, targets.filter(entry => !entry.enemy.dead), dt));
  r.shots = r.shots.filter(shot => mode === 'battle' && moveShot(shot, dt));
  if (mode !== 'battle') return;
  r.enemies = r.enemies.filter(e => !e.dead);
  r.loot = r.loot.filter(drop => moveLoot(drop, dt));
  r.effects = r.effects.filter(effect => {
    effect.life -= dt;
    effect.x += (effect.vx ?? 0) * dt;
    effect.y += (effect.vy ?? (effect.kind === 'number' ? -28 : 0)) * dt;
    return effect.life > 0;
  });
  if (!r.time && r.bossArrival === null && !r.enemies.some(e => e.type === 'boss')) debrief();
}

function rect(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function ellipse(g, color, x, y, rx, ry) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, twoPi);
  g.fill();
}

function circle(g, x, y, r, color, width = 2) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, 0, twoPi);
  g.stroke();
}

function tuber(g, x, y, scale, color, tilt = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(scale, scale);
  ellipse(g, '#190e2ca8', 0, 20, 26, 7);
  ellipse(g, '#271731', -11, 16, 9, 5);
  ellipse(g, '#271731', 12, 16, 9, 5);
  g.beginPath();
  g.moveTo(-23, 0);
  g.bezierCurveTo(-24, -20, -10, -25, 3, -22);
  g.bezierCurveTo(20, -22, 27, -7, 23, 5);
  g.bezierCurveTo(21, 19, 1, 22, -13, 16);
  g.bezierCurveTo(-21, 14, -26, 8, -23, 0);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = '#37213d';
  g.stroke();
  ellipse(g, '#fff0cc68', -9, -14, 8, 3);
  ellipse(g, '#47303c80', -15, 3, 2, 1.6);
  ellipse(g, '#47303c80', 15, 5, 2, 1.6);
  ellipse(g, '#352237', -6, -1, 2.7, 4);
  ellipse(g, '#352237', 6, -1, 2.7, 4);
  ellipse(g, '#352237', 0, 7, 3, 1.8);
  g.save();
  g.translate(2, -23);
  g.rotate(-.6);
  ellipse(g, '#704e99', 0, 0, 3, 10);
  ellipse(g, '#d4ed95', 4, -4, 8, 3.5);
  g.restore();
  g.restore();
}

function drawHero() {
  const art = $('hero-art');
  const g = art.getContext('2d');
  const gradient = g.createLinearGradient(0, 0, 380, 320);
  gradient.addColorStop(0, '#281b42');
  gradient.addColorStop(1, '#583768');
  rect(g, gradient, 0, 0, 420, 320);
  for (let x = 12; x < 420; x += 20) {
    for (let y = 13; y < 320; y += 20) rect(g, '#f1baff40', x, y, 2, 2);
  }
  g.save();
  g.translate(218, 163);
  g.rotate(-.22);
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = ['#cfa2d35e', '#cfa2d340', '#cfa2d330'][i];
    g.lineWidth = 2;
    g.strokeRect(-90 - i * 16, -83 - i * 14, 192 + i * 32, 170 + i * 28);
  }
  g.restore();
  const accents = [[91, 81, 12], [332, 68, 18], [76, 238, 18], [357, 234, 12], [302, 260, 6], [122, 42, 7]];
  for (const [x, y, size] of accents) {
    rect(g, '#b0ba74', x - size / 2, y, size, 2);
    rect(g, '#b0ba74', x, y - size / 2, 2, size);
  }
  ellipse(g, '#201329be', 216, 235, 115, 23);
  tuber(g, 200, 159, 3.9, pilots[choice].color, -.11);
  g.save();
  g.translate(270, 166);
  g.rotate(-.29);
  rect(g, '#171d16', -4, 0, 65, 25);
  rect(g, '#aab294', 0, 3, 59, 12);
  rect(g, '#5f6d52', 22, 15, 30, 5);
  rect(g, '#d8f57f', 36, 6, 13, 4);
  rect(g, '#ddedb7', 59, 6, 9, 6);
  g.restore();
}

function drawFloor(g) {
  rect(g, '#1a1228', 0, 0, bounds.w, bounds.h);
  rect(g, '#2b2038', 15, 15, bounds.w - 30, bounds.h - 30);
  for (let y = 23, row = 0; y < bounds.h - 24; y += 38, row++) {
    for (let x = 23, col = 0; x < bounds.w - 24; x += 38, col++) {
      rect(g, (row + col) % 2 ? '#30213d' : '#342443', x, y, Math.min(36, bounds.w - x - 21), 36);
      if ((row * 37 + col * 67) % 19 === 0) {
        ellipse(g, '#745185', x + 9, y + 10, 4, 2);
        ellipse(g, '#593e6b', x + 15, y + 16, 7, 3);
      }
    }
  }
  g.strokeStyle = '#805c86';
  g.lineWidth = 1;
  g.strokeRect(19, 19, bounds.w - 38, bounds.h - 38);
  for (let i = 23; i < bounds.w - 25; i += 18) {
    rect(g, '#805c86', i, 12, 8, 3);
    rect(g, '#805c86', i, bounds.h - 15, 8, 3);
  }
  const x = bounds.w / 2;
  const y = bounds.h / 2;
  circle(g, x, y, 66, '#644578');
  circle(g, x, y, 52, '#533765', 1);
  g.font = '700 36px Consolas, monospace';
  g.textAlign = 'center';
  g.fillStyle = '#694d7a';
  g.fillText('K', x, y + 13);
}

function drawEnemy(g, e, time) {
  if (e.arrival > 0) {
    circle(g, e.x, e.y, e.r + 8, '#edac7466');
    circle(g, e.x, e.y, e.r + 3 + e.arrival * 14, '#edac74');
    return;
  }
  const bob = Math.sin(time * 13 + e.seed) * 1.6;
  const body = e.hit > 0 ? '#fff5de' : e.color;
  if (e.windup > 0) {
    g.strokeStyle = '#ffd0a2';
    g.lineWidth = 2;
    g.setLineDash([8, 5]);
    g.beginPath();
    g.moveTo(e.x, e.y);
    g.lineTo(e.x + Math.cos(e.rushAngle) * 235, e.y + Math.sin(e.rushAngle) * 235);
    g.stroke();
    g.setLineDash([]);
  }
  g.save();
  g.translate(e.x, e.y);
  ellipse(g, '#0e160e82', 0, e.r * .65, e.r * 1.08, e.r * .52);
  g.translate(0, bob);
  g.rotate(Math.cos(e.heading) * .27);
  const r = e.r;
  ellipse(g, '#251932', 0, r * .35, r * .57, r * .69);
  ellipse(g, e.slow > 0 ? '#c1baf5' : '#e2c6db', 0, r * .28, r * .43, r * .53);
  ellipse(g, '#251932', 0, -r * .23, r * 1.05, r * .63);
  ellipse(g, body, 0, -r * .32, r * .92, r * .55);
  ellipse(g, '#fff4d8b0', -r * .29, -r * .43, r * .22, r * .13);
  ellipse(g, '#fff4d8a0', r * .38, -r * .26, r * .17, r * .11);
  ellipse(g, '#38253d', -r * .15, r * .26, r * .07, r * .10);
  ellipse(g, '#38253d', r * .15, r * .26, r * .07, r * .10);
  g.restore();
  if (e.type === 'boss') {
    rect(g, '#1a1c16', e.x - 34, e.y - e.r - 15, 68, 5);
    rect(g, '#ff9a54', e.x - 34, e.y - e.r - 15, 68 * e.hp / e.maxHp, 5);
  }
}

function drawEffect(g, effect) {
  const alpha = effect.life / effect.max;
  g.globalAlpha = alpha;
  if (effect.kind === 'ring') circle(g, effect.x, effect.y, effect.radius * (1 - alpha * .72), effect.color, 3);
  if (effect.kind === 'spark') rect(g, effect.color, effect.x, effect.y, 3, 3);
  if (effect.kind === 'number') {
    g.fillStyle = effect.color;
    g.font = '700 13px Consolas, monospace';
    g.fillText(effect.text, effect.x, effect.y);
  }
  if (effect.kind === 'arc') {
    g.strokeStyle = effect.color;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(effect.x, effect.y);
    g.lineTo((effect.x + effect.tx) / 2 + 8, (effect.y + effect.ty) / 2 - 12);
    g.lineTo(effect.tx, effect.ty);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function draw(time) {
  ctx.setTransform(canvas.width / bounds.w, 0, 0, canvas.height / bounds.h, 0, 0);
  drawFloor(ctx);
  for (const drop of run.loot) {
    const color = drop.repair ? '#ffbf9b' : '#d8f57f';
    ctx.save();
    ctx.translate(drop.x, drop.y + Math.sin(time * 5 + drop.x) * 2);
    ctx.rotate(Math.PI / 4);
    rect(ctx, '#182715', -5, -5, 10, 10);
    rect(ctx, color, -3, -3, 6, 6);
    ctx.restore();
    if (drop.repair) {
      rect(ctx, '#ffc3a2', drop.x - 1, drop.y - 7, 2, 14);
      rect(ctx, '#ffc3a2', drop.x - 7, drop.y - 1, 14, 2);
    }
  }
  for (const e of run.enemies) drawEnemy(ctx, e, time);
  const p = run.player;
  if (p.boost > 0) circle(ctx, p.x, p.y, 24, p.color, 2);
  ctx.globalAlpha = p.inv > 0 && mode === 'battle' ? .66 : 1;
  tuber(ctx, p.x, p.y, .88, p.color, Math.sin(time * 8) * .06);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);
  rect(ctx, '#1b2318', 12, -4, 14, 8);
  rect(ctx, '#b7c0a0', 13, -3, 12, 5);
  ctx.restore();
  ctx.globalAlpha = 1;
  for (const shot of run.shots) {
    if (shot.hostile) circle(ctx, shot.x, shot.y, shot.r + 2, '#442416', 3);
    ellipse(ctx, shot.color, shot.x, shot.y, shot.r, shot.r);
  }
  for (const effect of run.effects) drawEffect(ctx, effect);
  if (flashTime > 0) {
    ctx.strokeStyle = `rgba(255,124,86,${flashTime * 2})`;
    ctx.lineWidth = 15;
    ctx.strokeRect(5, 5, bounds.w - 10, bounds.h - 10);
  }
}

const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
function pause() {
  if (mode === 'battle') setMode('paused');
  else if (mode === 'paused') setMode('battle');
}

function clearStick() {
  joystick.id = null;
  joystick.x = 0;
  joystick.y = 0;
  $('thumb').style.transform = '';
}

function updateStick(event) {
  const box = $('stick').getBoundingClientRect();
  const x = event.clientX - box.left - box.width / 2;
  const y = event.clientY - box.top - box.height / 2;
  const length = Math.max(28, Math.hypot(x, y));
  joystick.x = x / length;
  joystick.y = y / length;
  $('thumb').style.transform = `translate(${joystick.x * 27}px, ${joystick.y * 27}px)`;
}

addEventListener('keydown', event => {
  if (event.code === 'Escape' && !event.repeat) { pause(); return; }
  if (mode !== 'battle') return;
  if (movementKeys.has(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
});
addEventListener('keyup', event => keys.delete(event.code));
addEventListener('blur', () => { if (mode === 'battle') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'battle') pause(); });
$('pause').addEventListener('click', () => { pause(); if (mode === 'battle') $('pause').blur(); });
$('sound').addEventListener('click', () => {
  save.muted = !save.muted;
  persist();
  updateSound();
  activateAudio();
  if (mode === 'battle') $('sound').blur();
});
function updateSound() {
  $('sound').setAttribute('aria-pressed', String(save.muted));
  $('sound').setAttribute('aria-label', save.muted ? 'Unmute sound' : 'Mute sound');
  $('sound').lastElementChild.textContent = save.muted ? 'Sound off' : 'Sound on';
}
$('stick').addEventListener('pointerdown', event => {
  if (joystick.id !== null) return;
  joystick.id = event.pointerId;
  $('stick').setPointerCapture(event.pointerId);
  updateStick(event);
});
$('stick').addEventListener('pointermove', event => { if (event.pointerId === joystick.id) updateStick(event); });
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  $('stick').addEventListener(name, event => { if (event.pointerId === joystick.id) clearStick(); });
}

function resize() {
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const dpi = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * dpi);
  canvas.height = Math.round(box.height * dpi);
  const w = Math.max(385, bounds.h * box.width / box.height);
  const factor = w / bounds.w;
  const entities = [run.player, ...run.enemies, ...run.shots, ...run.loot, ...run.effects];
  for (const entity of entities) {
    entity.x *= factor;
    if (entity.tx !== undefined) entity.tx *= factor;
  }
  bounds.w = w;
}

run = makeRun(pilots[choice]);
resize();
new ResizeObserver(resize).observe($('stage'));
setMode('title');
updateSound();
let previous = performance.now();
let hudTick = 0;
function tick() {
  const now = performance.now();
  const dt = Math.min(.18, (now - previous) / 1000);
  previous = now;
  if (mode === 'battle') {
    const steps = Math.max(1, Math.ceil(dt * 60));
    for (let i = 0; i < steps && mode === 'battle'; i++) update(dt / steps);
    hudTick += dt;
    if (hudTick > .07) { updateHud(); hudTick = 0; }
  }
}

function frame(now) {
  draw(now / 1000);
  requestAnimationFrame(frame);
}

// Keep the countdown and controls moving when painting is throttled.
setInterval(tick, 1000 / 60);
requestAnimationFrame(frame);
