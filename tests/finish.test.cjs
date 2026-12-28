"use strict";

// 23 Dec 2026: checks.md and the routine files are written by uca-check from the plan and the runs, not by the model.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const { draftChecks, requirements, writeFiles } = require("../scripts/uca-finish.cjs");
const { check } = require("../scripts/uca-chain-check.cjs");

const PLAN = `# Plan

## Decided
- Title: Yoga booking. Goal: book from a phone.
- Requirements:
  - **R1** Students book a class from their phones
  - R2: The owner sees every booking
  - R3 Reminders (dropped by the user)
- Same person twice: refused, by phone
- Extras: in: spots left. out: payments (later)
- Stack: Node http instead of Express; switch when it outgrows one file; data in data/db.json, phone and laptop
- Files: server.js
- Build order:
  1. Booking (R1)
  2. Owner page (R2)
- Check: one step per R

## Open

## Evidence
- R1, R2: the user

## Next
`;
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-finish-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
const at = (dir, name) => fs.readFileSync(path.join(dir, name), "utf8");
const runs = (...lines) => `# Runs\n${lines.map((line) => `- 2026-12-23T07:00:00Z | ${line} | steps.txt`).join("\n")}\n`;

test("requirements are the plan's own R lines, not the build parts, and a dropped one is left out", () => {
  assert.deepEqual([...requirements(PLAN)], [["R1", "Students book a class from their phones"], ["R2", "The owner sees every booking"]]);
});

test("checks.md comes from the runs: PASS, FAIL, and NOT RUN for an R no step proved, tests passing or not", () => {
  const dir = project({ ".uca/chain/plan.md": PLAN, ".uca/chain/runs.md": runs("tests | PASS |  | ", "page | FAIL | R1 | R2"), "scripts/uca-check.cjs": "" });
  assert.deepEqual(draftChecks(dir), ["R1 PASS", "R2 FAIL"]);
  assert.deepEqual(check(dir).problems, [], "what it writes passes the chain check");
  fs.writeFileSync(path.join(dir, ".uca/chain/runs.md"), runs("tests | PASS |  | ", "page | PASS | R1 | "));
  assert.deepEqual(draftChecks(dir), ["R1 PASS", "R2 NOT RUN"], "a passing test command does not say which R it covers");
  assert.deepEqual(check(dir).problems, []);
});

