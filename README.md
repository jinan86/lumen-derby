[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/jinan86/lumen-derby/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/jinan86/lumen-derby/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Lumen Derby — a tiny football game

A complete 5-a-side soccer game that plays offline in a desktop browser from
its own static files. LUMEN (amber) takes on TIDE (teal) under the lights:
two 90-second halves, passing, sprinting with stamina, shooting, a keeper who
parries, and a crowd that erupts when the ball crosses the line.

## Play

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts
# open http://localhost:8080
```

- **WASD / arrows** — move the circled player
- **Shift** — sprint (drains stamina, shown under your player)
- **X** — pass (click a spot to pass toward it)
- **Space** — shoot (aims slightly toward the mouse)
- **Tab** — switch player · **P** — pause · **R** — play again after full time

## How it is built

Plain HTML + canvas + ES modules, no library, no network request, no build
step. Sounds are synthesised with the Web Audio API; everything the game
loads is a file under `game/`.

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: canvas + module entry |
| `game/src/config.js` | Pitch, teams, tuning constants |
| `game/src/random.js` | Seeded RNG, so replays are deterministic |
| `game/src/input.js` | Keyboard + mouse state |
| `game/src/physics.js` | Movement, collisions, ball flight, goals |
| `game/src/ai.js` | Teammate and opponent brains |
| `game/src/world.js` | Match phases, clock, score, stamina, tackles |
| `game/src/audio.js` | Synthesised kick, whistle and crowd sounds |
| `game/src/render.js` | Stadium, pitch, players, ball, scoreboard |
| `game/src/shots.js` | Deterministic screenshot scenes (`?shot=`) |
| `game/src/main.js` | Game loop and wiring |

Screenshot scenes (deterministic, same seed = same frame):

- `?shot=start&seed=7` — title screen over the lined-up teams
- `?shot=play&seed=7` — mid-match action
- `?shot=goal&seed=7` — a goal celebration
- `?shot=end&seed=7` — the full-time whistle

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the vendored
`vendor/makefun-game.ts` library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
