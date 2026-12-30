"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const { PACKS, build, main } = require(path.join(ROOT, "scripts", "uca-pack.cjs"));
const { report } = require(path.join(ROOT, "scripts", "uca-context-report.cjs"));
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8").replace(/\r\n/g, "\n");
const quiet = { out: () => {}, err: () => {} };

test("every pack on disk matches its source sections", () => {
  for (const name of Object.keys(PACKS)) assert.equal(read(`.agents/packs/${name}.md`), build(name), `${name}: run node scripts/uca-pack.cjs`);
  assert.equal(main(["--check"], quiet), 0);
});

test("--check fails on a hand-edited pack and the writer repairs it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-pack-"));
  try {
    for (const name of Object.keys(PACKS)) fs.writeFileSync(path.join(dir, `${name}.md`), `${build(name)}edited by hand\n`);
    assert.equal(main(["--check"], { ...quiet, packsDir: dir }), 1);
    assert.equal(main([], { ...quiet, packsDir: dir }), 0);
    assert.equal(main(["--check"], { ...quiet, packsDir: dir }), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a pack sends no read for a section it already holds", () => {
  for (const [name, pack] of Object.entries(PACKS)) {
    const text = build(name);
    for (const [part, how] of pack.parts) {
      if (how === "list") assert.ok(!text.includes(`uca-read.cjs ${part} --list`), `${name}: ${part} --list`);
      else if (!["read-first", "full"].includes(how)) assert.ok(!text.includes(`uca-read.cjs ${part} --section "${how}"`), `${name}: ${part} ${how}`);
    }
    assert.ok(!text.includes("(Read first block only."), `${name} keeps a section list`);
  }
});

test("the new-build entry and the Route table point to the packs", () => {
  assert.match(read("AGENTS.md"), /`\.agents\/packs\/small-build\.md` alone[^\n]*`\.agents\/packs\/new-app\.md`, or `\.agents\/packs\/brand-piece\.md` for a logo, intro or animation; show the plan block and wait for "go ahead"/);
  for (const tier of ["standard", "full"]) assert.match(read(`.agents/${tier}/CORE.md`), /\| A new app, site, page or tool \|[^\n]*`\.agents\/packs\/`/);
  const tiers = JSON.parse(read(".agents/tiers.json"));
  for (const tier of ["standard", "full"]) assert.ok(tiers[tier].include.includes(".agents/packs"), tier);
  assert.ok(!tiers.lite.include.includes(".agents/packs"), "lite has no workflows to pack");
});

test("a new build takes fewer kit reads than one per section", () => {
  const standard = report().find((row) => row.tier === "standard").taskPaths;
  assert.ok(standard.smallBuild.reads <= 2, `small build reads ${standard.smallBuild.reads}`);
  assert.ok(standard.newApp.reads <= 3, `new app reads ${standard.newApp.reads}`);
  // With the pack, a host without Node opens the same text as one with it.
  assert.ok(Math.abs(standard.smallBuild.noNode - standard.smallBuild.readFirst) <= 2, "rounding only");
});

test("checks run as one round and a build records its decisions", () => {
  const small = read(".agents/workflows/new-project/small.md");
  const steps = read(".agents/workflows/new-project/steps.md");
  assert.match(small, /Mend every FAIL in one reply, with the check as its last call\. What still fails stays and is told: never drop a check, no third round/);
  for (const text of [steps]) assert.match(text, /fix them all, (then )?run the round once more; a check that fails in two rounds goes to `\.uca\/private\/next\.md` \(uca-check writes it\): move on, report it under Still unknown, and never drop a check/);
  assert.match(small, /what you decided and when to switch/);
  assert.match(steps, /`--finish` took from the plan[^\n]*PROJECT\.md has `## Decisions`, one line per big choice: picked, instead of, why, trade-off, when to switch/);
});

// 4 Dec 2026, Codex on a yoga booking app: the kit's Supabase build could not be tried without an outside account.
test("a hosted pick still works on first run, and the plan asks whether to try it locally first", () => {
  assert.match(read(".agents/skills/frontend-engineering/parts/stack.md"), /Works on first run: a hosted service \(database, sign-in, payments\) gets a local stand-in that really saves, used until its keys are in `\.env`/);
  assert.match(read(".agents/workflows/new-project/plan.md"), /"Try it on this computer first, or set up <service> now\?"/);
  assert.match(build("new-app"), /Works on first run/);
});

// 4 Dec 2026, Codex run 3: the model read both packs, reopened pack parts and read five whole skills it was pointed to.
test("a pack tells the model to open nothing else and carries no read-on lists", () => {
  for (const name of Object.keys(PACKS)) {
    const text = build(name);
    assert.match(text, /do not open them again, or any other skill, profile or workflow file/);
    assert.doesNotMatch(text, /^Read on only for/m, name);
  }
});

// 7 Dec 2026, yoga runs on 0.3.11: an app that needed a password to start, readiness items named but not fixed, no next.md.
test("a new build starts with no setting, fixes readiness items in scope, and keeps next steps private", () => {
  assert.match(read(".agents/skills/frontend-engineering/parts/stack.md"), /a secret the app needs \(an owner password\) is made on first start and printed once/);
  const finish = read(".agents/workflows/new-project/finish.md");
  assert.match(finish, /Below the target, fix every item it lists that is in scope \(a missing \.gitignore or test command is\)[^\n]*before the second run/);
  // v0.4.1: next.md and its .gitignore are written by uca-check --finish, so the scorecard line for them is gone.
  assert.match(read(".agents/workflows/new-project/steps.md"), /next milestone, backlog and known weak spots stay in `\.uca\/private\/next\.md`/);
  const pack = build("new-app");
  for (const text of ["made on first start and printed once", "before the second run"]) assert.ok(pack.includes(text), text);
});

// 11 Dec 2026: the facts-to-concepts step lost the design blind test, so the brand pack keeps only function.
test("a logo, intro or animation gets its own short pack: only what was asked, frames, fix once; the idea comes from uca-look", () => {
  const text = read(".agents/packs/brand-piece.md");
  assert.doesNotMatch(text, /5 facts about the subject|3 one-line concepts/);
  assert.match(text, /your idea in one line, from `node scripts\/uca-look\.cjs --kind scene/);
  assert.match(text, /no placeholder for a fact nobody gave/);
  assert.match(text, /download nothing/);
  assert.match(text, /`frame 500`, `frame 1500`, `frame 3000`, `frame 5000`, `motion reduce`/);
  assert.match(text, /name the weakest frame, fix that one thing, run once more/);
  assert.ok(text.length < read(".agents/packs/small-build.md").length / 2, "the brand pack is less than half the small-build pack");
});
