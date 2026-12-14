// Ashbanner Tactics — game flow: selection, actions, animation, enemy phase.
// rules.js decides what is legal; this file sequences it on screen.

import { ABILITIES, BETWEEN_MAPS_HEAL, CLASSES, MEND_AMOUNT, POISON_DAMAGE } from './config.js';
import { MAPS } from './maps.js';
import { addFloater, livingUnits, loadMap, newCampaign, pushLog, unitById } from './state.js';
import { forecastAttack, key, manhattan, pathTo, reachableTiles, resolveStrike,
         targetsInRange, terrainAt, unitAt } from './rules.js';
import { planEnemyAction } from './ai.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { initAudio, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = newCampaign();
state.uiButtons = [];

// ---- tiny tween engine ----
const tweens = [];
function tween(duration, apply) {
  return new Promise((resolve) => {
    tweens.push({ t: 0, duration, apply, resolve });
  });
}
const wait = (seconds) => tween(seconds, () => {});
function stepTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.duration);
    tw.apply(k);
    if (k >= 1) { tweens.splice(i, 1); tw.resolve(); }
  }
}

async function slideAlong(unit, path) {
  if (path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = { x: unit.px, y: unit.py };
    const to = path[i];
    await tween(0.13, (k) => {
      unit.px = from.x + (to.col - from.x) * k;
      unit.py = from.y + (to.row - from.y) * k;
    });
  }
  unit.col = path[path.length - 1].col;
  unit.row = path[path.length - 1].row;
  unit.px = unit.col; unit.py = unit.row;
}

async function lunge(unit, toward) {
  const dx = Math.sign(toward.col - unit.col) * 0.32;
  const dy = Math.sign(toward.row - unit.row) * 0.32;
  await tween(0.11, (k) => { unit.lungeX = dx * k; unit.lungeY = dy * k; });
  await tween(0.14, (k) => { unit.lungeX = dx * (1 - k); unit.lungeY = dy * (1 - k); });
}

function reportStrike(attacker, defender, result, label) {
  const aName = CLASSES[attacker.cls].name;
  const dName = CLASSES[defender.cls].name;
  if (!result.hit) {
    addFloater(state, defender.col, defender.row, 'MISS', '#cfd8e2');
    pushLog(state, `${aName}'s ${label} misses ${dName}.`);
    sfx.miss();
    return;
  }
  const f = { col: defender.col, row: defender.row,
              text: result.crit ? `CRIT ${result.damage}!` : `-${result.damage}`,
              colour: result.crit ? '#f4b942' : '#ffffff', t: 0, big: result.crit };
  state.floaters.push(f);
  pushLog(state, `${aName} ${label} ${dName} for ${result.damage}${result.crit ? ' (critical!)' : ''}.`);
  if (result.crit) { sfx.crit(); state.shake = 0.7; } else sfx.hit();
  if (defender.dead) {
    pushLog(state, `${dName} is destroyed.`);
    sfx.death();
    if (defender.side === 'ash') state.stats.kills++;
  }
}

// One full exchange: strike, splash, then the counter if the defender stands.
async function exchange(attacker, defender, opts = {}) {
  const forecast = forecastAttack(state, attacker, defender, opts);
  sfx.swing();
  await lunge(attacker, defender);
  if (opts.splash) sfx.fire();
  if (attacker.side === 'banner') state.stats.shots++;
  const result = resolveStrike(state, attacker, defender, forecast);
  if (attacker.side === 'banner' && result.hit) state.stats.hits++;
  reportStrike(attacker, defender, result, opts.label || 'strikes');
  if (opts.splash && result.hit) {
    for (const neighbour of livingUnits(state, defender.side)) {
      if (neighbour.id === defender.id || manhattan(neighbour, defender) !== 1) continue;
      const splashProfile = { ...forecast, hit: 100, crit: 0,
        dmgMin: Math.ceil(forecast.dmgMin / 2), dmgMax: Math.ceil(forecast.dmgMax / 2) };
      const splashResult = resolveStrike(state, attacker, neighbour, splashProfile);
      reportStrike(attacker, neighbour, splashResult, 'splashes');
    }
  }
  await wait(0.34);
  if (!defender.dead && forecast.counter && !attacker.dead) {
    sfx.swing();
    await lunge(defender, attacker);
    const counterResult = resolveStrike(state, defender, attacker, forecast.counter);
    reportStrike(defender, attacker, counterResult, 'counters');
    await wait(0.3);
  }
  return checkBattleEnd();
}

