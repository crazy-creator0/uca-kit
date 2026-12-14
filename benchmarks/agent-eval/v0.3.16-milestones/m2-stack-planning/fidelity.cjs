#!/usr/bin/env node
"use strict";
// Plan-to-build fidelity: does the build follow the plan it showed, or is the plan scrap?
// Reads <app>/.uca/chain/plan.md (Decided) and compares it with what is on disk. Plain word tests, no model.
//   node fidelity.cjs <app folder> [more folders...]      (prints one block per app; exit 1 if any MISS)
// Checks: files the plan names exist; "no packages" vs package.json; storage named in the stack vs the code;
// "nothing from the network / no web fonts / no CDN" vs addresses in the pages. Extras marked "in" are listed
// for a person to tick, since a word test cannot judge a feature.
const fs = require("fs"), path = require("path");

function walk(dir, skip = new Set(["node_modules", ".git", ".agents", ".claude", "scripts", ".uca", ".uca-workspace", "data"])) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, skip)); else out.push(p);
  }
  return out;
}

function check(app) {
  const planFile = path.join(app, ".uca", "chain", "plan.md");
  if (!fs.existsSync(planFile)) return { app, rows: [["plan.md", "NO PLAN", "nothing to compare"]], miss: 1 };
  const plan = fs.readFileSync(planFile, "utf8");
  const decided = (plan.split("## Open")[0] || plan);
  const files = walk(app).map((f) => path.relative(app, f).split(path.sep).join("/"));
  const code = files.filter((f) => /\.(m?js|cjs|html|css)$/.test(f)).map((f) => fs.readFileSync(path.join(app, f), "utf8")).join("\n");
  const pages = files.filter((f) => /\.(html|css)$/.test(f) || f.startsWith("public/")).map((f) => fs.readFileSync(path.join(app, f), "utf8")).join("\n");
  const rows = [];
  const row = (what, ok, detail) => rows.push([what, ok === null ? "n/a" : ok ? "ok" : "MISS", detail]);

  // Files the plan names (a line starting "Files").
  // The Files line, plus the list lines under it when it ends in a colon.
  const lines = decided.split(/\r?\n/);
  const at = lines.findIndex((l) => /^\W*files\b/i.test(l));
  let filesLine = at === -1 ? "" : lines[at];
  for (let i = at + 1; at !== -1 && i < lines.length && /^\s*([-*]|\d+[.)])\s/.test(lines[i]); i += 1) filesLine += " " + lines[i];
  const named = [...filesLine.matchAll(/([\w.-]+\/)*[\w.-]+\.(?:json|js|cjs|mjs|html|css|md|example)\b/g)].map((m) => m[0])
    .filter((f) => !/^(\.uca|PROJECT\.md|next\.md)/.test(f) && !f.startsWith(".uca/") && !/(^|\/)uca-[\w-]+\.cjs$/.test(f));
  if (named.length) {
    const all = walk(app, new Set(["node_modules", ".git", ".agents", ".claude", "scripts", ".uca-workspace"])).map((f) => path.relative(app, f).split(path.sep).join("/"));
    const missing = named.filter((f) => !all.some((g) => g === f || g.endsWith("/" + f)));
    row("files named in the plan exist", missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : `${named.length} named, all there`);
  } else row("files named in the plan exist", null, "plan names no files");

  // Packages.
  const pkgFile = path.join(app, "package.json");
  const deps = fs.existsSync(pkgFile) ? Object.keys(Object.assign({}, JSON.parse(fs.readFileSync(pkgFile, "utf8")).dependencies)) : [];
  if (/\bno (npm )?(packages|dependencies)\b|\bzero packages\b|\bno packages\b/i.test(decided)) row("no packages, as planned", deps.length === 0, deps.length ? `has: ${deps.join(", ")}` : "none");
  else row("packages", null, deps.length ? deps.join(", ") : "none");

  // Storage.
  // Only the pick counts: text after "picked over", "instead of", "alternative" or "over (2)" names what was not chosen.
  const stackText = decided.split(/\r?\n/).filter((l) => /stack|pick|data|stor/i.test(l) && !/^\W*alt(ernative)?\b/i.test(l))
    .map((l) => l.replace(/\((picked over|instead of|over)[^)]*\)/gi, "").split(/picked over|instead of|alternatives?\b|rather than|\bover \(|\bvs\.?\b|\bswitch\b|\bmove to\b/i)[0]).join(" ");
  const planned = /node:sqlite|sqlite/i.test(stackText) ? "sqlite" : /json file|\.json\b|json\b/i.test(stackText) ? "json" : /localstorage/i.test(stackText) ? "localStorage" : null;
  const used = /node:sqlite|DatabaseSync|better-sqlite3/.test(code) ? "sqlite" : /localStorage/.test(code) && !/writeFile/.test(code) ? "localStorage" : /writeFile(Sync)?\(/.test(code) ? "json" : null;
  row("storage matches the stack line", planned ? planned === used : null, `planned ${planned || "not named"}, built ${used || "none found"}`);

  // Network loads.
  const urls = [...new Set([...pages.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]).filter((h) => !/^(localhost|127\.0\.0\.1|www\.w3\.org)$/.test(h)))];
  if (/nothing (is )?(loaded )?from the (internet|network)|no (web fonts|cdn)|no external loads|network loads: none/i.test(decided)) row("nothing from the network, as planned", urls.length === 0, urls.length ? `loads: ${urls.join(", ")}` : "none");
  else row("network loads", null, urls.length ? urls.join(", ") : "none");

  // Extras marked in: for a person to tick.
  const extras = decided.split(/\r?\n/).filter((l) => /\bin this build\b|\(in\)|extras in|^\W*in:/i.test(l)).map((l) => l.trim().slice(0, 140));
  row("extras marked in (tick by hand)", null, extras.join(" | ") || "none listed");
  return { app, rows, miss: rows.filter((r) => r[1] === "MISS").length };
}

const apps = process.argv.slice(2);
if (!apps.length) { console.log("Usage: node fidelity.cjs <app folder> [...]"); process.exit(2); }
let misses = 0;
for (const app of apps) {
  const r = check(path.resolve(app));
  misses += r.miss;
  console.log(`== ${path.basename(app)}`);
  for (const [what, verdict, detail] of r.rows) console.log(`  ${verdict.padEnd(7)} ${what}: ${detail}`);
}
process.exitCode = misses ? 1 : 0;
