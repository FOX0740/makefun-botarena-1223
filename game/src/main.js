// BotArena UI: Arena (live duel), Replay, Leaderboard, Version comparison and the
// Developer page — every screen driven by the real engine in engine.js, no mock data.

import { runDuel, allRounds, START_CAPACITY } from "./engine.js";
import { BOTS, botById } from "./bots.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "./league.js";
import { exportDuelLogJSON, importDuelLogJSON, downloadDuelLog } from "./log-io.js";

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get("shot") || "arena",
  botA: params.get("a") || "taktik-v2",
  botB: params.get("b") || "marge",
  seed: Number(params.get("seed") ?? 42),
  step: Math.min(60, Math.max(0, Number(params.get("step") ?? 0))),
  playing: false,
  timer: null,
  leagueSeed: 1000,
  versionSeed: 2000,
  versionX: "taktik-v1",
  versionY: "taktik-v2",
  opponents: ["sprint", "marge", "zufall-fix"],
  importNote: "",
  importError: "",
};
let log = runDuel(botById(state.botA), botById(state.botB), state.seed);

const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botOptions = (selected, leagueOnly = false) =>
  BOTS.filter((b) => !leagueOnly || b.league)
    .map((b) => `<option value="${b.id}"${b.id === selected ? " selected" : ""}>${esc(b.name)}</option>`)
    .join("");

function seedStrip() {
  return `<div class="seed-strip"><span class="lbl">SEED</span> ${esc(log.seed)} &nbsp;<span class="lbl">LOG</span> <span class="hash">#${log.hash}</span></div>`;
}

/** Snapshot at the current step: current round, per-entrant score/capacity/bid. */
function snapshot() {
  const rounds = allRounds(log);
  const current = state.step > 0 ? rounds[state.step - 1] : null;
  const next = state.step < 60 ? rounds[state.step] : null;
  const shown = current || next;
  const playing = shown.playing;
  const seatOf = (entrant) => (playing === 1 ? (entrant === 0 ? "A" : "B") : entrant === 0 ? "B" : "A");
  return {
    rounds, current, next, shown, playing, seatOf,
    score: current ? current.totalsAfter : [0, 0],
    capacity: [0, 1].map((e) => (current ? current.capacityAfter[seatOf(e)] : START_CAPACITY)),
    bid: [0, 1].map((e) => (current ? current.bids[seatOf(e)] : null)),
  };
}

function scoreboard(snap) {
  const card = (entrant) => {
    const bot = botById(log.botIds[entrant]);
    const bid = snap.bid[entrant];
    const won = snap.current && snap.current.winnerEntrant === entrant;
    return `<section class="card bot${entrant}">
      <div class="seat">SEAT ${snap.seatOf(entrant)}${snap.seatOf(entrant) === "A" ? " · TIE PRIORITY" : ""}</div>
      <h2>${esc(bot.name)}${won ? " ★" : ""}</h2>
      <div class="big-score">${snap.score[entrant]}</div>
      <div class="bid-line">${snap.current ? (bid === null ? "passed" : `bid <b>${bid}</b>`) : "bid sealed"}${won ? ` · profit +${snap.current.profit}` : ""}</div>
      <div class="capbar"><div style="width:${(snap.capacity[entrant] / START_CAPACITY) * 100}%"></div></div>
      <div class="cap-note">capacity ${snap.capacity[entrant]} / ${START_CAPACITY}</div>
    </section>`;
  };
  const o = snap.shown.order;
  const done = state.step === 60;
  return `<div class="scoreboard">
    ${card(0)}
    <section class="card order-card">
      <div class="playing">PLAYING ${snap.playing} OF 2${snap.playing === 2 ? " · SEATS SWAPPED" : ""}</div>
      <div class="order-no">Order ${o.index + 1} / 30</div>
      <div class="order-facts">
        <div><b>${o.size}</b><span>SIZE</span></div>
        <div><b>${o.ceiling}</b><span>CEILING</span></div>
        <div><b>${o.cost}</b><span>COST</span></div>
      </div>
      ${done
        ? `<div class="winner-banner">${log.winner ? `${esc(log.winner)} wins ${log.totals[0]}–${log.totals[1]}` : `Draw ${log.totals[0]}–${log.totals[1]}`}</div>`
        : `<div class="cap-note">${state.step} / 60 orders revealed · lowest valid bid wins · seat A wins ties</div>`}
    </section>
    ${card(1)}
  </div>`;
}

