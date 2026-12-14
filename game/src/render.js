// Ashbanner Tactics — all canvas drawing: board, terrain, unit silhouettes,
// range overlays, HUD, forecast panel and the title / end screens.
// Readable at a glance is the goal: big shapes, team colours, honest labels.

import { BOARD_COLS, BOARD_ROWS, BOARD_X, BOARD_Y, CLASSES, PANEL_X, TILE, VIEW_H, VIEW_W } from './config.js';
import { ABILITIES } from './config.js';
import { MAPS } from './maps.js';
import { livingUnits, unitById } from './state.js';
import { effectiveRange, key, manhattan, pathTo, targetsInRange, terrainAt } from './rules.js';

export const PALETTE = {
  ink: '#17121d', panel: '#241b30', panelEdge: '#4a3a5e', parchment: '#f2e4c8',
  muted: '#b8a888', banner: '#2ec4b6', bannerDark: '#177e74', gold: '#f4b942',
  ash: '#e4572e', ashDark: '#8c2f16', move: 'rgba(64,156,255,0.34)',
  danger: 'rgba(228,64,64,0.30)', heal: '#7bd88f',
};

const tileXY = (col, row) => [BOARD_X + col * TILE, BOARD_Y + row * TILE];
const centre = (col, row) => [BOARD_X + (col + 0.5) * TILE, BOARD_Y + (row + 0.5) * TILE];

