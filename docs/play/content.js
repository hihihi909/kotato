'use strict';

const tiers = ['Common', 'Uncommon', 'Rare', 'Legendary'];
const tierColors = ['#bfc0ad', '#7fbc83', '#93aef3', '#f4bd69', '#c594f3'];
const difficulties = [
  { name: 'Scout', hp: .75, damage: .7, density: .75, speed: .92 },
  { name: 'Normal', hp: 1, damage: 1, density: 1, speed: 1 },
  { name: 'Hard', hp: 1.18, damage: 1.22, density: 1.2, speed: 1.06 },
  { name: 'Nightmare', hp: 1.4, damage: 1.42, density: 1.4, speed: 1.12 },
  { name: 'Inferno', hp: 1.65, damage: 1.7, density: 1.6, speed: 1.2 },
];

const arenas = [
  { name: 'Quarry', tint: '#45362122', edge: '#9a8867', structure: '#535345', kind: 'rock' },
  { name: 'Foundry', tint: '#3a222b66', edge: '#ad6f54', structure: '#64504a', kind: 'factory' },
  { name: 'Wasteland', tint: '#66533770', edge: '#c4a46b', structure: '#817050', kind: 'desert' },
  { name:'Volcanic Wasteland', tint:'#45181286', edge:'#ff914c', structure:'#724030', kind:'lava', tip:'Lava vents erupt and ignite nearby monsters.' },
  { name:'Abandoned Laboratory', tint:'#1233328c', edge:'#84dbc0', structure:'#405a55', kind:'lab', tip:'Corrosive spills and early monster mutations.' },
  { name:'Frozen Caverns', tint:'#24527991', edge:'#a2e3ff', structure:'#4f7181', kind:'ice', tip:'Slide on frozen pools and watch for chilling hits.' },
  { name:'Dead Forest', tint:'#22321d93', edge:'#b1a974', structure:'#5a5340', kind:'woods', tip:'Poisonous thickets slow your escape.' },
];

