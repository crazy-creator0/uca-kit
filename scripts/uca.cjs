#!/usr/bin/env node
"use strict";

// One door for the kit's scripts: node scripts/uca.cjs <name> [the script's own options].
// It only passes the call on; every script also runs under its own file name, as before.
// Exit codes: those of the script that ran ("audit" runs three and gives the highest), 2 for an unknown name.

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const COMMANDS = {
  check: { files: ["uca-check"], does: "run the app's checks: tests, the page as a user, the plan's requirements" },
  page: { files: ["uca-page-check"], does: "open a local page and take the user's steps" },
  attack: { files: ["uca-attack"], does: "attack a copy of the app with a fixed list" },
  security: { files: ["uca-security"], does: "the referee of a red and blue fight on a copy" },
  audit: { files: ["uca-audit-check", "uca-wiring-check", "uca-readiness"], does: "read the code, the links and the readiness level" },
  plan: { files: ["uca-chain-check"], does: "check the written plan against what was built" },
  design: { files: ["uca-design-check"], does: "check the design rules on the pages" },
  look: { files: ["uca-look"], does: "make a look for this app" },
  notes: { files: ["uca-project-check"], does: "check PROJECT.md and its notes" },
  discover: { files: ["uca-project-discover"], does: "draft PROJECT.md from the project" },
  history: { files: ["uca-history"], does: "what earlier work added, changed and removed, by file or word" },
  read: { files: ["uca-read"], does: "print the short part of a skill or workflow" },
  guard: { files: ["uca-guard"], does: "run a check and hand over when a model gets worse" },
  usage: { files: ["uca-usage"], does: "local usage counts and caps" }
};
const WORDS = [
  ["uca-check", "runs the checks on your app now and tells what passes"],
  ["uca-audit", "reads the whole project and reports; changes nothing"],
  ["uca-security", "attacks a copy of your app, closes the holes, asks before a big fix"],
  ["uca-notes", "saves short notes on the project for the next session"],
  ["uca-help", "shows this list"]
];

function help(dir = __dirname) {
  const there = Object.entries(COMMANDS).filter(([, { files }]) => files.every((file) => fs.existsSync(path.join(dir, `${file}.cjs`))));
  return ["Say to your AI assistant, in any chat:", ...WORDS.map(([word, does]) => `  ${word.padEnd(14)}${does}`), "Anything else you ask in your own words, as always.", "",
    "In a terminal, which uses no tokens: node scripts/uca.cjs <name>", ...there.map(([name, { does }]) => `  ${name.padEnd(14)}${does}`), "Add --help to a name for its options."].join("\n");
}

function main(argv = process.argv.slice(2), { out = console.log, err = console.error } = {}) {
  const [given, ...rest] = argv;
  const name = String(given || "help").replace(/^uca-/, "");
  if (/^(?:help|--help|-h)$/.test(name)) {
    out(help());
    return 0;
  }
  const command = Object.hasOwn(COMMANDS, name) && COMMANDS[name];
  if (!command) {
    err(`No command "${given}".\n\n${help()}`);
    return 2;
  }
  let worst = 0;
  for (const file of command.files) {
    const script = path.join(__dirname, `${file}.cjs`);
    if (!fs.existsSync(script)) {
      err(`"${name}" needs ${file}.cjs, which is not installed here (the lite tier leaves it out).`);
      worst = Math.max(worst, 2);
      continue;
    }
    if (command.files.length > 1) out(`\n== ${file}`);
    const { status } = spawnSync(process.execPath, [script, ...rest], { stdio: "inherit" });
    worst = Math.max(worst, status === null ? 1 : status);
  }
  return worst;
}

if (require.main === module) process.exitCode = main();

module.exports = { main, help, COMMANDS, WORDS };