function checkBattleEnd() {
  if (state.screen !== 'battle') return true;
  if (livingUnits(state, 'ash').length === 0) {
    state.stats.mapsCleared = Math.max(state.stats.mapsCleared, state.mapIndex + 1);
    state.screen = state.mapIndex === MAPS.length - 1 ? 'victory' : 'mapclear';
    sfx.victory();
    return true;
  }
  if (livingUnits(state, 'banner').length === 0) {
    state.screen = 'defeat';
    sfx.defeat();
    return true;
  }
  return false;
}

// ---- selection and player actions ----

function selectUnit(unit) {
  state.selectedId = unit ? unit.id : null;
  state.mode = 'idle';
  state.forecast = null;
  if (unit && unit.side === 'banner' && unit.ap > 0) {
    state.reachable = reachableTiles(state, unit);
    state.targets = targetsInRange(state, unit);
  } else {
    state.reachable = new Map();
    state.targets = [];
  }
  if (unit) sfx.select();
}

function refreshSelection() {
  const unit = unitById(state, state.selectedId);
  if (!unit || unit.dead) { selectUnit(null); return; }
  state.mode = 'idle';
  state.forecast = null;
  state.reachable = unit.ap > 0 ? reachableTiles(state, unit) : new Map();
  state.targets = unit.ap > 0 ? targetsInRange(state, unit) : [];
}

function nextBannerUnit() {
  const ready = livingUnits(state, 'banner').filter((u) => u.ap > 0);
  if (!ready.length) { selectUnit(null); return; }
  const idx = ready.findIndex((u) => u.id === state.selectedId);
  selectUnit(ready[(idx + 1) % ready.length]);
}

async function playerMove(unit, col, row) {
  state.busy = true;
  const path = pathTo(state.reachable, col, row);
  unit.ap--;
  state.reachable = new Map(); state.targets = [];
  await slideAlong(unit, path);
  state.busy = false;
  refreshSelection();
  if (unit.ap === 0) nextBannerUnit();
}

async function playerStrike(unit, target, opts = {}) {
  state.busy = true;
  unit.ap--;
  if (opts.ability) unit.cooldown = ABILITIES[CLASSES[unit.cls].ability].cooldown;
  state.forecast = null; state.targets = []; state.reachable = new Map();
  const ended = await exchange(unit, target, opts);
  state.busy = false;
  if (ended) return;
  refreshSelection();
  if (unit.ap === 0 || unit.dead) nextBannerUnit();
}

async function playerMend(unit, ally) {
  state.busy = true;
  unit.ap--;
  sfx.heal();
  const healed = Math.min(MEND_AMOUNT, ally.maxHp - ally.hp);
  ally.hp += healed;
  ally.poison = 0;
  addFloater(state, ally.col, ally.row, `+${healed}`, '#7bd88f');
  pushLog(state, `Cleric mends ${CLASSES[ally.cls].name} for ${healed}.`);
  await wait(0.4);
  state.busy = false;
  refreshSelection();
  if (unit.ap === 0) nextBannerUnit();
}