// Each tuple defines an original class's base stats, advantage, penalty, and permanent unlock condition.
const extraClassRows = [
  ['Rivet',34,228,1.38,.85,.9,0,'#b99c7b','crit',.18,'wave',2,'Precision fire','Weaker magic and melee'],
  ['Mire',48,206,.88,1.08,1.16,1,'#8aab76','regen',.8,'wave',3,'Regenerates health','Slow movement'],
  ['Sprinter',25,310,1.05,.97,.88,0,'#d7b080','dodge',.12,'wave',4,'Fast and evasive','Low maximum health'],
  ['Gravel',52,201,.9,.9,1.34,2,'#aea38c','thorns',5,'wave',5,'Reflects damage','Shorter stride'],
  ['Lantern',30,242,.82,1.46,1,0,'#d7ac8b','magnet',54,'level',4,'Pulls in distant XP','Weak gun damage'],
  ['Rust',46,225,1.27,.82,1.1,1,'#c18e63','pierce',1,'wave',6,'Projectiles pierce targets','Weaker magic'],
  ['Thistle',39,248,1.05,1.15,1.05,0,'#aca96d','lifesteal',.08,'level',5,'Heals from attacks','No armor bonus'],
  ['Copper',36,245,1.21,.91,1,0,'#e6a778','income',.22,'kills',90,'Extra scrap from pickups','Less magic damage'],
  ['Bramble',46,208,.85,1.09,1.49,1,'#b19a79','thorns',9,'wave',7,'Brutal retaliation','Slow and gun-averse'],
  ['Vesper',29,267,1.13,1.26,.85,0,'#b2a3af','crit',.23,'level',6,'Frequent criticals','Fragile and weak axes'],
  ['Tallow',41,232,1.07,1.23,1.12,1,'#c9b586','range',.22,'wave',8,'Longer attack reach','Average pace'],
  ['Silt',34,263,1.12,.96,1.04,0,'#c2aa8e','xp',.2,'level',7,'Level up faster','Lower health'],
  ['Charcoal',45,216,.9,1.32,1.19,1,'#9d8d78','burn',3,'wave',9,'Inflicts burning damage','Slower guns'],
  ['Flint',37,244,1.35,.91,1.1,0,'#c6ae92','haste',.19,'kills',180,'Faster firing','Weaker spells'],
  ['Husk',58,194,.76,.91,1.3,3,'#c2ad8a','regen',1.1,'wave',10,'Heavy shell and repair','Very slow movement'],
  ['Quicksand',30,282,1.1,1.15,.87,0,'#cbb27f','dodge',.2,'level',9,'Dodges incoming hits','Weak close combat'],
  ['Ochre',42,232,1.2,.87,1.17,1,'#e2b062','income',.32,'wave',12,'Talented scavenger','Weaker magic'],
  ['Moonroot',32,252,.8,1.65,1.02,0,'#aeb1bb','pierce',2,'level',10,'Powerful piercing spells','Low health'],
  ['Ashen',39,255,1.22,1.2,1.04,0,'#baa19b','burn',5,'kills',300,'Scorching attacks','No armor bonus'],
  ['Grit',64,181,.91,.8,1.4,3,'#af8c70','thorns',12,'wave',14,'Very tough retaliation','Slowest class'],
  ['Brass',34,251,1.45,.83,.98,0,'#d1a677','crit',.3,'level',12,'High gun critical chance','Fragile spellcaster'],
  ['Pale Ore',37,257,.99,1.25,1.18,0,'#c9bd9f','lifesteal',.13,'wave',16,'Heals on damage dealt','No base armor'],
  ['Overburden',48,217,1.17,1.14,1.37,2,'#bda18a','magnet',95,'kills',500,'Huge pickup radius','Slow movement'],
  ['Blackglass',26,291,1.48,1.48,1.48,0,'#aa9dbb','haste',.3,'wins',1,'Powerful rapid attacks','Only 26 HP'],
  ['Vampire',25,261,.98,1.12,1.21,0,'#c79c8f','lifesteal',.24,'level',2,'Drains life with every weapon','Only 25 HP'],
  ['Tank',72,157,.98,.91,1.1,7,'#899887','thorns',4,'wave',2,'72 HP and 7 armor','Very slow movement'],
  ['Assassin',22,301,1.17,1,1.25,0,'#998aa1','crit',.28,'wave',4,'Critical hits deal triple damage','Only 22 HP'],
  ['Engineer',40,223,.69,.69,.69,1,'#d2a36f','magnet',38,'level',4,'Deploys a turret every 8 seconds','31% less weapon damage'],
  ['Merchant',39,226,.97,.97,.97,0,'#c99c6f','haste',-.17,'kills',40,'Pays 25% less for shop goods','17% slower attacks'],
  ['Berserker',52,234,.95,.9,1.12,0,'#d18560','thorns',4,'wave',6,'Up to 90% more damage as HP falls','Half healing during waves'],
  ['Gambler',36,246,.96,.96,.96,0,'#ccab89','luck',.65,'level',5,'High luck and a fresh roll each wave','Damage rolls from 70% to 155%'],
  ['Ghost',29,273,.94,1.28,.96,0,'#9accc1','dodge',.36,'wave',8,'36% base dodge','Cannot equip armor'],
];
const extraClasses = extraClassRows.map(([name,hp,speed,gun,magic,axe,armor,tint,perk,value,field,target,good,bad]) => ({name,glyph:'◈',hp,speed,gun,magic,axe,armor,tint,perk,value,good,bad,locked:`${field==='wave'?'Clear wave':field==='level'?'Reach level':field==='kills'?'Total eliminations':'Campaign victories'} ${target}`,opens:save=>(field==='kills'?save.totalKills??0:save[field]??0)>=target}));

const extraWeapons = [
  ['Ember Projector','✶','gun',5,.17,180,19,'cone','Short stream of fire'],
  ['Iron Saber','╱','axe',19,.41,118,15,'sweep','Fast, tight blade arc'],
  ['Skull Staff','✦','magic',19,.65,490,20,'chain','Links three nearby targets'],
  ['Rebar Rifle','⌖','gun',35,.94,690,25,'pierce','Heavy piercing shot'],
  ['Cinder Bow','⋔','gun',15,.42,455,17,'burst','Two rapid arrows'],
  ['Sump Hammer','◧','axe',32,.96,145,21,'pulse','Radial shockwave'],
  ['Night Scythe','☾','axe',25,.69,180,22,'wide','Broad sweeping cut'],
  ['Quarry Mortar','⊙','gun',24,1.12,390,24,'blast','Explosive round'],
  ['Blood Lantern','✳','magic',13,.45,340,23,'orbit','Short-range orbit bolts'],
  ['Ash Cannon','⟶','gun',48,1.15,560,29,'pierce','Powerful line-piercing shot'],
  ['Grave Scepter','✦','magic',25,.85,430,27,'chain','Strong bouncing spell'],
  ['Basalt Cleaver','◧','axe',41,.88,165,28,'wide','Heavy arc with knockback'],
  ['Solar Drill','⊕','gun',9,.19,305,34,'pierce','Rapid bore through enemies'],
  ['Obsidian Crown','✶','magic',36,1.05,420,42,'blast','Legendary erupting spell'],
  ['Rotary Minigun','≋','gun',6,.115,440,30,'minigun','Rapid-fire rotary barrels; accelerates under sustained fire'],
  ['Laser Cannon','⇶','gun',44,1.26,620,39,'laser','Instant cutting beam hits every enemy along its path'],
  ['Quarry Katana','╱','axe',23,.36,145,24,'katana','Fast slashing blade that cuts a wide arc'],
  ['Kiln Flamethrower','♨','gun',5,.21,210,26,'flame','Close fan of flames that ignites targets'],
].map(([name,glyph,kind,damage,delay,range,price,pattern,description])=>({name,glyph,kind,damage,delay,range,price,pattern,description}));

