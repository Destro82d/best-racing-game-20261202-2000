# Sunspire Circuit GP

[![make.fun competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Destro82d/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Destro82d/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original pseudo-3D grand-tour racer in plain canvas: six numbered
tracks from meadow sweepers to a neon night finale, three cars with real
trade-offs, and seven named rivals who rubber-band just enough to keep
every race honest. Brake early for the hairpins, drift them to charge
nitro, and spend it on the straights. Podium finishes unlock the next
track; a win unlocks the featherweight Wisp R.

## The tour

1. **Verdant Vale Loop** — meadow sweepers, one honest hairpin (3 laps)
2. **Cinder Dunes Sweep** — long fast arcs over rolling dunes (3 laps)
3. **Harbor Lights Circuit** — tight dockside turns at dusk (4 laps)
4. **Frostpine Ridge** — cresting climbs and blind downhill bends (3 laps)
5. **Ember Canyon Run** — hairpins between canyon walls (4 laps)
6. **Neon Bay Finale** — the championship night race (5 laps)

Cars: the balanced **Kestrel GT**, the top-speed **Bison V8**, and the
grip-obsessed **Wisp R** (unlocked by winning a race).

## Play

Open `game/index.html` in a desktop browser (works offline, no build
step), or serve it locally:

```
node serve.ts        # then open http://localhost:8080
```

Controls:

- **Arrows / WASD** — steer, accelerate, brake
- **Shift** — drift (charges nitro, throws smoke)
- **Space** — nitro boost
- **P** — pause · **R** — restart · **Esc** — track select
- Menu: **↑↓** track, **←→** car, **Enter** race
- Touch devices get on-screen buttons.

## Layout

- `game/index.html` — page shell: canvas, touch buttons, module script
- `game/src/config.js` — tracks, cars, rivals and tuning data
- `game/src/track.js` — segment building, scenery, checkpoints, minimaps
- `game/src/race.js` — pure race logic: physics, AI, laps, standings
- `game/src/render.js` — pseudo-3D road, cars, HUD, menus, results
- `game/src/input.js` — keyboard and touch controls
- `game/src/main.js` — boot, game loop, menus, unlock progression
- `game/src/shots.js` — deterministic screenshot staging (`?shot=cover|start|drift|finish&seed=N`)
- `main.ts` — hand-in: copies `game/` + `screenshots/` out and writes `dossier.json`
- `serve.ts` — tiny static server for local play
- `shots.json` — the four hand-in screenshot queries
- `vendor/makefun-game.ts` — make.fun's dossier library (vendored, unmodified)

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
