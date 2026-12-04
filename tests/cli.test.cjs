"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { readWithParts: readKitFile } = require("../scripts/uca-read.cjs");

const {
  PLATFORM_ENTRIES,
  findExistingConflicts,
  installKit,
  loadProfiles,
  parseArgs,
  printHelp,
  profileSkillNames
} = require("../bin/cli.cjs");

const CANONICAL_SKILLS = [
  "anti-ai-slop",
  "anti-hallucination",
  "application-security",
  "backend-api",
  "cloudflare-operations",
  "data-engineering-analytics",
  "database-engineering",
  "debugging",
  "design-taste-discovery",
  "frontend-engineering",
  "frontend-visuals-and-3d",
  "import-hygiene",
  "language-engineering",
  "performance-engineering",
  "skill-gap-router",
  "testing-and-code-review"
];

function makeKit(root) {
  const files = [
    "AGENTS.md",
    ".agents/AGENTS.md",
    ".agents/core-policy-full.md",
    ".agents/router-rule.md",
    ".agents/catalog/skill-catalog.md",
    ".agents/profiles/profiles.json",
    ".agents/profiles/minimal.md",
    ".agents/profiles/fullstack.md",
    ".agents/profiles/frontend.md",
    ".agents/profiles/security-focused.md",
    ".agents/README.md",
    ...CANONICAL_SKILLS.map((skill) => `.agents/skills/${skill}/SKILL.md`),
    ".agents/workflows/new-project.md",
    ".agents/workflows/stack-migration.md",
    ".agents/docs/AGENT-SKILL-MAP.md",
    ".agents/docs/HOST-CAPABILITY-FALLBACK.md",
    ".agents/docs/USAGE-PRIVACY.md",
    "scripts/uca-usage.cjs",
    "GENERIC-IDE-SETUP.md",
    ".agents/docs/PLATFORM-SETUP.md",
    ".cursor/rules/universal-coding-agent-kit.mdc",
    ".cursor/agents/designer.md",
    ".cursor/agents/service-strategist.md",
    "CLAUDE.md",
    "GEMINI.md",
    ".github/copilot-instructions.md",
    "OPENCODE-SETUP.md",
    ".opencode/agents/planner.md",
    ".opencode/agents/reviewer.md",
    ".opencode/agents/verifier.md",
    ".opencode/agents/designer.md",
    ".opencode/agents/service-strategist.md",
    ".opencode/plugins/uca-usage.js",
    ".devin/rules/universal-coding-agent-kit.md",
    ".windsurf/rules/universal-coding-agent-kit.md",
    ".junie/rules/universal-coding-agent-kit.md",
    ".aiassistant/rules/universal-coding-agent-kit.md",
    "LICENSE",
    "NOTICE"
  ];
  for (const relative of files) {
    const fullPath = path.join(root, relative);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, `template:${relative}\n`, "utf8");
  }
}

function withFixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-kit-test-"));
  const kitRoot = path.join(root, "kit");
  const projectRoot = path.join(root, "project");
  fs.mkdirSync(kitRoot, { recursive: true });
  fs.mkdirSync(projectRoot, { recursive: true });
  makeKit(kitRoot);
  try {
    run({ kitRoot, projectRoot });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("documents Git as optional and preserves local-first project workflow", () => {
  const root = path.join(__dirname, "..");
  const instructions = readKitFile(path.join(root, "AGENTS.md"));
  const readme = readKitFile(path.join(root, "README.md"));
  const workflow = readKitFile(path.join(root, ".agents/workflows/new-project.md"));
  const map = readKitFile(path.join(root, ".agents/docs/AGENT-SKILL-MAP.md"));

  assert.match(instructions, /Git is recommended, not mandatory for local work/i);
  assert.match(instructions, /ask before initializing a repository/i);
  assert.match(instructions, /If the user declines or Git is unavailable, continue with local files/i);
  assert.match(readme, /Git is recommended.*not required to keep working locally/i);
  assert.match(workflow, /do not assume a language or framework in advance/i);
  assert.doesNotMatch(workflow, /Python backend/i);
  assert.match(workflow, /if they decline, continue locally/i);
  assert.match(map, /New project \/ local-first setup/);
});

test("parses platform, directory, and safety flags", () => {
  assert.deepEqual(parseArgs(["init", "../app", "--platform", "cursor", "--dry-run"]), {
    dir: "../app",
    platform: "cursor",
    profile: null,
    tier: null,
    context: null,
    autoTier: false,
    model: null,
    yes: false,
    force: false,
    dryRun: true,
    gitMode: null,
    plugins: null,
    help: false,
    version: false
  });
  assert.equal(parseArgs(["init", ".", "--hide-from-git"]).gitMode, "hide");
  assert.equal(parseArgs(["init", ".", "--keep-in-git"]).gitMode, "keep");
  assert.throws(() => parseArgs(["init", ".", "--keep-in-git", "--hide-from-git"]), /not both/);
});

test("rejects unknown platform names", () => {
  assert.throws(() => parseArgs(["--platform", "unknown-editor"]), /Unknown platform/);
});

test("parses profile names and rejects unknown profiles", () => {
  assert.equal(parseArgs(["init", ".", "--profile", "minimal"]).profile, "minimal");
  assert.equal(parseArgs(["init", "."]).profile, null);
  assert.throws(() => parseArgs(["--profile", "huge"]), /Unknown profile/);
  assert.throws(() => parseArgs(["--profile"]), /requires a profile name/);
});

test("minimal profile installs only evergreen guardrail skills", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({
      packageRoot: kitRoot,
      projectRoot,
      platform: "generic",
      profile: "minimal"
    });
    assert.equal(summary.errors, 0);
    for (const skill of ["anti-ai-slop", "anti-hallucination", "skill-gap-router"]) {
      assert.ok(
        fs.existsSync(path.join(projectRoot, `.agents/skills/${skill}/SKILL.md`)),
        `Expected guardrail skill missing: ${skill}`
      );
    }
    assert.equal(fs.existsSync(path.join(projectRoot, ".agents/skills/language-engineering/SKILL.md")), false);
    assert.ok(fs.existsSync(path.join(projectRoot, ".agents/router-rule.md")));
    assert.ok(fs.existsSync(path.join(projectRoot, ".agents/catalog/skill-catalog.md")));
    assert.ok(fs.existsSync(path.join(projectRoot, ".agents/core-policy-full.md")));
  });
});

test("profile filtering also applies to platform-native skill copies", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({
      packageRoot: kitRoot,
      projectRoot,
      platform: "claude",
      profile: "minimal"
    });
    assert.equal(summary.errors, 0);
    for (const skill of ["anti-ai-slop", "anti-hallucination", "skill-gap-router"]) {
      assert.ok(
        fs.existsSync(path.join(projectRoot, `.claude/skills/${skill}/SKILL.md`)),
        `Expected native guardrail skill missing: ${skill}`
      );
    }
    assert.equal(fs.existsSync(path.join(projectRoot, ".claude/skills/language-engineering/SKILL.md")), false);
  });
});

test("every profile installs exactly its skills in every skills directory of every platform", () => {
  const SKILLS_SOURCE = ".agents/skills";
  for (const [platform, entries] of Object.entries(PLATFORM_ENTRIES)) {
    const nativeDirs = entries
      .filter((entry) => entry.source === SKILLS_SOURCE)
      .map((entry) => entry.destination);
    const skillDirs = [SKILLS_SOURCE, ...nativeDirs];
    for (const profile of Object.keys(loadProfiles())) {
      const expected = (profileSkillNames(profile) || CANONICAL_SKILLS).slice().sort();
      withFixture(({ kitRoot, projectRoot }) => {
        const summary = installKit({ packageRoot: kitRoot, projectRoot, platform, profile });
        assert.equal(summary.errors, 0, `${platform}/${profile}: install reported errors`);
        for (const skillDir of skillDirs) {
          const installed = fs
            .readdirSync(path.join(projectRoot, skillDir))
            .sort();
          assert.deepEqual(
            installed,
            expected,
            `${platform}/${profile}: ${skillDir} should contain exactly the profile's skills`
          );
        }
      });
    }
  }
});

