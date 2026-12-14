// Ashbanner Tactics — movement, targeting and combat resolution.
// forecastAttack() is pure: the panel shows exactly what resolveAttack() rolls.

import { BOARD_COLS, BOARD_ROWS, CLASSES, TERRAIN } from './config.js';
import { livingUnits, roll } from './state.js';

export const key = (col, row) => col + ',' + row;
export const manhattan = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
export const inBounds = (col, row) => col >= 0 && row >= 0 && col < BOARD_COLS && row < BOARD_ROWS;

export function terrainAt(state, col, row) {
  return TERRAIN[state.grid[row][col]];
}

export function unitAt(state, col, row) {
  return state.units.find((u) => !u.dead && u.col === col && u.row === row) || null;
}

// Dijkstra over terrain costs. Enemies block; allies can be passed through
// but not stopped on. Returns Map key -> {col,row,cost,from}.
export function reachableTiles(state, unit) {
  const budget = CLASSES[unit.cls].move;
  const seen = new Map([[key(unit.col, unit.row),
    { col: unit.col, row: unit.row, cost: 0, from: null }]]);
  const frontier = [{ col: unit.col, row: unit.row, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = cur.col + dc, row = cur.row + dr;
      if (!inBounds(col, row)) continue;
      const terrain = terrainAt(state, col, row);
      if (!terrain.passable) continue;
      const occupant = unitAt(state, col, row);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terrain.moveCost;
      if (cost > budget) continue;
      const k = key(col, row);
      if (seen.has(k) && seen.get(k).cost <= cost) continue;
      seen.set(k, { col, row, cost, from: key(cur.col, cur.row) });
      frontier.push({ col, row, cost });
    }
  }
  for (const [k, tile] of seen) {
    const occupant = unitAt(state, tile.col, tile.row);
    if (occupant && occupant.id !== unit.id) seen.delete(k);
  }
  return seen;
}

export function pathTo(reachable, col, row) {
  const path = [];
  let node = reachable.get(key(col, row));
  while (node) {
    path.unshift({ col: node.col, row: node.row });
    node = node.from ? reachable.get(node.from) : null;
  }
  return path;
}

// Ranged units on high ground reach one tile further.
export function effectiveRange(state, unit) {
  const [min, max] = CLASSES[unit.cls].range;
  const onHill = state.grid[unit.row][unit.col] === 'H';
  return [min, max + (onHill && max > 1 ? 1 : 0)];
}

export function targetsInRange(state, unit, rangeOverride) {
  const [min, max] = rangeOverride || effectiveRange(state, unit);
  return livingUnits(state).filter((other) => {
    if (other.side === unit.side) return false;
    const d = manhattan(unit, other);
    return d >= min && d <= max;
  });
}

export function isFlanked(state, attacker, defender) {
  if (defender.braced) return false;
  return livingUnits(state, attacker.side).some((ally) =>
    ally.id !== attacker.id && manhattan(ally, defender) === 1);
}

export function shieldwallBonus(state, defender) {
  if (defender.side !== 'banner' || defender.cls === 'knight') return 0;
  const knight = livingUnits(state, 'banner').find((u) => u.cls === 'knight');
  return knight && manhattan(knight, defender) === 1 ? 3 : 0;
}

function strikeProfile(state, attacker, defender, opts = {}) {
  const a = CLASSES[attacker.cls];
  const d = CLASSES[defender.cls];
  const notes = [];
  let accuracy = a.accuracy;
  if (state.grid[attacker.row][attacker.col] === 'H' && a.range[1] > 1) {
    accuracy += 10; notes.push('high ground +10');
  }
  let evade = d.evade + (opts.piercing ? 0 : terrainAt(state, defender.col, defender.row).evade);
  if (defender.veiled) { evade += 45; notes.push('smoke veil'); }
  if (!opts.piercing && terrainAt(state, defender.col, defender.row).evade > 0) {
    notes.push('cover +' + terrainAt(state, defender.col, defender.row).evade + ' evade');
  }
  const hit = Math.max(30, Math.min(98, accuracy - evade));

  let damage = a.damage;
  const flanked = isFlanked(state, attacker, defender);
  if (flanked && attacker.cls === 'rogue') { damage += 4; notes.push('flanked +4'); }
  else if (flanked) { damage += 2; notes.push('flanked +2'); }
  let guard = opts.piercing ? 0
    : d.defense + terrainAt(state, defender.col, defender.row).defense
      + shieldwallBonus(state, defender) + (defender.braced ? 5 : 0);
  if (shieldwallBonus(state, defender) > 0 && !opts.piercing) notes.push('shieldwall -3');
  if (defender.braced && !opts.piercing) notes.push('braced -5');
  const base = Math.max(1, damage - guard);
  let crit = a.crit + (flanked && attacker.cls === 'rogue' ? 20 : 0);
  return {
    hit, crit,
    dmgMin: Math.max(1, base - 1), dmgMax: base + 2,
    critDamage: Math.round((base + 1) * 1.5),
    lethal: base + 2 >= defender.hp,
    notes,
  };
}

export function forecastAttack(state, attacker, defender, opts = {}) {
  const strike = strikeProfile(state, attacker, defender, opts);
  const [dMin, dMax] = effectiveRange(state, defender);
  const dist = manhattan(attacker, defender);
  let counter = null;
  if (!opts.noCounter && dist >= dMin && dist <= dMax) {
    counter = strikeProfile(state, defender, attacker);
    counter.hit = Math.max(25, counter.hit - 15);
  }
  return { attackerId: attacker.id, defenderId: defender.id, ...strike, counter,
           splash: !!opts.splash, piercing: !!opts.piercing };
}

// Rolls one strike. Returns {hit, crit, damage} and applies the damage.
export function resolveStrike(state, attacker, defender, profile) {
  if (roll(state) * 100 >= profile.hit) return { hit: false, crit: false, damage: 0 };
  const crit = roll(state) * 100 < profile.crit;
  const spread = profile.dmgMin + Math.floor(roll(state) * (profile.dmgMax - profile.dmgMin + 1));
  const damage = crit ? Math.round(spread * 1.5) : spread;
  defender.hp = Math.max(0, defender.hp - damage);
  defender.flash = 1;
  if (defender.hp === 0) { defender.dead = true; defender.deathT = 0; }
  if (attacker.cls === 'spitter' && defender.hp > 0) defender.poison = 2;
  return { hit: true, crit, damage };
}
