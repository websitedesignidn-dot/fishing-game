# Duskwater: One Last Cast

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/websitedesignidn-dot/fishing-game/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/websitedesignidn-dot/fishing-game/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Built for the [make.fun best-fishing-game bounty](https://make.fun/bounty/best-fishing-game-20261213-1200).

A complete, original fishing game that plays offline in a desktop browser
from its own static files. Two minutes of dusk on a mountain lake: aim a
cast, drop the lure to the depth where the fish you want cruise, strike when
the "!" flashes, then win the reel fight — hold to reel, release through the
surges or the line snaps, and never leave it slack for long. Every catch is
weighed, priced in coins and written into the day log, which shows what the
day was worth.

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static file server and open `game/index.html`.
No network requests, no build step, no assets: every fish, sound and sparkle
is drawn or synthesized in code.

## Controls

- **Mouse / ← → ↑ ↓** — aim the cast (dotted trajectory preview)
- **Hold Space or mouse, release** — charge cast power and throw
- **Hold / release** while the lure is in the water — wind it up / let it sink
- **Space / click** on the "!" — hook the fish
- **Hold** to reel in the fight, **release** through surges (watch the
  line-tension meter: red snaps, slack shakes free)
- **P / Esc** pause · **R** restart · **M** mute

Ten species cruise at different depths, from the Ember Minnow in the
shallows to the Aurora Leviathan in the deep water. Deeper fish are rarer,
heavier, fight harder and pay more coins per kilo. A 120-second day ends
with a full log of the catch and its total worth.

Extras: `?seed=N` replays a deterministic day, `?auto=1` runs the
autopilot demo (it plays by the same inputs a human has).

## Layout

- `game/index.html` + `game/src/` — the playable game (ES modules):
  `engine.js` pure rules (no DOM), `species.js` the fish table,
  `render.js` the canvas painter, `sound.js` procedural WebAudio,
  `auto.js` autopilot, `shots.js` screenshot staging, `main.js` shell.
- `main.ts` — hand-in program (Node 22): copies `game/` + `screenshots/`
  to the output directory and writes `dossier.json` via `vendor/`.
- `serve.ts` — tiny local static server for `game/`.
- `screenshots/` — four real renders of the game (cover first).
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged.

MIT licensed (see `LICENSE`).