test("default and explicit all profile install every canonical skill", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const defaultSummary = installKit({ packageRoot: kitRoot, projectRoot, platform: "generic" });
    assert.equal(defaultSummary.errors, 0);
    for (const skill of CANONICAL_SKILLS) {
      assert.ok(
        fs.existsSync(path.join(projectRoot, `.agents/skills/${skill}/SKILL.md`)),
        `Expected full-skill install missing: ${skill}`
      );
    }
  });
  withFixture(({ kitRoot, projectRoot }) => {
    const allSummary = installKit({ packageRoot: kitRoot, projectRoot, platform: "generic", profile: "all" });
    assert.equal(allSummary.errors, 0);
    for (const skill of CANONICAL_SKILLS) {
      assert.ok(
        fs.existsSync(path.join(projectRoot, `.agents/skills/${skill}/SKILL.md`)),
        `Expected all-profile install missing: ${skill}`
      );
    }
  });
});

test("help describes generic fallback and preservation behavior", () => {
  const help = printHelp();
  assert.match(help, /UCA Kit/);
  assert.match(help, /unlisted IDEs/);
  assert.match(help, /preserved by default/);
  assert.match(help, /keep existing files, override them, or cancel the install/i);
  assert.match(help, /Cancel leaves the project unchanged/i);
});

test("generic profile installs only the generic fallback guide from setup docs", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "generic" });
    assert.equal(summary.errors, 0);
    assert.ok(fs.existsSync(path.join(projectRoot, "GENERIC-IDE-SETUP.md")));
    assert.equal(fs.existsSync(path.join(projectRoot, ".agents/docs/PLATFORM-SETUP.md")), false);
    assert.equal(fs.existsSync(path.join(projectRoot, ".agents/README.md")), false);
  });
});

test("installs shared core and selected Cursor adapter", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({
      packageRoot: kitRoot,
      projectRoot,
      platform: "cursor"
    });
    assert.equal(summary.errors, 0);
    assert.equal(
      readKitFile(path.join(projectRoot, "AGENTS.md")),
      "template:AGENTS.md\n"
    );
    assert.equal(
      readKitFile(path.join(projectRoot, ".cursor/rules/universal-coding-agent-kit.mdc")),
      "template:.cursor/rules/universal-coding-agent-kit.mdc\n"
    );
    assert.equal(
      readKitFile(path.join(projectRoot, ".agents/skills/language-engineering/SKILL.md")),
      "template:.agents/skills/language-engineering/SKILL.md\n"
    );
    for (const relative of [".agents/docs/AGENT-SKILL-MAP.md", ".agents/docs/HOST-CAPABILITY-FALLBACK.md", ".agents/workflows/stack-migration.md", ".agents/docs/USAGE-PRIVACY.md", "scripts/uca-usage.cjs", ".cursor/agents/designer.md", ".cursor/agents/service-strategist.md"]) {
      assert.ok(fs.existsSync(path.join(projectRoot, relative)), `Expected routing/usage file missing: ${relative}`);
    }
  });
});

test("preserves existing files and same-name user skills while adding non-conflicting files", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    fs.writeFileSync(path.join(projectRoot, "AGENTS.md"), "my existing rules\n", "utf8");
    fs.mkdirSync(path.join(projectRoot, ".agents/skills/language-engineering"), { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, ".agents/skills/language-engineering/SKILL.md"),
      "my custom language skill\n",
      "utf8"
    );
    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "generic" });
    assert.equal(summary.errors, 0);
    assert.equal(
      readKitFile(path.join(projectRoot, "AGENTS.md")),
      "my existing rules\n"
    );
    assert.ok(summary.skipped >= 2);
    assert.equal(
      readKitFile(path.join(projectRoot, ".agents/skills/language-engineering/SKILL.md")),
      "my custom language skill\n"
    );
    assert.ok(fs.existsSync(path.join(projectRoot, ".agents/workflows/new-project.md")));
  });
});

test("detects conflicts without changing the project", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    fs.writeFileSync(path.join(projectRoot, "AGENTS.md"), "user-owned instructions\n", "utf8");
    fs.mkdirSync(path.join(projectRoot, ".agents/skills/language-engineering"), { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, ".agents/skills/language-engineering/SKILL.md"),
      "user-owned skill\n",
      "utf8"
    );

    const entries = require("../bin/cli.cjs").CORE_ENTRIES;
    const conflicts = findExistingConflicts(
      projectRoot,
      require("../bin/cli.cjs").collectFiles(kitRoot, entries)
    );

    assert.ok(conflicts.includes("AGENTS.md"));
    assert.ok(conflicts.includes(".agents/skills/language-engineering/SKILL.md"));
    assert.equal(fs.existsSync(path.join(projectRoot, ".agents/workflows/new-project.md")), false);
    assert.equal(
      readKitFile(path.join(projectRoot, "AGENTS.md")),
      "user-owned instructions\n"
    );
  });
});

