"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const LITE_ROOT = path.join(__dirname, "..", ".agents", "lite");

// Token figures are estimates (characters / 4), not tokenizer measurements.
const estimateTokens = (text) => Math.ceil(text.length / 4);

const CORE_BUDGET = 790; // was 600, then 670 for R-NEW (new-product trigger, about 60 tokens); 710 for the handoff-guard sentence in R-HANDOFF (about 40); 740 for R-SCRATCH (about 30); 760 for "uca-notes" in R-PROJECT (about 20); 770 for requirements first in R-NEW and R-FINISH (about 12 net, after removing a repeated handoff sentence); 790 for slow models: plan once then write a working file in R-NEW, slow replies as a stop in R-LOOP (paid for by two lite skill lines that repeated R-LOOP and R-HONEST and a safety sentence that repeated R-HANDOFF; the worst case falls to 1,578, under 1,600)
const SKILL_BUDGET = 250;
const TOTAL_BUDGET = 1600;
const RULE_IDS = [
  "R-RESCUE",
  "R-LOOP",
  "R-IMPORT",
  "R-AUDIENCE",
  "R-TOKENS",
  "R-MODE",
  "R-NEW",
  "R-PROJECT",
  "R-HONEST",
  "R-SAFETY",
  "R-SCRATCH",
  "R-HANDOFF",
  "R-FINISH"
];
const LITE_SKILLS = ["anti-hallucination", "debugging", "anti-ai-slop", "import-hygiene"];

const read = (...parts) => fs.readFileSync(path.join(LITE_ROOT, ...parts), "utf8");

function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator > 0) fields[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return fields;
}

test("lite core stays within its estimated token budget", () => {
  const tokens = estimateTokens(read("CORE.md"));
  assert.ok(tokens <= CORE_BUDGET, `CORE.md is about ${tokens} tokens (estimate); budget is ${CORE_BUDGET}`);
});

test("lite core defines every shared rule ID, safety, and handoff rules", () => {
  const core = read("CORE.md");
  for (const id of RULE_IDS) {
    assert.match(core, new RegExp(`\\*\\*${id}\\*\\*`), `CORE.md is missing ${id}`);
  }
  assert.match(core, /Never print secrets/);
  assert.match(core, /must not edit or reorder the user's configured model list/);
});

test("the lite tier ships exactly the four planned skills", () => {
  const dirs = fs
    .readdirSync(LITE_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(dirs, [...LITE_SKILLS].sort());
});

test("each lite skill has matching frontmatter and stays within its estimated token budget", () => {
  let total = estimateTokens(read("CORE.md"));
  for (const skill of LITE_SKILLS) {
    const text = read(skill, "SKILL.md");
    const meta = frontmatter(text);
    assert.ok(meta, `${skill}: missing frontmatter`);
    assert.equal(meta.name, skill, `${skill}: name must match its folder`);
    assert.ok(meta.description && meta.description.length > 0, `${skill}: missing description`);
    const tokens = estimateTokens(text);
    assert.ok(tokens <= SKILL_BUDGET, `${skill} is about ${tokens} tokens (estimate); budget is ${SKILL_BUDGET}`);
    total += tokens;
  }
  assert.ok(total <= TOTAL_BUDGET, `core plus lite skills is about ${total} tokens (estimate); budget is ${TOTAL_BUDGET}`);
});

test("lite anti-ai-slop bans the openers; the banned-word list lives in the standard and max skill", () => {
  const text = read("anti-ai-slop", "SKILL.md");
  for (const phrase of ["Certainly!", "Great question", "I'd be happy to"]) {
    assert.ok(text.includes(phrase), `lite anti-ai-slop is missing banned opener: ${phrase}`);
  }
  assert.doesNotMatch(text, /seamless/, "the word list moved out of lite (1 Dec) to pay for the plan file within 1,600 tokens");
  assert.match(text, /restate the question/);
  assert.match(text, /closing summary/);
  const full = fs.readFileSync(path.join(__dirname, "..", ".agents", "skills", "anti-ai-slop", "SKILL.md"), "utf8");
  for (const phrase of [
    "Certainly!",
    "delve",
    "seamless",
    "robust",
    "leverage",
    "elevate",
    "game-changer",
    "unlock",
    "comprehensive"
  ]) {
    assert.ok(full.includes(phrase), `standard anti-ai-slop is missing banned phrase: ${phrase}`);
  }
});

test("lite builds keep a plan file so a restart continues instead of planning again", () => {
  const agents = read("AGENTS.md");
  // 8 Dec 2026 (0.3.14): qwen3:4b on OpenCode never opened CORE.md and built at once. Called directly, qwen3:4b-instruct
  // planned and stopped with a first-reply line on top of this file, and wrote code without it. The line lives here, in
  // the file the host loads by itself. Round 1 (4/9 plan and stop) showed the model writing the quoted "go ahead"
  // itself and building on, so the line no longer quotes it. Round 2 still built on after the plan in 4/9, so 0.3.15
  // shows the whole first reply as a sample that ends with a question to the user.
  assert.match(agents, /^# UCA Lite\n\nFIRST, for a new app, page or tool: reply only with a plan like this, then stop:\nGoal: …\nR1: …\nFiles: …\nCheck: …\nBuild this\? \(yes or no\)\n/);
  // The plan reply no longer saves anything, so the "say saved only after writing" half-line went to make room.
  assert.match(agents, /After yes: save it \(R1…, parts, Done so far\) to `\.uca\/chain\/plan\.md`; write one part at a time, no pauses, saving Done so far; after a restart, read it and go on\./);
  for (const skill of ["debugging", "import-hygiene", "anti-hallucination", "anti-ai-slop"]) assert.match(agents, new RegExp("`" + skill + "`"), skill);
  assert.match(read("anti-hallucination", "SKILL.md"), /Never type base64, binary or keys from memory\./);
});

test("lite import-hygiene covers the cycle-check fallback order and never installing tools", () => {
  const text = read("import-hygiene", "SKILL.md");
  assert.match(text, /configured checks first/);
  assert.match(text, /Never install a tool/);
  // The "never add another import" rule lives once, in the always-loaded lite core (R-IMPORT); the skill no longer repeats it.
  assert.match(read("CORE.md"), /Never fix an import error by adding another import/);
  assert.match(text, /third module/);
});
