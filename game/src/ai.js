// Ashbanner Tactics — the ash host's brain.
// Each enemy scores every tile it can reach and every banner it could strike
// from there, then takes the best line: kills first, then expected damage on
// valuable targets, discounted by how exposed the tile leaves it.

import { CLASSES } from './config.js';
import { livingUnits } from './state.js';
import { forecastAttack, manhattan, pathTo, reachableTiles, targetsInRange, terrainAt } from './rules.js';

const TARGET_VALUE = { cleric: 14, mage: 12, archer: 10, rogue: 8, knight: 4 };

function exposureAt(state, unit, col, row) {
  let danger = 0;
  for (const foe of livingUnits(state, 'banner')) {
    const reach = CLASSES[foe.cls].move + CLASSES[foe.cls].range[1];
    const d = Math.abs(foe.col - col) + Math.abs(foe.row - row);
    if (d <= reach) danger += CLASSES[foe.cls].damage * 0.35;
  }
  return danger;
}

function scoreStrike(state, unit, target) {
  const forecast = forecastAttack(state, unit, target);
  const expected = forecast.hit / 100 * (forecast.dmgMin + forecast.dmgMax) / 2
    * (1 + forecast.crit / 200);
  let score = expected * 2 + (TARGET_VALUE[target.cls] || 6);
  if (forecast.dmgMax >= target.hp) score += 26;          // a kill is worth chasing
  if (target.hp <= target.maxHp * 0.35) score += 8;       // finish the wounded
  if (unit.cls === 'spitter' && target.poison === 0) score += 5;
  if (forecast.counter) {
    score -= forecast.counter.hit / 100
      * (forecast.counter.dmgMin + forecast.counter.dmgMax) / 2 * 0.8;
  }
  return { score, forecast };
}

export function planEnemyAction(state, unit) {
  const reachable = reachableTiles(state, unit);
  const home = { col: unit.col, row: unit.row };
  let best = null;

  for (const tile of reachable.values()) {
    unit.col = tile.col; unit.row = tile.row;
    const cover = terrainAt(state, tile.col, tile.row);
    const shelter = cover.evade * 0.12 + cover.defense * 1.5 - (cover.burn ? 6 : 0);
    const exposure = exposureAt(state, unit, tile.col, tile.row)
      * (unit.cls === 'brute' || unit.cls === 'warlord' ? 0.25 : 0.7);

    for (const target of targetsInRange(state, unit)) {
      const { score } = scoreStrike(state, unit, target);
      const total = score + shelter - exposure;
      if (!best || total > best.score) {
        best = { score: total, dest: { col: tile.col, row: tile.row },
                 targetId: target.id, path: pathTo(reachable, tile.col, tile.row) };
      }
    }

    // No strike from here: value closing on the nearest banner, keeping cover.
    const nearest = Math.min(...livingUnits(state, 'banner')
      .map((foe) => Math.abs(foe.col - tile.col) + Math.abs(foe.row - tile.row)));
    const advance = -nearest * 2.2 + shelter - exposure * 0.5;
    if (!best || advance > best.score) {
      best = { score: advance, dest: { col: tile.col, row: tile.row },
               targetId: null, path: pathTo(reachable, tile.col, tile.row) };
    }
  }

  unit.col = home.col; unit.row = home.row;
  return best;
}

// Shades and spitters prefer to act twice at range; the rest press in.
export function enemyWantsSecondAction(state, unit) {
  return unit.ap > 0 && targetsInRange(state, unit).length > 0;
}

export function nearestBannerDistance(state, unit) {
  return Math.min(...livingUnits(state, 'banner').map((foe) => manhattan(unit, foe)));
}