test("cancel on conflict leaves existing files intact and creates no UCA Kit files", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    fs.writeFileSync(path.join(projectRoot, "AGENTS.md"), "user-owned instructions\n", "utf8");
    const summary = installKit({
      packageRoot: kitRoot,
      projectRoot,
      platform: "generic",
      conflictMode: "cancel"
    });

    assert.equal(summary.cancelled, true);
    assert.equal(summary.errors, 0);
    assert.deepEqual(fs.readdirSync(projectRoot), ["AGENTS.md"]);
    assert.equal(
      readKitFile(path.join(projectRoot, "AGENTS.md")),
      "user-owned instructions\n"
    );
    assert.equal(fs.existsSync(path.join(projectRoot, ".agents/skills/language-engineering/SKILL.md")), false);
  });
});

test("explicit conflict override replaces matching files but keeps unrelated user skills", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    fs.writeFileSync(path.join(projectRoot, "AGENTS.md"), "old rules\n", "utf8");
    fs.mkdirSync(path.join(projectRoot, ".agents/skills/my-custom-skill"), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, ".agents/skills/my-custom-skill/SKILL.md"), "my own skill\n", "utf8");
    const summary = installKit({
      packageRoot: kitRoot,
      projectRoot,
      platform: "generic",
      conflictMode: "overwrite"
    });

    assert.equal(summary.errors, 0);
    assert.equal(summary.overwritten, 1);
    assert.equal(readKitFile(path.join(projectRoot, "AGENTS.md")), "template:AGENTS.md\n");
    assert.equal(
      readKitFile(path.join(projectRoot, ".agents/skills/my-custom-skill/SKILL.md")),
      "my own skill\n"
    );
  });
});

test("force updates existing files explicitly", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    fs.writeFileSync(path.join(projectRoot, "AGENTS.md"), "old rules\n", "utf8");
    const summary = installKit({
      packageRoot: kitRoot,
      projectRoot,
      platform: "generic",
      force: true
    });
    assert.equal(summary.errors, 0);
    assert.equal(summary.overwritten, 1);
    assert.equal(
      readKitFile(path.join(projectRoot, "AGENTS.md")),
      "template:AGENTS.md\n"
    );
  });
});

test("dry-run reports intended changes without writing", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const messages = [];
    const summary = installKit({
      packageRoot: kitRoot,
      projectRoot,
      platform: "generic",
      dryRun: true,
      log: (message) => messages.push(message)
    });
    assert.equal(summary.errors, 0);
    assert.ok(summary.copied > 0);
    assert.ok(messages.some((message) => message.startsWith("COPY:")));
    assert.equal(fs.existsSync(path.join(projectRoot, "AGENTS.md")), false);
  });
});


test("refuses to write through a symlinked directory", (t) => {
  withFixture(({ kitRoot, projectRoot }) => {
    const outside = path.join(path.dirname(projectRoot), "outside");
    fs.mkdirSync(outside, { recursive: true });
    const sentinel = path.join(outside, "AGENTS.md");
    fs.writeFileSync(sentinel, "keep private rules\\n", "utf8");
    try {
      fs.symlinkSync(outside, path.join(projectRoot, ".agents"), "dir");
    } catch (error) {
      if (error.code === "EPERM" && process.platform === "win32") {
        t.skip("symlink creation requires elevated privileges on this Windows host");
        return;
      }
      throw error;
    }

    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "generic" });
    assert.ok(summary.errors > 0);
    assert.equal(readKitFile(sentinel), "keep private rules\\n");
  });
});


test("refuses to write through a broken file symlink", (t) => {
  withFixture(({ kitRoot, projectRoot }) => {
    const outside = path.join(path.dirname(projectRoot), "outside");
    fs.mkdirSync(outside, { recursive: true });
    const target = path.join(outside, "should-not-be-created.md");
    try {
      fs.symlinkSync(target, path.join(projectRoot, "AGENTS.md"), "file");
    } catch (error) {
      if (error.code === "EPERM" && process.platform === "win32") {
        t.skip("symlink creation requires elevated privileges on this Windows host");
        return;
      }
      throw error;
    }

    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "generic" });
    assert.ok(summary.errors > 0);
    assert.equal(fs.existsSync(target), false);
  });
});

