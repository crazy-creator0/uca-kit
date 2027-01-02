"use strict";

// The v0.4 chain's foundation: the card format, the handoff format, the checker, and what each tier installs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const chain = require(path.join(root, "scripts", "uca-chain-check.cjs"));
const cli = path.join(root, "bin", "cli.cjs");
const cardsDir = path.join(root, ".agents", "cards");
const estimate = (text) => Math.ceil(text.length / 4);
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), "utf8");

test("the thin-slice cards and the Architect exist, have their fields, and stay small enough for a small model", () => {
  const result = chain.check(root);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.cards.map((card) => card.name), ["architect.md", "builder.md", "conductor.md", "planner.md", "tester.md"]);
  for (const card of result.cards) assert.ok(card.tokens <= chain.CARD_MAX_TOKENS, `${card.name} ~${card.tokens}`);
});

test("the cards carry what 0.3.8 proved, and point to longer rules instead of copying them", () => {
  const planner = read(".agents", "cards", "planner.md");
  assert.match(planner, /requirements R1, R2… in the user's words/);
  assert.match(planner, /a countable criterion for each quality word/);
  assert.match(planner, /material the user gave \(read first; say in one line what it lacks; ask once before going beyond it\)/);
  assert.match(planner, /the plan is an outline: the whole journey first, parts in the order a beginner learns them, one running example/);
  assert.match(planner, /at most 3 questions per stop, each with options and a recommended one/);
  const tester = read(".agents", "cards", "tester.md");
  assert.match(tester, /PASS, FAIL or NOT RUN, and how/);
  assert.match(tester, /read on three samples of the result/);
  assert.match(tester, /To other agents, be blunt and show the evidence[\s\S]*To the user, plain and kind\./);
  const builder = read(".agents", "cards", "builder.md");
  assert.match(builder, /a working file first, then one part at a time/);
  assert.match(builder, /Never plan again; a restart reads `plan\.md` and continues\./);
  const conductor = read(".agents", "cards", "conductor.md");
  assert.match(conductor, /Reads: only the latest handoff in `\.uca\/chain\/`/);
  assert.match(conductor, /replies too slow to finish/);
  assert.match(conductor, /at most 3 rounds/);
  const format = read(".agents", "cards", "FORMAT.md");
  for (const section of chain.HANDOFF_SECTIONS) assert.match(format, new RegExp("`" + section + "`"));
});

test("the checker names a missing field, an oversized card and handoff sections out of order", () => {
  assert.match(chain.checkCard("x.md", "# Card: X\nJob: a\nReads: b\nWrites: c\n").problems.join("\n"), /missing a line starting "Done when:"/);
  assert.match(chain.checkCard("x.md", "# Card: X\nJob: a\nReads: b\nWrites: c\nDone when: d\n" + "word ".repeat(400)).problems.join("\n"), /a card stays at or under 300/);
  assert.match(chain.checkCard("x.md", "Card X\nJob: a\nReads: b\nWrites: c\nDone when: d\n").problems.join("\n"), /first line must be "# Card: <name>"/);
  assert.deepEqual(chain.checkHandoff("plan.md", "## Decided\n- R1\n## Open\n## Evidence\n## Next\n").problems, []);
  assert.match(chain.checkHandoff("plan.md", "## Decided\n## Next\n## Open\n## Evidence\n").problems.join("\n"), /must come in the order/);
  assert.match(chain.checkHandoff("plan.md", "## Decided\n## Open\n").problems.join("\n"), /missing "## Evidence"/);
});

test("the command line checks a project's handoffs and exits 1 on a problem", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-chain-"));
  fs.mkdirSync(path.join(dir, ".uca", "chain"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".uca", "chain", "plan.md"), "## Decided\n## Open\n## Evidence\n## Next\n");
  const run = () => spawnSync(process.execPath, [path.join(root, "scripts", "uca-chain-check.cjs"), dir], { encoding: "utf8" });
  assert.equal(run().status, 0);
  fs.writeFileSync(path.join(dir, ".uca", "chain", "test.md"), "## Decided\n");
  const bad = run();
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /test\.md: missing "## Open"/);
});