function useAbility(unit) {
  const abilityId = CLASSES[unit.cls].ability;
  if (abilityId === 'bulwark' || abilityId === 'vanish') {
    unit.ap--;
    unit.cooldown = ABILITIES[abilityId].cooldown;
    if (abilityId === 'bulwark') unit.braced = true; else unit.veiled = true;
    addFloater(state, unit.col, unit.row, ABILITIES[abilityId].name + '!', '#f4b942');
    pushLog(state, `${CLASSES[unit.cls].name} uses ${ABILITIES[abilityId].name}.`);
    sfx.heal();
    refreshSelection();
    if (unit.ap === 0) nextBannerUnit();
    return;
  }
  state.mode = 'ability';
  state.forecast = null;
  if (abilityId === 'mend') {
    state.targets = livingUnits(state, 'banner').filter((ally) =>
      ally.id !== unit.id && manhattan(unit, ally) <= 2 && ally.hp < ally.maxHp);
  } else {
    state.targets = targetsInRange(state, unit);
  }
  if (!state.targets.length) {
    pushLog(state, `${ABILITIES[abilityId].name}: no valid target in range.`);
    state.mode = 'idle';
    refreshSelection();
  }
}

// ---- turn structure ----

function startOfTurnEffects(side) {
  for (const unit of livingUnits(state, side)) {
    unit.braced = false;
    unit.veiled = false;
    if (side === 'banner' && unit.cooldown > 0) unit.cooldown--;
    const terrain = terrainAt(state, unit.col, unit.row);
    if (terrain.burn) {
      unit.hp = Math.max(0, unit.hp - terrain.burn);
      addFloater(state, unit.col, unit.row, `burn -${terrain.burn}`, '#ff9a3c');
      if (unit.hp === 0) { unit.dead = true; unit.deathT = 0; }
    }
    if (terrain.mend && unit.hp > 0 && unit.hp < unit.maxHp) {
      const healed = Math.min(terrain.mend, unit.maxHp - unit.hp);
      unit.hp += healed;
      addFloater(state, unit.col, unit.row, `+${healed}`, '#7bd88f');
    }
    if (unit.poison > 0 && unit.hp > 0) {
      unit.poison--;
      unit.hp = Math.max(0, unit.hp - POISON_DAMAGE);
      addFloater(state, unit.col, unit.row, `poison -${POISON_DAMAGE}`, '#9be15d');
      pushLog(state, `${CLASSES[unit.cls].name} suffers poison.`);
      if (unit.hp === 0) { unit.dead = true; unit.deathT = 0; }
    }
  }
}

function showBanner(text) {
  state.bannerText = text;
  state.bannerT = 1.15;
}

async function enemyPhase() {
  state.busy = true;
  state.phase = 'ash';
  selectUnit(null);
  showBanner('ENEMY TURN');
  sfx.enemyTurn();
  await wait(0.85);
  startOfTurnEffects('ash');
  if (checkBattleEnd()) { state.busy = false; return; }

  for (const unit of livingUnits(state, 'ash')) {
    if (unit.dead) continue;
    unit.ap = 2;
    while (unit.ap > 0 && !unit.dead && livingUnits(state, 'banner').length) {
      const plan = planEnemyAction(state, unit);
      let acted = false;
      if (plan.path.length > 1) {
        unit.ap--;
        await slideAlong(unit, plan.path);
        acted = true;
      }
      if (plan.targetId && unit.ap > 0) {
        const target = unitById(state, plan.targetId);
        if (target && !target.dead) {
          unit.ap--;
          const ended = await exchange(unit, target);
          acted = true;
          if (ended) { state.busy = false; return; }
        }
      }
      if (!acted) break;
      await wait(0.16);
    }
  }

  state.turn++;
  state.stats.turns++;
  state.phase = 'banner';
  showBanner(`YOUR TURN — ${state.turn}`);
  sfx.turn();
  startOfTurnEffects('banner');
  for (const unit of livingUnits(state, 'banner')) unit.ap = 2;
  state.busy = false;
  if (checkBattleEnd()) return;
  const first = livingUnits(state, 'banner')[0];
  if (first) selectUnit(first);
}

function endTurn() {
  if (state.phase !== 'banner' || state.busy || state.screen !== 'battle') return;
  enemyPhase();
}

// ---- screens and campaign flow ----

function startCampaign() {
  const fresh = newCampaign();
  Object.assign(state, fresh);
  state.uiButtons = [];
  loadMap(state, 0);
  showBanner(MAPS[0].name.toUpperCase());
  const first = livingUnits(state, 'banner')[0];
  if (first) selectUnit(first);
}

