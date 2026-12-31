"use strict";

// The router script is a reference; a real agent only follows the files it is told to read. This test starts at the file each
// platform actually loads and follows references (two hops at most) to check the new-product trigger can be reached.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.join(__dirname, "..");
const cli = require(path.join(root, "bin", "cli.cjs"));
const { readWithParts: readKitFile } = require("../scripts/uca-read.cjs");

const ENTRY = {
  generic: "AGENTS.md", codex: "AGENTS.md", opencode: "AGENTS.md",
  claude: "CLAUDE.md", gemini: "GEMINI.md", copilot: ".github/copilot-instructions.md",
  cursor: ".cursor/rules/universal-coding-agent-kit.mdc", windsurf: ".windsurf/rules/universal-coding-agent-kit.md",
  devin: ".devin/rules/universal-coding-agent-kit.md", junie: ".junie/rules/universal-coding-agent-kit.md",
  jetbrains: ".aiassistant/rules/universal-coding-agent-kit.md"
};
const TRIGGER = /R-NEW/;
const TRIGGER_TEXT = /New app, site, page or tool, even from one line: before coding show a plan/;

function reachable(projectRoot, entry, maxHops) {
  const seen = new Map([[entry, 0]]);
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift();
    const hops = seen.get(file);
    if (hops >= maxHops) continue;
    const text = readKitFile(path.join(projectRoot, file));
    for (const [, ref] of text.matchAll(/(?:@|`)?([A-Za-z0-9_.\-/]+\.(?:md|mdc))`?/g)) {
      const clean = ref.replace(/^\.\//, "");
      if (!seen.has(clean) && fs.existsSync(path.join(projectRoot, clean))) {
        seen.set(clean, hops + 1);
        queue.push(clean);
      }
    }
  }
  return [...seen.keys()];
}

function withInstall(platform, tier, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-wire-"));
  try {
    assert.equal(cli.installKit({ packageRoot: root, projectRoot: dir, platform, tier }).errors, 0);
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

for (const tier of cli.TIER_NAMES) {
  test(`${tier}: from every platform's entry file the new-product trigger is reached in two hops`, () => {
    for (const platform of Object.keys(ENTRY)) {
      withInstall(platform, tier, (dir) => {
        const visited = reachable(dir, ENTRY[platform], 2);
        const hit = visited.filter((file) => TRIGGER.test(readKitFile(path.join(dir, file))));
        assert.ok(hit.length > 0, `${platform}/${tier}: no file reached from ${ENTRY[platform]} carries R-NEW (visited: ${visited.join(", ")})`);
        assert.ok(visited.some((file) => TRIGGER_TEXT.test(readKitFile(path.join(dir, file)))), `${platform}/${tier}: the rule text is missing`);
      });
    }
  });
}

test("standard and full put the trigger in AGENTS.md itself, so it does not depend on the task looking substantial", () => {
  for (const tier of ["standard", "full"]) {
    withInstall("generic", tier, (dir) => {
      const agents = readKitFile(path.join(dir, "AGENTS.md"));
      assert.match(agents, /## New app, site, page or tool \(always-on\)/);
      assert.match(agents, /do not start coding/);
      assert.match(agents, /\.agents\/packs\/small-build\.md/);
      assert.match(agents, /\.agents\/packs\/new-app\.md/);
      for (const target of [".agents/packs/small-build.md", ".agents/packs/new-app.md", ".agents/workflows/new-project.md", ".agents/skills/design-taste-discovery/SKILL.md"]) assert.ok(fs.existsSync(path.join(dir, target)), `${tier}: ${target} is named but not installed`);
    });
  }
});

test("lite carries the plan rule in its core, which its entry file tells the model to read", () => {
  withInstall("generic", "lite", (dir) => {
    assert.match(readKitFile(path.join(dir, "AGENTS.md")), /Read `\.agents\/CORE\.md` before every task/);
    assert.match(readKitFile(path.join(dir, ".agents", "CORE.md")), TRIGGER_TEXT);
  });
});

test("the reachability check can fail: a core without the rule is not reached", () => {
  withInstall("generic", "lite", (dir) => {
    const core = path.join(dir, ".agents", "CORE.md");
    fs.writeFileSync(core, readKitFile(core).replace(/^- \*\*R-NEW\*\*.*$/m, ""));
    const visited = reachable(dir, "AGENTS.md", 2);
    assert.equal(visited.some((file) => TRIGGER.test(readKitFile(path.join(dir, file)))), false);
  });
});

test("new-project asks few, defaulted questions and ends with the Senior Bar check", () => {
  const workflow = readKitFile(path.join(root, ".agents", "workflows", "new-project.md"));
  assert.match(workflow, /## Intake/);
  assert.match(workflow, /at most three questions/);
  assert.match(workflow, /uca-senior-check\.cjs/);
  assert.ok(fs.existsSync(path.join(root, "scripts", "uca-senior-check.cjs")));
});

test("new-project ends with a scorecard that cannot mark unchecked lines Done", () => {
  const workflow = readKitFile(path.join(root, ".agents", "workflows", "new-project.md"));
  assert.match(workflow, /## Senior finish/);
  assert.match(workflow, /Never mark a line Done without having looked/);
  assert.match(workflow, /Do not call the project production-ready/);
  for (const topic of ["README", ".env.example", "No secrets", "Real states", "validated", "phone width", "test", "Safe by default"]) assert.ok(workflow.includes(topic), topic);
});

// Sample 06: a "like Sejda" build left out page tools and its README said Sejda lacks features it has.
test("new-project lists the named product's core features and checks the request before done", () => {
  const workflow = readKitFile(path.join(root, ".agents", "workflows", "new-project.md"));
  assert.match(workflow, /\*\*"Like X" or "better than X"\.\*\*/);
  assert.match(workflow, /"in this build", "later" or "not planned"/);
  assert.match(workflow, /Never write in the README or the app that X lacks a feature unless you checked/);
  assert.match(workflow, /\*\*Does what was asked\.\*\*/);
  assert.match(workflow, /never silently dropped/);
});

test("the audit compares the project with the request and checks its own claims", () => {
  const workflow = readKitFile(path.join(root, ".agents", "workflows", "audit.md"));
  assert.match(workflow, /\*\*The people who use it\.\*\* First the ordinary user: do the main task/);
  assert.match(workflow, /Then the person who asked/);
  assert.match(workflow, /\*\*What was asked against what exists:\*\*/);
  assert.match(workflow, /part of every audit, not an optional extra/);
  assert.match(workflow, /missing, or a claim in the README, help text or screens that is false, is at least \*\*Medium\*\*/);
});

// Sample 06, debug round: asked to "find what is missing or broken", neither run used the audit and both left its confirmed bugs in place.
test("an open-ended 'find what is broken' request starts with the audit", () => {
  const router = readKitFile(path.join(root, ".agents", "router-rule.md"));
  const bugs = readKitFile(path.join(root, ".agents", "workflows", "bug-investigation.md"));
  assert.match(router, /find what is missing or broken in existing code, with no single symptom/);
  assert.match(router, /starts `audit`/);
  assert.match(bugs, /No single symptom\?/);
  assert.match(bugs, /run the audit first \(`\.agents\/workflows\/audit\.md`/);
  assert.match(bugs, /Report the findings you did not fix/);
});

// After Sample 06, a user found the main job (editing text) broken in ways every build's own tests missed:
// the checks were written from the builder's assumptions, on inputs it made itself. One ladder, any model.
test("testing-and-code-review checks the main task like the user, for any model", () => {
  const skill = readKitFile(path.join(root, ".agents", "skills", "testing-and-code-review", "SKILL.md"));
  assert.match(skill, /## Check it like the user/);
  assert.match(skill, /not from how the code happens to work/);
  assert.match(skill, /at least one hard input from the user's world/);
  assert.match(skill, /If every input was made by you, say so/);
  assert.match(skill, /by doing it, never by assuming/);
  assert.match(skill, /`py --version` on Windows/);
  for (const level of [/1\. \*\*Read\*\* \(any model\)/, /2\. \*\*Script\*\* \(you can run commands\)/, /3\. \*\*One look\*\* \(only if you can read images/, /4\. \*\*Hand over\*\* \(always/]) assert.match(skill, level);
  assert.match(skill, /never the user's private content/);
  assert.match(skill, /Install nothing without asking/);
  assert.match(skill, /never the whole screen/);
  assert.match(skill, /A picture you did not read is not a check/);
  assert.match(skill, /without their content/);
  assert.match(skill, /one Checks line per requirement, then per step/);
});

test("planning, scorecard, core rules, audit, design and debugging all use the same check", () => {
  const plan = readKitFile(path.join(root, ".agents", "workflows", "new-project.md"));
  assert.match(plan, /their main task as they would do it, in 3 to 6 steps in their words, each with a concrete input and the result they expect/);
  assert.match(plan, /confirmed by the user or marked assumed/);
  assert.match(plan, /with one line on how each behaves in X/);
  assert.match(plan, /\*\*Checked like the user\.\*\*/);
  assert.match(plan, /nothing collapsed, cut off, overflowing or changed that the user did not change/);
  for (const tier of ["lite", "standard", "full"]) {
    const core = readKitFile(path.join(root, ".agents", tier, "CORE.md"));
    assert.match(core, /title, goal, users, requirements R1… in the user's words, main task steps with expected results/, tier);
    assert.match(core, /Checks: requirements R1… first, then main steps, each pass, fail or not checked, and how \(read, run, image really read, or left to the user\)/, tier);
  }
  for (const file of [".agents/workflows/audit.md", ".agents/skills/design-taste-discovery/SKILL.md", ".agents/workflows/bug-investigation.md", ".agents/workflows/new-project.md"]) {
    assert.match(readKitFile(path.join(root, file)), /"Check it like the user"/, file);
  }
});

test("checks cover the request's requirements first, and an unchecked requirement is never Done", () => {
  const read = (file) => readKitFile(path.join(root, file));
  assert.match(read(".agents/workflows/new-project/small.md"), /`R1`, `R2`… one line each: every feature and condition the user named, in their words, and how it is checked/);
  for (const file of [".agents/workflows/new-project/plan.md"]) {
    assert.match(read(file), /the request's requirements, numbered R1, R2… in the user's words, every feature and condition they named/, file);
  }
  assert.match(read(".agents/workflows/new-project/small.md"), /a `# R1` line above each requirement's steps/);
  assert.match(read(".agents/workflows/new-project/small.md"), /the check's closing list, in the user's language, with "works" for nothing it does not call that/);
  assert.match(read(".agents/skills/testing-and-code-review/parts/user-check.md"), /Check the request's requirements \(R1…\) first, then the plan's steps/);
  assert.match(read(".agents/skills/testing-and-code-review/parts/user-check.md"), /Its result is NOT RUN, never PASS[\s\S]*result PASS, FAIL or NOT RUN, for example[\s\S]*to `\.uca\/chain\/checks\.md` under `## Decided`/);
  const finish = read(".agents/workflows/new-project/finish.md");
  assert.match(finish, /Each requirement \(R1…\) first, then each main-task step, checked with/);
  assert.match(finish, /Mark each requirement Done only if its check passed, a quality requirement only by its criterion on three samples, else Left/);
});

test("quality is checked by a criterion on samples, and thin user material is enriched only with a yes", () => {
  const read = (file) => readKitFile(path.join(root, file));
  for (const file of [".agents/workflows/new-project/plan.md"]) {
    assert.match(read(file), /the quality bar \(how an expert in this field would judge it; a countable criterion for each quality word/, file);
  }
  assert.match(read(".agents/workflows/new-project/small.md"), /first read what the user gave you/);
  const check = read(".agents/skills/testing-and-code-review/parts/user-check.md");
  assert.match(check, /A quality requirement passes only by its criterion from the plan, read on three samples of the output/);
  assert.match(check, /A feature existing is not a pass\./);
  assert.match(read(".agents/workflows/new-project/finish.md"), /a quality requirement only by its criterion on three samples/);
  const intake = read(".agents/workflows/new-project/intake.md");
  assert.match(intake, /\*\*Material the user provides\*\*/);
  assert.match(intake, /May I add concepts beyond it\?" No: stay strictly within it\. Yes:/);
  assert.match(intake, /mark every added part "added, not from your file" with its source/);
  assert.match(intake, /If they said to use only their material, do not ask\./);
  assert.match(intake, /two files that could be the input \(same name, or a file and its copy\): say so and ask which to use; never guess/);
});

test("content that teaches or explains starts with an approved outline: map, learner order, running example, links", () => {
  const read = (file) => readKitFile(path.join(root, file));
  const intake = read(".agents/workflows/new-project/intake.md");
  assert.match(intake, /\*\*Content that teaches or explains\*\* \(a study page, docs, a tutorial, onboarding, help screens\): before any code, show an outline and wait for "go ahead" or a correction\./);
  assert.match(intake, /the map \(the whole journey in one line, every part placed on it\)/);
  assert.match(intake, /parts in the order a beginner learns them, not the source's headings, covering the topics a learner of the subject expects \(each in or out\), with small details folded into the step they belong to/);
  assert.match(intake, /one running example, from the user's material when it has one, used in every part/);
  assert.match(intake, /why it is needed, the key idea in plain words, and what comes next and why/);
  assert.match(intake, /The approved outline is the plan block: one "go ahead" covers both\. Build from it, not from the raw material\./);
  assert.match(intake, /at least half ask why, how or what happens if, options are shuffled each time a question is shown, and each part has one that links it to an earlier part/);
  assert.match(read(".agents/workflows/new-project/small.md"), /Content that teaches or explains starts with its outline: the map, beginner order, one running example/);
  assert.match(read(".agents/workflows/new-project/plan.md"), /content that teaches or explains starts with an approved outline \("Content that teaches or explains" in Intake\)/);
});

test("the project card notes a missing main task without failing the check", () => {
  const { mainTaskNote } = require(path.join(root, "scripts", "uca-project-check.cjs"));
  assert.match(mainTaskNote("# PROJECT.md\n## Stack\n- Node\n"), /^NOTE: no "## Project brief" section/);
  assert.match(mainTaskNote("## Project brief (the user's words; not generated)\n- Not recorded yet. Draft it.\n## Stack\n"), /not filled in yet/);
  assert.equal(mainTaskNote("## Main task\n- Open a PDF: invoice.pdf -> all pages shown\n## Stack\n- Node\n"), "");
  assert.equal(mainTaskNote("## Stack\n- Node\n## Main task\n- Type a long sentence in a paragraph -> it wraps inside the paragraph (assumed)\n"), "");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "uca-main-task-"));
  fs.writeFileSync(path.join(dir, "package.json"), "{}");
  const run = (args) => require("node:child_process").spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
  run([path.join(root, "scripts", "uca-project-discover.cjs"), "--write", "PROJECT.md"]);
  const card = readKitFile(path.join(dir, "PROJECT.md"));
  assert.match(card, /## Project brief \(the user's words; not generated\)\n- Not recorded yet/);
  assert.ok(card.indexOf("## Project brief") > card.lastIndexOf("<!-- /uca:generated -->"), "the main task sits outside the generated blocks");
  const checked = run([path.join(root, "scripts", "uca-project-check.cjs")]);
  assert.match(checked.stdout, /NOTE: the project brief is not filled in yet/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a new project starts from a drafted brief, and attached documents or images are the spec", () => {
  const plan = readKitFile(path.join(root, ".agents", "workflows", "new-project.md"));
  assert.match(plan, /\*\*Project brief first\*\* \(an empty folder, or no clear direction\): draft four short lines yourself, each marked assumed: title, description \(one sentence\), goal/);
  assert.match(plan, /The user edits what is wrong; "go ahead" accepts them/);
  assert.match(plan, /\*\*Attached documents or images are the spec:\*\*/);
  assert.match(plan, /naming where each point came from/);
  assert.match(plan, /Plan the whole documented scope and build it slice by slice to the end/);
  assert.match(plan, /If you cannot read an image, say so and ask for a short description; never guess from its name/);
  const skill = readKitFile(path.join(root, ".agents", "skills", "testing-and-code-review", "SKILL.md"));
  assert.match(skill, /one Checks line per requirement, then per step, as `item \| level \| result`/);
  const template = readKitFile(path.join(root, ".agents", "PROJECT-TEMPLATE.md"));
  for (const key of ["- title:", "- description:", "- goal:", "- task:"]) assert.ok(template.includes(key), key);
});

test("skill-gap-router is installed but no longer read on every task", () => {
  const rule = readKitFile(path.join(root, ".agents", "router-rule.md"));
  assert.match(rule, /\*\*Guardrails are always on\*\* \(`anti-ai-slop`, `anti-hallucination`\)/);
  assert.match(rule, /`skill-gap-router` is read only for the "Unclear, or spans many areas" row or a missing capability/);
  assert.match(rule, /search for outside skills only when the user asks; never install or run third-party skills or scripts without showing their contents and getting a yes/);
  const { GUARDRAILS } = require(path.join(root, "scripts", "uca-route.cjs"));
  assert.deepEqual(GUARDRAILS, ["anti-ai-slop", "anti-hallucination"]);
  const profiles = JSON.parse(readKitFile(path.join(root, ".agents", "profiles", "profiles.json")));
  assert.ok(JSON.stringify(profiles).includes("skill-gap-router"), "still installed by the profiles");
});

// A user's snake-game test: the build with the kit was plainer, with fewer of the extras players expect.
test("anti-slop cuts code, not the extras users expect, and new projects list those extras", () => {
  const slop = readKitFile(path.join(root, ".agents", "skills", "anti-ai-slop", "SKILL.md"));
  assert.match(slop, /These rules cut needless code, not features/);
  assert.match(slop, /never drop one to make the diff smaller/);
  const plan = readKitFile(path.join(root, ".agents", "workflows", "new-project.md"));
  assert.match(plan, /3 to 5 small extras a user of this kind of product would expect/);
  assert.match(plan, /each marked in or out/);
  assert.match(plan, /In an empty folder, skip R-PROJECT's discovery script/);
});

test("cold-read fixes: the small build reads the Intake parts it points to, the plan is short, and every host reads AGENTS.md before every task", () => {
  const read = (file) => readKitFile(path.join(root, file));
  assert.match(read(".agents/workflows/new-project.md"), /not for a small build, except the parts "Small build" points to/);
  assert.match(read(".agents/workflows/new-project/small.md"), /1\. \*\*The plan, in the chat, with no tool call before it\*\*/);
  assert.doesNotMatch(read(".agents/workflows/new-project/small.md") + read(".agents/workflows/new-project/plan.md"), /about six lines/);
  for (const file of [".aiassistant/rules/universal-coding-agent-kit.md", ".cursor/rules/universal-coding-agent-kit.mdc", ".github/copilot-instructions.md", ".devin/rules/universal-coding-agent-kit.md", ".windsurf/rules/universal-coding-agent-kit.md", ".junie/rules/universal-coding-agent-kit.md"]) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    assert.doesNotMatch(text, /AGENTS\.md` before substantial/, file);
    assert.match(text, /(Follow root `AGENTS\.md`|Read root `AGENTS\.md` before every task)/, file);
  }
});

test("0.3.11 request fixes: pack pointer first, one readiness round, no script source, weak points kept private", () => {
  const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
  assert.match(read(".agents/workflows/new-project.md"), /Pack: read `\.agents\/packs\/new-app\.md`, or `\.agents\/packs\/small-build\.md` for a small app \(up to 3 screens, also one shared by a few people, no payments, no outside service\)/);
  const finish = read(".agents/workflows/new-project/finish.md");
  assert.match(finish, /uca-readiness\.cjs \.` once[^\n]*once more after fixes[^\n]*once it is met, stop/);
  assert.match(finish, /backlog, in `\.uca\/private\/next\.md`/);
  const steps = read(".agents/workflows/new-project/steps.md");
  assert.match(steps, /never open their source/);
  // 23 Dec 2026: --finish runs readiness inside the check round, so it is still never a call of its own.
  assert.match(steps, /`--finish` also runs readiness and writes the routine files that are missing/);
  assert.match(finish, /The `--finish` round already ran readiness/);
  assert.equal((steps.match(/uca-readiness\.cjs \./g) || []).length, 0, "Steps no longer runs readiness itself");
  assert.match(read(".agents/skills/testing-and-code-review/parts/user-check.md"), /a tool that fails once to open the page or start is not available, so go down a level/);
  assert.match(steps, /`\.uca\/private\/next\.md`, beside a `\.gitignore` holding `\*`[^\n]*never in the README or PROJECT\.md/);
  for (const name of ["AGENT-SKILL-MAP", "HOST-CAPABILITY-FALLBACK", "PLATFORM-SETUP", "UI-EFFECTS-GUIDE", "USAGE-PRIVACY"]) {
    assert.equal(fs.existsSync(path.join(root, `${name}.md`)), false, `${name}.md left the root`);
    assert.ok(fs.existsSync(path.join(root, ".agents/docs", `${name}.md`)), `${name}.md is in .agents/docs/`);
  }
});
