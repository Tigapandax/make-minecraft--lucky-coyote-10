# make-minecraft--lucky-coyote-10

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Tigapandax/make-minecraft--lucky-coyote-10/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Tigapandax/make-minecraft--lucky-coyote-10/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Upfall

Two islands hang in the same sky, mirrored around a thin band of air: one with its moss up, one with
its moss down. You start on the near one. Six shards are scattered between them, and the pale tide is
rising.

**Down is a choice.** Press `F` and gravity turns over: you fall up, land on the underside of the sky
island, and keep building there — ceilings are floors, and a stair is a stack of blocks glued over your
head. Every flip spends a drift charge; every shard you gather gives two back.

The flip holds you for a quarter of a second before the fall commits — weightless, still steerable — so
you get to pick the patch of ceiling you land on instead of being thrown at it.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080>. Desktop Chrome, keyboard and mouse. No network, no build step, no
install: `game/` is static files and Three.js is vendored under `game/vendor/`.

To produce the hand-in, `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes
`out/game/`, `out/screenshots/` and `out/dossier.json`.

## Controls

| Input | Action |
| --- | --- |
| `WASD` | walk |
| mouse | look (`Esc` releases the pointer) |
| `Space` | hop |
| `F` | flip gravity (costs one drift charge) |
| `LMB` | mine the block you are looking at |
| `RMB` | place the selected block |
| `1`–`5` | pick a block for the hotbar |
| `R` or the button | drift again after a win or a loss |

## The run

- **Goal:** gather all six sky shards, three underfoot and three overhead.
- **Lose:** fall into the void past either island's edge, or let the two-minute pale tide run out.
- **Restart:** the end card's button, or `R`. A new run regenerates the isles from the seed.

## The world

- `loam`, `moss`, `slate`, `chalk` are the ordinary ground; `driftglass` is the pale crystal that
  rims the underside of both isles; `emberglass` runs in amber veins through the deep rock.
- The surface is noise-shaped (seeded `mulberry32`, no `Math.random`), the underside is the same
  surface mirrored, and chalk spires, hanging drift stones and far-off decorative isles fill out the
  band of sky.
- Mining feeds the hotbar; placing spends it. A block placed on a ceiling hangs there.

## How it is built

- `game/src/step.js` — the whole game as one pure `step(state, input) -> newState`, fixed at 60 Hz,
  with a phase machine (`title / playing / won / lost`) and a body machine
  (`idle / run / jump / fall`). No DOM, no clock, no randomness in the step.
- `game/src/world.js` — the seeded terrain, the mirrored isle and the shard placement.
- `game/src/render.js` — Three.js r149: one `InstancedMesh` per block kind, one directional light,
  a sky shader, and the held block in the corner.
- `game/src/hud.js`, `input.js`, `audio.js` — the paper-and-ink HUD, pointer lock plus keys, and a
  WebAudio synth (no audio files).
- `game/src/shots.js` — the four staged scenes the screenshots come from, drawn by the same
  renderer as the game.
- `sim/auto-play.mjs` — a headless bot that drives `step.js` with plain input objects, no browser:
  it wins 11 of the 12 seeds tried (3, 5, 7, 11, 23, 99, 123, 333, 777, 2024, 90210) in about half a
  minute of game time each, and an idle player loses to the pale tide. That is how the flip, the
  shard placement and the loss condition are tested.

## Screenshots

`1-title.jpg` (cover), `2-updrift.jpg`, `3-build.jpg`, `4-win.jpg` — real renders of the game in
Chrome, staged with `?shot=title|updrift|build|win&seed=7`; `shots.json` names the scene of each.

## License

MIT — see [`LICENSE`](LICENSE). All art is built in code from boxes and colours; nothing is borrowed
from another game.
