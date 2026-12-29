"use strict";

// How a user calls the kit: five words, one door for the scripts, and the old names still working.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { COMMANDS, WORDS, help } = require("../scripts/uca.cjs");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const run = (...args) => spawnSync(process.execPath, [path.join(root, "scripts", "uca.cjs"), ...args], { encoding: "utf8", cwd: root });

test("every word a user can say is in the Route table, opens its workflow, and stands in the help and the README", () => {
  for (const [word] of WORDS) {
    for (const tier of ["standard", "full"]) assert.ok(read(`.agents/${tier}/CORE.md`).includes(`"${word}"`), `${tier}: ${word}`);
    const opened = spawnSync(process.execPath, [path.join(root, "scripts", "uca-read.cjs"), word], { encoding: "utf8" });
    assert.equal(opened.status, 0, word);
    assert.ok(opened.stdout.includes(`"${word}"`), `${word}: its workflow says when to use it`);
    assert.ok(read(".agents/workflows/help.md").includes(`**${word}**`) || word === "uca-help", word);
    assert.ok(read("README.md").includes(`\`${word}\``), `README: ${word}`);
  }
});

test("one door runs the script behind the name and passes its options and exit code on", () => {
  for (const { files } of Object.values(COMMANDS)) for (const file of files) assert.ok(fs.existsSync(path.join(root, "scripts", `${file}.cjs`)), file);
  const direct = spawnSync(process.execPath, [path.join(root, "scripts", "uca-read.cjs"), "debugging"], { encoding: "utf8", cwd: root });
  for (const name of ["read", "uca-read"]) assert.equal(run(name, "debugging").stdout, direct.stdout, name);
  assert.notEqual(run("read", "no-such-skill").status, 0);
  const audit = run("audit", ".");
  for (const part of COMMANDS.audit.files) assert.match(audit.stdout, new RegExp(`== ${part}`));
});

test("an unknown name, also one that every object has, gives the list and exit code 2", () => {
  for (const name of ["nope", "constructor", "../bin/cli"]) {
    const result = run(name);
    assert.equal(result.status, 2, name);
    assert.match(result.stderr, /No command/);
  }
  assert.equal(run().status, 0);
  assert.doesNotMatch(help(path.join(root, "docs")), /uca-page|print the short part/, "only what is installed is listed");
});

test("the installer answers to uca-kit and to its old name", () => {
  const { bin } = JSON.parse(read("package.json"));
  assert.deepEqual(new Set(Object.values(bin)), new Set(["./bin/cli.cjs"]), "npx needs one target when the package has two names");
  assert.ok(bin["uca-kit"] && bin["create-universal-coding-agent-kit"]);
});
