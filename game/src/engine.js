// BotArena duel engine: sealed-bid delivery orders, played twice with seats swapped.
// Rules (exact): 30 orders; size 1-5; ceiling 8-28; each bot starts each playing with
// 24 capacity; cost is 3 points per capacity unit; a valid bid is an integer above cost,
// at or below the ceiling, from a bot with enough capacity; the lowest valid bid wins;
// equal bids go to seat A (fixed priority, shown in the UI); the winner spends the
// capacity and earns bid - cost; no valid bid means the order goes to nobody. The same
// order sequence is then replayed with seats swapped and capacity reset to 24; the
// higher combined total wins the duel, equal totals are a draw. Everything is seeded,
// so the same seed and bots always produce the identical log and log hash.

export const ORDERS_PER_PLAYING = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "A"; // fixed tie-break: seat A wins equal bids

/** Hash any seed (number or string) to a 32-bit integer (xmur3-style). */
export function hashSeed(seed) {
  const text = String(seed);
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** Deterministic PRNG (mulberry32) seeded from any seed value. */
export function seededRandom(seed) {
  let a = hashSeed(seed);
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders for a seed: size 1-5 units, ceiling 8-28 points. */
export function createOrderSequence(seed) {
  const random = seededRandom(`orders:${seed}`);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_PLAYING; i++) {
    const size = 1 + Math.floor(random() * 5);
    const ceiling = 8 + Math.floor(random() * 21);
    orders.push({ index: i, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}

/**
 * Why a bid is invalid, or null when it is valid. A pass (null) is always allowed
 * and is reported separately by the caller, never as an invalid bid.
 */
export function bidProblem(bid, order, capacity) {
  if (bid === null || bid === undefined) return null;
  if (!Number.isInteger(bid)) return "not an integer";
  if (bid <= order.cost) return `not above cost ${order.cost}`;
  if (bid > order.ceiling) return `above ceiling ${order.ceiling}`;
  if (capacity < order.size) return `needs ${order.size} capacity, has ${capacity}`;
  return null;
}

/** Human-readable explanation of one order's outcome (the replay's "why"). */
export function explainOrder(round, nameA, nameB) {
  const { order, bids, valid, winnerSeat, profit } = round;
  const show = (bid, ok, problem) =>
    bid === null ? "pass" : ok ? `bid ${bid}` : `bid ${bid} (invalid: ${problem})`;
  const left = `${nameA} ${show(bids.A, valid.A, round.problems.A)}`;
  const right = `${nameB} ${show(bids.B, valid.B, round.problems.B)}`;
  if (winnerSeat === null) {
    return `${left} · ${right} → no valid bid, order ${order.index + 1} goes to nobody.`;
  }
  const winner = winnerSeat === "A" ? nameA : nameB;
  const winBid = bids[winnerSeat];
  let why;
  if (valid.A && valid.B && bids.A === bids.B) {
    why = `equal bids, seat ${SEAT_PRIORITY} priority decides`;
  } else if (valid.A && valid.B) {
    why = "lowest valid bid wins";
  } else {
    why = "only valid bid";
  }
  return `${left} · ${right} → ${winner} wins (${why}), profit ${winBid} − ${order.cost} = ${profit}, spends ${order.size} capacity.`;
}

/**
 * Run one full duel. botFirst and botSecond are {id, name, bid(state)} objects.
 * Playing 1 seats botFirst in seat A; playing 2 swaps the seats. Totals are kept
 * per entrant (first/second), so the swap never mixes the scores up.
 * Returns the complete, JSON-serialisable duel log including its hash.
 */
export function runDuel(botFirst, botSecond, seed) {
  const orders = createOrderSequence(seed);
  const entrants = [botFirst, botSecond];
  const totals = [0, 0];
  const playings = [];

  for (let playing = 0; playing < 2; playing++) {
    // Seat A holds entrant `playing`, seat B the other one: playing 2 is swapped.
    const seatEntrant = { A: playing, B: 1 - playing };
    const capacity = { A: START_CAPACITY, B: START_CAPACITY };
    const rounds = [];

    for (const order of orders) {
      const bids = {};
      const valid = {};
      const problems = {};
      for (const seat of ["A", "B"]) {
        const bot = entrants[seatEntrant[seat]];
        // The visible state: exactly what the brief allows a bot to see, plus a
        // seeded random value so "random" bots stay deterministic per seed.
        const state = {
          seed,
          playing: playing + 1,
          seat,
          orderIndex: order.index,
          ordersLeft: ORDERS_PER_PLAYING - order.index,
          order: { size: order.size, ceiling: order.ceiling, cost: order.cost },
          ownCapacity: capacity[seat],
          random: seededRandom(`${seed}:${playing}:${seat}:${order.index}`)(),
        };
        let bid = bot.bid(state);
        if (bid === undefined) bid = null;
        bids[seat] = bid;
        problems[seat] = bidProblem(bid, order, capacity[seat]);
        valid[seat] = bid !== null && problems[seat] === null;
      }

      let winnerSeat = null;
      if (valid.A && valid.B) winnerSeat = bids.A <= bids.B ? "A" : "B"; // tie → seat A
      else if (valid.A) winnerSeat = "A";
      else if (valid.B) winnerSeat = "B";

      let profit = 0;
      if (winnerSeat !== null) {
        profit = bids[winnerSeat] - order.cost;
        capacity[winnerSeat] -= order.size;
        totals[seatEntrant[winnerSeat]] += profit;
      }

      const round = {
        playing: playing + 1,
        order,
        bids,
        valid,
        problems,
        winnerSeat,
        winnerBot: winnerSeat === null ? null : entrants[seatEntrant[winnerSeat]].name,
        winnerEntrant: winnerSeat === null ? null : seatEntrant[winnerSeat],
        profit,
        capacityAfter: { A: capacity.A, B: capacity.B },
        totalsAfter: [totals[0], totals[1]],
      };
      round.reason = explainOrder(
        round,
        entrants[seatEntrant.A].name,
        entrants[seatEntrant.B].name,
      );
      rounds.push(round);
    }

    playings.push({
      playing: playing + 1,
      seatA: entrants[seatEntrant.A].name,
      seatB: entrants[seatEntrant.B].name,
      seatAId: entrants[seatEntrant.A].id,
      seatBId: entrants[seatEntrant.B].id,
      rounds,
    });
  }

  const log = {
    app: "BotArena",
    logVersion: 1,
    seed,
    bots: [botFirst.name, botSecond.name],
    botIds: [botFirst.id, botSecond.id],
    seatPriority: SEAT_PRIORITY,
    startCapacity: START_CAPACITY,
    orders,
    playings,
    totals,
    winner: totals[0] === totals[1] ? null : totals[0] > totals[1] ? botFirst.name : botSecond.name,
    winnerEntrant: totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1,
  };
  log.hash = hashDuelLog(log);
  return log;
}

/** Short deterministic hash (8 hex chars, FNV-1a) of a duel log, hash field excluded. */
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** All 60 rounds of a duel in play order (playing 1, then the seat-swapped playing 2). */
export function allRounds(log) {
  return [...log.playings[0].rounds, ...log.playings[1].rounds];
}
