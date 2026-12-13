// render-board.js — canvas painting of the terraced board: 7 terrain kinds
// with patterns and labels, translucent move/attack overlays that never
// hide the board, 11 distinct unit silhouettes, HP bars with numbers,
// status chips, weather streaks and floating damage numbers.

import { BOARD_W, BOARD_H, TILE, STATUSES } from './config.js';
import { terrainAt, terrainCharAt } from './terrain.js';
import { statusList } from './units.js';

function hash(x, y) { return ((x * 73856093) ^ (y * 19349663)) >>> 0; }

export function drawBoard(ctx, state, ui) {
  ctx.save();
  if (ui.shake > 0) {
    ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  }
  drawTerrain(ctx, state);
  drawOverlays(ctx, state, ui);
  drawLumbung(ctx, state);
  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, state, ui, u);
  drawWeatherFx(ctx, state, ui);
  drawFloaters(ctx, ui);
  ctx.restore();
}

function drawTerrain(ctx, state) {
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const t = terrainAt(state.map, x, y);
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = (x + y) % 2 === 0 ? t.color : t.color2;
      ctx.fillRect(px, py, TILE, TILE);
      drawTerrainPattern(ctx, t.id, px, py, x, y);
      ctx.strokeStyle = 'rgba(18,53,36,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      // Terrain code in the corner so the board explains itself.
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(10,30,20,0.55)';
      ctx.fillText(t.short, px + 3, py + 11);
      if (t.height > 0 && t.id !== 'lumbung') {
        ctx.fillStyle = 'rgba(255,244,200,0.9)';
        ctx.font = '900 11px system-ui, sans-serif';
        ctx.fillText('▲'.repeat(t.height), px + TILE - 4 - t.height * 11, py + 13);
      }
    }
  }
}

