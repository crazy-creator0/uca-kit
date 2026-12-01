"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

const SCRIPT = path.join(__dirname, "..", "scripts", "uca-context-report.cjs");
const { duplicateOverhead, estimateTokens, report } = require(SCRIPT);
const rows = Object.fromEntries(report().map((row) => [row.tier, row]));

test("every tier is measured, with positive sizes", () => {
  assert.deepEqual(Object.keys(rows), ["lite", "standard", "full"]);
  for (const row of Object.values(rows)) {
    assert.ok(row.alwaysOnTokens > 0 && row.typicalTask > row.alwaysOnTokens && row.worstCaseTask >= row.typicalTask, row.tier);
  }
});

test("lighter tiers really are lighter, on every measure that matters per task", () => {
  assert.ok(rows.lite.alwaysOnTokens < rows.standard.alwaysOnTokens && rows.standard.alwaysOnTokens < rows.full.alwaysOnTokens);
  assert.ok(rows.lite.typicalTask < rows.standard.typicalTask && rows.standard.typicalTask < rows.full.typicalTask);
  assert.ok(rows.lite.worstCaseTask < rows.standard.worstCaseTask && rows.standard.worstCaseTask < rows.full.worstCaseTask);
});

test("the lite tier stays inside its stated budget and standard stays well inside a 32K-token model", () => {
  assert.ok(rows.lite.worstCaseTask <= 1600, `lite worst case is ${rows.lite.worstCaseTask}`);
  assert.ok(rows.standard.worstCaseTask <= 9000, `standard worst case is ${rows.standard.worstCaseTask}`);
});

test("a task loads one primary and one companion, never every skill", () => {
  assert.ok(rows.full.worstCaseTask < rows.full.alwaysOnTokens + rows.full.guardrailTokens + rows.full.routerTokens + rows.full.allSkillsTokens);
  assert.equal(rows.lite.routerTokens, 0, "lite has no router file to read");
  assert.ok(rows.full.routerTokens > 0);
});

test("no tier carries duplicated instruction lines", () => {
  for (const row of Object.values(rows)) assert.deepEqual(row.duplicateLines, [], `${row.tier}: ${JSON.stringify(row.duplicateLines)}`);
  for (const row of Object.values(rows)) assert.equal(row.duplicateTokens, 0, row.tier);
});

test("duplicateOverhead counts every repeat after the first, ignores short lines, headings and code fences", () => {
  const line = "Always read the file before relying on its contents.";
  const result = duplicateOverhead({
    a: `# Heading that repeats here\n- ${line}\nshort line\n\`\`\`\n${line}\n\`\`\`\n`,
    b: `# Heading that repeats here\n1. ${line}\nshort line\n`,
    c: `* ${line}\n`
  });
  assert.equal(result.repeated.length, 1);
  assert.deepEqual(result.repeated[0].files.sort(), ["a", "b", "c"]);
  assert.equal(result.tokens, estimateTokens(line.toLowerCase()) * 2);
  assert.equal(duplicateOverhead({ a: "- one unique line that is long enough\n", b: "- another unique line that is long enough\n" }).tokens, 0);
});

test("the report says task success per token is not measured", () => {
  for (const row of Object.values(rows)) assert.match(row.successPerContext, /not measured/);
  const text = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(text.status, 0);
  assert.match(text.stdout, /Task success per token: not measured/);
});

test("CLI: --json parses, --help works, unknown options are refused", () => {
  assert.equal(JSON.parse(spawnSync(process.execPath, [SCRIPT, "--json"], { encoding: "utf8" }).stdout).length, 3);
  assert.equal(spawnSync(process.execPath, [SCRIPT, "--help"], { encoding: "utf8" }).status, 0);
  assert.equal(spawnSync(process.execPath, [SCRIPT, "--nope"], { encoding: "utf8" }).status, 2);
});

test("standard and full report four task paths, each lighter than reading the same files whole", () => {
  for (const tier of ["standard", "full"]) {
    for (const task of ["bug", "feature", "newApp", "audit"]) {
      const p = rows[tier].taskPaths[task];
      assert.ok(p.readFirst > rows[tier].alwaysOnTokens && p.readFirst <= p.wholeFiles, `${tier} ${task}`);
      assert.ok(p.readFirst <= p.noNode && p.noNode <= p.wholeFiles, `${tier} ${task}: without Node, a model opens no more than the files read whole`);
    }
    assert.equal(rows[tier].newAppTask, rows[tier].taskPaths.newApp.readFirst);
    assert.equal(rows[tier].smallBuildTask, rows[tier].taskPaths.smallBuild.readFirst);
    // A small build reads far less than the full new-app path; 4,000 is the plan's target, not yet reached.
    // Both paths read the four chain cards; compare what each reads beyond them.
    const cards = ["conductor", "planner", "builder", "tester"].reduce((total, name) => total + Math.ceil(fs.readFileSync(path.join(__dirname, "..", ".agents", "cards", `${name}.md`), "utf8").length / 4), 0);
    assert.ok(rows[tier].taskPaths.smallBuild.readFirst - cards < 0.6 * (rows[tier].taskPaths.newApp.readFirst - cards), `${tier}: small build`);
    // v0.4: the build reads the chain cards (Conductor, Planner, Builder, Tester); after trimming what they repeat,
    // they add about 580 tokens of new rules (order, stops, handoffs, restart). The cap rose from 4,700 to 5,300.
    if (tier === "standard") assert.ok(rows[tier].taskPaths.smallBuild.readFirst <= 5300, `standard small build: ${rows[tier].taskPaths.smallBuild.readFirst}`);
    // Split files: without Node, the new-app path opens only the parts that hold its sections.
    assert.ok(rows[tier].taskPaths.newApp.noNode < 0.8 * rows[tier].taskPaths.newApp.wholeFiles, `${tier}: new app without Node`);
  }
  assert.equal(rows.lite.taskPaths, null, "lite installs no workflows");
});

test("a task path fails loudly when a section it measures is renamed", () => {
  const { partTokens } = require(SCRIPT);
  assert.ok(partTokens(["design-taste-discovery", "Step 3"]) > 0);
  assert.throws(() => partTokens(["design-taste-discovery", "Step 99"]), /no section "Step 99"/);
  assert.throws(() => partTokens(["no-such-skill", "full"]), /no skill or workflow named no-such-skill/);
});


test("lite reports its small-build path, and it stays within lite's 1,600-token limit", () => {
  const lite = rows.lite;
  // A lite build also reads the Planner and Tester cards its AGENTS.md names.
  const cards = ["planner", "tester"].reduce((total, name) => total + Math.ceil(fs.readFileSync(path.join(__dirname, "..", ".agents", "cards", `${name}.md`), "utf8").length / 4), 0);
  assert.equal(lite.smallBuildTask, lite.alwaysOnTokens + lite.guardrailTokens + cards);
  assert.ok(lite.smallBuildTask <= 1600, `lite small build: ${lite.smallBuildTask}`);
  assert.ok(lite.smallBuildTask <= lite.worstCaseTask);
});