function advanceMap() {
  for (const unit of livingUnits(state, 'banner')) {
    const healed = Math.round((unit.maxHp - unit.hp) * BETWEEN_MAPS_HEAL);
    state.carryHp[unit.cls] = Math.min(unit.maxHp, unit.hp + healed);
  }
  loadMap(state, state.mapIndex + 1);
  showBanner(MAPS[state.mapIndex].name.toUpperCase());
  sfx.turn();
  const first = livingUnits(state, 'banner')[0];
  if (first) selectUnit(first);
}

function retryMap() {
  loadMap(state, state.mapIndex);
  showBanner(MAPS[state.mapIndex].name.toUpperCase());
  const first = livingUnits(state, 'banner')[0];
  if (first) selectUnit(first);
}

// ---- input ----

function pressButton(id) {
  initAudio();
  if (id === 'start' || id === 'restart') startCampaign();
  else if (id === 'advance') advanceMap();
  else if (id === 'retry') retryMap();
  else if (id === 'endturn') endTurn();
  else if (id === 'next') nextBannerUnit();
  else if (id === 'wait') {
    const unit = unitById(state, state.selectedId);
    if (unit) { unit.ap = 0; nextBannerUnit(); }
  } else if (id === 'attack') {
    const unit = unitById(state, state.selectedId);
    if (unit) { state.mode = 'target'; state.targets = targetsInRange(state, unit); }
  } else if (id === 'ability') {
    const unit = unitById(state, state.selectedId);
    if (unit) useAbility(unit);
  }
}

function onPress(tile, point) {
  initAudio();
  const hit = state.uiButtons.find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (hit) { pressButton(hit.id); return; }
  if (state.screen !== 'battle' || state.busy || state.phase !== 'banner' || !tile) return;

  const clicked = unitAt(state, tile.col, tile.row);
  const selected = unitById(state, state.selectedId);

  // Confirming a forecast: second click on the same foe strikes.
  if (selected && clicked && state.forecast
      && state.forecast.defenderId === clicked.id
      && (state.mode === 'target' || state.mode === 'ability')) {
    const abilityId = CLASSES[selected.cls].ability;
    const opts = state.mode === 'ability'
      ? { ability: true, piercing: abilityId === 'piercing',
          splash: abilityId === 'fireball', noCounter: abilityId === 'piercing',
          label: abilityId === 'fireball' ? 'fireballs' : 'pierces' }
      : {};
    playerStrike(selected, clicked, opts);
    return;
  }

  // Mend resolves on the click — no forecast needed for a heal.
  if (selected && clicked && state.mode === 'ability'
      && CLASSES[selected.cls].ability === 'mend'
      && state.targets.some((t) => t.id === clicked.id)) {
    playerMend(selected, clicked);
    return;
  }

  // First click on a foe in range: show the forecast.
  if (selected && clicked && clicked.side === 'ash' && selected.ap > 0
      && state.targets.some((t) => t.id === clicked.id)) {
    if (state.mode === 'idle') state.mode = 'target';
    const abilityId = CLASSES[selected.cls].ability;
    const opts = state.mode === 'ability'
      ? { piercing: abilityId === 'piercing', splash: abilityId === 'fireball',
          noCounter: abilityId === 'piercing' }
      : {};
    state.forecast = forecastAttack(state, selected, clicked, opts);
    sfx.select();
    return;
  }

  if (clicked && clicked.side === 'banner') { selectUnit(clicked); return; }

  if (selected && selected.ap > 0 && state.mode !== 'target' && state.mode !== 'ability'
      && state.reachable.has(key(tile.col, tile.row))
      && !(tile.col === selected.col && tile.row === selected.row)) {
    playerMove(selected, tile.col, tile.row);
    return;
  }

  if (state.forecast || state.mode !== 'idle') { refreshSelection(); return; }
  selectUnit(null);
}

