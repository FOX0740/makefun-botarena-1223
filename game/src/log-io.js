// Duel log export and import: a full duel as JSON, verified on the way back in.

import { hashDuelLog, runDuel } from "./engine.js";
import { botById } from "./bots.js";

/** Export a full duel log as pretty JSON text (seed, orders, every bid, hash). */
export function exportDuelLogJSON(log) {
  return JSON.stringify(log, null, 2);
}

/**
 * Import a duel log from JSON text and verify it: the stored hash must match the
 * recomputed hash, and when both bots are built-ins the duel is re-run from the
 * seed and must reproduce the imported log exactly. Returns {log, verified, note}
 * or throws an Error naming the problem.
 */
export function importDuelLogJSON(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    throw new Error("not valid JSON");
  }
  if (!log || log.app !== "BotArena" || !Array.isArray(log.playings) || log.playings.length !== 2) {
    throw new Error("not a BotArena duel log (needs app, seed, bots and two playings)");
  }
  if (typeof log.hash !== "string" || hashDuelLog(log) !== log.hash) {
    throw new Error(`log hash mismatch: file says ${log.hash}, contents hash to ${hashDuelLog(log)}`);
  }
  let note = "hash verified";
  try {
    const rerun = runDuel(botById(log.botIds[0]), botById(log.botIds[1]), log.seed);
    if (JSON.stringify(rerun) !== JSON.stringify(log)) {
      throw new Error("re-running the seed does not reproduce this log");
    }
    note = "hash verified and seed re-run reproduces the log exactly";
  } catch (err) {
    if (!String(err.message).startsWith("unknown bot")) throw err;
    note = "hash verified (bots not built-in, seed re-run skipped)";
  }
  return { log, verified: true, note };
}

/** Trigger a browser download of the exported duel log JSON. */
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJSON(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
