// Ashbanner Tactics — mouse and keyboard input.
// Translates raw events into board tiles and button presses; main.js decides
// what they mean. The canvas scales to the window, so coordinates are mapped
// back into the 1280x800 design space here.

import { BOARD_COLS, BOARD_ROWS, BOARD_X, BOARD_Y, TILE, VIEW_H, VIEW_W } from './config.js';

export function fitCanvas(canvas) {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * scale) + 'px';
  canvas.style.height = Math.floor(VIEW_H * scale) + 'px';
}

function toDesign(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW_W,
    y: (event.clientY - rect.top) / rect.height * VIEW_H,
  };
}

export function tileAtPoint(x, y) {
  const col = Math.floor((x - BOARD_X) / TILE);
  const row = Math.floor((y - BOARD_Y) / TILE);
  if (col < 0 || row < 0 || col >= BOARD_COLS || row >= BOARD_ROWS) return null;
  return { col, row };
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    const p = toDesign(canvas, event);
    handlers.onHover(tileAtPoint(p.x, p.y), p);
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toDesign(canvas, event);
    if (event.button === 2) { handlers.onCancel(); return; }
    if (event.button !== 0) return;
    handlers.onPress(tileAtPoint(p.x, p.y), p);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('keydown', (event) => {
    if (['Tab', ' ', 'ArrowUp', 'ArrowDown'].includes(event.key)) event.preventDefault();
    handlers.onKey(event.key);
  });
  window.addEventListener('resize', () => fitCanvas(canvas));
  fitCanvas(canvas);
}
