// Lantern Labyrinth — game state, input and the main loop.
//
// You are the lantern keeper. Each level is a freshly generated labyrinth
// in four moonlit districts. Gather every moonshard to unlock the gate,
// then walk through it. The explorer's map fills in as you walk, the clock
// and step counter run the whole time, and a lean route scores brighter.
//
// Controls: arrow keys / WASD, click a corridor to pathfind there, swipe
// or on-screen arrows on touch. P pauses, R restarts the level, M mutes.
//
// Screenshot states for the dossier: ?shot=title|play|gate|win&seed=N
// builds a deterministic level and stages it (mid-exploration, gate open,
// level escaped) without needing a human at the keyboard.

import { makeRng } from './rng.js';
import { buildLevel, findPath, DIRS } from './maze.js';
import { draw } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const baseSeed = Number(params.get('seed') || 20261212) >>> 0;

let width = 1280;
let height = 800;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function loadBest() {
  try { return Number(localStorage.getItem('lantern-labyrinth-best') || 0) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { localStorage.setItem('lantern-labyrinth-best', String(value)); } catch { /* private mode */ }
}

const state = {
  screen: 'title',
  level: 1,
  maze: null,
  gate: { x: 0, y: 0 },
  shards: [],
  landmarks: [],
  par: 0,
  player: { x: 0, y: 0, px: 0, py: 0, dir: 'east', moving: false },
  explored: new Set(),
  trail: new Set(),
  route: [],
  particles: [],
  time: 0,
  steps: 0,
  score: 0,
  lastBonus: 0,
  best: loadBest(),
  message: '',
  messageUntil: 0,
  touchMode: false,
  touchButtons: [],
  layout: null,
};

let moveQueue = [];
let heldDir = null;
let lastTick = performance.now();

function say(text, ms = 2600) {
  state.message = text;
  state.messageUntil = performance.now() + ms;
  statusEl.textContent = text;
}

function startLevel(level, keepScore = true) {
  const rng = makeRng(baseSeed + level * 7919);
  const built = buildLevel(rng, level);
  state.level = level;
  state.maze = built.maze;
  state.gate = built.gate;
  state.shards = built.shards;
  state.landmarks = built.landmarks;
  state.par = built.par;
  state.player = {
    x: built.start.x, y: built.start.y,
    px: built.start.x, py: built.start.y,
    dir: 'east', moving: false,
  };
  state.explored = new Set();
  state.trail = new Set();
  state.route = [];
  state.particles = [];
  state.time = 0;
  state.steps = 0;
  if (!keepScore) state.score = 0;
  moveQueue = [];
  revealAround(state.player.x, state.player.y);
  state.trail.add(state.player.y * state.maze.cols + state.player.x);
}

function revealAround(x, y) {
  // Lantern light charts the player's cell and its open neighbours.
  state.explored.add(y * state.maze.cols + x);
  const cell = state.maze.at(x, y);
  for (const d of DIRS) {
    const nx = x + d.dx, ny = y + d.dy;
    if (state.maze.at(nx, ny)) state.explored.add(ny * state.maze.cols + nx);
    if (!cell.walls[d.wall]) {
      const beyond = state.maze.at(x + d.dx * 2, y + d.dy * 2);
      if (beyond) state.explored.add(beyond.y * state.maze.cols + beyond.x);
    }
  }
}

function burst(x, y, color, count = 18) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * 0.012,
      vy: Math.sin(angle) * 0.012 - 0.006,
      life: 1,
      color,
    });
  }
}

function tryStep(dirName) {
  const d = DIRS.find((entry) => entry.name === dirName);
  const cell = state.maze.at(state.player.x, state.player.y);
  state.player.dir = dirName;
  if (cell.walls[d.wall]) {
    sfx.bump();
    return false;
  }
  state.player.x += d.dx;
  state.player.y += d.dy;
  state.steps += 1;
  state.trail.add(state.player.y * state.maze.cols + state.player.x);
  revealAround(state.player.x, state.player.y);
  sfx.step();
  onEnterCell();
  return true;
}

