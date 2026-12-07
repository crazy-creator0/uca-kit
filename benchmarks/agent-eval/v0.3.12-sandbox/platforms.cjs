#!/usr/bin/env node
"use strict";
// Part 1 of PROTOCOL.md: install every platform and tier into a new folder with the real CLI, run doctor, and follow
// references from the entry file (two hops at most) to R-NEW and, in standard and max, to the new-app pack.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..", "..");
const CLI = path.join(ROOT, "bin", "cli.cjs");
const ENTRY = {
  generic: "AGENTS.md", codex: "AGENTS.md", opencode: "AGENTS.md", claude: "CLAUDE.md", gemini: "GEMINI.md",
  copilot: ".github/copilot-instructions.md", cursor: ".cursor/rules/universal-coding-agent-kit.mdc",
  windsurf: ".windsurf/rules/universal-coding-agent-kit.md", devin: ".devin/rules/universal-coding-agent-kit.md",
  junie: ".junie/rules/universal-coding-agent-kit.md", jetbrains: ".aiassistant/rules/universal-coding-agent-kit.md"
};
const refs = (text) => [...text.matchAll(/`((?:\.?[\w-]+\/)*[\w.-]+\.(?:md|mdc))`|@([\w./-]+\.md)|\]\(([^)#\s]+\.md)/g)].map((m) => m[1] || m[2] || m[3]);

function reach(dir, entry) {
  const seen = new Set([entry]);
  let frontier = [entry];
  for (let hop = 0; hop < 2; hop++) {
    const next = [];
    for (const file of frontier) {
      const full = path.join(dir, file);
      if (!fs.existsSync(full)) continue;
      for (const ref of refs(fs.readFileSync(full, "utf8"))) if (!seen.has(ref) && fs.existsSync(path.join(dir, ref))) { seen.add(ref); next.push(ref); }
    }
    frontier = next;
  }
  return seen;
}

const rows = [];
for (const platform of Object.keys(ENTRY)) {
  for (const tier of ["lite", "standard", "max"]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `uca-${platform}-${tier}-`));
    const init = spawnSync(process.execPath, [CLI, "init", dir, "--platform", platform, "--tier", tier, "--yes"], { encoding: "utf8" });
    const doctor = spawnSync(process.execPath, [CLI, "doctor", dir], { encoding: "utf8" });
    const files = reach(dir, ENTRY[platform]);
    const text = [...files].map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    const rNew = /R-NEW/.test(text);
    const pack = tier === "lite" ? "n/a" : files.has(".agents/packs/new-app.md") || /`\.agents\/packs\/new-app\.md`/.test(text) && fs.existsSync(path.join(dir, ".agents/packs/new-app.md"));
    const ok = init.status === 0 && doctor.status === 0 && rNew && pack !== false;
    rows.push({ platform, tier, init: init.status, doctor: doctor.status, rNew, pack, ok });
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
for (const r of rows) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.platform.padEnd(9)} ${r.tier.padEnd(8)} init ${r.init} doctor ${r.doctor} R-NEW ${r.rNew} pack ${r.pack}`);
const passed = rows.filter((r) => r.ok).length;
console.log(`${passed} of ${rows.length} pass`);
process.exitCode = passed === rows.length ? 0 : 1;