const itemFamilies = [
  ['Rivet charm','damageBonus',2], ['Quick spring','haste',.055], ['Shell plating','maxHp',4], ['Slate guard','armor',1],
  ['Grease boots','speed',10], ['Crimson shard','crit',.045], ['Leech root','lifesteal',.025], ['Moss graft','regen',.35],
  ['Loose bearing','dodge',.035], ['Range finder','range',.075], ['Scrap magnet','magnet',15], ['Collector pouch','income',.08],
  ['Study stone','xp',.09], ['Barbed hide','thorns',2], ['Hot cinder','burn',1], ['Needle tip','pierce',1],
  ['Glass shard','damageBonus',3,'maxHp',-1], ['Rust spring','haste',.09,'armor',-.15], ['Iron boots','armor',1,'speed',-3],
  ['Pale tonic','regen',.55,'damageBonus',-.25], ['Glass lens','range',.12,'maxHp',-1], ['Viper fang','lifesteal',.04,'speed',-3],
  ['Dust cloak','dodge',.055,'armor',-.25], ['Copper coil','income',.12,'maxHp',-1], ['Ash tooth','burn',2,'regen',-.12],
  ['Grit knuckle','thorns',4,'haste',-.025], ['Lead slug','pierce',1,'haste',-.035], ['Black crystal','crit',.07,'maxHp',-1],
  ['Luck token','luck',.055],
];
const itemLabels = {damageBonus:'Damage',haste:'Attack speed',maxHp:'Max HP',armor:'Armor',speed:'Move speed',crit:'Critical chance',lifesteal:'Lifesteal',regen:'HP/sec',dodge:'Dodge',range:'Attack range',magnet:'Pickup range',income:'Scrap gain',xp:'XP gain',thorns:'Retaliation',burn:'Burn damage',pierce:'Pierce',luck:'Luck'};
const percentStats = new Set(['haste','crit','lifesteal','dodge','range','income','xp','luck']);
function statLabel(key, value) { return `${value>=0?'+':''}${Number((value*(percentStats.has(key)?100:1)).toFixed(2))}${percentStats.has(key)?'%':''} ${itemLabels[key]}`; }
const items = itemFamilies.flatMap(([name,stat,value,down,penalty],family)=>tiers.map((tier,rank)=>({
  id:family*4+rank,name:`${tier} ${name}`,family,rank,stat,value:value*(rank+1),down,penalty:(penalty??0)*(rank+1),
  price:9+rank*9+Math.floor(family/8),description:statLabel(stat,value*(rank+1))+(down?` · ${statLabel(down,penalty*(rank+1))}`:'')
})));

const achievements = [
  ['First salvage','Clear wave 1',s=>s.wave>=1],['Warden down','Clear wave 5',s=>s.wave>=5],
  ['Quarry master','Finish all 20 waves',s=>s.wins>0],['Scholar','Reach level 10',s=>s.level>=10],
  ['Monster crusher','Eliminate 500 monsters',s=>s.totalKills>=500],['Night watch','Clear a Nightmare campaign',s=>s.highestDifficulty>=3],
  ['Inferno survivor','Clear an Inferno campaign',s=>s.highestDifficulty>=4],['Still standing','Reach wave 25',s=>s.wave>=25],
  ['Together','Win an online campaign',s=>s.onlineWins>0],['Raid champion','Win a boss raid',s=>s.raidWins>0||s.revives>0],
];