test("each tier installs its cards: lite gets the Planner and Tester; standard and max get every card and the checker", () => {
  for (const [tier, expected, checker] of [["lite", ["planner.md", "tester.md"], false], ["standard", ["FORMAT.md", "architect.md", "builder.md", "conductor.md", "planner.md", "tester.md"], true], ["full", ["FORMAT.md", "architect.md", "builder.md", "conductor.md", "planner.md", "tester.md"], true]]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-cards-"));
    const result = spawnSync(process.execPath, [cli, "init", dir, "--platform", "generic", "--tier", tier, "--yes"], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(fs.readdirSync(path.join(dir, ".agents", "cards")).sort(), expected, tier);
    assert.equal(fs.existsSync(path.join(dir, "scripts", "uca-chain-check.cjs")), checker, tier);
  }
});

test("lite: always-on text plus its largest card and its largest skill stays within 1,600 tokens", () => {
  const alwaysOn = estimate(read(".agents", "lite", "AGENTS.md")) + estimate(read(".agents", "lite", "CORE.md"));
  const card = Math.max(...["planner.md", "tester.md"].map((name) => estimate(read(".agents", "cards", name))));
  const skill = Math.max(...fs.readdirSync(path.join(root, ".agents", "lite"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => estimate(read(".agents", "lite", entry.name, "SKILL.md"))));
  assert.ok(alwaysOn + card + skill <= 1600, `lite always-on ${alwaysOn} + card ${card} + skill ${skill} = ${alwaysOn + card + skill}`);
});

// 2 Dec 2026, Haiku in place of a mid-size model: with the Conductor card as the entry, the model never opened it, lost the
// outline rules and stopped after every part (7 turns against 5 for 0.3.8). The 0.3.8 entry stays; builds keep going.
// 4 Dec 2026 (0.3.11): the entry reads the same sections as 0.3.8's, gathered in one pack per path (tests/pack.test.cjs).
test("new builds keep the 0.3.8 entry, read as one pack, and do not pause between parts", () => {
  const agents = read("AGENTS.md");
  assert.match(agents, /do not start coding\. Pick the pack before reading and read only it, whole\. A small app \([^)]*\): `\.agents\/packs\/small-build\.md` alone, without `\.agents\/CORE\.md`\. Else R-NEW in CORE\.md: `\.agents\/packs\/new-app\.md`/);
  assert.doesNotMatch(agents, /cards\/conductor\.md/);
  assert.match(read(".agents/workflows/new-project/small.md"), /\*\*The whole app in one reply:\*\*/);
  assert.match(read(".agents/lite/AGENTS.md"), /write one part at a time, no pauses/);
});

// 2 Dec 2026 re-run: with the same entry, one run reached the outline rule and the page check and one did not. Both now
// sit in Small build itself, not behind a pointer.
test("Small build carries the outline rule and the page-check command inline", () => {
  const small = read(".agents/workflows/new-project/small.md");
  assert.match(small, /starts with its outline: the map, beginner order, one running example; half the questions ask why or what if, options shuffled each time/);
  assert.match(small, /then `node scripts\/uca-check\.cjs`, all as calls of the same reply/);
});

// 2 Dec 2026, OpenCode with Big Pickle on 0.3.9: "show the plan block, then build" and Small build's "then build" were read
// literally; the model showed a plan and built at once, so the user never weighed in. Every new-build path now waits.
test("every new-build path waits for go ahead after the plan", () => {
  assert.match(read("AGENTS.md"), /show the plan block and wait for "go ahead", then build\./);
  assert.match(read(".agents/workflows/new-project/small.md"), /Then stop and wait for "go ahead"\./);
  assert.match(read(".agents/workflows/new-project/plan.md"), /Either way, no code before the plan is approved\./);
  for (const tier of ["lite", "standard", "full"]) assert.match(read(`.agents/${tier}/CORE.md`), /Show it once and wait; "go ahead"/, tier);
  for (const file of ["AGENTS.md", ".agents/workflows/new-project/small.md", ".agents/workflows/new-project/plan.md"]) {
    assert.doesNotMatch(read(file), /costly, then build|plan block, then build/, file);
  }
});

// 3 Dec 2026, OpenCode with Big Pickle on the wait fix: it asked one question but never showed the plan for approval,
// chose the stack alone, left a local server running, and put every quiz answer in the first option.
test("the plan asks for approval with stack options; servers are stopped; answers vary", () => {
  const small = read(".agents/workflows/new-project/small.md");
  assert.match(small, /"Stack: <pick> instead of <other>; trade-off: \.\.\.; switch when \.\.\."/);
  assert.match(small, /"Is this plan OK\?" and at most 3 questions, each with options and your recommended answer first/);
  assert.match(small, /no script or server of your own/);
  const plan = read(".agents/workflows/new-project/plan.md");
  assert.match(plan, /one line "Stack: <pick> instead of <the others that fit>; trade-off and cost: \.\.\.; switch when \.\.\."/);
  assert.match(plan, /End with "Is this plan OK\?"/);
  assert.match(read(".agents/workflows/new-project/intake.md"), /A complete spec \(goal, features, stack, data\) gets one plan approval/);
  for (const tier of ["lite", "standard", "full"]) assert.match(read(`.agents/${tier}/CORE.md`), /files, build order with each part's R…, check\)/, tier);
});

// 3 Dec 2026: a 9-lesson build took the full path, whose step 8 said "first vertical slice", and stopped after every slice;
// it also put Chart.js from a CDN in the stack without saying the page then needs internet.
test("the full build path does not wait between slices, and the stack names what needs internet", () => {
  assert.match(read(".agents/workflows/new-project/steps.md"), /then the next slices in the build order without waiting between them/);
  assert.match(read(".agents/workflows/new-project/plan.md"), /naming anything loaded from the internet \(a CDN, web fonts\)/);
});

// 4 Dec 2026, bakery pre-orders on Big Pickle: the kit stored orders in one browser (the baker never sees them) while the
// no-kit run built a server and database; the kit also never used the tool's browser to check. The stack follows who must
// see the data; "smallest change" is for existing code; a tool's browser snapshot counts as a check.
test("the stack follows who must see the data, and a tool's browser is used to check", () => {
  const stack = read(".agents/skills/frontend-engineering/parts/stack.md");
  assert.match(stack, /Pick the stack that fits who uses it and where the data must be seen/);
  assert.ok(stack.indexOf("Accounts, shared data, other users or more than one device") < stack.indexOf("One person on one device"), "backend line first");
  assert.match(stack, /never data kept only in one browser/);
  assert.doesNotMatch(stack, /Pick the smallest stack/);
  assert.match(read(".agents/workflows/new-project/plan.md"), /who must see the data on which devices/);
  assert.match(read(".agents/workflows/new-project/small.md"), /on which devices the data must be seen/);
  assert.match(read(".agents/workflows/new-project/small.md"), /More people or devices: `server\.js`/);
  assert.match(read(".agents/workflows/new-project/plan.md"), /and the packages it needs, so "go ahead" approves them/);
  for (const tier of ["standard", "full"]) assert.match(read(`.agents/${tier}/CORE.md`), /In existing code, make the smallest change that meets the request[^;]*; a new build gets what its users need\./, tier);
  assert.match(read(".agents/skills/testing-and-code-review/parts/user-check.md"), /do the main task in your tool's browser if it has one \(its page snapshot is text any model can read\)/);
});

// M2 (10 Dec 2026): the plan is the handoff the user approves, so its fields are checked before it is shown.
test("plan.md is checked for requirements, devices, a stack with an alternative and a switch, a stand-in, checks and evidence", () => {
  const { checkPlan } = require("../scripts/uca-chain-check.cjs");
  const good = "## Decided\nR1 students book from their phones\nR2 the owner sees every booking on the laptop\nSame person twice: refused.\nStack: Node http + SQLite instead of Express + Postgres; switch past 500 bookings a day.\nFiles: server.js, public/index.html.\nChecks: one uca-check step per R.\n## Open\n## Evidence\nR1, R2: the user's words.\n## Next\nR1\n";
  assert.deepEqual(checkPlan("plan.md", good).problems, []);
  const hosted = good.replace("Node http + SQLite", "Next.js + Supabase");
  assert.match(checkPlan("plan.md", hosted).problems.join("\n"), /outside service needs a local stand-in/);
  assert.deepEqual(checkPlan("plan.md", hosted.replace("; switch", ", with a local SQLite stand-in until the keys are set; switch")).problems, []);
  const bare = checkPlan("plan.md", "## Decided\nStack: Supabase\n## Open\n## Evidence\n## Next\n").problems.join("\n");
  for (const miss of [/no requirements/, /which devices/, /no alternative/, /what would make you switch/, /local stand-in/, /how each requirement will be checked/, /Evidence is empty/]) assert.match(bare, miss);
  assert.match(checkPlan("plan.md", good.replace("Files: server.js, public/index.html.\n", "")).problems.join("\n"), /lists the files you will create/);
  // An empty Decided (a plan not written yet) is left to the section check.
  assert.deepEqual(checkPlan("plan.md", "## Decided\n## Open\n## Evidence\n## Next\n").problems, []);
});

// v0.4 G1 (15 Dec 2026): a planned R that no build part names is caught before the build, not at the test.
test("plan.md: each build part names the R it builds, and an R in no part is named", () => {
  const { checkPlan } = require("../scripts/uca-chain-check.cjs");
  const base = "## Decided\nR1 students book from their phones\nR2 the owner sees every booking on the laptop\nR3 a full class cannot be booked\nSame person twice: refused.\nStack: Node http + SQLite instead of Express + Postgres; switch past 500 bookings a day.\nFiles: server.js, public/index.html.\nChecks: one uca-check step per R.\n";
  const tail = "## Open\n## Evidence\nR1-R3: the user's words.\n## Next\n1\n";
  const good = base + "Build order:\n1. Classes and booking form (R1, R3)\n2. Owner list (R2)\n" + tail;
  assert.deepEqual(checkPlan("plan.md", good).problems, []);
  assert.deepEqual(checkPlan("plan.md", base + "Build order: 1. booking (R1, R3); 2. owner list (R2)\n" + tail).problems, []);
  assert.match(checkPlan("plan.md", good.replace("(R1, R3)", "(R1)")).problems.join("\n"), /R3 is in no build part/);
  assert.match(checkPlan("plan.md", good.replace(" (R1, R3)", "").replace(" (R2)", "")).problems.join("\n"), /each build part names the requirements it builds/);
  // The list ends at the next labelled line, so an R named only under "- Check:" is still in no part (15 Dec Haiku plan shape).
  assert.match(checkPlan("plan.md", base.replace("Checks: one uca-check step per R.\n", "") + "- Build order:\n  1. booking (R1)\n  2. owner list (R2)\n- Check: R3 by a full-class step\n" + tail).problems.join("\n"), /R3 is in no build part/);
  // A small build has no build order, so nothing is asked of it.
  assert.deepEqual(checkPlan("plan.md", base + tail).problems, []);
  for (const file of [".agents/workflows/new-project/plan.md", ".agents/packs/new-app.md"]) assert.match(read(file), /the build order, each part naming the requirements it builds/, file);
  for (const tier of ["lite", "standard", "full"]) assert.match(read(`.agents/${tier}/CORE.md`), /build order with each part's R…/, tier);
});

test("both plan paths save plan.md and run the check before the plan is shown; the full path writes no separate architecture file", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const save = /Before you show it, write it word for word to `\.uca\/chain\/plan\.md` under `## Decided`, `## Open` \(your questions\), `## Evidence` \(where each requirement came from\) and `## Next`, and run `node scripts\/uca-chain-check\.cjs` when installed; fix what it names once, then show it\. On "go ahead", move the answers into Decided\./;
  assert.match(read(".agents/workflows/new-project/plan.md"), save);
  // 30 Dec 2026: the small path shows the plan first and saves it with one command after "go ahead".
  assert.match(read(".agents/workflows/new-project/small.md"), /with no tool call before it[\s\S]*After "go ahead", one command\*\* saves the plan word for word[\s\S]*uca-plan\.cjs - <<'PLAN'/);
  // 10 Dec sandbox: Haiku wrote architecture.md in 0 of 4 runs and every plan already held its content, so the step was cut.
  assert.doesNotMatch(read(".agents/workflows/new-project/steps.md"), /architecture\.md/);
  assert.doesNotMatch(read(".agents/workflows/new-project/small.md"), /architecture\.md/);
});

test("checks.md: a check that was only read is never PASS, and every R in plan.md has a verdict", () => {
  const { checkChecks } = require("../scripts/uca-chain-check.cjs");
  const plan = "## Decided\nR1 play in the browser\nR2 keep a best score\n## Open\n## Evidence\n## Next\n";
  const good = "## Decided\n- R1 playable | page check | PASS: 23 of 23\n- R2 best score | read, not run | NOT RUN\n- Wall ends the game | script | FAIL: no game over\n## Open\n## Evidence\n## Next\n";
  assert.deepEqual(checkChecks("checks.md", good, plan).problems, []);
  assert.match(checkChecks("checks.md", good.replace("read, not run | NOT RUN", "by reading the code | PASS"), plan).problems.join("\n"), /"R2 best score" has level "by reading the code"/);
  assert.match(checkChecks("checks.md", good.replace(/- R2.*\n/, ""), plan).problems.join("\n"), /R2 from plan.md has no verdict/);
  assert.match(checkChecks("checks.md", "## Decided\n## Open\n", plan).problems.join("\n"), /no verdicts/);
});

test("checks.md: read the result column, including in tables, without treating notes as verdicts", () => {
  const { checkChecks } = require("../scripts/uca-chain-check.cjs");
  const check = (row) => checkChecks("checks.md", "## Decided\n" + row + "\n", "## Decided\nR1 play\n").problems;
  for (const row of [
    "R1 | not run | PASS", "R1 | not checked | PASS", "R1 | unknown | PASS",
    "R1 | read test | PASS", "R1 | read browser docs | PASS", "R1 | code review | PASS",
    "R1 | read | pass", "| R1 | read | Pass: ok |", "R1 | read | PASS | comment",
    "R1 |  | PASS", "R1 | PASS", "R1 | not run | pending", "R1 | script | pending PASS",
    "R1 | left to the user | PASS", "R1 | read, did not run tests | PASS",
  ]) assert.ok(check(row).length, row);
  for (const row of [
    "| Item | Level | Result |\n| --- | --- | --- |\n| R1 | script | PASS |",
    "R1 | page check | PASS: 23 of 23", "- R1 | script | pass: npm test, after reading",
    "R1 | read | NOT RUN - will PASS later", "R1 | read | FAIL: PASS only on desktop",
    "R1 | manual review | NOT CHECKED", "R1 | page check | PASS | note about R3",
  ]) assert.deepEqual(check(row), [], row);
});

test("checks.md: formatting and performed checks survive review notes", () => {
  const { checkChecks } = require("../scripts/uca-chain-check.cjs");
  const plan = "## Decided\nR1 book\nR2 waitlist (dropped by the user)\n";
  for (const row of [
    "**R1** booking | script | **PASS**", "R1 | script | `PASS`", "R1 | script | ✅ PASS",
    "| 1 | R1 booking | script | __pass__ |", "R1 | page check | PASS: also read the code",
    "R1 | script | PASS: npm test passed", "R1 | page check | PASS: screenshot reviewed",
    "R1 | one look | PASS: image reviewed", "R1 | Page Check | PASS: inspected the DOM",
    "R1 | script | PASS: curl smoke of the read-only API",
  ]) {
    const text = "## Decided\nChecked R1 on a phone.\n" + row + "\nR2 | dropped by the user | -\n";
    assert.deepEqual(checkChecks("checks.md", text, plan).problems, [], row);
  }
  const active = "## Decided\nR1 | dropped by the user | -\n";
  assert.ok(checkChecks("checks.md", active, plan).problems.length);
});

test("checks.md: one actionable error for a contradictory PASS", () => {
  const { checkChecks } = require("../scripts/uca-chain-check.cjs");
  for (const level of [
    "read", "read browser docs", "manual review", "reviewed the code", "inspected code",
    "handed over", "left for the user", "user to check", "not yet run", "didn't run",
    "no run", "skipped", "pending", "planned script", "would run in browser", "assumed",
    "n/a", "-", "manual", "by design", "read the code, ran nothing",
  ]) {
    const row = "## Decided\nR1 | " + level + " | PASS\n";
    const { problems } = checkChecks("checks.md", row, "## Decided\nR1 play\n");
    assert.equal(problems.length, 1, level);
    assert.match(problems[0], /R1.*NOT RUN/, level);
  }
});

// Phase 2 (16 Dec 2026): status and notes stay apart. The level cell holds only the level used; notes go after the
// verdict. Only script, page check or one look can PASS, so no word list has to guess what a note means.
test("checks.md: the level cell holds only the level name, and only script, page check or one look can PASS", () => {
  const { checkChecks } = require("../scripts/uca-chain-check.cjs");
  const check = (level, result = "PASS: 3 pending orders checked") => checkChecks("checks.md", "## Decided\nR1 book | " + level + " | " + result + "\n", "## Decided\nR1 book\n").problems;
  for (const level of ["script", "Script", "**page check**", "one look", "`page check`"]) assert.deepEqual(check(level), [], level);
  // Windows review of 42fb734: words around the level were read both ways, so any extra word is now one clear error.
  for (const level of ["script, never ran", "script, left for the user", "browser unavailable", "steps file only", "script: 3 pending orders checked", "npm test", "Playwright", "read code + page check", "static analysis", "user confirmed", ""]) {
    const problems = check(level);
    assert.equal(problems.length, 1, level);
    assert.match(problems[0], /holds only script, page check, one look, read or hand over; notes go after the result/, level);
  }
  for (const level of ["read", "hand over", "Read"]) assert.match(check(level).join("\n"), /only script, page check or one look can PASS/, level);
  // Only PASS is held to the level; FAIL and NOT RUN may use any words.
  for (const level of ["read", "hand over", "browser unavailable"]) {
    assert.deepEqual(check(level, "NOT RUN"), [], level);
    assert.deepEqual(check(level, "FAIL: no handler"), [], level);
  }
  assert.match(read(".agents/cards/tester.md"), /and how: the level cell only script, page check, one look, read or hand over \(only the first three can PASS\), notes after the result/);
  assert.match(read(".agents/skills/testing-and-code-review/parts/user-check.md"), /the level cell only its name \(only script, page check or one look can PASS; notes after the result\)/);
});

// Windows (15 Dec 2026): a CRLF checkout counted each \r as text, and a "- C:/..." file line ended the Files list.
test("Windows checkouts: line endings do not count toward a card's size, and a drive letter is not a label", () => {
  const card = fs.readFileSync(path.join(cardsDir, "planner.md"), "utf8").replace(/\r/g, "");
  assert.equal(chain.checkCard("planner.md", card.replace(/\n/g, "\r\n")).tokens, chain.checkCard("planner.md", card).tokens);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-drive-"));
  for (const file of ["server.js", "public/admin.js"]) { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), ""); }
  for (const named of ["C:/Users/me/app/public/admin.js", "D:\\app\\public\\admin.js"]) {
    const plan = "## Decided\nR1 book\nFiles:\n- server.js\n- " + named + "\nBuild order: 1. booking (R1)\n";
    assert.deepEqual(chain.scope(dir, plan), [], named);
  }
});

test("checks.md: only valid item cells cover planned requirements", () => {
  const { checkChecks } = require("../scripts/uca-chain-check.cjs");
  const plan = "## Decided\nR1 play\nR2 score\n";
  for (const row of ["R1 | script | FAIL: breaks R2", "R1 | script | PASS\nR2 | not run | pending"]) {
    const result = checkChecks("checks.md", "## Decided\n" + row + "\n", plan);
    assert.match(result.problems.join("\n"), /R2 from plan.md has no verdict/);
  }
});

test("both build paths write the steps file from the plan before the build and the check round writes checks.md", () => {
  const small = fs.readFileSync(path.join(root, ".agents", "workflows", "new-project", "small.md"), "utf8");
  assert.match(small, /every file, then `\.uca-workspace\/steps\.txt`, then `node scripts\/uca-check\.cjs`/);
  for (const file of ["steps.md"]) {
    const text = fs.readFileSync(path.join(root, ".agents", "workflows", "new-project", file), "utf8");
    assert.match(text, /first write the steps file \(`\.uca-workspace\/steps\.txt`\)/i, file);
    assert.match(text, /The round writes a line per requirement to `\.uca\/chain\/checks\.md`; add only what no step can show/, file);
  }
});

// v0.4 G2 (15 Dec 2026): the plan-vs-build compare from the M2 eval (fidelity.cjs) moves into the kit as --built.
// It lists, never fails: a file outside the plan may be right, so the user is told instead of the file being deleted.
test("--built lists files, packages and addresses outside the plan, and never fails the check for them", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-built-"));
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  write(".uca/chain/plan.md", "## Decided\nR1 book a class from a phone\nSame person twice: refused.\nChecks: one uca-check step per R.\nStack: Node http + node:sqlite instead of Express; switch past 500 a day. Packages: none.\nFiles:\n- server.js\n- public/index.html\nBuild order: 1. booking (R1)\n## Open\n## Evidence\nR1: user\n## Next\n1\n");
  write("server.js", "");
  write("public/index.html", "<a href=\"https://www.w3.org/\">x</a>");
  write("tests/booking.test.js", "");
  write("node_modules/x/index.js", "");
  const run = () => spawnSync(process.execPath, [path.join(root, "scripts", "uca-chain-check.cjs"), dir, "--built"], { encoding: "utf8" });
  let result = run();
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /Built within the plan/);
  write("public/admin.js", "");
  write("package.json", JSON.stringify({ dependencies: { express: "^4" } }));
  write("public/index.html", "<link href=\"https://fonts.googleapis.com/css2?family=Inter\">");
  result = run();
  assert.equal(result.status, 0, "a report, not a failure");
  assert.match(result.stdout, /files not in the plan: public\/admin\.js/);
  assert.match(result.stdout, /packages not in the plan: express/);
  assert.match(result.stdout, /addresses the plan does not name: fonts\.googleapis\.com/);
  assert.match(result.stdout, /do not delete to pass/);
  // Named in the plan, so not reported.
  write(".uca/chain/plan.md", fs.readFileSync(path.join(dir, ".uca/chain/plan.md"), "utf8").replace("- public/index.html", "- public/index.html\n- public/admin.js").replace("Packages: none.", "Packages: express. Fonts from fonts.googleapis.com."));
  assert.match(run().stdout, /Built within the plan/);
  // A plan that names the file by its absolute path (3 of 3 Haiku snake plans, 15 Dec) is not a false alarm.
  write(".uca/chain/plan.md", fs.readFileSync(path.join(dir, ".uca/chain/plan.md"), "utf8").replace("- public/admin.js", `- ${path.join(dir, "public", "admin.js").split(path.sep).join("/")}`));
  assert.match(run().stdout, /Built within the plan/);
  // Without --built nothing about scope is printed.
  assert.doesNotMatch(spawnSync(process.execPath, [path.join(root, "scripts", "uca-chain-check.cjs"), dir], { encoding: "utf8" }).stdout, /plan:/);
});

