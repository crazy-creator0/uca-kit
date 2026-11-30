"use strict";

// The kit's .gitignore block: written and removed only between its markers, never touching the
// user's own lines, anchored at the project root, offered at init in a git repository, removed by
// uninstall, and reported by doctor.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const gitignore = require(path.join(root, "bin", "gitignore.cjs"));
const cli = path.join(root, "bin", "cli.cjs");
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "uca-gitignore-"));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
const read = (dir) => fs.readFileSync(path.join(dir, ".gitignore"), "utf8");

test("the block lists kit folders once and other files one by one, anchored at the root", () => {
  const lines = gitignore.blockLines(["AGENTS.md", ".agents/CORE.md", ".agents/skills/x/SKILL.md", ".uca/config.json", "scripts/uca-read.cjs", ".claude/skills/x/SKILL.md"]);
  assert.deepEqual(lines, ["/.agents/", "/.claude/skills/x/SKILL.md", "/.uca-workspace/", "/.uca/", "/AGENTS.md", "/scripts/uca-read.cjs"]);
  assert.ok(!lines.includes("/scripts/") && !lines.includes("/.claude/"), "a folder that may hold the user's files is never hidden whole");
});

test("adding keeps the user's lines, is idempotent, and removing restores the file exactly", () => {
  const dir = temp();
  const original = "node_modules/\n# my own comment\n.env\n";
  fs.writeFileSync(path.join(dir, ".gitignore"), original);
  const first = gitignore.addBlock(dir, ["AGENTS.md"]);
  assert.equal(first.changed, true);
  assert.ok(read(dir).startsWith(original), "the user's lines stay first and unchanged");
  assert.match(read(dir), new RegExp(`${gitignore.START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n[\\s\\S]*/AGENTS\\.md\\n# <<< UCA Kit\\n$`));
  assert.equal(gitignore.addBlock(dir, ["AGENTS.md"]).changed, false, "a second add changes nothing");
  assert.equal(gitignore.removeBlock(dir).removed, true);
  assert.equal(read(dir), original, "removing gives back the user's file byte for byte");
});

test("a .gitignore that held only the block is deleted, and an unfinished block is never touched", () => {
  const dir = temp();
  gitignore.addBlock(dir, ["AGENTS.md"]);
  assert.equal(gitignore.removeBlock(dir).deletedFile, true);
  assert.ok(!fs.existsSync(path.join(dir, ".gitignore")));
  const broken = `keep-me\n${gitignore.START}\n/AGENTS.md\n`;
  fs.writeFileSync(path.join(dir, ".gitignore"), broken);
  assert.throws(() => gitignore.addBlock(dir, ["AGENTS.md"]), /fix it by hand/);
  assert.equal(gitignore.removeBlock(dir).broken, true);
  assert.equal(read(dir), broken, "a hand-edited file never loses lines");
});

test("the untrack hint never fails on a path that does not exist", () => {
  assert.match(gitignore.untrackHint(["/.uca-workspace/"]), /git rm -r --cached --ignore-unmatch ".uca-workspace\/"/);
});

test(".env check: covered patterns pass, a missing line warns", () => {
  const dir = temp();
  for (const line of [".env", "/.env", ".env*", "*.env", "**/.env", ".env.*"]) {
    fs.writeFileSync(path.join(dir, ".gitignore"), `${line}\n`);
    assert.equal(gitignore.envIgnored(dir), true, line);
  }
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n.envrc\n");
  assert.equal(gitignore.envIgnored(dir), false);
});

test("init in a git repository: --hide-from-git writes the block, no flag only says how, two flags are refused", () => {
  const hidden = temp();
  fs.mkdirSync(path.join(hidden, ".git"));
  let result = run("init", hidden, "--platform", "generic", "--tier", "lite", "--yes", "--hide-from-git");
  assert.equal(result.status, 0, result.stderr);
  assert.match(read(hidden), /# >>> UCA Kit[\s\S]*\/\.agents\/[\s\S]*# <<< UCA Kit/);
  assert.match(result.stdout, /Hid the kit's files from git/);

  const kept = temp();
  fs.mkdirSync(path.join(kept, ".git"));
  result = run("init", kept, "--platform", "generic", "--tier", "lite", "--yes");
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!fs.existsSync(path.join(kept, ".gitignore")), "no flag: nothing written");
  assert.match(result.stdout, /To hide them from git: npx --yes github:crazy-creator0\/uca-kit gitignore \./);

  const plain = temp();
  result = run("init", plain, "--platform", "generic", "--tier", "lite", "--yes", "--hide-from-git");
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!fs.existsSync(path.join(plain, ".gitignore")), "not a git repository: the flag does nothing");

  result = run("init", temp(), "--hide-from-git", "--keep-in-git");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /not both/);
});

test("gitignore command, doctor and uninstall use the block and leave the user's lines", () => {
  const dir = temp();
  fs.mkdirSync(path.join(dir, ".git"));
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n");
  fs.writeFileSync(path.join(dir, ".env"), "TOKEN=1\n");
  assert.equal(run("init", dir, "--platform", "generic", "--tier", "lite", "--yes").status, 0);
  let doctor = run("doctor", dir);
  assert.match(doctor.stdout, /visible to git and will be committed; "gitignore" hides them/);
  assert.match(doctor.stdout, /Warning: \.env exists and no line in \.gitignore covers it/);
  assert.equal(run("gitignore", dir, "--dry-run").status, 0);
  assert.equal(read(dir), "node_modules/\n", "--dry-run writes nothing");
  assert.equal(run("gitignore", dir).status, 0);
  assert.match(run("doctor", dir).stdout, /hidden by a marked block/);
  assert.equal(run("gitignore", dir, "--remove").status, 0);
  assert.equal(read(dir), "node_modules/\n");
  assert.equal(run("gitignore", dir).status, 0);
  const removed = run("uninstall", dir, "--yes");
  assert.equal(removed.status, 0, removed.stderr);
  assert.match(removed.stdout, /Removed the kit's block from \.gitignore/);
  assert.equal(read(dir), "node_modules/\n");
});
