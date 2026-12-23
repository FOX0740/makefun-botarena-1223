// BotArena entry program (Node 22, standard library only). It hands the app in:
// copies game/ (static files, no build step, no network) and screenshots/ beside
// this file into /output, then writes /output/dossier.json with make.fun's vendored
// game library, unchanged, under the gate's caps. Locally, MAKEFUN_OUTPUT_DIR
// stands in for /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The gate's caps: only text_max_bytes shapes the dossier bytes; the rest refuse
// an entry the scorer would refuse (over 4 screenshots or one over 256 KiB, over
// 993 entries in game/, over 48 MiB of game files, a game path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
  console.log("BotArena: wrote game/, screenshots/ and dossier.json to", out);
} catch (err) {
  // The grader keeps a run's output from you, so surface refusals locally.
  console.error("BotArena: buildDossier refused this entry:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