function onKey(k) {
  initAudio();
  if (k === 'Enter' || k === ' ') {
    if (state.screen === 'title') startCampaign();
    else if (state.screen === 'mapclear') advanceMap();
    else if (state.screen === 'victory') startCampaign();
    else if (state.screen === 'defeat') retryMap();
    else endTurn();
  } else if (k === 'Tab') {
    if (state.screen === 'battle' && !state.busy) nextBannerUnit();
  } else if (k === 'Escape') {
    if (state.screen === 'battle') refreshSelection();
  } else if (k === 'm' || k === 'M') {
    pushLog(state, toggleMute() ? 'Sound off.' : 'Sound on.');
  } else if (k >= '1' && k <= '5' && state.screen === 'battle' && !state.busy) {
    const squad = livingUnits(state, 'banner');
    const unit = squad[Number(k) - 1];
    if (unit) selectUnit(unit);
  }
}

attachInput(canvas, {
  onHover: (tile) => { state.hover = tile; },
  onPress,
  onCancel: () => { if (state.screen === 'battle') refreshSelection(); },
  onKey,
});

// ---- deterministic screenshot scenes (?shot=cover|battle|forecast|victory) ----

function setupShotScene(name) {
  if (name === 'cover') {
    loadMap(state, 0);
    state.screen = 'title';
    return;
  }
  if (name === 'battle') {
    loadMap(state, 1);
    state.turn = 4; state.stats.turns = 3;
    const place = (cls, col, row, hp) => {
      const u = state.units.find((x) => x.cls === cls && x.side === 'banner');
      u.col = col; u.row = row; u.px = col; u.py = row; if (hp) u.hp = hp;
      return u;
    };
    place('knight', 5, 4, 29); place('rogue', 6, 3, 25);
    place('mage', 3, 5, 21); place('cleric', 4, 6, 18);
    const archer = place('archer', 4, 1, 23); // on high ground
    const brute = state.units.find((u) => u.cls === 'brute');
    brute.col = 7; brute.row = 4; brute.px = 7; brute.py = 4; brute.hp = 31;
    const husk = state.units.find((u) => u.cls === 'husk');
    husk.col = 6; husk.row = 5; husk.px = 6; husk.py = 5; husk.hp = 12;
    pushLog(state, 'Knight strikes Slag Brute for 9.');
    pushLog(state, 'Cinder Spitter poisons Cleric.');
    selectUnit(archer);
    return;
  }
  if (name === 'forecast') {
    loadMap(state, 2);
    state.turn = 6; state.stats.turns = 5;
    const place = (cls, col, row, hp) => {
      const u = state.units.find((x) => x.cls === cls);
      u.col = col; u.row = row; u.px = col; u.py = row; if (hp) u.hp = hp;
      return u;
    };
    place('knight', 4, 4, 22); place('archer', 2, 2, 17);
    place('cleric', 3, 6, 25); place('rogue', 5, 3, 14);
    const mage = place('mage', 5, 5, 21);
    const warlord = state.units.find((u) => u.cls === 'warlord');
    warlord.hp = 41;
    pushLog(state, 'Rogue flanks The Ash Warlord for 11 (critical!).');
    pushLog(state, 'Slag Brute counters Knight for 8.');
    selectUnit(mage);
    state.mode = 'ability';
    state.targets = targetsInRange(state, mage);
    state.forecast = forecastAttack(state, mage, warlord, { splash: true });
    return;
  }
  if (name === 'victory') {
    loadMap(state, 2);
    state.stats = { kills: 22, shots: 41, hits: 34, turns: 17, mapsCleared: 3 };
    for (const u of state.units) if (u.side === 'ash') { u.dead = true; u.deathT = 2; }
    state.screen = 'victory';
  }
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) setupShotScene(shot);
else {
  loadMap(state, 0);          // backdrop for the title screen
  state.screen = 'title';
}

// ---- main loop ----

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  stepTweens(dt);
  for (const f of state.floaters) f.t += dt;
  state.floaters = state.floaters.filter((f) => f.t < 1.3);
  if (state.bannerT > 0) state.bannerT -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
  for (const u of state.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3.2);
    if (u.dead) u.deathT += dt;
  }
  render(ctx, state, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
