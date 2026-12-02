[![Kestrel Ridge Grand Prix](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/Sidiq66/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/Sidiq66/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Kestrel Ridge Grand Prix

A top-down arcade racing game for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Four cars, three laps of the Kestrel Ridge Circuit, and a field that stays close to the flag.

## The race

- **The circuit** — a hand-drawn loop with a long main straight, a hairpin, and a
  set of S-curves. Kerbs mark the hard corners, tyre stacks guard the outside,
  and two boost pads reward drivers who aim for the glowing chevrons.
- **The cars** — you drive COMET against three rivals with different characters:
  VESPER (late braker), DUSK (quickest on the straights), and SLATE (steady and
  hard to shake). Each holds its own racing line; rubber banding keeps the
  field close for the whole race.
- **The driving** — braking early pays in the hairpin, the racing line pays
  everywhere, and SPACE throws the car into a drift that trades grip for angle.
  Off the asphalt the car bogs down; the wall takes your speed.
- **The race** — 3 laps, 8 checkpoints per lap (no shortcuts), live position,
  lap and best-lap times, a minimap, a speedometer, a 3-2-1-GO start, and a
  results table at the flag.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys / WASD | Steer, accelerate, brake / reverse |
| SPACE (hold) | Drift (handbrake) |
| P | Pause |
| M | Mute |
| Mouse | Menu buttons, car colour choice |

## Sound

Everything is synthesised with WebAudio — engine hum that follows speed,
tyre scream in a drift, countdown beeps, checkpoint chimes, and a finish
fanfare. No audio files ship with the game.

## Play it

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```sh
python3 -m http.server --directory game 8091
# open http://localhost:8091
```

No network requests, no build step, no libraries — plain HTML, CSS-free
canvas, and vanilla JavaScript in `game/src/`, one file per job:

| File | Job |
| --- | --- |
| `src/config.js` | Tuning constants |
| `src/random.js` | Seeded randomness |
| `src/track.js` | Circuit shape, geometry, checkpoints, boost pads |
| `src/car.js` | Car physics, walls, collisions, laps |
| `src/ai.js` | Rival drivers |
| `src/audio.js` | Synthesised sound |
| `src/input.js` | Keyboard and mouse |
| `src/render.js` | Track, cars, particles, HUD, screens |
| `src/shots.js` | Screenshot poses |
| `src/game.js` | State machine, loop, camera |

Screenshots are real renders of the game's own code, taken with
`?shot=start|play|end&seed=1` (see `shots.json`).

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `/output/dossier.json` with
the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