function onEnterCell() {
  const { x, y } = state.player;
  for (const shard of state.shards) {
    if (!shard.taken && shard.x === x && shard.y === y) {
      shard.taken = true;
      state.score += 150;
      burst(x, y, '139,233,253', 22);
      const left = state.shards.filter((s) => !s.taken).length;
      if (left === 0) {
        sfx.unlock();
        say('All moonshards shine — the gate is OPEN! Escape!');
        burst(state.gate.x, state.gate.y, '255,209,102', 30);
      } else {
        sfx.shard();
        say(`Moonshard gathered! ${left} still hidden in the dark.`);
      }
    }
  }
  if (x === state.gate.x && y === state.gate.y) {
    if (state.shards.every((s) => s.taken)) {
      escapeLevel();
    } else {
      const left = state.shards.filter((s) => !s.taken).length;
      say(`The gate is sealed. ${left} moonshard${left === 1 ? '' : 's'} still missing.`);
      sfx.bump();
    }
  }
}

function escapeLevel() {
  const timeBonus = Math.max(0, 600 - Math.floor(state.time) * 2);
  const stepBonus = Math.max(0, (state.par * 3 - state.steps) * 2);
  state.lastBonus = 300 + timeBonus + stepBonus;
  state.score += state.lastBonus;
  if (state.score > state.best) {
    state.best = state.score;
    saveBest(state.best);
  }
  burst(state.gate.x, state.gate.y, '255,209,102', 42);
  sfx.win();
  state.screen = 'levelComplete';
  moveQueue = [];
  say(`Escaped! Bonus +${state.lastBonus}.`);
}

function beginRun() {
  startLevel(1, false);
  state.screen = 'playing';
  sfx.click();
  say('Gather every moonshard, then escape through the gate.');
}

// ---- Input ---------------------------------------------------------------

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

window.addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    if (state.screen === 'playing') {
      heldDir = KEY_DIRS[event.code];
      state.route = [];
      moveQueue = [heldDir];
    }
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    if (state.screen === 'title') beginRun();
    else if (state.screen === 'levelComplete') { startLevel(state.level + 1); state.screen = 'playing'; }
    else if (state.screen === 'paused') state.screen = 'playing';
  } else if (event.code === 'KeyP') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  } else if (event.code === 'KeyR' && state.screen === 'playing') {
    const score = state.score;
    startLevel(state.level);
    state.score = score;
    say('Level restarted — the lantern relights.');
  } else if (event.code === 'KeyM') {
    setMuted(!isMuted());
    say(isMuted() ? 'Sound off.' : 'Sound on.');
  }
});
window.addEventListener('keyup', (event) => {
  if (KEY_DIRS[event.code] === heldDir) heldDir = null;
});

function pointerCell(event) {
  const lay = state.layout;
  if (!lay) return null;
  const gx = Math.floor((event.clientX - lay.ox) / lay.cell);
  const gy = Math.floor((event.clientY - lay.oy) / lay.cell);
  if (!state.maze.at(gx, gy)) return null;
  return { x: gx, y: gy };
}

let swipeStart = null;
canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') state.touchMode = true;
  swipeStart = { x: event.clientX, y: event.clientY };
  if (state.screen === 'title') { beginRun(); return; }
  if (state.screen === 'levelComplete') { startLevel(state.level + 1); state.screen = 'playing'; return; }
  if (state.screen === 'paused') { state.screen = 'playing'; return; }
  // On-screen touch arrows first.
  for (const b of state.touchButtons) {
    if (event.clientX >= b.x && event.clientX <= b.x + b.w
      && event.clientY >= b.y && event.clientY <= b.y + b.h) {
      state.route = [];
      moveQueue = [b.dir];
      return;
    }
  }
  // Click / tap a corridor: pathfind and walk there.
  const target = pointerCell(event);
  if (target && state.screen === 'playing') {
    const path = findPath(state.maze, state.player.x, state.player.y, target.x, target.y);
    if (path && path.length > 0) {
      state.route = path;
      moveQueue = path.map((step, i) => {
        const from = i === 0 ? state.player : path[i - 1];
        return DIRS.find((d) => from.x + d.dx === step.x && from.y + d.dy === step.y).name;
      });
      sfx.click();
    }
  }
});
canvas.addEventListener('pointerup', (event) => {
  if (!swipeStart || state.screen !== 'playing') return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.hypot(dx, dy) < 36) return; // a tap, already handled
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
  state.route = [];
  moveQueue = [dir, dir, dir];
});