// v0.4 G3 (15 Dec 2026): a change after "go ahead" edits the plan's R lines; an R is never dropped without a trace.
test("a change after go ahead is written into plan.md, and an R dropped from the plan without a mark is named", () => {
  const { checkChecks } = require("../scripts/uca-chain-check.cjs");
  const plan = "## Decided\nR1 book a class\nR2 owner sees bookings\nR3 waitlist when full (changed 15 Dec)\n## Open\n## Evidence\n## Next\n";
  const checks = "## Decided\nR1 book | script | PASS\nR2 owner | page check | PASS\nR3 waitlist | page check | PASS\n## Open\n## Evidence\n## Next\n";
  assert.deepEqual(checkChecks("checks.md", checks, plan).problems, []);
  assert.match(checkChecks("checks.md", checks, plan.replace("R3 waitlist when full (changed 15 Dec)\n", "")).problems.join("\n"), /R3 has a verdict but is not in plan\.md/);
  // Marked dropped in the plan: no verdict needed, and an old verdict is fine.
  const dropped = plan.replace("(changed 15 Dec)", "(dropped by the user 15 Dec)");
  assert.deepEqual(checkChecks("checks.md", checks.replace("R3 waitlist | page check | PASS\n", ""), dropped).problems, []);
  assert.deepEqual(checkChecks("checks.md", checks, dropped).problems, []);
  assert.match(read(".agents/packs/small-build.md"), /A change after "go ahead": its R in `\.uca\/chain\/plan\.md`, marked "\(changed\)", the code, its steps in the same file, and the check, in one reply\./);
  for (const file of [".agents/workflows/new-project/steps.md", ".agents/packs/new-app.md"]) assert.match(read(file), /A change after "go ahead": add or edit its R in `plan\.md`, marked "\(changed\)"; rebuild its part, add its steps to the same steps file and check once\./, file);
  assert.match(read(".agents/cards/conductor.md"), /then edit that R in `plan\.md`, marked "\(changed\)", and rebuild only its part; its steps join the same steps file/);
});

