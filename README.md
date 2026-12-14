# Ashbanner Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/dalimenahoy-beep/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/dalimenahoy-beep/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

![Ashbanner Tactics](screenshots/1-cover.jpg)

The vale burned, and the ash learned to march. **Ashbanner Tactics** is a
turn-based squad tactics game: lead five banners — Knight, Archer,
Pyromancer, Cleric and Rogue — across three battlefields against the ash
host. Hold the bridge at Ember Ford, survive the Cinderwood ambush, and put
out the Ash Warlord on his pyre. Wounds carry between maps; the squad only
binds some of them on the march.

## How to play

- **Select a unit** (click, `Tab`, or `1`–`5`). Blue tiles are movement,
  red outlines are weapon range, gold pips are its 2 action points.
- **Move, attack, ability — any order.** Click a blue tile to move; click a
  foe in range to see the **combat forecast** (hit %, damage range, crit,
  and the counterattack coming back), click again to strike.
- **Terrain matters.** Cinderwood hides you (+20 evade), high ground extends
  bows and staves (+1 range, +10 accuracy), old ruins mend and protect,
  ember fields burn, and the ember river only crosses at the bridge.
- **Combine abilities.** The Knight's Shieldwall shelters adjacent allies,
  the Archer's Piercing Shot ignores cover, the Pyromancer's Fireball
  splashes, the Cleric mends and cleanses poison, the Rogue flanks for
  bonus damage and crits — then vanishes in smoke.
- **The ash fights back.** Husks press, spitters poison from range, shades
  hunt your wounded, brutes soak hits and crush, and the Warlord commands
  the final field. The AI scores kills, target value, cover and exposure
  for every move it makes.
- `Enter` ends the turn, `Esc` cancels, right-click cancels, `M` mutes.

## Run it

Static files, no build step, no network:

```sh
node serve.ts          # then open http://localhost:8080
```

Hand-in (what the grader runs):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell; `game/src/` holds the game, one job per file:
  `config.js` (classes, terrain, tuning), `maps.js` (the three battlefields),
  `state.js` (campaign state), `rules.js` (movement, forecast, combat),
  `ai.js` (the ash host's brain), `render.js` (all canvas drawing),
  `input.js` (mouse/keyboard), `audio.js` (synthesized sound), `main.js`
  (flow, animation, enemy phase).
- `main.ts` — copies `game/` and `screenshots/` to the output and writes
  `dossier.json` with the vendored make.fun library in `vendor/`.
- `screenshots/` — four real renders of the game (title, battle, forecast,
  victory), captured from `?shot=` scenes in headless Chromium.

Built for the [make.fun turn-based tactics bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?ref=fgm20ny4). MIT licensed.
