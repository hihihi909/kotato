'use strict';

// Browser port of Brotato Mini's GameManager weapon API and WaveManager pacing.
// https://github.com/BLXCKBXXST/brotato-mini
// See LICENSE-BROTATO-MINI.txt for the original MIT notice.
const miniRules = (() => {
  const maxSlots = 6;
  const maxRank = 4;
  const rankCost = [1, 1.7, 2.7, 4.1];
  const rankDamage = [1, 1.65, 2.65, 4.25];
  const rankDelay = [1, .87, .76, .64];

  function addWeapon(rack, arsenal, type, rank = 1) {
    if (rack.length >= maxSlots || !Object.hasOwn(arsenal, type)) return false;
    rack.push({ type, rank: Math.max(1, Math.min(rank, maxRank)), cooldown: 0 });
    return true;
  }

  function canFuse(rack, type, rank) {
    if (rank >= maxRank) return false;
    let count = 0;
    for (const weapon of rack) {
      if (weapon.type === type && weapon.rank === rank && ++count === 2) return true;
    }
    return false;
  }

  function fuseWeapons(rack, type, rank) {
    if (!canFuse(rack, type, rank)) return false;
    let remaining = 2;
    for (let i = 0; i < rack.length && remaining > 0;) {
      if (rack[i].type === type && rack[i].rank === rank) {
        rack.splice(i, 1);
        remaining--;
      } else i++;
    }
    rack.push({ type, rank: rank + 1, cooldown: 0 });
    return true;
  }

  function price(item, rank) { return Math.round(item.cost * rankCost[rank - 1]); }
  function stats(item, rank, player, power, haste) {
    return {
      damage: item.damage * rankDamage[rank - 1] * player.damage * power,
      cooldown: item.delay * rankDelay[rank - 1] / (player.fireRate * haste),
      range: item.range * player.range,
    };
  }

  function rollRank(wave, random = Math.random()) {
    if (wave >= 15 && random < .05) return 4;
    if (wave >= 10 && random < .16) return 3;
    if (wave >= 5 && random < .32) return 2;
    return 1;
  }

  return {
    addWeapon, canFuse, fuseWeapons, price, stats, rollRank, maxSlots, maxRank,
    waveDuration: wave => Math.min(52, 18 + wave * 2.4),
    spawnInterval: wave => Math.max(.37, 1.12 - wave * .039),
    spawnGroupSize: wave => 1 + Math.floor(wave / 5),
  };
})();