test("Claude profile copies skills into the native skill directory", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "claude" });
    assert.equal(summary.errors, 0);
    assert.ok(fs.existsSync(path.join(projectRoot, "CLAUDE.md")));
    assert.equal(
      readKitFile(path.join(projectRoot, ".claude/skills/language-engineering/SKILL.md")),
      "template:.agents/skills/language-engineering/SKILL.md\n"
    );
  });
});


test("OpenCode profile installs specialist agents and local usage plugin", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "opencode" });
    assert.equal(summary.errors, 0);
    for (const relative of [
      ".opencode/agents/designer.md",
      ".opencode/agents/service-strategist.md",
      ".opencode/agents/planner.md",
      ".opencode/plugins/uca-usage.js",
      "scripts/uca-usage.cjs",
      ".agents/docs/AGENT-SKILL-MAP.md",
      ".agents/docs/USAGE-PRIVACY.md"
    ]) {
      assert.ok(fs.existsSync(path.join(projectRoot, relative)), `Expected OpenCode/routing/usage file missing: ${relative}`);
    }
  });
});

test("Devin profile copies its own adapter", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "devin" });
    assert.equal(summary.errors, 0);
    assert.ok(fs.existsSync(path.join(projectRoot, ".devin/rules/universal-coding-agent-kit.md")));
    assert.equal(fs.existsSync(path.join(projectRoot, ".windsurf/rules/universal-coding-agent-kit.md")), false);
  });
});

test("Windsurf profile copies its own adapter, not the Devin adapter", () => {
  withFixture(({ kitRoot, projectRoot }) => {
    const summary = installKit({ packageRoot: kitRoot, projectRoot, platform: "windsurf" });
    assert.equal(summary.errors, 0);
    assert.ok(fs.existsSync(path.join(projectRoot, ".windsurf/rules/universal-coding-agent-kit.md")));
    assert.equal(fs.existsSync(path.join(projectRoot, ".devin/rules/universal-coding-agent-kit.md")), false);
  });
});

test("--model small, mid or large is a plain-words preset for --context, and an explicit --tier still wins", () => {
  const cli = require("../bin/cli.cjs");
  assert.deepEqual(cli.MODEL_CONTEXT, { small: 8000, mid: 32000, large: 128000 });
  assert.equal(cli.parseArgs(["init", ".", "--model", "small"]).context, 8000);
  assert.equal(cli.suggestTier(cli.parseArgs(["init", ".", "--model", "small"]).context), "lite");
  assert.equal(cli.suggestTier(cli.parseArgs(["init", ".", "--model", "mid"]).context), "standard");
  assert.equal(cli.suggestTier(cli.parseArgs(["init", ".", "--model", "large"]).context), "standard", "full is chosen on purpose, never suggested");
  assert.throws(() => cli.parseArgs(["init", ".", "--model", "huge"]), /--model requires one of: small, mid, large/);
  assert.throws(() => cli.parseArgs(["init", ".", "--model", "mid", "--context", "9000"]), /Use --model or --context, not both/);
  const options = cli.parseArgs(["init", ".", "--model", "small", "--auto-tier", "--tier", "full"]);
  assert.equal(options.tier, "full", "--tier is kept as given");
  assert.match(cli.printHelp(), /--model <size>\s+small, mid or large/);
});

test("--model with --auto-tier installs the suggested tier, and doctor reports it", () => {
  const { spawnSync } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-model-"));
  const cliPath = path.join(__dirname, "..", "bin", "cli.cjs");
  const install = spawnSync(process.execPath, [cliPath, "init", dir, "--platform", "generic", "--model", "small", "--auto-tier"], { encoding: "utf8" });
  assert.equal(install.status, 0, install.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, ".uca", "config.json"), "utf8")).tier, "lite");
  const doctor = spawnSync(process.execPath, [cliPath, "doctor", dir], { encoding: "utf8" });
  assert.match(doctor.stdout, /tier lite/);
  const explicit = fs.mkdtempSync(path.join(os.tmpdir(), "uca-model-"));
  spawnSync(process.execPath, [cliPath, "init", explicit, "--platform", "generic", "--model", "small", "--auto-tier", "--tier", "standard"], { encoding: "utf8" });
  assert.equal(JSON.parse(fs.readFileSync(path.join(explicit, ".uca", "config.json"), "utf8")).tier, "standard");
});

