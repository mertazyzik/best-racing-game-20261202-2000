[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/mertazyzik/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/mertazyzik/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# DUSTLINE RALLY — Canyon Rush

A complete top-down desert racing game for the [make.fun bounty](https://make.fun/bounty/best-racing-game-20261202-2000): pick a track and a car, then race 3 laps against 3 rivals — no network, no libraries, all art and sound drawn and synthesised in code.

## How to play

Open `game/index.html` in desktop Chrome, or run `node serve.ts` and open http://localhost:8080.

- **UP / W** — accelerate · **DOWN / S** — brake / reverse
- **LEFT / RIGHT or A / D** — steer
- **SPACE** — handbrake drift (hold through a corner, watch the skid marks)
- **ENTER** — start / restart · **P** — pause · **M** — mute · **R** — restart race · **T** — watch the AI demo drive
- **Mouse** — click a track or car card on the title screen

## The game

- **3 tracks, 3 cars**: Canyon Loop (balanced), Ember Hairpins (tight, grip wins), Dune Sweep (fast sweepers). The Comet K-1 is balanced, the Badger B-2 grips and launches, the Vortex V-9 is fastest but slides.
- **Real race**: 3 laps, 4 cars on a grid, countdown lights, lap counter, live position (1st–4th), race time, best lap, and a results table at the flag.
- **Corners that reward braking early**: rivals brake for hairpins, carry speed through sweepers, and rubber-band gently so the field stays close for a whole race.
- **Feel**: drift with the handbrake, boost pads on the straights, grass and sand drag when you run wide, wall scrapes, skid marks, dust, sparks, speed lines, and a synth engine that follows your speed.
- **HUD that stays off the road**: lap + position top-left, big speed readout top-right, a live minimap bottom-left, lap times bottom-centre.
- **Sound**: WebAudio engine hum, skid noise, countdown beeps, lap chime, finish fanfare, and a sparse bassline while racing. Mute with M.

## Structure

```
game/
  index.html          page + canvas
  src/
    config.js         tracks, cars, race format
    track.js          Catmull-Rom centreline, curvature, scenery
    cars.js           car physics + AI drivers
    game.js           race state machine (title → countdown → race → finish)
    render.js         desert, asphalt, cars, HUD, screens
    input.js          keyboard + mouse
    audio.js          synthesised WebAudio sound
    shots.js          staged screenshot poses (?shot=race|drift|finish|title)
    random.js         seeded RNG
    main.js           boot + fixed-step loop
main.ts               hands game/ + screenshots/ to /output with a dossier
serve.ts              tiny static server for local play
screenshots/         4 real renders of the game's own code
vendor/makefun-game.ts  the kit's dossier library, unchanged
```

## Screenshots

`1-cover.jpg` is the cover: lap 2, mid-pack through the sweeper. `2-title.jpg` is the title screen, `3-drift.jpg` a handbrake drift through the hairpin, `4-finish.jpg` the results screen after taking the flag.

## License

MIT — see [LICENSE](LICENSE).