test("a line the model wrote stays, and its R is not written twice", () => {
  const dir = project({ ".uca/chain/plan.md": PLAN, ".uca/chain/runs.md": runs("page | PASS | R1 | ") });
  draftChecks(dir);
  const file = path.join(dir, ".uca/chain/checks.md");
  fs.writeFileSync(file, at(dir, ".uca/chain/checks.md").replace("## Decided\n", "## Decided\nR2 owner page | script | PASS: 10 of 10\nQuality: three taps | one look | PASS\n").replace("## Open\n", "## Open\n- login limit\n"));
  assert.deepEqual(draftChecks(dir), ["R1 PASS"]);
  const text = at(dir, ".uca/chain/checks.md");
  assert.equal(text.match(/^R2 /gm).length, 1);
  assert.match(text, /Quality: three taps \| one look \| PASS/);
  assert.match(text, /## Open\n- login limit/);
  assert.equal(draftChecks(project({ ".uca/chain/plan.md": PLAN })), null, "no round yet, nothing written");
});

test("the routine files are written once, with no value from the code and no existing file changed", () => {
  const dir = project({
    ".uca/chain/plan.md": PLAN,
    "package.json": JSON.stringify({ scripts: { start: "node server.js", test: "node --test" } }),
    "server.js": 'const p = process.env.PORT || 3000; const k = process.env.OWNER_PASSWORD; if (process.env.NODE_ENV) k;',
    "test/a.test.js": "process.env.ONLY_IN_TESTS",
    "PROJECT.md": "mine\n"
  });
  assert.deepEqual(writeFiles(dir, dir), [".gitignore", ".env.example", ".uca/private/.gitignore", ".uca/private/next.md"]);
  assert.equal(at(dir, "PROJECT.md"), "mine\n");
  assert.match(at(dir, ".gitignore"), /^node_modules\/$[\s\S]*^\.env$[\s\S]*^\.uca\/private\/$/m);
  const example = at(dir, ".env.example");
  assert.match(example, /^# OWNER_PASSWORD=\n# PORT=$/m, "commented out: an empty PORT= would override the default");
  assert.doesNotMatch(example, /3000|NODE_ENV|ONLY_IN_TESTS/);
  assert.match(at(dir, ".uca/private/next.md"), /out: payments \(later\)/);
  assert.deepEqual(writeFiles(dir, dir), [], "a second finish writes nothing");
  fs.rmSync(path.join(dir, "PROJECT.md"));
  writeFiles(dir, dir);
  const card = at(dir, "PROJECT.md");
  assert.match(card, /^# Yoga booking\n/);
  assert.match(card, /## Decisions\n- Stack: Node http instead of Express/);
  assert.match(card, /- Run: `npm start`\n- Test: `npm test`/);
});

test("uca-check --finish does the whole finish in one command; a plain round writes only checks.md", () => {
  const dir = project({ ".uca/chain/plan.md": PLAN, "package.json": JSON.stringify({ scripts: { test: "node -e \"process.exit(0)\"" } }) });
  const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "uca-check.cjs"), ...args], { cwd: dir, encoding: "utf8" }).stdout;
  assert.match(run(), /checks\.md written: R1 NOT RUN, R2 NOT RUN/);
  assert.equal(fs.existsSync(path.join(dir, "PROJECT.md")), false);
  const out = run("--finish");
  assert.match(out, /readiness: /);
  assert.match(out, /Written from the plan: \.gitignore, PROJECT\.md/);
  assert.match(out, /Built within the plan|Outside the plan/);
  // v0.4.1: what those files say is in the report; "nothing more to open" only when every check passed.
  assert.match(out, /PROJECT\.md, Decisions[^\n]*\n  - Stack: Node http instead of Express/);
  assert.match(out, /next\.md, Backlog:\n  - [^\n]*payments \(later\)/);
  assert.doesNotMatch(out, /Nothing more to open/);
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ scripts: { start: "node server.js", test: "node -e \"process.exit(0)\"" } }));
  fs.writeFileSync(path.join(dir, "README.md"), "# Yoga booking\n\nRun `npm start`.\n");
  const again = run("--finish");
  assert.match(again, /PROJECT\.md: 1 decision\(s\), yours, not changed/);
  assert.equal(/Nothing more to open or run/.test(again), !/^  FAIL/m.test(again), again);
});

// 23 Dec: a build with the look showed three seams: a main task with "instead of" became a decision, what was in the
// build landed in the backlog, and the look's own files counted as unplanned or unlinked.
test("the finish files keep a main task out of Decisions and what was built out of the backlog", () => {
  const plan = PLAN.replace("- Extras: in: spots left. out: payments (later)", "- Extras: IN spots left; IN cancelled shown; LATER waitlist; NOT PLANNED payments\n- Main task: 1) tap Full -> the button is off instead of an error");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-finish-look-"));
  fs.mkdirSync(path.join(dir, ".uca", "chain"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".uca", "chain", "plan.md"), plan);
  writeFiles(dir, dir);
  const decisions = fs.readFileSync(path.join(dir, "PROJECT.md"), "utf8").split("## Decisions")[1];
  assert.match(decisions, /Node http instead of Express/);
  assert.doesNotMatch(decisions, /tap Full/);
  const next = fs.readFileSync(path.join(dir, ".uca", "private", "next.md"), "utf8");
  assert.match(next, /- LATER waitlist\n- NOT PLANNED payments/);
  assert.doesNotMatch(next, /spots left|cancelled shown/);
});

test("the look's own files are neither unplanned nor unlinked", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-look-files-"));
  for (const [file, text] of Object.entries({ ".uca/chain/plan.md": PLAN, "server.js": "", "public/look.css": "a{}", "public/odd.js": "", "public/index.html": "<p>x</p>", ".uca-workspace/look/preview.html": "<p>x</p>" })) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  const built = spawnSync(process.execPath, [path.join(ROOT, "scripts", "uca-chain-check.cjs"), dir, "--built"], { encoding: "utf8" }).stdout;
  assert.match(built, /files not in the plan: .*public\/odd\.js/);
  assert.doesNotMatch(built, /look\.css/);
  assert.doesNotMatch(spawnSync(process.execPath, [path.join(ROOT, "scripts", "uca-wiring-check.cjs"), dir], { encoding: "utf8" }).stdout, /preview\.html/);
});