// Deterministic per-tile variation so the board looks hand-placed, not tiled.
function tileHash(col, row) {
  let h = (col * 374761393 + row * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = '600') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawTerrainTile(ctx, state, col, row, time) {
  const [x, y] = tileXY(col, row);
  const kind = state.grid[row][col];
  const v = tileHash(col, row);
  const base = ['#3d3348', '#423750', '#39304a'][Math.floor(v * 3)];
  ctx.fillStyle = base;
  ctx.fillRect(x, y, TILE, TILE);
  // scattered ash flecks
  ctx.fillStyle = 'rgba(242,228,200,0.10)';
  for (let i = 0; i < 3; i++) {
    const fx = x + tileHash(col * 3 + i, row) * TILE;
    const fy = y + tileHash(col, row * 3 + i) * TILE;
    ctx.fillRect(fx, fy, 3, 2);
  }
  if (kind === 'F') {
    for (let i = 0; i < 3; i++) {
      const tx = x + 16 + i * 20 + v * 6, ty = y + TILE - 12 - (i % 2) * 10;
      ctx.fillStyle = '#1d2b26';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 34); ctx.lineTo(tx - 11, ty); ctx.lineTo(tx + 11, ty);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2e4a3e';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 40); ctx.lineTo(tx - 8, ty - 14); ctx.lineTo(tx + 8, ty - 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(244,185,66,0.8)';
      ctx.fillRect(tx - 1, ty - 42, 2, 3); // ember tip
    }
  } else if (kind === 'H') {
    ctx.strokeStyle = 'rgba(242,228,200,0.55)';
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const cy = y + 26 + i * 18;
      ctx.beginPath();
      ctx.moveTo(x + 16, cy + 8); ctx.lineTo(x + TILE / 2, cy - 8); ctx.lineTo(x + TILE - 16, cy + 8);
      ctx.stroke();
    }
  } else if (kind === '~') {
    const glow = 0.75 + Math.sin(time * 2 + col + row * 2) * 0.25;
    ctx.fillStyle = `rgba(228,87,46,${0.85 * glow})`;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = 'rgba(255,190,80,0.85)';
    for (let i = 0; i < 3; i++) {
      const ly = y + 12 + i * 24 + Math.sin(time * 3 + col * 2 + i) * 3;
      ctx.fillRect(x + 6 + v * 20, ly, 26, 4);
    }
    ctx.fillStyle = 'rgba(60,20,10,0.55)';
    ctx.fillRect(x, y, TILE, 4); ctx.fillRect(x, y + TILE - 4, TILE, 4);
  } else if (kind === '=') {
    ctx.fillStyle = '#6b5636'; ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#82683f';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 3, y + 4 + i * 18, TILE - 6, 13);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 4; i++) { ctx.fillRect(x + 8, y + 9 + i * 18, 4, 4); ctx.fillRect(x + TILE - 12, y + 9 + i * 18, 4, 4); }
  } else if (kind === '*') {
    ctx.fillStyle = 'rgba(228,87,46,0.20)'; ctx.fillRect(x, y, TILE, TILE);
    for (let i = 0; i < 7; i++) {
      const ex = x + 8 + tileHash(col + i * 7, row) * (TILE - 16);
      const ey = y + 8 + tileHash(col, row + i * 7) * (TILE - 16);
      const flicker = 0.5 + Math.sin(time * 5 + i * 1.7 + col) * 0.5;
      ctx.fillStyle = `rgba(255,${140 + flicker * 80},40,${0.55 + flicker * 0.45})`;
      ctx.beginPath(); ctx.arc(ex, ey, 2.6 + flicker * 1.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'R') {
    ctx.fillStyle = '#57496b';
    ctx.fillRect(x + 8, y + 34, 22, 30); ctx.fillRect(x + 42, y + 22, 20, 42);
    ctx.fillStyle = '#6a5a82';
    ctx.fillRect(x + 8, y + 34, 22, 6); ctx.fillRect(x + 42, y + 22, 20, 6);
    ctx.fillRect(x + 14, y + 52, 14, 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 8, y + 34, 22, 30); ctx.strokeRect(x + 42, y + 22, 20, 42);
  }
  ctx.strokeStyle = 'rgba(10,6,16,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
}

// ---- unit silhouettes: one readable shape per class ----

function drawUnitBody(ctx, unit, cx, cy, scale, time) {
  const s = scale;
  const bob = Math.sin(time * 2.4 + unit.id * 1.3) * 1.6;
  cy += bob;
  const team = unit.side === 'banner' ? PALETTE.banner : PALETTE.ash;
  const teamDark = unit.side === 'banner' ? PALETTE.bannerDark : PALETTE.ashDark;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // ground shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 26, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 26, 21, 7, 0, 0, Math.PI * 2); ctx.stroke();

  const cloak = (w, h, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.quadraticCurveTo(w, -12, w * 0.82, h);
    ctx.quadraticCurveTo(0, h + 5, -w * 0.82, h);
    ctx.quadraticCurveTo(-w, -12, 0, -22);
    ctx.fill();
  };
  const head = (skin = '#e8c39a') => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -24, 8.5, 0, Math.PI * 2); ctx.fill();
  };

  switch (unit.cls) {
    case 'knight': {
      cloak(19, 26, '#3c5a78'); head();
      ctx.fillStyle = '#c8d2dc'; // helm
      ctx.beginPath(); ctx.arc(0, -26, 9.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-9.5, -26, 19, 4);
      ctx.fillStyle = PALETTE.gold; // plume
      ctx.beginPath(); ctx.moveTo(0, -38); ctx.quadraticCurveTo(10, -34, 8, -24);
      ctx.quadraticCurveTo(2, -30, 0, -30); ctx.fill();
      ctx.fillStyle = '#9fb4c6'; // shield
      ctx.beginPath();
      ctx.moveTo(-20, -10); ctx.lineTo(-4, -10); ctx.lineTo(-4, 12);
      ctx.quadraticCurveTo(-12, 22, -20, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = team; ctx.fillRect(-14, -8, 4, 22); ctx.fillRect(-18, -2, 12, 4);
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 4; ctx.lineCap = 'round'; // sword
      ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(24, -14); ctx.stroke();
      break;
    }
    case 'archer': {
      cloak(16, 26, '#2e5d46'); head();
      ctx.fillStyle = '#234a37'; // hood
      ctx.beginPath(); ctx.arc(0, -25, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.strokeStyle = '#a9743c'; ctx.lineWidth = 4; ctx.lineCap = 'round'; // bow
      ctx.beginPath(); ctx.arc(16, -2, 19, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(242,228,200,0.9)'; ctx.lineWidth = 1.6;
      const bx = 16 + Math.cos(1.25) * 19, by = Math.sin(1.25) * 19;
      ctx.beginPath(); ctx.moveTo(bx, -by); ctx.lineTo(4, -2); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 2.4; // arrow
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(30, -2); ctx.stroke();
      break;
    }
    case 'mage': {
      cloak(17, 26, '#5b3a8c'); head();
      ctx.fillStyle = '#4a2d75'; // tall hat
      ctx.beginPath(); ctx.moveTo(-12, -28); ctx.lineTo(3, -52); ctx.lineTo(12, -28);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-14, -30, 28, 4);
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4; ctx.lineCap = 'round'; // staff
      ctx.beginPath(); ctx.moveTo(17, 24); ctx.lineTo(20, -26); ctx.stroke();
      const glow = 0.7 + Math.sin(time * 4 + unit.id) * 0.3;
      ctx.fillStyle = `rgba(255,150,50,${glow})`;
      ctx.beginPath(); ctx.arc(20, -32, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,150,0.95)';
      ctx.beginPath(); ctx.arc(20, -32, 3.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'cleric': {
      cloak(16, 26, '#d8cdb4'); head();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3.4; // circlet
      ctx.beginPath(); ctx.arc(0, -27, 9, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = team; ctx.fillRect(-3, -8, 6, 20); ctx.fillRect(-8, -3, 16, 6); // tabard cross
      ctx.strokeStyle = '#a9743c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(17, 24); ctx.lineTo(17, -22); ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(14.5, -34, 5, 15); ctx.fillRect(10, -29.5, 14, 5);
      break;
    }
    case 'rogue': {
      cloak(15, 25, '#33313f'); head('#d9b48c');
      ctx.fillStyle = '#23212e';
      ctx.beginPath(); ctx.arc(0, -25, 10.5, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ctx.fillStyle = '#17161f'; ctx.fillRect(-8, -22, 16, 5); // mask
      ctx.strokeStyle = '#cfd8e2'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-13, 4); ctx.lineTo(-24, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(13, 4); ctx.lineTo(24, -8); ctx.stroke();
      ctx.fillStyle = team; ctx.fillRect(-2, -12, 4, 10); // sash
      break;
    }
    case 'husk': {
      cloak(17, 25, '#4a3b33');
      ctx.fillStyle = '#6e5a4a';
      ctx.beginPath(); ctx.arc(2, -20, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-3, -22, 3.4, 3.4); ctx.fillRect(4, -22, 3.4, 3.4);
      ctx.strokeStyle = '#3a2d26'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-13, -4); ctx.lineTo(-22, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(15, -4); ctx.lineTo(24, 12); ctx.stroke();
      ctx.fillStyle = 'rgba(255,140,50,0.85)';
      ctx.beginPath(); ctx.arc(0, 2, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spitter': {
      ctx.fillStyle = '#5d4030';
      ctx.beginPath(); ctx.ellipse(0, 2, 19, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a5638';
      ctx.beginPath(); ctx.ellipse(0, 10, 13, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath(); ctx.arc(0, -24, 9.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1a10';
      ctx.beginPath(); ctx.ellipse(0, -19, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,170,60,0.9)';
      ctx.beginPath(); ctx.arc(0, -19, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347'; ctx.fillRect(-6, -28, 3.4, 3.4); ctx.fillRect(3, -28, 3.4, 3.4);
      break;
    }
    case 'shade': {
      const wisp = Math.sin(time * 3 + unit.id * 2) * 3;
      ctx.fillStyle = 'rgba(38,34,58,0.92)';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.quadraticCurveTo(17, -26, 14, 4);
      ctx.quadraticCurveTo(10 + wisp, 24, 4, 14);
      ctx.quadraticCurveTo(0, 26, -5, 14);
      ctx.quadraticCurveTo(-11 - wisp, 24, -14, 4);
      ctx.quadraticCurveTo(-17, -26, 0, -34);
      ctx.fill();
      ctx.fillStyle = '#b8a6ff';
      ctx.beginPath(); ctx.arc(-4.5, -20, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -20, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(184,166,255,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-23, 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(23, 10); ctx.stroke();
      break;
    }
    case 'brute': {
      ctx.fillStyle = '#54423a';
      ctx.beginPath(); ctx.ellipse(0, 0, 24, 27, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b5546';
      ctx.beginPath(); ctx.ellipse(0, 8, 17, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,140,50,0.9)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(-3, 8); ctx.lineTo(-8, 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(3, 10); ctx.lineTo(8, 20); ctx.stroke();
      ctx.fillStyle = '#7d6653';
      ctx.beginPath(); ctx.arc(0, -26, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347'; ctx.fillRect(-6, -28, 3.6, 3.6); ctx.fillRect(3, -28, 3.6, 3.6);
      ctx.fillStyle = '#45352c';
      ctx.beginPath(); ctx.arc(-23, -12, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(23, -12, 10, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'warlord': {
      cloak(21, 27, '#3a1620'); head('#c9a37e');
      ctx.fillStyle = '#241016'; // horned crown
      ctx.beginPath();
      ctx.moveTo(-11, -30); ctx.lineTo(-19, -46); ctx.lineTo(-6, -36);
      ctx.lineTo(0, -44); ctx.lineTo(6, -36); ctx.lineTo(19, -46); ctx.lineTo(11, -30);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.ash;
      ctx.beginPath(); ctx.arc(0, -33, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5e2432'; // breastplate
      ctx.beginPath(); ctx.moveTo(-13, -14); ctx.lineTo(13, -14); ctx.lineTo(9, 14);
      ctx.lineTo(-9, 14); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.stroke();
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 5; ctx.lineCap = 'round'; // greatsword
      ctx.beginPath(); ctx.moveTo(17, 16); ctx.lineTo(27, -22); ctx.stroke();
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(23, 14); ctx.stroke();
      break;
    }
    default: cloak(16, 26, teamDark); head();
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, time) {
  const [cx, cy] = centre(unit.px, unit.py);
  const scale = unit.cls === 'brute' || unit.cls === 'warlord' ? 1.12 : 1;
  ctx.save();
  if (unit.dead) ctx.globalAlpha = Math.max(0, 1 - unit.deathT * 1.6);
  if (unit.side === 'banner' && unit.ap === 0 && state.phase === 'banner' && !unit.dead) {
    ctx.globalAlpha = 0.55;
  }
  drawUnitBody(ctx, unit, cx + unit.lungeX, cy + unit.lungeY, scale, time);
  if (unit.flash > 0) {
    ctx.globalAlpha = unit.flash * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy - 8, 26, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (unit.dead) return;

  // HP bar + number
  const w = 52, x = cx - w / 2, y = cy + 34;
  ctx.fillStyle = 'rgba(10,6,16,0.75)';
  roundRect(ctx, x - 2, y - 2, w + 4, 13, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'banner' ? PALETTE.banner : PALETTE.ash;
  if (frac <= 0.3) ctx.fillStyle = '#e44040';
  roundRect(ctx, x, y, w * frac, 9, 3); ctx.fill();
  text(ctx, `${unit.hp}`, cx, y + 4.5, 11, '#ffffff', 'center', '700');

  // AP pips for the banner, status marks for everyone
  if (unit.side === 'banner' && state.phase === 'banner') {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < unit.ap ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(cx - 8 + i * 16, cy - 46, 4.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (unit.poison > 0) text(ctx, '☠', cx + 24, cy - 38, 15, '#9be15d', 'center');
  if (unit.braced) text(ctx, '⛨', cx - 24, cy - 38, 15, PALETTE.gold, 'center');
  if (unit.veiled) text(ctx, '≋', cx - 24, cy - 38, 16, '#b8a6ff', 'center');
}

// ---- overlays: movement, attack range, targets, hover path ----

function drawOverlays(ctx, state, time) {
  const selected = unitById(state, state.selectedId);
  if (!selected || selected.dead || state.phase !== 'banner') return;

  if (state.mode === 'move' || state.mode === 'idle') {
    for (const tile of state.reachable.values()) {
      if (tile.col === selected.col && tile.row === selected.row) continue;
      const [x, y] = tileXY(tile.col, tile.row);
      ctx.fillStyle = PALETTE.move;
      roundRect(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 8); ctx.fill();
    }
  }
  // attack-range ring around the selected unit, always visible when selected
  const [min, max] = effectiveRange(state, selected);
  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      const d = Math.abs(col - selected.col) + Math.abs(row - selected.row);
      if (d < min || d > max) continue;
      const [x, y] = tileXY(col, row);
      ctx.strokeStyle = 'rgba(228,64,64,0.5)';
      ctx.lineWidth = 2;
      roundRect(ctx, x + 5, y + 5, TILE - 10, TILE - 10, 8); ctx.stroke();
    }
  }
  // target markers
  for (const target of state.targets) {
    const [cx, cy] = centre(target.col, target.row);
    const pulse = 1 + Math.sin(time * 6) * 0.08;
    ctx.strokeStyle = target.side === 'ash' ? '#ff5a3c' : PALETTE.heal;
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 30 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 44 * pulse); ctx.lineTo(cx - 7, cy - 56 * pulse); ctx.lineTo(cx + 7, cy - 56 * pulse);
    ctx.closePath(); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
  }
  // hover path preview
  if (state.hover && state.reachable.has(key(state.hover.col, state.hover.row))
      && (state.mode === 'move' || state.mode === 'idle')) {
    const path = pathTo(state.reachable, state.hover.col, state.hover.row);
    if (path.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([2, 9]);
      ctx.beginPath();
      path.forEach((p, i) => {
        const [cx, cy] = centre(p.col, p.row);
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke(); ctx.setLineDash([]);
      const [hx, hy] = tileXY(state.hover.col, state.hover.row);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      roundRect(ctx, hx + 3, hy + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
    }
  }
  // selected ring
  const [sx, sy] = centre(selected.px, selected.py);
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.ellipse(sx, sy + 26, 27, 10, 0, 0, Math.PI * 2); ctx.stroke();
}

// ---- top bar: map, turn, phase, turn order ----

function drawTopBar(ctx, state) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, VIEW_W, 80);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, 80, VIEW_W, 2);
  text(ctx, 'ASHBANNER', 24, 28, 25, PALETTE.parchment, 'left', '700');
  text(ctx, 'T A C T I C S', 24, 56, 13, PALETTE.gold, 'left', '700');
  const map = MAPS[state.mapIndex];
  text(ctx, map.name, 250, 28, 21, PALETTE.parchment, 'left', '700');
  text(ctx, map.objective, 250, 56, 14.5, PALETTE.muted, 'left', '400');

  const phaseLabel = state.phase === 'banner' ? 'YOUR TURN' : 'ENEMY TURN';
  const phaseColour = state.phase === 'banner' ? PALETTE.bannerDark : PALETTE.ashDark;
  roundRect(ctx, 700, 14, 168, 52, 10);
  ctx.fillStyle = phaseColour; ctx.fill();
  text(ctx, phaseLabel, 784, 34, 19, '#ffffff', 'center', '700');
  text(ctx, `Turn ${state.turn}`, 784, 56, 13.5, 'rgba(255,255,255,0.85)', 'center');

  // turn order chips: banner squad, then the ash host
  text(ctx, 'TURN ORDER', 892, 20, 11, PALETTE.muted, 'left', '700');
  const order = [...livingUnits(state, 'banner'), ...livingUnits(state, 'ash')];
  order.slice(0, 13).forEach((unit, i) => {
    const x = 892 + i * 29, y = 34;
    const active = state.phase === unit.side;
    ctx.fillStyle = unit.side === 'banner' ? PALETTE.bannerDark : PALETTE.ashDark;
    if (!active) ctx.globalAlpha = 0.45;
    roundRect(ctx, x, y, 25, 30, 6); ctx.fill();
    ctx.globalAlpha = 1;
    if (unit.id === state.selectedId) {
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.6;
      roundRect(ctx, x, y, 25, 30, 6); ctx.stroke();
    }
    text(ctx, CLASSES[unit.cls].glyph.toUpperCase(), x + 12.5, y + 15, 15, '#ffffff', 'center', '700');
  });
}

// ---- side panel ----

function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const disabled = !!opts.disabled;
  ctx.fillStyle = disabled ? '#3a3049' : (opts.colour || '#4a3a5e');
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = disabled ? '#55496b' : PALETTE.gold;
  ctx.lineWidth = opts.strong ? 2.6 : 1.6;
  roundRect(ctx, x, y, w, h, 9); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2, opts.size || 16.5,
       disabled ? '#8d7fa8' : '#ffffff', 'center', '700');
  if (!disabled) state.uiButtons.push({ id, x, y, w, h });
}

function wrapText(ctx, str, x, y, maxWidth, size, colour, lineHeight = 19) {
  ctx.font = `400 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      text(ctx, line.trim(), x, ly, size, colour, 'left', '400');
      line = ''; ly += lineHeight;
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, ly, size, colour, 'left', '400');
  return ly + lineHeight;
}

function drawUnitCard(ctx, state, unit, y) {
  const cls = CLASSES[unit.cls];
  const x = PANEL_X;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  roundRect(ctx, x, y, 344, 148, 12); ctx.fill();
  ctx.strokeStyle = unit.side === 'banner' ? PALETTE.banner : PALETTE.ash;
  ctx.lineWidth = 2; roundRect(ctx, x, y, 344, 148, 12); ctx.stroke();
  drawUnitBody(ctx, unit, x + 44, y + 58, 0.92, 0);
  text(ctx, cls.name, x + 88, y + 26, 21, PALETTE.parchment, 'left', '700');
  text(ctx, unit.side === 'banner' ? 'Banner squad' : 'Ash host', x + 88, y + 50, 13.5,
       unit.side === 'banner' ? PALETTE.banner : PALETTE.ash, 'left', '700');
  // hp bar
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(ctx, x + 88, y + 62, 232, 16, 5); ctx.fill();
  ctx.fillStyle = unit.hp / unit.maxHp <= 0.3 ? '#e44040'
    : unit.side === 'banner' ? PALETTE.banner : PALETTE.ash;
  roundRect(ctx, x + 88, y + 62, 232 * Math.max(0, unit.hp / unit.maxHp), 16, 5); ctx.fill();
  text(ctx, `${unit.hp} / ${unit.maxHp} HP`, x + 204, y + 70, 13, '#ffffff', 'center', '700');
  const [min, max] = effectiveRange(state, unit);
  const rangeLabel = min === max ? `${min}` : `${min}–${max}`;
  text(ctx, `Move ${cls.move}    Range ${rangeLabel}    Damage ${cls.damage}    Defense ${cls.defense}`,
       x + 20, y + 102, 15.5, PALETTE.parchment, 'left', '600');
  const status = [
    unit.poison > 0 ? `poisoned (${unit.poison})` : '',
    unit.braced ? 'braced' : '', unit.veiled ? 'veiled' : '',
    unit.side === 'banner' ? `${unit.ap} AP left` : '',
  ].filter(Boolean).join(' · ');
  if (status) text(ctx, status, x + 20, y + 126, 13.5, PALETTE.gold, 'left', '600');
  return y + 160;
}

function drawForecast(ctx, state, y) {
  const f = state.forecast;
  const attacker = unitById(state, f.attackerId);
  const defender = unitById(state, f.defenderId);
  if (!attacker || !defender) return y;
  const x = PANEL_X;
  ctx.fillStyle = 'rgba(228,64,64,0.10)';
  roundRect(ctx, x, y, 344, f.counter ? 168 : 128, 12); ctx.fill();
  ctx.strokeStyle = '#e44040'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, 344, f.counter ? 168 : 128, 12); ctx.stroke();
  text(ctx, 'COMBAT FORECAST', x + 172, y + 20, 14, '#ff8a75', 'center', '700');
  text(ctx, `${CLASSES[attacker.cls].name}  →  ${CLASSES[defender.cls].name}`,
       x + 172, y + 46, 18.5, PALETTE.parchment, 'center', '700');
  text(ctx, `Hit ${f.hit}%`, x + 86, y + 78, 19, '#ffffff', 'center', '700');
  text(ctx, `Damage ${f.dmgMin}–${f.dmgMax}`, x + 218, y + 78, 19, '#ffffff', 'center', '700');
  text(ctx, `Crit ${f.crit}% (${f.critDamage})`, x + 86, y + 104, 14.5, PALETTE.gold, 'center');
  text(ctx, f.lethal ? '⚠ may kill' : `foe HP ${defender.hp}`,
       x + 218, y + 104, 14.5, f.lethal ? '#ff5a3c' : PALETTE.muted, 'center', '700');
  if (f.notes.length) {
    text(ctx, f.notes.join(' · '), x + 172, y + 124, 12.5, PALETTE.muted, 'center', '400');
  }
  let next = y + 132;
  if (f.counter) {
    text(ctx, `Counter: hit ${f.counter.hit}% · damage ${f.counter.dmgMin}–${f.counter.dmgMax}`,
         x + 172, y + 148, 14.5, '#ffb59d', 'center', '600');
    next = y + 172;
  }
  text(ctx, 'Click the target again to strike · right-click to cancel',
       x + 172, next + 4, 12.5, PALETTE.muted, 'center', '400');
  return next + 22;
}

function drawPanel(ctx, state) {
  const x = PANEL_X;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(PANEL_X - 12, 82, VIEW_W - PANEL_X + 12, VIEW_H - 82);
  let y = 100;
  const selected = unitById(state, state.selectedId);
  const hovered = state.hover ? state.units.find((u) =>
    !u.dead && u.col === state.hover.col && u.row === state.hover.row) : null;
  const cardUnit = selected || hovered;

  if (state.forecast) y = drawForecast(ctx, state, y);
  else if (cardUnit) {
    y = drawUnitCard(ctx, state, cardUnit, y);
    y = wrapText(ctx, CLASSES[cardUnit.cls].role, x + 4, y + 2, 336, 14, PALETTE.muted) + 4;
  } else {
    text(ctx, 'Select a unit', x + 4, y + 16, 20, PALETTE.parchment, 'left', '700');
    y = wrapText(ctx, 'Blue tiles are movement. Red outlines are weapon range. ' +
      'Each banner has 2 AP: move, attack, use an ability — in any order.',
      x + 4, y + 46, 336, 14.5, PALETTE.muted) + 8;
  }

  // action buttons for the selected banner unit
  if (selected && selected.side === 'banner' && state.phase === 'banner' && !state.busy) {
    const ability = ABILITIES[CLASSES[selected.cls].ability];
    const canAttack = selected.ap > 0 && targetsInRange(state, selected).length > 0;
    const cd = selected.cooldown;
    button(ctx, state, 'attack', x, y, 166, 46,
      state.mode === 'target' ? '⚔ Pick target…' : '⚔ Attack',
      { disabled: !canAttack, colour: '#7a2d1a' });
    button(ctx, state, 'ability', x + 178, y, 166, 46,
      cd > 0 ? `${ability.name} (${cd})` : `✦ ${ability.name}`,
      { disabled: selected.ap === 0 || cd > 0, colour: '#3d2d63' });
    y += 56;
    y = wrapText(ctx, ability.blurb, x + 4, y + 2, 336, 13, PALETTE.muted, 17) + 2;
    button(ctx, state, 'wait', x, y, 166, 40, 'Wait', { disabled: selected.ap === 0 });
    button(ctx, state, 'next', x + 178, y, 166, 40, 'Next unit ▸');
    y += 52;
  }

  // battle log
  text(ctx, 'BATTLE LOG', x + 4, y + 8, 12, PALETTE.muted, 'left', '700');
  y += 28;
  for (const line of state.log.slice(0, 5)) {
    y = wrapText(ctx, '• ' + line, x + 4, y, 336, 13.5, '#d9cbae', 17) + 1;
    if (y > VIEW_H - 150) break;
  }

  button(ctx, state, 'endturn', x, VIEW_H - 118, 344, 54,
    state.phase === 'banner' ? 'END TURN  ⏎' : 'Enemy is moving…',
    { disabled: state.phase !== 'banner' || state.busy, colour: PALETTE.bannerDark,
      strong: true, size: 19 });
  text(ctx, 'Click unit · click blue tile to move · click foe to attack',
       x + 172, VIEW_H - 44, 12.5, PALETTE.muted, 'center', '400');
  text(ctx, 'Tab next unit · Esc cancel · M mute',
       x + 172, VIEW_H - 24, 12.5, PALETTE.muted, 'center', '400');
}

// ---- screens ----

function drawTitle(ctx, state, time) {
  // the first map as a living backdrop
  for (let row = 0; row < BOARD_ROWS; row++)
    for (let col = 0; col < BOARD_COLS; col++) drawTerrainTile(ctx, state, col, row, time);
  for (const unit of state.units) drawUnit(ctx, state, unit, time);
  const grad = ctx.createLinearGradient(0, 0, VIEW_W, 0);
  grad.addColorStop(0, 'rgba(16,10,24,0.88)');
  grad.addColorStop(0.62, 'rgba(16,10,24,0.72)');
  grad.addColorStop(1, 'rgba(16,10,24,0.35)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  text(ctx, 'ASHBANNER', 70, 150, 92, PALETTE.parchment, 'left', '700');
  text(ctx, 'T A C T I C S', 74, 212, 34, PALETTE.gold, 'left', '700');
  ctx.fillStyle = PALETTE.ash; ctx.fillRect(74, 240, 420, 4);
  wrapText(ctx, 'The vale burned, and the ash learned to march. Lead five banners ' +
    'across three battlefields — hold the bridge, survive the Cinderwood, ' +
    'and put out the Warlord who lit the fire.',
    74, 278, 560, 19, '#e6d9bd', 27);

  const how = [
    ['Move & strike', 'Blue tiles move, red outlines are weapon range. 2 AP per unit, any order.'],
    ['Read the forecast', 'Every attack shows hit %, damage and the counter before you commit.'],
    ['Use the ground', 'Forests hide you, high ground extends bows, ruins mend, embers burn.'],
    ['Combine abilities', 'Shieldwall, piercing shots, fireballs, mends and smoke veils.'],
  ];
  let y = 372;
  for (const [head, body] of how) {
    text(ctx, '✦ ' + head, 74, y, 17.5, PALETTE.banner, 'left', '700');
    y = wrapText(ctx, body, 96, y + 24, 540, 15, PALETTE.muted, 20) + 10;
  }
  button(ctx, state, 'start', 74, VIEW_H - 108, 300, 62, '⚔  RAISE THE BANNER',
    { colour: PALETTE.ashDark, strong: true, size: 20 });
  text(ctx, 'Keyboard + mouse · 3 maps · one squad, wounds carry over',
       74, VIEW_H - 26, 14, PALETTE.muted, 'left', '400');

  // squad showcase on the right
  const showcase = ['knight', 'archer', 'mage', 'cleric', 'rogue'];
  showcase.forEach((cls, i) => {
    const unit = { id: 900 + i, cls, side: 'banner' };
    drawUnitBody(ctx, unit, 1010, 150 + i * 128, 1.25, time);
    text(ctx, CLASSES[cls].name, 1062, 138 + i * 128, 19, PALETTE.parchment, 'left', '700');
    wrapText(ctx, CLASSES[cls].role, 1062, 162 + i * 128, 205, 12.5, PALETTE.muted, 16);
  });
}

function drawEndScreen(ctx, state, time) {
  for (let row = 0; row < BOARD_ROWS; row++)
    for (let col = 0; col < BOARD_COLS; col++) drawTerrainTile(ctx, state, col, row, time);
  for (const unit of state.units) if (!unit.dead) drawUnit(ctx, state, unit, time);
  ctx.fillStyle = 'rgba(14,9,20,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const victory = state.screen === 'victory';
  const cleared = state.screen === 'mapclear';
  const title = victory ? 'THE FIRE GOES OUT' : cleared ? 'FIELD HELD' : 'THE BANNER FALLS';
  const sub = victory
    ? 'The Warlord is ash, and ash is only ash. The vale can grow again.'
    : cleared
      ? `${MAPS[state.mapIndex].name} is yours. The squad binds its wounds and marches on.`
      : 'The ash closes over the field. Raise the banner and try the map again.';
  text(ctx, title, VIEW_W / 2, 210, 64, victory || cleared ? PALETTE.gold : '#ff8a75', 'center', '700');
  wrapText(ctx, sub, VIEW_W / 2 - 330, 272, 660, 19, '#e6d9bd', 27);

  const accuracy = state.stats.shots ? Math.round(state.stats.hits / state.stats.shots * 100) : 100;
  const rows = [
    ['Maps cleared', `${state.stats.mapsCleared} / 3`],
    ['Ash destroyed', `${state.stats.kills}`],
    ['Turns taken', `${state.stats.turns}`],
    ['Strike accuracy', `${accuracy}%`],
    ['Banner standing', `${livingUnits(state, 'banner').length} / 5`],
  ];
  let y = 360;
  for (const [label, value] of rows) {
    text(ctx, label, VIEW_W / 2 - 190, y, 19, PALETTE.muted, 'left', '400');
    text(ctx, value, VIEW_W / 2 + 190, y, 21, PALETTE.parchment, 'right', '700');
    y += 40;
  }
  const label = victory ? '⚔  PLAY AGAIN' : cleared ? 'MARCH ON  ▸' : '↻  RETRY THE MAP';
  button(ctx, state, victory ? 'restart' : cleared ? 'advance' : 'retry',
    VIEW_W / 2 - 170, y + 26, 340, 60, label,
    { colour: PALETTE.ashDark, strong: true, size: 20 });
}

// ---- frame ----

export function render(ctx, state, time) {
  state.uiButtons = [];
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 10,
                  (Math.random() - 0.5) * state.shake * 10);
  }

  if (state.screen === 'title') { drawTitle(ctx, state, time); ctx.restore(); return; }
  if (state.screen !== 'battle') { drawEndScreen(ctx, state, time); ctx.restore(); return; }

  for (let row = 0; row < BOARD_ROWS; row++)
    for (let col = 0; col < BOARD_COLS; col++) drawTerrainTile(ctx, state, col, row, time);
  drawOverlays(ctx, state, time);
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit, time);

  // hovered terrain label
  if (state.hover && !state.busy) {
    const terrain = terrainAt(state, state.hover.col, state.hover.row);
    const [hx, hy] = tileXY(state.hover.col, state.hover.row);
    ctx.fillStyle = 'rgba(16,10,24,0.88)';
    const label = `${terrain.name} — ${terrain.blurb}`;
    ctx.font = '600 13.5px Georgia, serif';
    const w = Math.min(430, ctx.measureText(label).width + 22);
    roundRect(ctx, Math.max(BOARD_X, Math.min(hx, BOARD_X + BOARD_COLS * TILE - w)),
      hy > BOARD_Y + 70 ? hy - 34 : hy + TILE + 6, w, 27, 7);
    ctx.fill();
    text(ctx, label, Math.max(BOARD_X, Math.min(hx, BOARD_X + BOARD_COLS * TILE - w)) + 11,
      (hy > BOARD_Y + 70 ? hy - 34 : hy + TILE + 6) + 13.5, 13.5, PALETTE.parchment, 'left', '600');
  }

  // floating combat text
  for (const f of state.floaters) {
    const [fx, fy] = centre(f.col, f.row);
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.25);
    text(ctx, f.text, fx, fy - 52 - f.t * 34, f.big ? 30 : 21, f.colour, 'center', '700');
    ctx.globalAlpha = 1;
  }

  drawTopBar(ctx, state);
  drawPanel(ctx, state);

  if (state.bannerT > 0) {
    ctx.globalAlpha = Math.min(1, state.bannerT * 2.2);
    ctx.fillStyle = 'rgba(14,9,20,0.72)';
    ctx.fillRect(0, 330, BOARD_X + BOARD_COLS * TILE, 96);
    text(ctx, state.bannerText, (BOARD_X + BOARD_COLS * TILE) / 2, 378, 44,
      state.phase === 'banner' ? PALETTE.banner : '#ff8a75', 'center', '700');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
