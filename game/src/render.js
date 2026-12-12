// Canvas rendering for Lantern Labyrinth. Everything is drawn with vector
// shapes: stone walls, quadrant-tinted floors, quadrant landmarks, the
// keeper and her lantern, moonshards, the gate, and a minimap that fills
// in as cells are explored. No image assets ship with the game.

const INK = '#e8ecff';
const DIM = '#9aa5cc';
const GOLD = '#ffd166';
const MOON = '#8be9fd';
const PANEL = 'rgba(16,20,40,0.88)';
const PANEL_EDGE = 'rgba(139,233,253,0.35)';

// One tint per quadrant district, so the four corners read as places:
// rose garden (NW), brass works (NE), teal pools (SW), violet archive (SE).
const DISTRICTS = [
  { floorA: '#2b2138', floorB: '#332741', name: 'Rose Garden' },
  { floorA: '#2e2a1e', floorB: '#38331f', name: 'Brass Works' },
  { floorA: '#1c2b33', floorB: '#22353f', name: 'Teal Pools' },
  { floorA: '#241f3d', floorB: '#2c2649', name: 'Violet Archive' },
];

function districtOf(maze, x, y) {
  const east = x >= maze.cols / 2 ? 1 : 0;
  const south = y >= maze.rows / 2 ? 1 : 0;
  return DISTRICTS[south * 2 + east];
}

