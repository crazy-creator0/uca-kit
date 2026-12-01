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

test("the four thin-slice cards exist, have their fields, and stay small enough for a small model", () => {
  const result = chain.check(root);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.cards.map((card) => card.name), ["builder.md", "conductor.md", "planner.md", "tester.md"]);
  for (const card of result.cards) assert.ok(card.tokens <= chain.CARD_MAX_TOKENS, `${card.name} ~${card.tokens}`);
});

test("the cards carry what 0.3.8 proved, and point to longer rules instead of copying them", () => {
  const planner = read(".agents", "cards", "planner.md");
  assert.match(planner, /requirements R1, R2… in the user's words/);
  assert.match(planner, /a countable criterion for each quality word/);
  assert.match(planner, /the user's material first \(say what it lacks; ask once before adding beyond it\)/);
  assert.match(planner, /the plan is an outline: the whole journey first, parts in the order a beginner learns them, one running example/);
  assert.match(planner, /at most 3 questions, each with options and a recommended one/);
  const tester = read(".agents", "cards", "tester.md");
  assert.match(tester, /PASS, FAIL or NOT CHECKED, and how/);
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

test("each tier installs its cards: lite gets the Planner and Tester; standard and max get all four and the checker", () => {
  for (const [tier, expected, checker] of [["lite", ["planner.md", "tester.md"], false], ["standard", ["FORMAT.md", "builder.md", "conductor.md", "planner.md", "tester.md"], true], ["full", ["FORMAT.md", "builder.md", "conductor.md", "planner.md", "tester.md"], true]]) {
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

// 1 Dec 2026, OpenCode + Big Pickle: with only "Run R-NEW via the Conductor card" in AGENTS.md, the model never
// opened the card, showed no plan and built straight away. The plan-first words must stay in the always-on text.
test("the always-on entry keeps plan-first in its own words, not only behind the Conductor card", () => {
  const agents = read("AGENTS.md");
  assert.match(agents, /do not start coding until you show the plan block and get "go ahead"/);
  assert.match(agents, /`\.agents\/cards\/conductor\.md`/);
});