function timeline(snap) {
  const cells = snap.rounds.map((round, i) => {
    const revealed = i < state.step;
    const cls = !revealed ? "" : round.winnerEntrant === null ? "none" : `w${round.winnerEntrant}`;
    const now = i === state.step - 1 ? " now" : "";
    return `<div class="cell ${cls}${now}" title="Playing ${round.playing} order ${round.order.index + 1}">${round.order.index + 1}</div>`;
  }).join("");
  return `<div class="timeline">${cells}</div>
    <div class="timeline-labels"><span>▶ PLAYING 1 · ${esc(log.playings[0].seatA)} in seat A</span><span>PLAYING 2 · SEATS SWAPPED · ${esc(log.playings[1].seatA)} in seat A ▶</span></div>`;
}

function roundsTable(rounds, highlightIndex) {
  const rows = rounds.map((round) => {
    const i = (round.playing - 1) * 30 + round.order.index;
    const winner = round.winnerBot ? esc(round.winnerBot) : "nobody";
    return `<tr${i === highlightIndex ? ' class="hl"' : ""}>
      <td>P${round.playing} #${round.order.index + 1}</td><td>${round.order.size}</td><td>${round.order.ceiling}</td>
      <td>${round.bids.A ?? "pass"}</td><td>${round.bids.B ?? "pass"}</td>
      <td>${winner}</td><td>${round.profit ? "+" + round.profit : "—"}</td>
      <td>${round.totalsAfter[0]}–${round.totalsAfter[1]}</td></tr>`;
  }).join("");
  return `<table><thead><tr><th>ORDER</th><th>SIZE</th><th>CEILING</th><th>SEAT A BID</th><th>SEAT B BID</th><th>WINNER</th><th>PROFIT</th><th>TOTAL</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function duelControls(replay) {
  return `<div class="controls">
    <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seed" type="number" value="${state.seed}" style="width:90px"></label>
    <button class="btn primary" id="newDuel">New duel</button>
    ${replay ? "" : `<button class="btn" id="playPause">${state.playing ? "⏸ Pause" : "▶ Play"}</button>`}
    <button class="btn" id="stepBack">◀ Step back</button>
    <button class="btn" id="stepFwd">Step forward ▶</button>
    <button class="btn" id="restart">Restart</button>
    <button class="btn" id="exportLog">Export log JSON</button>
  </div>`;
}

function bindDuelControls() {
  const rebuild = () => {
    state.botA = document.getElementById("botA").value;
    state.botB = document.getElementById("botB").value;
    state.seed = Number(document.getElementById("seed").value) || 0;
    log = runDuel(botById(state.botA), botById(state.botB), state.seed);
    state.step = 0;
    stopPlaying();
    render();
  };
  document.getElementById("newDuel").onclick = rebuild;
  document.getElementById("stepBack").onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById("stepFwd").onclick = () => { state.step = Math.min(60, state.step + 1); render(); };
  document.getElementById("restart").onclick = () => { state.step = 0; stopPlaying(); render(); };
  document.getElementById("exportLog").onclick = () => downloadDuelLog(log);
  const play = document.getElementById("playPause");
  if (play) play.onclick = () => (state.playing ? stopPlaying() : startPlaying(), render());
}

function startPlaying() {
  if (state.step >= 60) state.step = 0;
  state.playing = true;
  state.timer = setInterval(() => {
    state.step = Math.min(60, state.step + 1);
    if (state.step >= 60) stopPlaying();
    render();
  }, 650);
}
function stopPlaying() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function renderArena() {
  const snap = snapshot();
  const recent = snap.rounds.slice(Math.max(0, state.step - 4), state.step);
  app.innerHTML = `${seedStrip()}${duelControls(false)}${scoreboard(snap)}${timeline(snap)}
    <div class="reason">${snap.current ? esc(snap.current.reason) : "Bids are sealed. Press Play or Step forward to reveal order 1 — both bots bid blind, the lowest valid bid wins."}</div>
    ${recent.length ? roundsTable(recent, state.step - 1) : ""}`;
  bindDuelControls();
}

function renderReplay() {
  const snap = snapshot();
  const from = Math.max(0, state.step - 4);
  app.innerHTML = `${seedStrip()}${duelControls(true)}
    <div class="controls"><label>Replay position</label>
      <input id="scrub" type="range" min="0" max="60" value="${state.step}">
      <b>${state.step} / 60</b></div>
    ${scoreboard(snap)}${timeline(snap)}
    <div class="reason"><b>Why:</b> ${snap.current ? esc(snap.current.reason) : "Step forward to see why each order was won or lost."}
    ${state.step === 60 ? ` Final: ${log.winner ? esc(log.winner) + " wins" : "draw"} ${log.totals[0]}–${log.totals[1]}. Same seed + same bots always reproduce log #${log.hash}.` : ""}</div>
    ${state.step ? roundsTable(snap.rounds.slice(from, state.step), state.step - 1) : ""}`;
  bindDuelControls();
  document.getElementById("scrub").oninput = (e) => { state.step = Number(e.target.value); render(); };
}

function renderLeaderboard() {
  const league = runRoundRobinLeaderboard(BOTS.filter((b) => b.league), state.leagueSeed, 20);
  const rows = league.rows.map((r, i) => `<tr${i === 0 ? ' class="hl"' : ""}>
    <td>${i + 1}. ${esc(r.name)}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td><td class="${r.avgMargin >= 0 ? "pos" : "neg"}">${r.avgMargin >= 0 ? "+" : ""}${r.avgMargin.toFixed(1)}</td></tr>`).join("");
  app.innerHTML = `<h2 class="screen-title">Leaderboard — round-robin</h2>
    <p class="lede">Every pair of the ${league.rows.length} league bots duels on 20 seeds (${league.duels} duels, seeds ${league.seedBase}–${league.seedBase + 19}).
    Each duel plays both seat orders — playing 2 is the seat-swapped replay of the same 30 orders — so seat-A tie priority favours nobody.
    League points: 3 per win, 1 per draw.</p>
    <div class="controls"><label>Seed base <input id="leagueSeed" type="number" value="${state.leagueSeed}" style="width:100px"></label>
    <button class="btn primary" id="rerunLeague">Re-run round-robin</button></div>
    <table><thead><tr><th>BOT</th><th>PLAYED</th><th>WINS</th><th>DRAWS</th><th>LOSSES</th><th>POINTS</th><th>AVG SCORE</th><th>AVG MARGIN</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="dev-strip">Developer: a bot is <code>bid(state) → integer | null</code> · logs via <code>exportDuelLogJSON</code> / <code>importDuelLogJSON</code> — see the Developer tab.</div>
    <h3>League bots</h3>
    <div class="bot-grid">${BOTS.filter((b) => b.league).map((b) => `<div><b>${esc(b.name)}</b> — ${esc(b.blurb)}</div>`).join("")}</div>`;
  document.getElementById("rerunLeague").onclick = () => {
    state.leagueSeed = Number(document.getElementById("leagueSeed").value) || 0;
    render();
  };
}

function renderVersions() {
  const cmp = compareBotVersions(
    botById(state.versionX), botById(state.versionY),
    state.opponents.map(botById), state.versionSeed, 20,
  );
  const rows = cmp.perOpponent.map((r) => `<tr><td>vs ${esc(r.opponent)}</td>
    <td>${r.scoreX} (${r.winsX}W)</td><td>${r.scoreY} (${r.winsY}W)</td>
    <td class="${r.diff >= 0 ? "pos" : "neg"}">${r.diff >= 0 ? "+" : ""}${r.diff}</td></tr>`).join("");
  const changed = cmp.changedOrders.slice(0, 7).map((c) => `<tr>
    <td>vs ${esc(c.opponent)} · seed ${c.seed} · P${c.playing} #${c.orderIndex + 1}</td>
    <td>${c.size} / ${c.ceiling}</td>
    <td>${c.bidX ?? "pass"}${c.wonX ? ` ★ +${c.profitX}` : ""}</td>
    <td>${c.bidY ?? "pass"}${c.wonY ? ` ★ +${c.profitY}` : ""}</td></tr>`).join("");
  app.innerHTML = `<h2 class="screen-title">Version comparison — ${esc(cmp.nameX)} vs ${esc(cmp.nameY)}</h2>
    <p class="lede">Both versions face the same three opponents on the same 20 seeds each (seeds ${cmp.seedBase}–${cmp.seedBase + 19}, 60 duels per version).
    Total score ${cmp.totalX} → ${cmp.totalY} (<b>${cmp.diff >= 0 ? "+" : ""}${cmp.diff}</b>), duel wins ${cmp.winsX} → ${cmp.winsY}.
    ${cmp.changedOrders.length} orders changed outcome between the two versions.</p>
    <div class="controls">
      <label>Version X <select id="versionX">${botOptions(state.versionX)}</select></label>
      <label>Version Y <select id="versionY">${botOptions(state.versionY)}</select></label>
      ${state.opponents.map((id, i) => `<label>Opp ${i + 1} <select id="opp${i}">${botOptions(id, true)}</select></label>`).join("")}
      <label>Seed base <input id="versionSeed" type="number" value="${state.versionSeed}" style="width:100px"></label>
      <button class="btn primary" id="rerunVersions">Compare</button></div>
    <table><thead><tr><th>OPPONENT (20 SEEDS EACH)</th><th>${esc(cmp.nameX).toUpperCase()} SCORE</th><th>${esc(cmp.nameY).toUpperCase()} SCORE</th><th>DIFF</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <h3>Orders where the result changed (first ${Math.min(7, cmp.changedOrders.length)} of ${cmp.changedOrders.length})</h3>
    <table><thead><tr><th>ORDER</th><th>SIZE / CEILING</th><th>${esc(cmp.nameX).toUpperCase()}</th><th>${esc(cmp.nameY).toUpperCase()}</th></tr></thead>
    <tbody>${changed}</tbody></table>`;
  document.getElementById("rerunVersions").onclick = () => {
    state.versionX = document.getElementById("versionX").value;
    state.versionY = document.getElementById("versionY").value;
    state.opponents = [0, 1, 2].map((i) => document.getElementById(`opp${i}`).value);
    state.versionSeed = Number(document.getElementById("versionSeed").value) || 0;
    render();
  };
}

function renderDeveloper() {
  app.innerHTML = `<h2 class="screen-title">Developer page — bot interface &amp; duel logs</h2>
    <p class="lede">A bot is a JavaScript function that receives the visible state and returns an integer bid or
    <code>null</code> to pass. It never sees the opponent's bid, capacity or score. Add a bot by writing a
    <code>bid</code> function in <code>game/src/bots.js</code> and adding it to the <code>BOTS</code> list.</p>
    <div class="grid2">
      <div><pre>// state = {
//   seed, playing (1|2), seat ("A"|"B"),
//   orderIndex (0-29), ordersLeft,
//   order: { size, ceiling, cost },
//   ownCapacity,          // yours only
//   random,               // seeded 0..1
// }
function myBot(state) {
  const { size, ceiling, cost } = state.order;
  if (state.ownCapacity &lt; size) return null;
  const bid = cost + 2;        // margin 2
  return bid &lt;= ceiling ? bid : null;
}</pre>
      <table><thead><tr><th>BUILT-IN BOT</th><th>STRATEGY</th></tr></thead><tbody>
      ${BOTS.map((b) => `<tr><td>${esc(b.name)}</td><td style="text-align:left">${esc(b.blurb)}</td></tr>`).join("")}
      </tbody></table></div>
      <div>
        <p class="lede">Current duel: seed ${esc(log.seed)}, log <b>#${log.hash}</b> (${esc(log.bots[0])} vs ${esc(log.bots[1])}).
        Export the full log as JSON, or paste a log to import and verify it — the hash is recomputed and,
        for built-in bots, the seed is re-run and must reproduce the log exactly.</p>
        <textarea id="logText">${esc(exportDuelLogJSON(log))}</textarea>
        <div class="controls">
          <button class="btn primary" id="downloadLog">Download log JSON</button>
          <button class="btn" id="importLog">Import &amp; verify</button>
          <label>or file <input id="logFile" type="file" accept=".json,application/json"></label>
        </div>
        ${state.importNote ? `<p class="status">✓ ${esc(state.importNote)}</p>` : ""}
        ${state.importError ? `<p class="status err">✗ ${esc(state.importError)}</p>` : ""}
      </div>
    </div>`;
  document.getElementById("downloadLog").onclick = () => downloadDuelLog(log);
  const doImport = (text) => {
    try {
      const result = importDuelLogJSON(text);
      log = result.log;
      state.botA = log.botIds[0];
      state.botB = log.botIds[1];
      state.seed = log.seed;
      state.step = 60;
      state.importNote = `Imported ${log.bots[0]} vs ${log.bots[1]}, seed ${log.seed}, log #${log.hash} — ${result.note}. Open Replay to step through it.`;
      state.importError = "";
    } catch (err) {
      state.importError = err.message;
      state.importNote = "";
    }
    render();
  };
  document.getElementById("importLog").onclick = () => doImport(document.getElementById("logText").value);
  document.getElementById("logFile").onchange = async (e) => {
    const file = e.target.files[0];
    if (file) doImport(await file.text());
  };
}

function render() {
  document.querySelectorAll("#tabs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.screen === state.screen));
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
     versions: renderVersions, developer: renderDeveloper }[state.screen] || renderArena)();
}

document.querySelectorAll("#tabs button").forEach((b) => {
  b.onclick = () => { state.screen = b.dataset.screen; stopPlaying(); render(); };
});
// Arrow keys step through the duel on the Arena and Replay screens.
document.addEventListener("keydown", (e) => {
  if (state.screen !== "arena" && state.screen !== "replay") return;
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
  if (e.key === "ArrowRight") { state.step = Math.min(60, state.step + 1); render(); }
  if (e.key === "ArrowLeft") { state.step = Math.max(0, state.step - 1); render(); }
});
render();
