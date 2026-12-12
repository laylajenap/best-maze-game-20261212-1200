# Lantern Labyrinth — The Moonshard Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entered in the make.fun bounty **“Make the best maze game”**
([bounty page](https://make.fun/bounty/best-maze-game-20261212-1200), $100 in USDC).

The moonshards fell into the old labyrinth and the gate sealed shut. You are
the lantern keeper: cross four moonlit districts — the Rose Garden, the Brass
Works, the Teal Pools and the Violet Archive, each with its own landmark —
gather every moonshard to unlock the gate, and escape. Your explorer's map
fills in as you walk, the clock and step counter never stop, and a lean,
fast route scores brighter. Every level is a freshly generated maze, larger
than the last, with one more shard to find.

## Play

- **Arrow keys / WASD** — walk the corridors
- **Click a corridor** — the keeper pathfinds there (route drawn dashed)
- **Swipe / on-screen arrows** — touch play
- **P** pause · **R** restart level · **M** mute

Features: procedural braided mazes (loops, not one brittle route), seeded
levels, quadrant districts with drawn landmarks (fountain, gear, moon-tree,
obelisk), a fog-of-war explorer's map that charts as you go, breadcrumb
trail, locked gate with a visible padlock that bursts open, timer + steps +
score + par, particle bursts, and a fully synthesized WebAudio soundscape.
No image or audio assets — everything is drawn and sounded in code, offline,
from static files.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. To produce the
entry dossier the way the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable static game (`index.html` + ES modules in `game/src/`)
- `main.ts` — Node 22 entry program: copies `game/` + `screenshots/` out and writes `dossier.json`
- `vendor/makefun-game.ts` — make.fun's dossier library, copied from the kit unchanged
- `screenshots/` — four real renders of the game (title, exploration, gate open, escaped)
- `shots.json` — the deterministic `?shot=` states those screenshots were taken from

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
