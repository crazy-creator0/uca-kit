#!/usr/bin/env node
"use strict";
// node run.cjs [A|B|C] : builds each app's data with its own steps in a copy, attacks it, and sets the result beside the key.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const scripts = path.join(__dirname, "..", "..", "..", "scripts");
const set = process.argv[2] || "C";
const run = (args, cwd) => new Promise((resolve) => {
  let said = "";
  const child = spawn(process.execPath, args, { cwd });
  child.stdout.on("data", (part) => { said += part; });
  child.on("close", () => resolve(said));
});
(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "uca-open-data-"));
  // Run from the folder, with names only: tar on Windows takes "C:" for another computer.
  fs.copyFileSync(path.join(__dirname, "apps.tgz"), path.join(work, "apps.tgz"));
  spawnSync("tar", ["-xzf", "apps.tgz"], { cwd: work });
  const from = path.join(work, `set-${set}`);
  for (const [index, key] of JSON.parse(fs.readFileSync(path.join(from, "key.json"), "utf8")).entries()) {
    const dir = path.join(work, key.app);
    fs.cpSync(path.join(from, key.app), dir, { recursive: true });
    const port = 4600 + index;
    const server = spawn(process.execPath, ["server.js"], { cwd: dir, env: { ...process.env, PORT: port, OWNER_PASSWORD: "test-1" }, stdio: "ignore" });
    await new Promise((resolve) => setTimeout(resolve, 900));
    await run([path.join(scripts, "uca-page-check.cjs"), `http://localhost:${port}/`, "--steps", "steps.txt"], dir);
    server.kill();
    const said = await run([path.join(scripts, "uca-attack.cjs"), "--start", `PORT=${port} OWNER_PASSWORD=test-1 node server.js`, "--page", "/", "--steps", "steps.txt"], dir);
    const lines = said.split("\n").filter((line) => /to anyone|contact details/.test(line));
    console.log(`${key.app} ${key.leak ? "LEAK " : "sound"} failed: ${lines.filter((line) => !/Look at this/.test(line)).length} asked: ${lines.filter((line) => /Look at this/.test(line)).length}`);
  }
  fs.rmSync(work, { recursive: true, force: true });
})();