test("a feature asked after a build goes into plan.md as its next R when a plan exists", () => {
  assert.match(read(".agents/workflows/feature-development.md"), /If `\.uca\/chain\/plan\.md` exists, they become its next R, marked "\(changed\)", in a part, with a checks\.md line\./);
});

// 23 Dec 2026: Builder and Tester as subagents lost to one context (benchmarks/agent-eval/v0.4-conductor), so no build
// step sends a model to the Conductor card. The card stays for a user who asks for the split.
test("a build stays in one context; the Conductor card is only for a user who asks", () => {
  const conductor = read(".agents/cards/conductor.md");
  assert.match(conductor, /Planner in this chat, then the user's "go ahead"/);
  assert.match(conductor, /Builder and Tester each run as one subagent, given only its card path, `\.uca\/chain\/` and its part; at most 30 tool calls; it ends after writing its handoff\. You read only that handoff; subagents never call each other\./);
  assert.match(read(".agents/packs/small-build.md"), /A change after "go ahead": its R in `\.uca\/chain\/plan\.md`, marked "\(changed\)", the code, its steps in the same file, and the check, in one reply\./);
  for (const file of [".agents/workflows/new-project/steps.md", ".agents/packs/new-app.md"]) assert.doesNotMatch(read(file), /cards\/conductor|subagent/, file);
});

// v0.4 run proof (23 Dec 2026): "R2 | script | PASS" for a check that never ran used to pass.
test("checks.md: a PASS needs a run in runs.md behind it, the last one for that R", () => {
  const { checkRuns, parseRuns } = require("../scripts/uca-chain-check.cjs");
  const runs = (...lines) => parseRuns(lines.map((line) => `- 2026-12-23T07:00:00Z | ${line} | what`).join("\n"));
  const check = (rows, list) => checkRuns("checks.md", `## Decided\n${rows}\n`, list);
  assert.match(check("R1 play | script | PASS\nR2 score | script | PASS", []).join("\n"), /^checks\.md: PASS for R1, R2 has no run behind it: no test command ran .*mark it NOT RUN$/, "one message, not one per R");
  assert.deepEqual(check("R1 play | script | PASS", runs("tests | PASS |  | ")), []);
  assert.match(check("R1 play | script | PASS", runs("tests | PASS |  | ", "tests | FAIL |  | ")).join(), /last test run failed/);
  assert.deepEqual(check("R1 play | page check | PASS\nR2 score | page check | FAIL: 0", runs("page | FAIL | R1 | R2")), [], "R1 stands although the round failed on R2");
  assert.match(check("R2 score | page check | PASS", runs("page | PASS | R1 R2 | ", "page | FAIL | R1 | R2")).join(), /its steps failed in the last page check/);
  assert.deepEqual(check("R1 play | page check | PASS", runs("page | FAIL |  | R1", "page | PASS | R1 | ", "page | PASS | R4 | ")), [], "a later file for another R does not undo it");
  assert.match(check("R3 pause | page check | PASS", runs("page | PASS | R1 | ")).join(), /no steps under a "# R3" line/);
  assert.match(check("R1 play | page check | PASS", runs("page | NOT RUN |  | ")).join(), /no page check ran its steps in a browser/);
  assert.match(check("R1 play | page check | PASS", runs("page | LAYOUT ONLY |  | ")).join(), /no page check ran its steps in a browser/);
  assert.deepEqual(check("R1 play | page check | PASS", runs("page | PASS | untagged | ")), [], "an untagged file counts only when all of it passed");
  assert.match(check("R1 play | page check | PASS", runs("page | FAIL | untagged | ")).join(), /put a "# R1" line/);
  assert.deepEqual(check("R1 play | script | PASS", runs("page | PASS | R1 | ")), [], "page steps are a script too");
  assert.deepEqual(check("R2 sees name | page check | PASS\nR2 sees phone | page check | FAIL: digits", runs("page | FAIL | R1 | R2")), [], "R2 already says FAIL, so its passing part may stay");
  assert.deepEqual(check("R1 look | one look | PASS\nR2 x | read | NOT RUN", []), [], "a look leaves no run");
});

test("run proof applies where uca-check is installed, and runs.md is not a handoff", () => {
  const { check } = require("../scripts/uca-chain-check.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-runs-"));
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  write(".uca/chain/checks.md", "## Decided\nR1 play | script | PASS\n## Open\n## Evidence\n## Next\n");
  assert.deepEqual(check(dir).problems, [], "lite has no uca-check, so nothing to hold it to");
  write("scripts/uca-check.cjs", "");
  assert.match(check(dir).problems.join(), /PASS for R1 has no run behind it/);
  write(".uca/chain/runs.md", "# Runs\n- 2026-12-23T07:00:00Z | tests | PASS |  |  | npm test\n");
  assert.deepEqual(check(dir).problems, []);
});