// ---- Screenshot staging ----------------------------------------------------
// Deterministic scenes so the dossier shows the real game at its best:
// title, mid-exploration with a half-charted map, gate just opened, and
// the escape summary. The keeper really walks the path; nothing is faked.

function walkPathTo(tx, ty) {
  const path = findPath(state.maze, state.player.x, state.player.y, tx, ty) || [];
  for (const step of path) {
    const d = DIRS.find((entry) => state.player.x + entry.dx === step.x && state.player.y + entry.dy === step.y);
    if (d) tryStep(d.name);
  }
  state.player.px = state.player.x;
  state.player.py = state.player.y;
}

function stageShot(name) {
  startLevel(2, false);
  if (name === 'title') {
    state.screen = 'title';
    // Chart a little of the maze behind the title card.
    walkPathTo(state.shards[0].x, state.shards[0].y);
    state.screen = 'title';
    state.message = '';
    state.messageUntil = 0;
    return;
  }
  state.screen = 'playing';
  if (name === 'play') {
    walkPathTo(state.shards[0].x, state.shards[0].y);
    const next = state.shards.find((s) => !s.taken);
    if (next) {
      const path = findPath(state.maze, state.player.x, state.player.y, next.x, next.y) || [];
      const halfway = path[Math.floor(path.length / 2)];
      if (halfway) walkPathTo(halfway.x, halfway.y);
      state.route = findPath(state.maze, state.player.x, state.player.y, next.x, next.y) || [];
    }
    state.time = 47;
    say('Moonshard gathered! The map fills as you walk.');
  } else if (name === 'gate') {
    for (const shard of [...state.shards]) walkPathTo(shard.x, shard.y);
    // Stand one step from the open gate, route drawn to it.
    const path = findPath(state.maze, state.player.x, state.player.y, state.gate.x, state.gate.y) || [];
    if (path.length > 1) walkPathTo(path[path.length - 2].x, path[path.length - 2].y);
    state.route = findPath(state.maze, state.player.x, state.player.y, state.gate.x, state.gate.y) || [];
    state.time = 96;
    say('All moonshards shine — the gate is OPEN! Escape!');
  } else if (name === 'win') {
    for (const shard of [...state.shards]) walkPathTo(shard.x, shard.y);
    state.time = 118;
    walkPathTo(state.gate.x, state.gate.y);
  }
  state.player.px = state.player.x;
  state.player.py = state.player.y;
  state.messageUntil = performance.now() + 60_000;
}

// ---- Main loop -------------------------------------------------------------

function tick(now) {
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;

  if (state.screen === 'playing' && !shotMode) {
    state.time += dt;
    // Smooth glide toward the logical cell; queue the next step on arrival.
    const speed = 7; // cells per second
    const dx = state.player.x - state.player.px;
    const dy = state.player.y - state.player.py;
    const dist = Math.hypot(dx, dy);
    state.player.moving = dist > 0.01;
    if (dist > 0.01) {
      const step = Math.min(dist, speed * dt);
      state.player.px += (dx / dist) * step;
      state.player.py += (dy / dist) * step;
    } else {
      state.player.px = state.player.x;
      state.player.py = state.player.y;
      if (moveQueue.length > 0) {
        const dir = moveQueue.shift();
        if (state.route.length > 0) state.route.shift();
        tryStep(dir);
      } else if (heldDir) {
        tryStep(heldDir);
      }
    }
  }

  for (const p of state.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.0004; p.life -= dt * 0.9;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  draw(ctx, state, width, height, now);
  requestAnimationFrame(tick);
}

startLevel(1, false);
if (shotMode) stageShot(shotMode);
requestAnimationFrame(tick);
