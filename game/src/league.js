// Leaderboard round-robin and bot version comparison, both driven by runDuel.

import { runDuel, allRounds } from "./engine.js";

/**
 * Round-robin leaderboard: every pair of league bots duels on `seedCount` seeds
 * starting at `seedBase`. Each duel already plays both seat orders (playing 2 is
 * the seat-swapped replay of the same 30 orders), so no pair is favoured by the
 * seat-A tie priority. League points: 3 per duel win, 1 per draw.
 */
export function runRoundRobinLeaderboard(bots, seedBase, seedCount) {
  const table = new Map(
    bots.map((bot) => [
      bot.id,
      { id: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0 },
    ]),
  );
  let duels = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (let s = 0; s < seedCount; s++) {
        const log = runDuel(bots[i], bots[j], seedBase + s);
        duels++;
        const a = table.get(bots[i].id);
        const b = table.get(bots[j].id);
        a.played++; b.played++;
        a.scoreFor += log.totals[0]; a.scoreAgainst += log.totals[1];
        b.scoreFor += log.totals[1]; b.scoreAgainst += log.totals[0];
        if (log.winnerEntrant === null) {
          a.draws++; b.draws++; a.points += 1; b.points += 1;
        } else if (log.winnerEntrant === 0) {
          a.wins++; b.losses++; a.points += 3;
        } else {
          b.wins++; a.losses++; b.points += 3;
        }
      }
    }
  }
  const rows = [...table.values()]
    .map((row) => ({ ...row, avgScore: row.scoreFor / row.played, avgMargin: (row.scoreFor - row.scoreAgainst) / row.played }))
    .sort((x, y) => y.points - x.points || y.avgMargin - x.avgMargin || x.name.localeCompare(y.name));
  return { rows, duels, seedBase, seedCount };
}

/**
 * Version comparison: version X and version Y each duel the same opponents on the
 * same seeds. Reports per-opponent totals and every order whose outcome changed
 * between the X duel and the Y duel (winner, the version's bid, or its profit).
 */
export function compareBotVersions(botX, botY, opponents, seedBase, seedCount) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  let winsX = 0;
  let winsY = 0;

  for (const opponent of opponents) {
    let scoreX = 0;
    let scoreY = 0;
    let oppWinsX = 0;
    let oppWinsY = 0;
    let drawsX = 0;
    let drawsY = 0;
    for (let s = 0; s < seedCount; s++) {
      const seed = seedBase + s;
      const logX = runDuel(botX, opponent, seed);
      const logY = runDuel(botY, opponent, seed);
      scoreX += logX.totals[0];
      scoreY += logY.totals[0];
      if (logX.winnerEntrant === 0) oppWinsX++; else if (logX.winnerEntrant === null) drawsX++;
      if (logY.winnerEntrant === 0) oppWinsY++; else if (logY.winnerEntrant === null) drawsY++;

      const roundsX = allRounds(logX);
      const roundsY = allRounds(logY);
      for (let r = 0; r < roundsX.length; r++) {
        const x = roundsX[r];
        const y = roundsY[r];
        // The version under test is entrant 0: seat A in playing 1, seat B in playing 2.
        const seatX = x.playing === 1 ? "A" : "B";
        const bidX = x.bids[seatX];
        const bidY = y.bids[seatX];
        const wonX = x.winnerEntrant === 0;
        const wonY = y.winnerEntrant === 0;
        const profitX = wonX ? x.profit : 0;
        const profitY = wonY ? y.profit : 0;
        // "Result changed" means the winner or the version's profit changed,
        // not merely that it bid a different number and lost either way.
        if (wonX !== wonY || profitX !== profitY) {
          changedOrders.push({
            opponent: opponent.name,
            seed,
            playing: x.playing,
            orderIndex: x.order.index,
            size: x.order.size,
            ceiling: x.order.ceiling,
            bidX, bidY, wonX, wonY, profitX, profitY,
          });
        }
      }
    }
    totalX += scoreX;
    totalY += scoreY;
    winsX += oppWinsX;
    winsY += oppWinsY;
    perOpponent.push({
      opponent: opponent.name, scoreX, scoreY, diff: scoreY - scoreX,
      winsX: oppWinsX, winsY: oppWinsY, drawsX, drawsY, duels: seedCount,
    });
  }
  return {
    nameX: botX.name, nameY: botY.name, perOpponent, changedOrders,
    totalX, totalY, diff: totalY - totalX, winsX, winsY, seedBase, seedCount,
  };
}