test("--profile without --tier installs standard, and init prints what each tier puts on every request", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-profile-tier-"));
  try {
    const { spawnSync } = require("node:child_process");
    const cliPath = path.join(__dirname, "..", "bin", "cli.cjs");
    const result = spawnSync(process.execPath, [cliPath, "init", dir, "--platform", "opencode", "--profile", "minimal", "--yes"], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, ".uca", "config.json"), "utf8")).tier, "standard");
    assert.match(result.stdout, /Every request on opencode carries about \d+ estimated tokens of kit text with standard \(lite \d+, max \d+\)\. max adds the subagent rule; each subagent it starts is a whole extra run\./);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the per-tier cost line uses the same numbers as the host cost report", () => {
  const { measureHost } = require("../scripts/uca-host-cost.cjs");
  const line = require("../bin/cli.cjs").tierCostLine("claude", "lite");
  for (const tier of ["lite", "standard", "full"]) assert.ok(line.includes(String(measureHost("claude", tier).fixed)), tier);
});

test('"max" names the largest tier; "full" stays the same tier forever, and installs store "full"', () => {
  const cli = require("../bin/cli.cjs");
  const { spawnSync } = require("node:child_process");
  assert.equal(cli.parseArgs(["init", ".", "--tier", "max"]).tier, "full");
  assert.equal(cli.parseArgs(["init", ".", "--tier", "full"]).tier, "full");
  assert.throws(() => cli.parseArgs(["--tier", "huge"]), /Choose: lite, standard, max \(full is the same as max\)/);
  assert.equal(cli.tierLabel("full"), "max");
  assert.equal(cli.tierLabel("standard"), "standard");
  assert.match(cli.printHelp(), /lite, standard, max \(full is the same as max\)/);
  assert.doesNotMatch(cli.printHelp(), /lite, standard, full\b/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-max-"));
  const bin = path.join(__dirname, "..", "bin", "cli.cjs");
  const install = spawnSync(process.execPath, [bin, "init", dir, "--platform", "generic", "--tier", "max", "--yes"], { encoding: "utf8" });
  assert.equal(install.status, 0, install.stderr);
  assert.match(install.stdout, /^Tier: max$/m);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, ".uca", "config.json"), "utf8")).tier, "full");
  const doctor = spawnSync(process.execPath, [bin, "doctor", dir], { encoding: "utf8" });
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
  assert.match(doctor.stdout, /tier max \(full is now called max\)/);
});

test("extras: the skill always installs; --no-extras leaves a tool's plugin out and update keeps it out", () => {
  const cli = require("../bin/cli.cjs");
  const { spawnSync } = require("node:child_process");
  const bin = path.join(__dirname, "..", "bin", "cli.cjs");
  const runCli = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });
  assert.equal(cli.parseArgs(["init", "."]).plugins, null);
  assert.equal(cli.parseArgs(["init", ".", "--no-extras"]).plugins, false);
  assert.equal(cli.parseArgs(["init", ".", "--extras"]).plugins, true);
  assert.throws(() => cli.parseArgs(["init", ".", "--extras", "--no-extras"]), /not both/);
  const destinations = (plugins) => cli.collectFiles(path.join(__dirname, ".."), cli.buildEntries({ platform: "opencode", tier: "lite", plugins })).map((file) => file.destination.split(path.sep).join("/"));
  assert.ok(destinations(true).includes(".opencode/plugins/uca-usage.js"));
  assert.ok(!destinations(false).includes(".opencode/plugins/uca-usage.js"));
  assert.ok(destinations(false).includes(".agents/CORE.md"), "the skill is never an extra");
  assert.ok(destinations(false).includes(".opencode/agents/planner.md"), "the tool's agent files are part of the skill, not extras");

  const withPlugin = fs.mkdtempSync(path.join(os.tmpdir(), "uca-extras-"));
  let result = runCli("init", withPlugin, "--platform", "opencode", "--tier", "lite", "--yes");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Extras added: the OpenCode usage plugin[^\n]*Leave it out with --no-extras/);
  assert.ok(fs.existsSync(path.join(withPlugin, ".opencode", "plugins", "uca-usage.js")));

  const without = fs.mkdtempSync(path.join(os.tmpdir(), "uca-extras-"));
  result = runCli("init", without, "--platform", "opencode", "--tier", "lite", "--yes", "--no-extras");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Extras left out \(--no-extras\)/);
  assert.ok(!fs.existsSync(path.join(without, ".opencode", "plugins", "uca-usage.js")));
  assert.equal(JSON.parse(fs.readFileSync(path.join(without, ".uca", "manifest.json"), "utf8")).plugins, false);
  assert.match(runCli("doctor", without).stdout, /extras off/);
  assert.equal(runCli("update", without).status, 0);
  assert.ok(!fs.existsSync(path.join(without, ".opencode", "plugins", "uca-usage.js")), "update does not add a left-out extra back");

  const none = fs.mkdtempSync(path.join(os.tmpdir(), "uca-extras-"));
  result = runCli("init", none, "--platform", "codex", "--tier", "lite", "--yes", "--extras");
  assert.match(result.stdout, /Extras: codex has none; the skill is all it needs\./);
});

