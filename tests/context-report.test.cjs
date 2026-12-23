"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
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
      // Each part's estimate rounds up on its own, so a path made of whole files (a pack) can read 1 or 2 tokens above
      // the same files opened without Node.
      assert.ok(p.readFirst <= p.noNode + 2 && p.noNode <= p.wholeFiles, `${tier} ${task}: without Node, a model opens no more than the files read whole`);
    }
    assert.equal(rows[tier].newAppTask, rows[tier].taskPaths.newApp.readFirst);
    assert.equal(rows[tier].smallBuildTask, rows[tier].taskPaths.smallBuild.readFirst);
    // A small build reads far less than the full new-app path; 4,000 is the plan's target, not yet reached.
    // 4 Dec 2026: the new-app pack drops the section lists after each Read first block, so the new-app path fell by
    // 193 tokens and the ratio moved from 0.59 to 0.60 with the small build unchanged. Cap 0.6 to 0.61.
    // 11 Dec 2026: the kit's design steps left both packs; new app fell by 2,001 and small build by 768, so the
    // ratio rose to about 0.68 while both paths got shorter. Cap 0.61 to 0.69.
    // 23 Dec 2026: the stored design directions are gone (uca-look.cjs instead), so new app fell by 130 and small
    // build by 12; both are shorter and the ratio is 0.694. Cap 0.69 to 0.7.
    assert.ok(rows[tier].taskPaths.smallBuild.readFirst < 0.7 * rows[tier].taskPaths.newApp.readFirst, `${tier}: small build`);
    // 2 Dec 2026: Small build carries the outline rule and the page-check command inline, because a mid-size model
    // did not follow the pointers to them in one of two runs (benchmarks/agent-eval/v0.4-chain). Cap 4,700 to 4,750.
    // 3 Dec 2026: the plan asks "Is this plan OK?" with stack options, servers are stopped, teaching content covers the
    // expected topics with varied answer places (benchmarks/agent-eval/v0.3.10-wait). Cap 4,750 to 4,850.
    // 4 Dec 2026: the stack follows who must see the data, packages are listed in the plan, and checks use the tool's
    // browser, after a bakery app kept orders in one browser (benchmarks/agent-eval/v0.3.10-wait). Cap 4,850 to 4,950.
    if (tier === "standard") assert.ok(rows[tier].taskPaths.smallBuild.readFirst <= 4950, `standard small build: ${rows[tier].taskPaths.smallBuild.readFirst}`);
    // 4 Dec 2026: the new-app path is one pack file, so a model without Node opens the same text as one with it
    // (was: under 0.8 of the files read whole, when it opened the part files one by one).
    assert.ok(Math.abs(rows[tier].taskPaths.newApp.noNode - rows[tier].taskPaths.newApp.readFirst) <= 2, `${tier}: new app without Node`);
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
  assert.equal(lite.smallBuildTask, lite.alwaysOnTokens + lite.guardrailTokens);
  assert.ok(lite.smallBuildTask <= 1600, `lite small build: ${lite.smallBuildTask}`);
  assert.ok(lite.smallBuildTask <= lite.worstCaseTask);
});
