// Ashbanner Tactics — campaign and battle state.
// One plain object holds everything; rules.js mutates it, render.js reads it.

import { CLASSES } from './config.js';
import { MAPS } from './maps.js';

let nextUnitId = 1;

export function makeUnit(cls, col, row, carryHp) {
  const base = CLASSES[cls];
  return {
    id: nextUnitId++, cls, side: base.side, col, row,
    hp: carryHp ?? base.hp, maxHp: base.hp,
    ap: 0, cooldown: 0, poison: 0, braced: false, veiled: false,
    px: col, py: row, flash: 0, lungeX: 0, lungeY: 0, dead: false, deathT: 0,
  };
}

export function newCampaign() {
  return {
    screen: 'title',           // title | battle | mapclear | victory | defeat
    mapIndex: 0,
    grid: [], units: [], turn: 1, phase: 'banner',
    selectedId: null, mode: 'idle',   // idle | move | target | ability
    reachable: new Map(), targets: [], forecast: null, hover: null,
    log: [], floaters: [], bannerText: '', bannerT: 0, shake: 0,
    carryHp: {},               // cls -> hp carried into the next map
    stats: { kills: 0, shots: 0, hits: 0, turns: 0, mapsCleared: 0 },
    busy: false,               // animations / enemy phase lock input
    rngState: 123456789,
  };
}

export function loadMap(state, mapIndex) {
  const map = MAPS[mapIndex];
  state.mapIndex = mapIndex;
  state.grid = map.grid.map((row) => row.split(''));
  state.units = [];
  for (const [cls, col, row] of map.banner) {
    state.units.push(makeUnit(cls, col, row, state.carryHp[cls]));
  }
  for (const [cls, col, row] of map.ash) state.units.push(makeUnit(cls, col, row));
  state.turn = 1;
  state.phase = 'banner';
  state.selectedId = null;
  state.mode = 'idle';
  state.forecast = null;
  state.log = [`${map.name} — ${map.objective}`];
  for (const u of state.units) u.ap = u.side === 'banner' ? 2 : 0;
  state.screen = 'battle';
  return map;
}

export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function livingUnits(state, side) {
  return state.units.filter((u) => !u.dead && (!side || u.side === side));
}

export function pushLog(state, line) {
  state.log.unshift(line);
  if (state.log.length > 7) state.log.length = 7;
}

export function addFloater(state, col, row, text, colour) {
  state.floaters.push({ col, row, text, colour, t: 0 });
}

// Deterministic RNG so screenshot scenes and replays are stable; seeded per campaign.
export function roll(state) {
  state.rngState = (state.rngState * 1103515245 + 12345) & 0x7fffffff;
  return state.rngState / 0x7fffffff;
}
