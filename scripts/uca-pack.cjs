#!/usr/bin/env node
"use strict";

// Builds the task packs in .agents/packs/: one file per new-build path holding, in order, every section that
// path reads, so a model makes one read instead of one per section. Packs are generated from the source files and
// never edited by hand. Exit codes: 0 written or up to date, 1 a pack differs from its sources (--check), 2 usage.

const fs = require("node:fs");
const path = require("node:path");
const { pick, readWhole, resolve } = require("./uca-read.cjs");

const ROOT = path.join(__dirname, "..");
const AGENTS_DIR = path.join(ROOT, ".agents");
const PACKS_DIR = path.join(AGENTS_DIR, "packs");

// A hand edit to a pack fails the sync test (tests/pack.test.cjs); edit the source sections, then rerun this script.
// Each part is [name, how]: how is "read-first", "list", "full" or a section heading, as uca-read takes them.
// The design direction is left out: the model picks one from the list and reads only that one.
const PACKS = {
  "small-build": {
    title: "Small build",
    parts: [
      ["new-project", "read-first"], ["new-project", "Small build"],
      ["design-taste-discovery", "Small build"],
      ["design-taste-discovery/directions", "list"],
      ["testing-and-code-review", "Check it like the user"]
    ]
  },
  "brand-piece": {
    title: "Brand piece",
    parts: [["new-project", "Brand piece"]]
  },
  "new-app": {
    title: "New app",
    parts: [
      ["new-project", "read-first"], ["new-project", "Size the plan first"], ["new-project", "Steps"], ["new-project", "Senior finish"],
      ["design-taste-discovery", "read-first"], ["design-taste-discovery", "Step 1"], ["design-taste-discovery", "Step 3"], ["design-taste-discovery", "Step 7"],
      ["design-taste-discovery/directions", "list"],
      ["design-taste-discovery/review", "full"],
      ["frontend-engineering", "read-first"], ["frontend-engineering", "Stack decision"],
      ["testing-and-code-review", "read-first"], ["testing-and-code-review", "Check it like the user"]
    ]
  }
};

function partText([name, how], agentsDir) {
  const file = resolve(name, agentsDir);
  if (!file) throw new Error(`pack: no skill or workflow named ${name}`);
  const options = how === "full" ? { full: true } : how === "list" ? { list: true } : how === "read-first" ? {} : { section: how };
  const result = pick(readWhole(file, agentsDir), options);
  if (!result.ok) throw new Error(`pack: ${name} has no section "${how}"`);
  // The list of other sections after a Read first block is for choosing what to read next; a pack has chosen.
  // A pointer to the pack inside a part is dropped: the model is already reading the pack.
  // Inside a pack the routing is decided, so a Read first block keeps only its Must do and Done when lines.
  const text = how === "read-first" ? result.text.replace(/^## Read first\n/m, "").replace(/^(Use when|Not when|Stop here if|Next):[^\n]*(?:\n|$)/gm, "") : result.text;
  return text.replace(/^Pack: [^\n]*\n/m, "").replace(/\n\n\(Read first block only\. Sections: [^\n]*\)$/, "").replace(/^Read on only for[^\n]*(?:\n|$)/gm, "");
}

// A pointer to a section that is already in the pack becomes "(in this pack)", so the model does not read it again.
function inPack(text, parts) {
  return text.replace(/`node scripts\/uca-read\.cjs ([a-z0-9/-]+) --list`/g, (whole, name) =>
    parts.some(([n, how]) => n === name && how === "list") ? "in this pack" : whole).replace(/`node scripts\/uca-read\.cjs ([a-z0-9/-]+) --section "([^"]+)"`/g, (whole, name, section) =>
    parts.some(([n, how]) => n === name && how.toLowerCase().startsWith(section.toLowerCase())) ? "in this pack" : whole);
}

function build(name, agentsDir = AGENTS_DIR) {
  const pack = PACKS[name];
  const body = pack.parts.map((part) => inPack(partText(part, agentsDir), pack.parts)).join("\n\n");
  const directions = pack.parts.some(([n]) => n === "design-taste-discovery/directions") ? ' Read only the design direction you pick: `node scripts/uca-read.cjs design-taste-discovery/directions --section "<name>"`.' : "";
  const header = `# Pack: ${pack.title}\nEvery section this task reads, in order; do not open them again, or any other skill, profile or workflow file.${directions}`;
  return `${header}\n\n${body}\n`;
}

function main(argv = process.argv.slice(2), { agentsDir = AGENTS_DIR, packsDir = PACKS_DIR, out = console.log, err = console.error } = {}) {
  if (argv.includes("--help") || argv.includes("-h")) {
    out("uca-pack — build the task packs in .agents/packs/ from their source sections\n\nUsage:\n  node scripts/uca-pack.cjs           write every pack\n  node scripts/uca-pack.cjs --check   exit 1 if a pack differs from its sources");
    return 0;
  }
  const unknown = argv.filter((arg) => arg !== "--check");
  if (unknown.length) {
    err(`Error: unknown argument ${unknown[0]}`);
    return 2;
  }
  const check = argv.includes("--check");
  const stale = [];
  for (const name of Object.keys(PACKS)) {
    const file = path.join(packsDir, `${name}.md`);
    const text = build(name, agentsDir);
    const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : null;
    if (current === text) continue;
    if (check) stale.push(name);
    else {
      fs.mkdirSync(packsDir, { recursive: true });
      fs.writeFileSync(file, text, "utf8");
      out(`wrote .agents/packs/${name}.md`);
    }
  }
  if (stale.length) {
    err(`Packs out of date: ${stale.join(", ")}. Run node scripts/uca-pack.cjs`);
    return 1;
  }
  if (check) out("packs up to date");
  return 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { PACKS, build, main };
