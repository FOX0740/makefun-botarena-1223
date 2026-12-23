// Built-in BotArena bots. Bot interface: a bot is an object {id, name, blurb, bid}
// where bid(state) returns an integer bid or null to pass. The state a bot may see:
// {seed, playing, seat, orderIndex, ordersLeft, order:{size, ceiling, cost},
//  ownCapacity, random} — never the opponent's bid, capacity or score (sealed bids).
// `random` is seeded from the duel seed, so every bot here is fully deterministic.
// To add a bot: write a bid function like the ones below and add it to BOTS.

/** Clamp a wanted margin into a legal bid, or pass when no legal bid fits. */
function bidWithMargin(state, margin) {
  const { size, ceiling, cost } = state.order;
  if (state.ownCapacity < size) return null;
  const bid = Math.min(ceiling, cost + Math.max(1, Math.round(margin)));
  return bid > cost ? bid : null;
}

/** Sprint: bids low (cost + 2) to win volume; burns capacity early. */
export function sprintBot(state) {
  return bidWithMargin(state, 2);
}

/** Marge: bids for margin — cost + 6, and passes when the ceiling is too thin. */
export function margeBot(state) {
  const { ceiling, cost } = state.order;
  if (ceiling < cost + 4) return null;
  return bidWithMargin(state, 6);
}

/** Taktik v1 (old version): a flat cost + 3 on everything it can carry. */
export function taktikV1Bot(state) {
  return bidWithMargin(state, 3);
}

/**
 * Taktik v2 (current): adapts to remaining capacity and orders left. Capacity is
 * scarce when what is left is small next to the orders still to come, so it bids
 * higher (or passes on bulky, thin orders) and spends freely when capacity would
 * otherwise go to waste at the end.
 */
export function taktikV2Bot(state) {
  const { size, ceiling, cost } = state.order;
  const headroom = ceiling - cost;
  if (headroom < 1 || state.ownCapacity < size) return null;
  const expectedDemand = state.ordersLeft * 3; // average order needs 3 units
  const scarcity = expectedDemand / Math.max(1, state.ownCapacity);
  const efficiency = headroom / size; // possible profit per capacity unit
  if (scarcity > 2.2 && efficiency < 1.6 && state.ordersLeft > 4) return null;
  let margin = 1 + scarcity * 1.4 - Math.min(2, efficiency * 0.35);
  if (state.ordersLeft <= 3) margin = 1; // endgame: unused capacity is worthless
  return bidWithMargin(state, Math.min(margin, headroom, 8));
}

/** Zufall-fix: seeded pseudo-random margin 1-8, passes about one order in ten. */
export function zufallFixBot(state) {
  if (state.random < 0.1) return null;
  return bidWithMargin(state, 1 + Math.floor(state.random * 8));
}

/** Reserve: hoards capacity for efficient orders, then spends it all late. */
export function reserveBot(state) {
  const { size, ceiling, cost } = state.order;
  const efficiency = (ceiling - cost) / size;
  if (state.ordersLeft > 8 && efficiency < 2.4) return null;
  if (state.ordersLeft > 4 && state.ownCapacity - size < 6 && efficiency < 3) return null;
  return bidWithMargin(state, state.ordersLeft <= 4 ? 1 : 3);
}

/** Sniper: only small or very efficient orders, at cost + 2. */
export function sniperBot(state) {
  const { size, ceiling, cost } = state.order;
  const efficiency = (ceiling - cost) / size;
  if (size > 3 && efficiency < 2.5) return null;
  if (efficiency < 1.2) return null;
  return bidWithMargin(state, 2);
}

/** Every built-in bot; `league: true` bots play the leaderboard round-robin. */
export const BOTS = [
  { id: "sprint", name: "Sprint", blurb: "Bids cost + 2, wins volume, burns capacity early.", bid: sprintBot, league: true },
  { id: "marge", name: "Marge", blurb: "Bids cost + 6 for margin; passes on thin ceilings.", bid: margeBot, league: true },
  { id: "taktik-v2", name: "Taktik v2", blurb: "Adapts margin to remaining capacity and orders left.", bid: taktikV2Bot, league: true },
  { id: "zufall-fix", name: "Zufall-fix", blurb: "Seeded pseudo-random margin 1-8, sometimes passes.", bid: zufallFixBot, league: true },
  { id: "reserve", name: "Reserve", blurb: "Hoards capacity for efficient orders, spends late.", bid: reserveBot, league: true },
  { id: "sniper", name: "Sniper", blurb: "Only small or very efficient orders, at cost + 2.", bid: sniperBot, league: true },
  { id: "taktik-v1", name: "Taktik v1", blurb: "Old version: flat cost + 3 on everything it can carry.", bid: taktikV1Bot, league: false },
];

/** Look a built-in bot up by id (throws on an unknown id). */
export function botById(id) {
  const bot = BOTS.find((b) => b.id === id);
  if (!bot) throw new Error(`unknown bot: ${id}`);
  return bot;
}