function drawTerrainPattern(ctx, id, px, py, x, y) {
  const h = hash(x, y);
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, TILE, TILE); ctx.clip();
  if (id === 'sawah') {
    ctx.strokeStyle = 'rgba(190,240,255,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const yy = py + 14 + i * 18 + (h >> i) % 5;
      ctx.beginPath(); ctx.moveTo(px + 6, yy);
      ctx.quadraticCurveTo(px + 32, yy - 5, px + 58, yy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(220,255,170,0.85)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const sx = px + 10 + ((h >> (i * 3)) % 44), sy = py + 44 + ((h >> i) % 12);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy - 9);
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 3, sy - 10); ctx.stroke();
    }
  } else if (id === 'pematang') {
    ctx.fillStyle = 'rgba(120,84,30,0.35)';
    ctx.fillRect(px, py + 26, TILE, 14);
    ctx.strokeStyle = 'rgba(90,140,50,0.9)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const sx = px + 6 + i * 11;
      ctx.beginPath(); ctx.moveTo(sx, py + 28); ctx.lineTo(sx + 2, py + 18); ctx.stroke();
    }
  } else if (id === 'teras') {
    ctx.strokeStyle = 'rgba(255,230,150,0.75)'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 32, py + 70, 22 + i * 15, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,220,0.25)';
    ctx.fillRect(px, py, TILE, 8);
  } else if (id === 'irigasi') {
    ctx.strokeStyle = 'rgba(220,250,255,0.85)'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const yy = py + 16 + i * 17;
      ctx.beginPath(); ctx.moveTo(px + 4, yy);
      ctx.bezierCurveTo(px + 20, yy - 7, px + 42, yy + 7, px + 60, yy); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillText('››', px + 24, py + 58);
  } else if (id === 'bambu') {
    for (let i = 0; i < 5; i++) {
      const bx = px + 8 + i * 13 + ((h >> i) % 4);
      ctx.fillStyle = i % 2 ? '#3f9e5f' : '#57b96e';
      ctx.fillRect(bx, py + 4, 6, TILE - 8);
      ctx.fillStyle = 'rgba(20,70,35,0.8)';
      ctx.fillRect(bx, py + 20, 6, 3); ctx.fillRect(bx, py + 42, 6, 3);
      ctx.strokeStyle = 'rgba(160,230,140,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx + 3, py + 10); ctx.lineTo(bx + 12, py + 2);
      ctx.moveTo(bx + 3, py + 16); ctx.lineTo(bx - 6, py + 8); ctx.stroke();
    }
  } else if (id === 'lumpur') {
    ctx.fillStyle = 'rgba(70,45,20,0.45)';
    for (let i = 0; i < 4; i++) {
      const bx = px + 12 + ((h >> (i * 4)) % 40), by = py + 14 + ((h >> (i * 2)) % 36);
      ctx.beginPath(); ctx.ellipse(bx, by, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(200,160,110,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px + 22, py + 24, 6, 0, Math.PI * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + 44, py + 44, 8, 0, Math.PI * 1.4); ctx.stroke();
  } else if (id === 'jalan') {
    ctx.fillStyle = 'rgba(120,105,80,0.55)';
    for (let i = 0; i < 5; i++) {
      const bx = px + 8 + ((h >> (i * 3)) % 46), by = py + 10 + ((h >> (i * 5)) % 44);
      ctx.beginPath(); ctx.ellipse(bx, by, 8, 5, (h >> i) % 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function tileRect(ctx, t, fill, stroke, inset = 2) {
  ctx.fillStyle = fill;
  ctx.fillRect(t.x * TILE + inset, t.y * TILE + inset, TILE - inset * 2, TILE - inset * 2);
  if (stroke) {
    ctx.strokeStyle = stroke; ctx.lineWidth = 2;
    ctx.strokeRect(t.x * TILE + inset, t.y * TILE + inset, TILE - inset * 2, TILE - inset * 2);
  }
}

function drawOverlays(ctx, state, ui) {
  // Movement (blue) first, then the attack band (red) on top so both
  // ranges stay readable where they overlap, then the ability shape.
  for (const t of ui.moveTiles || []) {
    tileRect(ctx, t, 'rgba(40,130,255,0.34)', 'rgba(140,200,255,0.9)', 2);
    ctx.fillStyle = '#eaf6ff';
    ctx.beginPath();
    ctx.arc(t.x * TILE + 32, t.y * TILE + 32, 5, 0, Math.PI * 2); ctx.fill();
    if (t.cost) {
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(t.cost), t.x * TILE + 50, t.y * TILE + 58);
    }
  }
  for (const t of ui.attackTiles || []) {
    tileRect(ctx, t, 'rgba(232,60,40,0.10)', 'rgba(255,70,50,0.75)', 6);
  }
  for (const t of ui.shapeTiles || []) {
    tileRect(ctx, t, 'rgba(255,120,0,0.52)', 'rgba(255,220,90,1)', 1);
  }
  // Path preview to the hovered movement tile.
  if (ui.hoverPath && ui.hoverPath.length) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([8, 6]);
    ctx.beginPath();
    const active = state.units.find((u) => u.id === state.activeId);
    if (active) ctx.moveTo(active.px * TILE + 32, active.py * TILE + 32);
    for (const p of ui.hoverPath) ctx.lineTo(p.x * TILE + 32, p.y * TILE + 32);
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (ui.hover) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(ui.hover.x * TILE + 1.5, ui.hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  if (ui.cursor && state.phase === 'battle') {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3; ctx.setLineDash([7, 5]);
    ctx.strokeRect(ui.cursor.x * TILE + 4, ui.cursor.y * TILE + 4, TILE - 8, TILE - 8);
    ctx.setLineDash([]);
  }
  if (ui.forecastTargetId) {
    const t = state.units.find((u) => u.id === ui.forecastTargetId);
    if (t) {
      const px = t.px * TILE, py = t.py * TILE;
      ctx.strokeStyle = '#ff2e2e'; ctx.lineWidth = 4;
      for (const [cx, cy, dx, dy] of [[4, 4, 1, 1], [60, 4, -1, 1], [4, 60, 1, -1], [60, 60, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(px + cx + dx * 14, py + cy);
        ctx.lineTo(px + cx, py + cy);
        ctx.lineTo(px + cx, py + cy + dy * 14);
        ctx.stroke();
      }
    }
  }
}

function drawLumbung(ctx, state) {
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
    if (terrainCharAt(state.map, x, y) !== 'L') continue;
    const px = x * TILE, py = y * TILE;
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(px + 12, py + 26, 40, 32); // hut body on stilts
    ctx.fillRect(px + 16, py + 56, 5, 8); ctx.fillRect(px + 43, py + 56, 5, 8);
    ctx.fillStyle = '#5d3a17';
    ctx.beginPath(); // steep thatch roof
    ctx.moveTo(px + 4, py + 28); ctx.lineTo(px + 32, py + 2); ctx.lineTo(px + 60, py + 28);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(240,200,110,0.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 12 + i * 4, py + 24 - i * 5);
      ctx.lineTo(px + 52 - i * 4, py + 24 - i * 5);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(px + 26, py + 38, 12, 14); // glowing door
    // Lumbung HP bar
    const frac = Math.max(0, state.lumbungHp / state.lumbungMax);
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(px + 4, py + 58, 56, 6);
    ctx.fillStyle = frac > 0.4 ? '#ffd94d' : '#ff5040';
    ctx.fillRect(px + 5, py + 59, 54 * frac, 4);
  }
}

// ---- unit silhouettes -------------------------------------------------
function drawUnit(ctx, state, ui, u) {
  const cx = u.px * TILE + 32 + u.lunge * u.lungeDir.x * 14;
  const cy = u.py * TILE + 36 + u.lunge * u.lungeDir.y * 14;
  const isActive = u.id === state.activeId && state.phase === 'battle';
  const isSelected = u.id === ui.selectedId;
  // Ground ring: teal heroes, red pests; gold pulse for the active unit.
  ctx.beginPath();
  ctx.ellipse(cx, cy + 20, 24, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = u.side === 'hero' ? 'rgba(20,180,160,0.85)' : 'rgba(220,50,50,0.85)';
  ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
  if (isActive) {
    const pulse = 3 + Math.sin(ui.time / 180) * 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 27 + pulse, 11 + pulse / 2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 4; ctx.stroke();
  }
  if (isSelected && !isActive) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 27, 11, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(u.facing, 1);
  if (u.flash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(ui.time / 40));
  SILHOUETTES[u.kind](ctx, u);
  ctx.restore();

  // HP bar with the number inside — readable even when shrunk.
  const bw = 52, bx = cx - bw / 2, by = cy - 40;
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 14);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.side === 'hero' ? '#35d465' : '#ff5040';
  if (frac < 0.3) ctx.fillStyle = '#ffb020';
  ctx.fillRect(bx, by, bw * frac, 12);
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${Math.max(0, u.hp)}/${u.maxHp}`, cx, by + 10);
  ctx.textAlign = 'left';
  // Name label under the ring.
  ctx.font = '800 11px system-ui, sans-serif';
  const label = u.side === 'hero' ? u.name : u.className.replace(' Raksasa', '').replace(' Serbu', '').replace(' Hutan', '').replace(' Pencuri', '');
  const tw = ctx.measureText(label).width + 10;
  ctx.fillStyle = 'rgba(8,26,18,0.82)';
  ctx.beginPath(); ctx.roundRect(cx - tw / 2, cy + 26, tw, 15, 7); ctx.fill();
  ctx.fillStyle = u.boss ? '#ffb3cd' : '#fff6dd';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + 37);
  ctx.textAlign = 'left';
  // Status chips above the HP bar.
  const statuses = statusList(u);
  statuses.slice(0, 3).forEach((s, i) => {
    const sx = cx - (statuses.length * 18) / 2 + i * 18;
    ctx.fillStyle = STATUSES[s].color;
    ctx.beginPath(); ctx.roundRect(sx, by - 17, 17, 15, 4); ctx.fill();
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(STATUSES[s].icon, sx + 2, by - 5);
  });
  if (u.side === 'hero' && u.level > 1) {
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('★' + u.level, cx + 20, by + 2);
  }
}

function body(ctx, u, w = 15, h = 20) {
  ctx.fillStyle = u.color;
  ctx.strokeStyle = 'rgba(10,25,18,0.85)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-w, -h, w * 2, h + 16, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f2c894'; // face
  ctx.beginPath(); ctx.arc(0, -h - 4, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

const SILHOUETTES = {
  penggarap(ctx, u) {
    body(ctx, u);
    ctx.fillStyle = '#e8c96a'; // conical farmer hat
    ctx.strokeStyle = 'rgba(10,25,18,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-19, -26); ctx.lineTo(0, -42); ctx.lineTo(19, -26);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 4; // spear
    ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(26, -30); ctx.stroke();
    ctx.fillStyle = '#dfe6ea';
    ctx.beginPath(); ctx.moveTo(26, -40); ctx.lineTo(21, -27); ctx.lineTo(31, -27);
    ctx.closePath(); ctx.fill();
  },
  pemanah(ctx, u) {
    body(ctx, u);
    ctx.fillStyle = '#3d6b22'; // headband
    ctx.fillRect(-10, -36, 20, 7);
    ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 4; // big bow
    ctx.beginPath(); ctx.arc(16, -8, 24, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#f5f0dc'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16 + 24 * Math.cos(-1.25), -8 + 24 * Math.sin(-1.25));
    ctx.lineTo(16 + 24 * Math.cos(1.25), -8 + 24 * Math.sin(1.25));
    ctx.stroke();
    ctx.strokeStyle = '#dfe6ea'; ctx.lineWidth = 3; // arrow
    ctx.beginPath(); ctx.moveTo(2, -8); ctx.lineTo(34, -8); ctx.stroke();
  },
  dukun(ctx, u) {
    body(ctx, u, 16, 22);
    ctx.fillStyle = '#eaf7ff'; // white hair bun
    ctx.beginPath(); ctx.arc(-6, -38, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d3a17'; ctx.lineWidth = 4; // rain staff
    ctx.beginPath(); ctx.moveTo(15, 18); ctx.lineTo(19, -34); ctx.stroke();
    ctx.fillStyle = '#54c8e8'; // water orb
    ctx.beginPath(); ctx.arc(19, -40, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,25,18,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#bdefff'; // droplets
    for (const [dx, dy] of [[8, -30], [28, -28], [19, -22]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 3, 0, Math.PI * 2); ctx.fill();
    }
  },
  kerbau(ctx, u) {
    // Buffalo: huge body, horns, ring nose. The tank reads at a glance.
    ctx.fillStyle = '#6e5546';
    ctx.strokeStyle = 'rgba(10,25,18,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-24, -16, 46, 32, 13); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#57443a';
    ctx.beginPath(); ctx.roundRect(12, -22, 20, 26, 8); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 5; // sweeping horns
    ctx.beginPath(); ctx.arc(16, -24, 13, Math.PI * 0.9, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(28, -24, 11, Math.PI * 1.1, Math.PI * 2.05); ctx.stroke();
    ctx.fillStyle = '#2b1d14'; // eyes + nostrils
    ctx.beginPath(); ctx.arc(24, -12, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, 0, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3; // nose ring
    ctx.beginPath(); ctx.arc(29, 6, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = u.color; // keeper riding with a scarf
    ctx.beginPath(); ctx.arc(-8, -28, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2c894';
    ctx.beginPath(); ctx.arc(-8, -30, 6.5, 0, Math.PI * 2); ctx.fill();
  },
  penari(ctx, u) {
    body(ctx, u, 13, 19);
    ctx.fillStyle = '#ff7a2e'; // flame hair
    ctx.strokeStyle = 'rgba(90,20,0,0.8)'; ctx.lineWidth = 2;
    for (const [dx, h] of [[-9, 20], [0, 27], [9, 20]]) {
      ctx.beginPath();
      ctx.moveTo(dx - 6, -30);
      ctx.quadraticCurveTo(dx - 7, -30 - h * 0.6, dx, -30 - h);
      ctx.quadraticCurveTo(dx + 7, -30 - h * 0.6, dx + 6, -30);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#ffb020'; // fire fan
    ctx.beginPath();
    ctx.moveTo(10, 2); ctx.arc(10, 2, 24, -1.1, 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c23c1e'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(10, 2);
      ctx.lineTo(10 + 24 * Math.cos(-1.1 + i * 0.53), 2 + 24 * Math.sin(-1.1 + i * 0.53));
      ctx.stroke();
    }
  },
  layangan(ctx, u) {
    body(ctx, u, 12, 18);
    ctx.fillStyle = '#5b3a8a'; // cap
    ctx.beginPath(); ctx.arc(0, -28, 10, Math.PI, 0); ctx.fill();
    ctx.fillRect(4, -30, 13, 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6; // kite string
    ctx.beginPath(); ctx.moveTo(8, -6); ctx.quadraticCurveTo(20, -26, 26, -44); ctx.stroke();
    ctx.fillStyle = '#e84e8a'; // diamond kite
    ctx.strokeStyle = 'rgba(10,25,18,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, -58); ctx.lineTo(38, -44); ctx.lineTo(26, -32); ctx.lineTo(14, -44);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(26, -45, 4, 0, Math.PI * 2); ctx.fill();
  },
  tikus(ctx, u) {
    ctx.fillStyle = u.color;
    ctx.strokeStyle = 'rgba(10,25,18,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 2, 24, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(20, -4, 12, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8a0b4'; // round ears
    ctx.beginPath(); ctx.arc(12, -14, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(24, -15, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#d98aa5'; ctx.lineWidth = 4; // long tail
    ctx.beginPath(); ctx.moveTo(-22, 6);
    ctx.quadraticCurveTo(-38, 2, -34, -14); ctx.stroke();
    ctx.fillStyle = '#1a1210'; // eye + nose
    ctx.beginPath(); ctx.arc(24, -6, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e86a8a';
    ctx.beginPath(); ctx.arc(32, -2, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; // gnawing teeth
    ctx.fillRect(27, 3, 6, 7);
  },
  belalang(ctx, u) {
    ctx.fillStyle = u.color;
    ctx.strokeStyle = 'rgba(10,25,18,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(-2, 0, 25, 12, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(20, -10, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = u.dark; ctx.lineWidth = 5; // giant jumping leg
    ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(-22, -18); ctx.lineTo(-14, 14); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(14, 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2, 10); ctx.lineTo(-4, 19); ctx.stroke();
    ctx.strokeStyle = 'rgba(10,25,18,0.8)'; ctx.lineWidth = 2.4; // antennae
    ctx.beginPath(); ctx.moveTo(24, -18); ctx.quadraticCurveTo(36, -34, 44, -36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18, -19); ctx.quadraticCurveTo(26, -36, 34, -40); ctx.stroke();
    ctx.fillStyle = '#1a2a10'; // compound eye
    ctx.beginPath(); ctx.arc(23, -12, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,255,170,0.55)'; // wing
    ctx.beginPath(); ctx.ellipse(-8, -10, 20, 7, -0.5, 0, Math.PI * 2); ctx.fill();
  },
  babi(ctx, u) {
    ctx.fillStyle = u.color;
    ctx.strokeStyle = 'rgba(10,25,18,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(-2, 0, 27, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = u.dark; // bristle mane
    for (let i = 0; i < 6; i++) {
      const bx = -22 + i * 8;
      ctx.beginPath(); ctx.moveTo(bx, -14); ctx.lineTo(bx + 4, -26); ctx.lineTo(bx + 8, -13);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#c98a6a'; // snout disc
    ctx.beginPath(); ctx.ellipse(24, 2, 9, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5d3a28';
    ctx.beginPath(); ctx.arc(22, -1, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(22, 6, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; // tusks
    ctx.beginPath(); ctx.moveTo(16, 10); ctx.quadraticCurveTo(24, 2, 30, 4);
    ctx.quadraticCurveTo(24, 12, 18, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1a1210';
    ctx.beginPath(); ctx.arc(14, -8, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.dark; // legs
    ctx.fillRect(-18, 14, 8, 10); ctx.fillRect(8, 14, 8, 10);
  },
  gagak(ctx, u) {
    ctx.fillStyle = u.color;
    ctx.strokeStyle = 'rgba(5,10,18,0.95)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 2, 20, 13, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Raised wing, mid-flap: unmistakably a bird.
    ctx.fillStyle = '#54688c';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.quadraticCurveTo(-26, -34, -40, -30);
    ctx.quadraticCurveTo(-24, -12, -12, 4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(17, -10, 10, 0, Math.PI * 2); ctx.fillStyle = u.color; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2b134'; // beak with stolen rice
    ctx.beginPath(); ctx.moveTo(25, -13); ctx.lineTo(40, -8); ctx.lineTo(25, -4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#e8c96a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(34, -7); ctx.lineTo(40, 4); ctx.stroke();
    ctx.fillStyle = '#ffd94d'; // sly eye
    ctx.beginPath(); ctx.arc(19, -12, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1210';
    ctx.beginPath(); ctx.arc(20, -12, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c3a52'; // tail feathers
    ctx.beginPath(); ctx.moveTo(-16, 6); ctx.lineTo(-34, 16); ctx.lineTo(-14, 14);
    ctx.closePath(); ctx.fill();
  },
  rajaHama(ctx, u) {
    // The Pest King: oversized crowned grub with claws and a sceptre.
    ctx.fillStyle = u.color;
    ctx.strokeStyle = 'rgba(40,5,20,0.95)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 4, 30, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(110,18,48,0.8)'; ctx.lineWidth = 3; // belly bands
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.arc(0, 4, 20, Math.PI * (0.15 + i * 0.22), Math.PI * (0.4 + i * 0.22)); ctx.stroke();
    }
    ctx.fillStyle = '#ffd94d'; // crown
    ctx.strokeStyle = 'rgba(90,60,0,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-18, -22); ctx.lineTo(-18, -40); ctx.lineTo(-9, -30); ctx.lineTo(0, -44);
    ctx.lineTo(9, -30); ctx.lineTo(18, -40); ctx.lineTo(18, -22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e84e3c';
    ctx.beginPath(); ctx.arc(0, -27, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; // angry eyes
    ctx.beginPath(); ctx.arc(-10, -10, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(12, -10, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a0510';
    ctx.beginPath(); ctx.arc(-8, -9, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(10, -9, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1a0510'; ctx.lineWidth = 4; // brows + fanged grin
    ctx.beginPath(); ctx.moveTo(-17, -19); ctx.lineTo(-4, -14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -19); ctx.lineTo(6, -14); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const fx of [-12, -2, 8]) {
      ctx.beginPath(); ctx.moveTo(fx, 6); ctx.lineTo(fx + 4, 16); ctx.lineTo(fx + 8, 6);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = u.dark; ctx.lineWidth = 6; // claw arms
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.quadraticCurveTo(-40, -8, -42, -22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.quadraticCurveTo(40, -8, 42, -22); ctx.stroke();
  },
};

function drawWeatherFx(ctx, state, ui) {
  const W = BOARD_W * TILE, H = BOARD_H * TILE;
  if (state.weather === 'hujan') {
    ctx.fillStyle = 'rgba(40,90,160,0.10)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(190,225,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 70; i++) {
      const rx = (hash(i, 7) % W + ui.time * 0.35) % W;
      const ry = (hash(i, 13) % H + ui.time * 0.9) % H;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 16); ctx.stroke();
    }
  } else if (state.weather === 'angin') {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const rx = (hash(i, 21) % (W + 200) + ui.time * 0.55) % (W + 200) - 100;
      const ry = 30 + (hash(i, 31) % (H - 60));
      ctx.beginPath(); ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + 40, ry - 10, rx + 85, ry); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(140,220,90,0.8)';
    for (let i = 0; i < 22; i++) {
      const rx = (hash(i, 41) % (W + 100) + ui.time * 0.7) % (W + 100) - 50;
      const ry = (hash(i, 43) % H + Math.sin(ui.time / 300 + i) * 12 + H) % H;
      ctx.beginPath(); ctx.ellipse(rx, ry, 6, 3, i, 0, Math.PI * 2); ctx.fill();
    }
  } else if (state.weather === 'panas') {
    ctx.fillStyle = 'rgba(255,150,40,0.10)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,220,120,0.85)';
    ctx.beginPath(); ctx.arc(W - 46, 42, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,80,0.7)'; ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + ui.time / 4000;
      ctx.beginPath();
      ctx.moveTo(W - 46 + Math.cos(a) * 32, 42 + Math.sin(a) * 32);
      ctx.lineTo(W - 46 + Math.cos(a) * 44, 42 + Math.sin(a) * 44);
      ctx.stroke();
    }
  }
}

function drawFloaters(ctx, ui) {
  ctx.textAlign = 'center';
  for (const f of ui.floaters) {
    const alpha = Math.max(0, 1 - f.t / 1400);
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${f.kind === 'crit' ? 30 : 23}px system-ui, sans-serif`;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    const y = f.y * TILE + 18 - (f.t / 1400) * 44;
    ctx.strokeText(f.text, f.x * TILE + 32, y);
    ctx.fillStyle = f.kind === 'heal' ? '#5df08a' : f.kind === 'miss' ? '#cfe8ff'
      : f.kind === 'buff' ? '#ffd94d' : f.kind === 'crit' ? '#ffb020' : '#ff6a55';
    ctx.fillText(f.text, f.x * TILE + 32, y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}