export function layout(width, height, maze) {
  const hudH = 64;
  const panelW = Math.min(300, Math.max(210, width * 0.24));
  const availW = width - panelW - 36;
  const availH = height - hudH - 28;
  const cell = Math.max(14, Math.floor(Math.min(availW / maze.cols, availH / maze.rows)));
  const mazeW = cell * maze.cols;
  const mazeH = cell * maze.rows;
  return {
    hudH, panelW, cell, mazeW, mazeH,
    ox: Math.floor((availW - mazeW) / 2) + 12,
    oy: hudH + Math.floor((availH - mazeH) / 2),
    panelX: width - panelW - 12,
  };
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

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawBackground(ctx, width, height, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#0d1128');
  grad.addColorStop(0.6, '#101736');
  grad.addColorStop(1, '#0b0e1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Fixed starfield (positions from a simple hash, twinkle by time).
  for (let i = 0; i < 140; i++) {
    const sx = ((i * 2654435761) % 1000) / 1000 * width;
    const sy = ((i * 40503) % 1000) / 1000 * height;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now / 900 + i));
    ctx.fillStyle = `rgba(220,230,255,${0.5 * tw})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  // Crescent moon, top-left.
  ctx.save();
  ctx.fillStyle = '#f4f0d8';
  ctx.beginPath(); ctx.arc(52, 40, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0d1128';
  ctx.beginPath(); ctx.arc(61, 34, 14, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawFloors(ctx, state, lay) {
  const { maze } = state;
  const { cell, ox, oy } = lay;
  for (const c of maze.cells) {
    const d = districtOf(maze, c.x, c.y);
    ctx.fillStyle = (c.x + c.y) % 2 === 0 ? d.floorA : d.floorB;
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell, cell);
  }
  // Breadcrumb trail of visited cells.
  ctx.fillStyle = 'rgba(255,209,102,0.20)';
  for (const key of state.trail) {
    const x = key % maze.cols, y = Math.floor(key / maze.cols);
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, Math.max(2, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  // Planned click-to-walk route.
  if (state.route && state.route.length > 0) {
    ctx.strokeStyle = 'rgba(139,233,253,0.75)';
    ctx.lineWidth = Math.max(2, cell * 0.1);
    ctx.setLineDash([cell * 0.22, cell * 0.16]);
    ctx.beginPath();
    ctx.moveTo(ox + (state.player.x + 0.5) * cell, oy + (state.player.y + 0.5) * cell);
    for (const step of state.route) ctx.lineTo(ox + (step.x + 0.5) * cell, oy + (step.y + 0.5) * cell);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawLandmark(ctx, kind, cx, cy, s, now) {
  ctx.save();
  ctx.translate(cx, cy);
  if (kind === 'fountain') {
    ctx.strokeStyle = MOON; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(139,233,253,0.5)';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(139,233,253,0.9)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.1);
      ctx.quadraticCurveTo(i * s * 0.22, -s * 0.42, i * s * 0.3, s * 0.05);
      ctx.stroke();
    }
  } else if (kind === 'gear') {
    ctx.rotate(now / 2400);
    ctx.fillStyle = '#c9a24b';
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-s * 0.09, -s * 0.42, s * 0.18, s * 0.2);
    }
    ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e2a1e';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.13, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'tree') {
    ctx.fillStyle = '#5b4632';
    ctx.fillRect(-s * 0.05, 0, s * 0.1, s * 0.36);
    ctx.fillStyle = '#2e7d6b';
    for (const [dx, dy, r] of [[0, -0.22, 0.3], [-0.2, -0.05, 0.22], [0.2, -0.05, 0.22]]) {
      ctx.beginPath(); ctx.arc(dx * s, dy * s, r * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(s * 0.12, -s * 0.3, s * 0.06, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#7c6bd9';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.42); ctx.lineTo(s * 0.16, -s * 0.2);
    ctx.lineTo(s * 0.13, s * 0.36); ctx.lineTo(-s * 0.13, s * 0.36);
    ctx.lineTo(-s * 0.16, -s * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = MOON;
    ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.07, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawGate(ctx, state, lay, now) {
  const { cell, ox, oy } = lay;
  const cx = ox + (state.gate.x + 0.5) * cell;
  const cy = oy + (state.gate.y + 0.5) * cell;
  const open = state.shards.every((s) => s.taken);
  ctx.save();
  ctx.translate(cx, cy);
  const pulse = open ? 0.6 + 0.4 * Math.sin(now / 220) : 0;
  if (open) {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, cell * 1.5);
    glow.addColorStop(0, `rgba(255,209,102,${0.55 * pulse})`);
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-cell * 1.5, -cell * 1.5, cell * 3, cell * 3);
  }
  // Arch pillars and lintel.
  ctx.fillStyle = open ? '#8a6d2f' : '#4a4f6e';
  ctx.fillRect(-cell * 0.42, -cell * 0.3, cell * 0.16, cell * 0.78);
  ctx.fillRect(cell * 0.26, -cell * 0.3, cell * 0.16, cell * 0.78);
  ctx.fillRect(-cell * 0.46, -cell * 0.46, cell * 0.92, cell * 0.18);
  // Door / portal.
  ctx.fillStyle = open ? 'rgba(255,236,170,0.95)' : '#232842';
  ctx.fillRect(-cell * 0.26, -cell * 0.28, cell * 0.52, cell * 0.76);
  if (!open) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.beginPath(); ctx.arc(0, cell * 0.02, cell * 0.13, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = GOLD;
    roundRect(ctx, -cell * 0.14, cell * 0.02, cell * 0.28, cell * 0.24, 3); ctx.fill();
    ctx.fillStyle = '#232842';
    ctx.beginPath(); ctx.arc(0, cell * 0.13, cell * 0.045, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#fff8e1';
    ctx.font = `bold ${Math.max(11, cell * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', 0, cell * 0.1);
  }
  ctx.restore();
}

function drawShards(ctx, state, lay, now) {
  const { cell, ox, oy } = lay;
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const cx = ox + (shard.x + 0.5) * cell;
    const cy = oy + (shard.y + 0.5) * cell + Math.sin(now / 380 + shard.x) * cell * 0.06;
    const r = cell * 0.3;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.9);
    glow.addColorStop(0, 'rgba(139,233,253,0.5)');
    glow.addColorStop(1, 'rgba(139,233,253,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cell, cy - cell, cell * 2, cell * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(now / 600 + shard.y) * 0.25);
    ctx.fillStyle = MOON;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.62, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, 0); ctx.lineTo(0, 0); ctx.lineTo(-r * 0.62, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawWalls(ctx, state, lay) {
  const { maze } = state;
  const { cell, ox, oy } = lay;
  const t = Math.max(4, cell * 0.2);
  // Stone walls: dark body, lit top edge, subtle brick ticks.
  for (const c of maze.cells) {
    const x = ox + c.x * cell, y = oy + c.y * cell;
    ctx.fillStyle = '#3d4468';
    if (c.walls.n) ctx.fillRect(x - t / 2, y - t / 2, cell + t, t);
    if (c.walls.w) ctx.fillRect(x - t / 2, y - t / 2, t, cell + t);
    if (c.y === maze.rows - 1 && c.walls.s) ctx.fillRect(x - t / 2, y + cell - t / 2, cell + t, t);
    if (c.x === maze.cols - 1 && c.walls.e) ctx.fillRect(x + cell - t / 2, y - t / 2, t, cell + t);
  }
  ctx.fillStyle = '#5a6390';
  for (const c of maze.cells) {
    const x = ox + c.x * cell, y = oy + c.y * cell;
    if (c.walls.n) ctx.fillRect(x - t / 2, y - t / 2, cell + t, Math.max(2, t * 0.32));
    if (c.walls.w) ctx.fillRect(x - t / 2, y - t / 2, Math.max(2, t * 0.32), cell + t);
    if (c.y === maze.rows - 1 && c.walls.s) ctx.fillRect(x - t / 2, y + cell - t / 2, cell + t, Math.max(2, t * 0.32));
    if (c.x === maze.cols - 1 && c.walls.e) ctx.fillRect(x + cell - t / 2, y - t / 2, Math.max(2, t * 0.32), cell + t);
  }
  // Corner posts where walls meet.
  ctx.fillStyle = '#6b74a3';
  for (let gy = 0; gy <= maze.rows; gy++) {
    for (let gx = 0; gx <= maze.cols; gx++) {
      ctx.beginPath();
      ctx.arc(ox + gx * cell, oy + gy * cell, t * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawKeeper(ctx, state, lay, now) {
  const { cell, ox, oy } = lay;
  const cx = ox + (state.player.px + 0.5) * cell;
  const cy = oy + (state.player.py + 0.5) * cell;
  // Lantern light pool.
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 2.6);
  glow.addColorStop(0, 'rgba(255,196,86,0.42)');
  glow.addColorStop(0.55, 'rgba(255,196,86,0.14)');
  glow.addColorStop(1, 'rgba(255,196,86,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2.6, cy - cell * 2.6, cell * 5.2, cell * 5.2);

  const bob = state.player.moving ? Math.abs(Math.sin(now / 90)) * cell * 0.05 : 0;
  ctx.save();
  ctx.translate(cx, cy - bob);
  const s = cell;
  // Cloak.
  ctx.fillStyle = '#b8452f';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.34);
  ctx.quadraticCurveTo(s * 0.3, -s * 0.1, s * 0.26, s * 0.4);
  ctx.lineTo(-s * 0.26, s * 0.4);
  ctx.quadraticCurveTo(-s * 0.3, -s * 0.1, 0, -s * 0.34);
  ctx.fill();
  ctx.fillStyle = '#93351f';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.34);
  ctx.quadraticCurveTo(s * 0.3, -s * 0.1, s * 0.26, s * 0.4);
  ctx.lineTo(0, s * 0.4);
  ctx.closePath(); ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a2c1a'; ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.2, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  ctx.fillStyle = '#2b2118';
  const look = state.player.dir === 'west' ? -1 : state.player.dir === 'east' ? 1 : 0;
  ctx.beginPath(); ctx.arc(look * s * 0.05 - s * 0.06, -s * 0.2, s * 0.028, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(look * s * 0.05 + s * 0.06, -s * 0.2, s * 0.028, 0, Math.PI * 2); ctx.fill();
  // Lantern in hand, swinging slightly.
  const swing = Math.sin(now / 300) * 0.12;
  ctx.save();
  ctx.translate(s * 0.34, s * 0.08);
  ctx.rotate(swing);
  ctx.strokeStyle = '#3a2c14'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -s * 0.16); ctx.lineTo(0, -s * 0.05); ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  roundRect(ctx, -s * 0.11, -s * 0.05, s * 0.22, s * 0.28, 4); ctx.fill();
  ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 2;
  roundRect(ctx, -s * 0.11, -s * 0.05, s * 0.22, s * 0.28, 4); ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(0, s * 0.09, s * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawParticles(ctx, state, lay) {
  const { cell, ox, oy } = lay;
  for (const p of state.particles) {
    ctx.fillStyle = `rgba(${p.color},${Math.max(0, p.life)})`;
    ctx.beginPath();
    ctx.arc(ox + (p.x + 0.5) * cell, oy + (p.y + 0.5) * cell, Math.max(1.5, cell * 0.07 * p.life), 0, Math.PI * 2);
    ctx.fill();
  }
}

function fmtTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawHud(ctx, state, width, lay) {
  panel(ctx, 12, 10, width - 24, 46);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('✦ Lantern Labyrinth', 84, 34);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const shardsGot = state.shards.filter((s) => s.taken).length;
  const items = [
    `Level ${state.level}`,
    `⏱ ${fmtTime(state.time)}`,
    `👣 ${state.steps} steps`,
    `◆ ${shardsGot}/${state.shards.length} moonshards`,
    `★ ${state.score}`,
  ];
  let x = Math.max(330, width * 0.3);
  for (const item of items) {
    ctx.fillText(item, x, 34);
    x += ctx.measureText(item).width + 34;
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = shardsGot === state.shards.length ? GOLD : DIM;
  ctx.fillText(shardsGot === state.shards.length ? 'Gate OPEN — escape!' : 'Gate locked', width - 28, 34);
}

function drawMinimap(ctx, state, lay, height) {
  const { maze } = state;
  const x = lay.panelX;
  const w = lay.panelW;
  panel(ctx, x, lay.hudH + 8, w, height - lay.hudH - 20);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('Explorer’s Map', x + 16, lay.hudH + 36);
  const exploredPct = Math.round((state.explored.size / (maze.cols * maze.rows)) * 100);
  ctx.fillStyle = DIM;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${exploredPct}% charted — the map fills as you walk`, x + 16, lay.hudH + 56);

  const mapW = w - 32;
  const mc = Math.min(mapW / maze.cols, (height * 0.42) / maze.rows);
  const mx = x + (w - mc * maze.cols) / 2;
  const my = lay.hudH + 68;
  ctx.fillStyle = '#141a33';
  ctx.fillRect(mx - 4, my - 4, mc * maze.cols + 8, mc * maze.rows + 8);
  for (const c of maze.cells) {
    if (!state.explored.has(c.y * maze.cols + c.x)) continue;
    const d = districtOf(maze, c.x, c.y);
    ctx.fillStyle = d.floorB;
    ctx.fillRect(mx + c.x * mc, my + c.y * mc, mc, mc);
    ctx.fillStyle = '#7d86b3';
    if (c.walls.n) ctx.fillRect(mx + c.x * mc, my + c.y * mc, mc, Math.max(1, mc * 0.16));
    if (c.walls.w) ctx.fillRect(mx + c.x * mc, my + c.y * mc, Math.max(1, mc * 0.16), mc);
    if (c.walls.s) ctx.fillRect(mx + c.x * mc, my + (c.y + 1) * mc - Math.max(1, mc * 0.16), mc, Math.max(1, mc * 0.16));
    if (c.walls.e) ctx.fillRect(mx + (c.x + 1) * mc - Math.max(1, mc * 0.16), my + c.y * mc, Math.max(1, mc * 0.16), mc);
  }
  // Markers only once their cell is charted (gate always glows faintly).
  ctx.fillStyle = GOLD;
  ctx.fillRect(mx + state.gate.x * mc + mc * 0.2, my + state.gate.y * mc + mc * 0.2, mc * 0.6, mc * 0.6);
  for (const shard of state.shards) {
    if (shard.taken || !state.explored.has(shard.y * maze.cols + shard.x)) continue;
    ctx.fillStyle = MOON;
    ctx.save();
    ctx.translate(mx + (shard.x + 0.5) * mc, my + (shard.y + 0.5) * mc);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-mc * 0.22, -mc * 0.22, mc * 0.44, mc * 0.44);
    ctx.restore();
  }
  ctx.fillStyle = '#ff7a59';
  ctx.beginPath();
  ctx.arc(mx + (state.player.x + 0.5) * mc, my + (state.player.y + 0.5) * mc, Math.max(3, mc * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();

  let ty = my + mc * maze.rows + 34;
  const shardsGot = state.shards.filter((s) => s.taken).length;
  ctx.fillStyle = INK;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('Quest', x + 16, ty); ty += 22;
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  const lines = [
    `◆ Gather ${state.shards.length} moonshards (${shardsGot} found)`,
    shardsGot === state.shards.length ? '★ Gate is open — walk through it!' : '🔒 The gate opens when all shards shine',
    `District: ${districtOf(maze, state.player.x, state.player.y).name}`,
    state.best ? `Best score: ${state.best}` : 'No finished run yet — set a record!',
  ];
  for (const line of lines) { ctx.fillText(line, x + 16, ty); ty += 21; }
  ty += 10;
  ctx.fillStyle = INK;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('Controls', x + 16, ty); ty += 22;
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  for (const line of [
    'Arrows / WASD — walk',
    'Click a corridor — pathfind there',
    'Swipe or tap arrows — touch play',
    'P pause · R restart · M mute',
  ]) { ctx.fillText(line, x + 16, ty); ty += 21; }
}

function drawTouchPad(ctx, state, width, height) {
  if (!state.touchMode) return;
  const s = 52;
  const bx = width - s * 3 - 26;
  const by = height - s * 3 - 26;
  const buttons = [
    { dir: 'north', x: bx + s, y: by, label: '▲' },
    { dir: 'west', x: bx, y: by + s, label: '◀' },
    { dir: 'east', x: bx + s * 2, y: by + s, label: '▶' },
    { dir: 'south', x: bx + s, y: by + s * 2, label: '▼' },
  ];
  state.touchButtons = buttons.map((b) => ({ ...b, w: s, h: s }));
  for (const b of buttons) {
    roundRect(ctx, b.x, b.y, s, s, 12);
    ctx.fillStyle = 'rgba(22,28,56,0.82)';
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = '20px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + s / 2, b.y + s / 2 + 1);
  }
}

function overlayCard(ctx, width, height, title, lines, footer) {
  ctx.fillStyle = 'rgba(5,7,18,0.62)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(640, width - 48);
  const h = 150 + lines.length * 30;
  const x = (width - w) / 2, y = (height - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(title, width / 2, y + 62);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = INK;
  lines.forEach((line, i) => ctx.fillText(line, width / 2, y + 108 + i * 30));
  ctx.fillStyle = MOON;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(footer, width / 2, y + h - 26);
}

export function draw(ctx, state, width, height, now) {
  const lay = layout(width, height, state.maze);
  state.layout = lay;
  drawBackground(ctx, width, height, now);
  // Maze frame.
  panel(ctx, lay.ox - 12, lay.oy - 12, lay.mazeW + 24, lay.mazeH + 24);
  drawFloors(ctx, state, lay);
  for (const lm of state.landmarks) {
    drawLandmark(ctx, lm.kind, lay.ox + (lm.x + 0.5) * lay.cell, lay.oy + (lm.y + 0.5) * lay.cell, lay.cell, now);
  }
  drawGate(ctx, state, lay, now);
  drawShards(ctx, state, lay, now);
  drawWalls(ctx, state, lay);
  drawKeeper(ctx, state, lay, now);
  drawParticles(ctx, state, lay);
  drawHud(ctx, state, width, lay);
  drawMinimap(ctx, state, lay, height);
  drawTouchPad(ctx, state, width, height);

  if (state.message && now < state.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui, sans-serif';
    const tw = ctx.measureText(state.message).width + 44;
    panel(ctx, (width - lay.panelW - tw) / 2, height - 58, tw, 42);
    ctx.fillStyle = GOLD;
    ctx.textBaseline = 'middle';
    ctx.fillText(state.message, (width - lay.panelW) / 2, height - 36);
    ctx.textBaseline = 'alphabetic';
  }

  if (state.screen === 'title') {
    overlayCard(ctx, width, height, '✦ Lantern Labyrinth ✦', [
      'The moonshards fell into the old labyrinth, and the gate sealed shut.',
      'Guide the lantern keeper through four moonlit districts,',
      'gather every shard, chart the map as you walk, and escape.',
      '',
      'Arrows / WASD walk · click a corridor to pathfind · swipe on touch',
      'Fewer steps and a faster clock earn a brighter score.',
    ], 'Press Enter or click to begin Level 1');
  } else if (state.screen === 'levelComplete') {
    overlayCard(ctx, width, height, `Level ${state.level} Escaped!`, [
      `Time ${fmtTime(state.time)} · ${state.steps} steps · par ${state.par}`,
      `Level bonus +${state.lastBonus} · Score ${state.score}`,
      'The next labyrinth is larger, with one more shard to find.',
    ], `Press Enter for Level ${state.level + 1}`);
  } else if (state.screen === 'paused') {
    overlayCard(ctx, width, height, 'Paused', ['The lantern waits, patient and warm.'], 'Press P or click to resume');
  }
}
