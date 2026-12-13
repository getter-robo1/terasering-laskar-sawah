// input.js — mouse and keyboard translation into game intents.
// Mouse: hover tile, click tile. Keyboard: WASD/arrows move the grid
// cursor, Enter confirms, Tab cycles units, Space ends turn, Esc cancels,
// P pauses, 1/2 pick abilities, F defend.

import { BOARD_W, BOARD_H, TILE } from './config.js';

export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = Math.floor((event.clientX - rect.left) * scaleX / TILE);
  const y = Math.floor((event.clientY - rect.top) * scaleY / TILE);
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return { x, y };
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener('mousemove', (e) => {
    const t = tileFromEvent(canvas, e);
    if (t) handlers.onHover(t.x, t.y);
  });
  canvas.addEventListener('mouseleave', () => handlers.onHoverLeave());
  canvas.addEventListener('click', (e) => {
    const t = tileFromEvent(canvas, e);
    if (t) handlers.onClickTile(t.x, t.y);
  });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    handlers.onCancel();
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    const dirs = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (dirs[k]) {
      e.preventDefault();
      handlers.onCursorMove(dirs[k][0], dirs[k][1]);
    } else if (k === 'enter') { e.preventDefault(); handlers.onConfirm(); }
    else if (k === 'tab') { e.preventDefault(); handlers.onCycleUnit(e.shiftKey ? -1 : 1); }
    else if (k === ' ') { e.preventDefault(); handlers.onEndTurn(); }
    else if (k === 'escape') handlers.onCancel();
    else if (k === 'p') handlers.onPause();
    else if (k === '1') handlers.onAbilityKey(0);
    else if (k === '2') handlers.onAbilityKey(1);
    else if (k === 'f') handlers.onDefend();
  });
}
