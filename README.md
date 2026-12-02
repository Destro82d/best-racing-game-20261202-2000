# Apex Coast GP

[![make.fun competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Destro82d/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Destro82d/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A pseudo-3D browser racing game built for the make.fun bounty
[Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).
Six numbered tracks, three cars with distinct handling, seven AI rivals with
rubber-banding, drift-boost, nitro, checkpoints, a live minimap and a full
results screen — all static files, no network, plays offline.

## Play

Serve the `game/` folder with any static server, or run:

```sh
node serve.ts
```

then open http://localhost:8080. Controls: arrow keys or WASD to drive,
brake early for corners (chevron signs warn you), Shift to drift and charge a
boost, Space for nitro, P to pause, R to restart. Touch buttons appear on
touch devices. Finish on the podium to unlock the next track and car.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/config.js` — tracks, cars, opponents, tuning
- `game/src/track.js` — segment building, scenery, checkpoints, minimap outline
- `game/src/race.js` — player physics, AI, laps, standings
- `game/src/render.js` — pseudo-3D road, sprites, HUD, menus, results
- `game/src/input.js` — keyboard and touch buttons
- `game/src/shots.js` — deterministic screenshot staging hooks
- `main.ts` — hands `game/` and `screenshots/` in and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Hand in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
Screenshots in `screenshots/` are real renders staged by `game/src/shots.js`
(`?shot=cover|start|drift|finish&seed=1`, listed in `shots.json`).
