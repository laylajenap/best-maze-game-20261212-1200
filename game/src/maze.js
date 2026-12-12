// Maze generation and pathfinding for Lantern Labyrinth.
//
// A level is a grid of cells. Each cell knows which of its four walls stand.
// Generation is an iterative recursive backtracker, then a "braid" pass
// knocks down a few extra walls so the maze has loops to escape through
// instead of one brittle perfect-maze route. Shards and landmarks are
// placed on cells far from the start by breadth-first distance, so every
// objective is worth the walk.

import { shuffle } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function generateMaze(rng, cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Recursive backtracker, iterative so big levels never blow the stack.
  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (options.length === 0) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cell.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.seen = true;
    stack.push(next);
  }

  // Braid: remove ~12% of remaining interior walls to create loops.
  for (const cell of cells) {
    for (const d of DIRS) {
      const next = at(cell.x + d.dx, cell.y + d.dy);
      if (next && cell.walls[d.wall] && rng() < 0.12) {
        cell.walls[d.wall] = false;
        next.walls[d.opposite] = false;
      }
    }
  }
  for (const cell of cells) cell.seen = false;
  return { cols, rows, cells, at };
}

// Breadth-first distances (in steps) from a start cell; -1 = unreachable.
export function distancesFrom(maze, sx, sy) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const cell = maze.at(x, y);
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (dist[ny * maze.cols + nx] === -1) {
        dist[ny * maze.cols + nx] = dist[y * maze.cols + x] + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

// Shortest path of cells from (sx,sy) to (tx,ty), start excluded, or null.
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map();
  const queue = [[sx, sy]];
  prev.set(sy * maze.cols + sx, null);
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    const cell = maze.at(x, y);
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const nx = x + d.dx, ny = y + d.dy;
      const key = ny * maze.cols + nx;
      if (!prev.has(key)) { prev.set(key, y * maze.cols + x); queue.push([nx, ny]); }
    }
  }
  const targetKey = ty * maze.cols + tx;
  if (!prev.has(targetKey)) return null;
  const path = [];
  for (let key = targetKey; key !== null && key !== sy * maze.cols + sx; key = prev.get(key)) {
    path.push({ x: key % maze.cols, y: Math.floor(key / maze.cols) });
  }
  return path.reverse();
}

// Build one level: maze plus start, gate, shards and decorative landmarks.
// The gate sits on the farthest cell from the start; shards sit on other
// far cells, spread apart; landmarks mark the four quadrants so the player
// can tell one district of the labyrinth from another at a glance.
export function buildLevel(rng, levelNumber) {
  const cols = Math.min(13 + levelNumber * 2, 27);
  const rows = Math.min(9 + levelNumber * 2, 19);
  const maze = generateMaze(rng, cols, rows);
  const start = { x: 0, y: rows - 1 };
  const dist = distancesFrom(maze, start.x, start.y);

  const ranked = maze.cells
    .map((c) => ({ x: c.x, y: c.y, d: dist[c.y * cols + c.x] }))
    .filter((c) => c.d > 4)
    .sort((a, b) => b.d - a.d);

  const gate = { x: ranked[0].x, y: ranked[0].y };
  const shardCount = Math.min(2 + levelNumber, 6);
  const shards = [];
  const spread = shuffle(rng, ranked.slice(1, Math.max(12, ranked.length >> 1)));
  for (const candidate of spread) {
    if (shards.length >= shardCount) break;
    const farFromOthers = shards.every(
      (s) => Math.abs(s.x - candidate.x) + Math.abs(s.y - candidate.y) >= 5,
    );
    if (farFromOthers) shards.push({ x: candidate.x, y: candidate.y, taken: false });
  }
  while (shards.length < shardCount && ranked.length > shards.length + 1) {
    const c = ranked[shards.length + 1];
    shards.push({ x: c.x, y: c.y, taken: false });
  }

  // One landmark per quadrant: fountain, gear, moon-tree, obelisk.
  const kinds = ['fountain', 'gear', 'tree', 'obelisk'];
  const landmarks = kinds.map((kind, i) => {
    const qx = i % 2 === 0 ? Math.floor(cols / 4) : Math.floor((3 * cols) / 4);
    const qy = i < 2 ? Math.floor(rows / 4) : Math.floor((3 * rows) / 4);
    return { kind, x: qx, y: qy };
  });

  return { maze, start, gate, shards, landmarks, par: ranked[0].d };
}