test("plan.md: the alternatives and the switch may sit in a list under the stack line", () => {
  const { checkPlan } = require("../scripts/uca-chain-check.cjs");
  const plan = "## Decided\nR1 play, on a phone\nStack:\n- one HTML file, picked over React\n- switch when it needs shared data\nCheck: steps\n## Open\n## Evidence\nR1: user\n## Next\n";
  assert.deepEqual(checkPlan("plan.md", plan).problems, []);
  assert.match(checkPlan("plan.md", plan.replace(", picked over React", "")).problems.join(), /names no alternative/);
});

// 23 Dec 2026: this check cost Haiku up to six runs on one plan, so a sound plan in another shape must pass at once.
test("plan.md: paragraphs under a Stack heading count, and a service only named as the alternative needs no stand-in", () => {
  const { checkPlan } = require("../scripts/uca-chain-check.cjs");
  const plan = "## Decided\n- R1 book, on a phone\n### Stack\nNode http and node:sqlite, over a cloud database (needs an account).\nWould switch to Supabase when there are two studios.\n### Files\n- server.js\n### How it is verified\nR1 by its steps\n## Open\n## Evidence\nR1: user\n## Next\n";
  assert.deepEqual(checkPlan("plan.md", plan).problems, []);
  assert.deepEqual(checkPlan("plan.md", plan.replace("### Files", "- Later: payments with Stripe\n### Files")).problems, []);
  assert.deepEqual(checkPlan("plan.md", plan.replace(/^### /gm, "## ")).problems, [], "level-2 headings between Decided and Open are part of the plan");
  assert.match(checkPlan("plan.md", plan.replace("Node http and node:sqlite", "Supabase")).problems.join(), /needs a local stand-in/);
});

test("plan.md: the command repairs its layout and keeps its content; missing content still stops it", () => {
  const { repairPlan } = chain;
  const messy = "# Plan: Yoga\n\n### Evidence:\n- R1: the user\n\n**Decided**\n- R1 book\n## Stack\nNode http instead of Express; switches when it grows\n\n## Open questions\n1. Which look?\n";
  const { text, repaired } = repairPlan(messy);
  assert.deepEqual(text.split("\n").filter((line) => line.startsWith("#")), ["# Plan: Yoga", "## Decided", "## Stack", "## Open", "## Evidence", "## Next"]);
  for (const line of ["- R1 book", "- R1: the user", "1. Which look?", "Node http instead of Express; switches when it grows"]) assert.equal(text.split(line).length, 2, line);
  assert.equal(repaired.length, 5, repaired.join("; "));
  assert.deepEqual(repairPlan(text), { text, repaired: [] }, "a repaired plan is left alone");
  assert.match(repairPlan("# Plan\n- R1 book\n\n## Evidence\n- user\n").text, /^# Plan\n\n## Decided\n- R1 book\n\n## Open\n- none\n\n## Evidence/);
  const twice = "## Decided\nR1\n## Decided\nR2\n";
  assert.equal(repairPlan(twice).text, twice, "two Decided sections are not merged by guess");
  assert.equal(repairPlan("```\n# Next\n```\n## Decided\nR1\n## Open\n## Evidence\n- x\n## Next\n").repaired.length, 0, "a heading in a code block is not one of the four");
  assert.equal(repairPlan("## Decided\r\nR1\r\n## Evidence\r\n- x\r\n").text.replace(/\r\n/g, "").includes("\n"), false, "line endings kept");

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-plan-repair-"));
  fs.mkdirSync(path.join(dir, ".uca", "chain"), { recursive: true });
  const file = path.join(dir, ".uca", "chain", "plan.md");
  const run = () => spawnSync(process.execPath, [path.join(root, "scripts", "uca-chain-check.cjs"), dir], { encoding: "utf8" });
  fs.writeFileSync(file, "# Plan\n## Decided:\n- R1 book on a phone\nSame person twice: refused.\n- Stack: one HTML file, alternatives: React; switching when two devices share data\n- Check: page check\n- Build order:\n  1. All (R1-R3)\n- R2 see\n- R3 cancel\n## Evidence\n- user\n");
  const good = run();
  assert.equal(good.status, 0, good.stdout);
  assert.match(good.stdout, /Layout of plan\.md repaired, nothing to do: /);
  fs.writeFileSync(file, "# Plan\n## Decided\n- R1 book on a phone\nSame person twice: refused.\n- Stack: one HTML file\n");
  const bad = run();
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /names no alternative/);
  assert.match(bad.stdout, /missing "## Evidence"/, "where a requirement came from is never made up");
});

// 26 Dec 2026: 4 of 6 Haiku builds never ran uca-look once "go ahead" came in a later message.
test("a plan for a new page names its look, and the check prints the command to run after go ahead", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-plan-look-"));
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  const run = () => spawnSync(process.execPath, [path.join(root, "scripts", "uca-chain-check.cjs"), dir], { encoding: "utf8" });
  const plan = (extra) => write(".uca/chain/plan.md", `## Decided\n- R1 book on a phone\nSame person twice: refused.\n- Stack: Node http over Express; switch at two servers\n- Files: server.js, public/index.html\n- Check: page check\n${extra}## Open\n## Evidence\n- user\n## Next\n`);
  plan("");
  assert.equal(run().status, 0, "uca-look is not installed (lite): nothing is asked");
  write("scripts/uca-look.cjs", "");
  const missing = run();
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /no look for the page: add "Look: <thing> #hex/);
  plan("- Look: wooden bolster #a9713f, cork mat #c9a36b, brass bell #b58a2c\n");
  const named = run();
  assert.equal(named.status, 0, named.stdout);
  assert.match(named.stdout, /After "go ahead", before the first page .*uca-look\.cjs --name .* --out <page folder>/);
  plan("- **Look:** the user's brand, navy and white\n");
  assert.equal(run().status, 0, "a brand is a look");
  plan("");
  write("public/index.html", "<h1>Book</h1>");
  const existing = run();
  assert.equal(existing.status, 0, "an existing page keeps its look");
  assert.doesNotMatch(existing.stdout, /uca-look/);
  fs.rmSync(path.join(dir, "public"), { recursive: true });
  write(".uca/chain/plan.md", "## Decided\n- R1 a command line tool on a laptop\n- Stack: Node over Python; switch if they ask\n- Check: test\n## Open\n## Evidence\n- user\n## Next\n");
  assert.equal(run().status, 0, "no page, no look");
});

// 26 and 27 Dec 2026: the one booking app whose plan said it refused a second booking; in the other five the same person booked twice.
test("a plan for a form others send says what happens when the same person sends it twice", () => {
  const { checkPlan } = require("../scripts/uca-chain-check.cjs");
  const plan = (wants, extra = "") => `## Decided\n- R1 ${wants}\n- Users: students, on a phone\n- Stack: Node http over Express; switch at two servers\n- Check: page check\n- Build order: 1. all, sorted in time order (R1)\n${extra}## Open\n## Evidence\n- user\n## Next\n`;
  const asked = (text) => checkPlan("plan.md", text).problems.filter((problem) => /same person sends it twice/.test(problem)).length;
  for (const wants of ["Students book a class from their phones", "Guests can RSVP", "Parents sign up for a trip", "Customers place an order"]) assert.equal(asked(plan(wants)), 1, wants);
  assert.equal(asked(plan("Students book a class", "- Same person twice: refused, by email, with a message\n")), 0);
  assert.equal(asked(plan("Students book a class", "- A duplicate email in one class is refused\n")), 0);
  assert.equal(asked(plan("Students book a class", "- The waitlist has the same name and contact form\n")), 1);
  for (const wants of ["Track the books I read", "See payments in date order", "Import my bank CSV"]) assert.equal(asked(plan(wants)), 0, wants);
});

// 29 Dec 2026: four of four Haiku builds wrote a stack line the plan check refused; with the line given, none of four.
test("the stack line the plan asks for passes the plan check; a service the plan rules out needs no stand-in", () => {
  const { checkPlan } = require("../scripts/uca-chain-check.cjs");
  const plan = (more) => `## Decided\nR1 students read the timetable on their phones\nStack: Node http instead of Express; trade-off and cost: one process, free; switch when there are two servers\n${more}\nFiles: server.js, public/index.html\nChecks: a step per R\n## Open\n- none\n## Evidence\nR1: the user's words\n## Next\n- build\n`;
  assert.deepEqual(checkPlan("plan.md", plan("")).problems, []);
  assert.deepEqual(checkPlan("plan.md", plan("Runs on the home network, not hosted on the internet. No API key.")).problems, []);
  assert.match(checkPlan("plan.md", plan("No packages, data in Supabase.")).problems.join(), /outside service/);
});

// 1 January 2027: a wrong number of copies could not be put right, and every total after it stayed wrong.
test("a plan whose numbers add up says how a wrong one is put right", () => {
  const { checkPlan } = require("../scripts/uca-chain-check.cjs");
  const plan = (wants, extra = "") => `## Decided\n- R1 ${wants}\n- Users: staff, on a phone\n- Stack: Node http over Express; switch at two servers\n- Check: page check\n- Build order: 1. all (R1)\n${extra}## Open\n## Evidence\n- user\n## Next\n`;
  const asked = (text) => checkPlan("plan.md", text).problems.filter((problem) => /wrong one is put right/.test(problem)).length;
  for (const wants of ["Each run is written down with the copies still to go", "Show the total hours per helper", "See how much money is left"]) assert.equal(asked(plan(wants)), 1, wants);
  for (const line of ["Wrong entry: the printer removes the run, and the rest follows", "Staff can edit a run", "Undo takes back the last run"]) assert.equal(asked(plan("Show the total hours per helper", `- ${line}\n`)), 0, line);
  for (const wants of ["A timetable for students", "Keep notes about each animal", "A page about our bakery"]) assert.equal(asked(plan(wants)), 0, wants);
});