test("a manifest written before extras could be left out still means the plugin was installed", () => {
  const lifecycle = require("../bin/lifecycle.cjs");
  const planned = (manifest) => [...lifecycle.plannedFiles(path.join(__dirname, ".."), manifest).keys()];
  const old = { schema: 1, platform: "opencode", tier: "lite", profile: null, files: {} };
  assert.ok(planned(old).includes(".opencode/plugins/uca-usage.js"), "no field: the plugin is part of the install");
  assert.ok(!planned({ ...old, plugins: false }).includes(".opencode/plugins/uca-usage.js"));
});

test("--no-extras on an install that has the plugin removes it if unedited and keeps it if edited", () => {
  const { spawnSync } = require("node:child_process");
  const bin = path.join(__dirname, "..", "bin", "cli.cjs");
  const runCli = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });
  const plugin = (dir) => path.join(dir, ".opencode", "plugins", "uca-usage.js");
  const manifest = (dir) => JSON.parse(fs.readFileSync(path.join(dir, ".uca", "manifest.json"), "utf8"));

  const clean = fs.mkdtempSync(path.join(os.tmpdir(), "uca-extras-off-"));
  assert.equal(runCli("init", clean, "--platform", "opencode", "--tier", "lite", "--yes").status, 0);
  let result = runCli("init", clean, "--platform", "opencode", "--tier", "lite", "--yes", "--no-extras");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /removed \.opencode\/plugins\/uca-usage\.js \(an extra installed earlier; --no-extras leaves it out\)/);
  assert.ok(!fs.existsSync(plugin(clean)));
  assert.ok(!fs.existsSync(path.dirname(plugin(clean))), "the empty plugins folder goes too");
  assert.ok(fs.existsSync(path.join(clean, ".opencode", "agents")), "the tool's agent files stay");
  assert.ok(!Object.hasOwn(manifest(clean).files, ".opencode/plugins/uca-usage.js"));
  assert.equal(runCli("doctor", clean).status, 0);

  const edited = fs.mkdtempSync(path.join(os.tmpdir(), "uca-extras-off-"));
  assert.equal(runCli("init", edited, "--platform", "opencode", "--tier", "lite", "--yes").status, 0);
  fs.appendFileSync(plugin(edited), "// my change\n");
  result = runCli("init", edited, "--platform", "opencode", "--tier", "lite", "--yes", "--no-extras");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /kept \.opencode\/plugins\/uca-usage\.js: you edited it/);
  assert.match(fs.readFileSync(plugin(edited), "utf8"), /my change/);
});

test("the tier question and help tell a slow computer to pick lite", () => {
  const cli = require("../bin/cli.cjs");
  assert.match(cli.printHelp(), /Small local model or a slow\s+computer \(minutes to answer "hi"\): lite/);
  const source = fs.readFileSync(path.join(__dirname, "..", "bin", "cli.cjs"), "utf8");
  assert.match(source, /lite {5}- smallest; for small local models and slow computers \(a model that takes minutes to answer "hi"\)/);
  assert.match(source, /standard - for mid, free-tier and large models that answer in seconds/);
});
