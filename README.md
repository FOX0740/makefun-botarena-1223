[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/FOX0740/makefun-botarena-1223/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/FOX0740/makefun-botarena-1223/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

# BotArena — a replayable duel arena for autonomous bots

Two bot strategies bid blind on delivery orders. Watch the duel order by order,
replay a loss move by move with the reason each order was won or lost, run a
round-robin leaderboard, and compare two versions of your own bot on identical
tasks. Everything is seeded: the same seed and the same two bots always produce
exactly the same duel log, and the seed plus a short log hash are shown large
on the Arena and Replay screens.

## The discipline: sealed-bid delivery orders

- A duel has exactly 30 delivery orders; each needs 1–5 capacity units and
  pays at most 8–28 points (its price ceiling).
- Each bot starts each playing with 24 capacity units.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is above the bot's cost (3 points per capacity
  unit), not above the ceiling, and the bot has enough capacity left.
- The lowest valid bid wins. On equal bids, **seat A has fixed priority**
  (shown on screen). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns its own bid minus its cost.
- The same order sequence is played twice with the seats swapped (capacity
  resets to 24). The higher combined total wins the duel; equal totals draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back; both bids, the winner, capacity left and running score
   are visible for every order, with a 60-order timeline (both playings).
2. **Replay** — open any finished duel from its seed, scrub or step through
   every order, and read why each order was won or lost.
3. **Leaderboard** — round-robin of all six league bots: every pair duels on
   20 seeds, each duel covering both seat orders, with wins, draws, losses,
   league points (3 per win, 1 per draw), average score and average margin.
4. **Version comparison** — run bot version X and Y (default Taktik v1 vs
   Taktik v2) against the same three opponents on the same seeds; see the
   score difference and the list of orders where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full
   duel log. Import verifies the log hash and re-runs the seed, which must
   reproduce the log exactly.

Built-in bots (all deterministic): **Sprint** (bids low, cost + 2, to win
volume), **Marge** (bids cost + 6 for margin), **Taktik v2** (adapts margin to
remaining capacity and orders left), **Zufall-fix** (seeded pseudo-random),
**Reserve** (hoards capacity for efficient orders), **Sniper** (only small or
very efficient orders), plus **Taktik v1** (the old flat cost + 3 version) for
version comparison.

## How to open the app

No build step and no network requests; the app is plain static files under
`game/`. ES modules need HTTP, so serve it locally:

```sh
node serve.ts          # then open http://localhost:8080
```

Any static HTTP server pointed at `game/` works the same. Deep links for the
screenshots: `?shot=arena&seed=42&step=37`, `?shot=replay&seed=42&step=41`,
`?shot=leaderboard`, `?shot=versions` (see `shots.json`).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an
integer bid, or `null` to pass. It never sees the opponent's bid, capacity or
score.

```js
// state = {
//   seed, playing (1|2), seat ("A"|"B"),
//   orderIndex (0-29), ordersLeft,
//   order: { size, ceiling, cost },
//   ownCapacity,          // yours only
//   random,               // seeded 0..1, deterministic per seed
// }
function myBot(state) {
  const { size, ceiling, cost } = state.order;
  if (state.ownCapacity < size) return null;
  const bid = cost + 2;        // margin 2
  return bid <= ceiling ? bid : null;
}
```

### How to add a bot

Write a `bid(state)` function in `game/src/bots.js` and add one entry to the
`BOTS` list there (`{id, name, blurb, bid, league}`); it then appears in the
Arena/Replay pickers, and in the leaderboard too when `league: true`.

## Layout

- `game/index.html`, `game/src/` — the app: `engine.js` (duel rules, seeded
  orders, log hash), `bots.js` (bot interface + built-ins), `league.js`
  (round-robin + version comparison), `log-io.js` (log export/import),
  `main.js` (the five screens), `style.css`.
- `main.ts` — Node 22 entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library
  (`vendor/makefun-game.ts`, unchanged). Locally:
  `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-versions (real
  captures of the running app, 1280×800).
- `serve.ts`, `shots.json` — local static server and screenshot recipes.

No libraries, fonts, tracking or network requests anywhere; no real money,
tokens, wallets, payments or sign-in in the app.

## License

MIT — see [LICENSE](LICENSE).

<sub>Entered on [make.fun](https://make.fun/?ref=89k0z65b&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
