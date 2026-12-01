# Emberfall Vale

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/FinnRin-Newa/emberfall-vale/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/FinnRin-Newa/emberfall-vale/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

Emberfall Vale is an original 2D top-down survival game, built for the
[make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).
You are a hooded keeper with a lantern in a pine vale. Gather wood, stone,
berries and herbs by day, build a campfire, walls and torches before dark,
and survive three days while ember wolves hunt at night and slimes drift
in by day. Rain and fog change what is safe; mushrooms fill your belly but
cost health; a snare turns a hunter into a meal.

## Play

Serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080. No build step, no network requests, keyboard and
mouse only.

- Move: WASD / arrow keys
- Gather / attack: click, or E
- Eat: Q
- Craft: 1 campfire (5 wood + 3 stone), 2 wall (4 wood), 3 torch
  (2 wood + 1 herb), 4 snare (3 wood + 2 herbs)
- Pause: P, mute: M

Win by surviving all 3 days, until dawn of day 4. Your score counts
gathering, kills and crafting, plus a win bonus.

## Layout

- `game/` — the playable game as static files (`index.html` plus
  `src/` modules, one clear job each: config, random, audio, input,
  world, render, shots, main)
- `screenshots/` — real renders of the game in a browser
- `main.ts` — the Node 22 entrypoint that hands the game in
  (`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `serve.ts` — local static server for play-testing

All art is drawn on canvas and all sound is synthesised WebAudio; nothing
is copied from any commercial game.
