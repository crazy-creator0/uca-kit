#!/usr/bin/env node
"use strict";

// One check round in one command: start the app, run its tests, check the page like the user at phone and laptop
// width, run the design check and (at the finish) readiness, stop the app, and print one short report.
//
//   node scripts/uca-check.cjs [--dir <app folder>] [--start "<start command>"] [--page <url or file>]
//        [--steps <steps file>] [--test "<test command>"] [--ui [file or folder]] [--readiness] [--finish]
//
// --finish is the last round of a medium or large build: it also writes the routine files that are missing, runs
// readiness and checks .uca/chain/checks.md, so the finish is one command and not six (uca-finish.cjs).
//
// Every check that applies runs, even after an earlier one fails, so one round shows every failure.
// A check that fails in two rounds in a row is written to .uca/private/next.md as a known weak spot, and the
// report says to move on: it is reported as Still unknown, not fixed a third time.
// Three rounds in a row with any failure is the cap: a fourth run within the hour does not run (only --readiness
// still runs), and every check still failing is in next.md (13 Dec: one Haiku build ran 5 rounds and 3 readiness runs).
// The round ends by itself: each part has a time limit, a part that runs over is stopped with everything it started, and
// the whole stays under the two minutes most hosts wait (26 Dec: a wrong --page left the app running and the command
// open for ten minutes; the model polled it in the background).
// It installs nothing and never opens a page outside this computer (the page check allows local pages only).
// Exit codes: 0 every check passed, 1 a check failed, 2 usage error.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");

const START_WAIT_MS = 20000;
const TEST_LIMIT_S = 60;
const ROUND_LIMIT_MS = 105000;
const PART_MIN_MS = 15000;
const TAIL_LINES = 6;
const STATE_FILE = path.join(".uca", "private", "check-state.json");
const NEXT_FILE = path.join(".uca", "private", "next.md");
const RUNS_FILE = path.join(".uca", "chain", "runs.md");
const RUNS_KEPT = 20;
const ROUND_CAP = 3;
const CAP_RESET_MS = 60 * 60 * 1000;

class UsageError extends Error {}

function usage() {
  return `uca-check — one check round in one command, one short report

  node scripts/uca-check.cjs            all of it, once .uca-workspace/steps.txt is there: finds the app, starts it in a
                                        copy without its data, and prints the closing list. First lines of the
                                        steps file when they are needed: "# start: OWNER_PASSWORD=test-1 node server.js",
                                        "# page: /counter.html"
  node scripts/uca-check.cjs [--dir <app folder>] [--start "<start command>"] [--page <url or file>]
       [--steps <steps file>] [--test "<test command>"] [--ui [file or folder]] [--readiness] [--finish] [--limit <seconds>]

  --dir        the app's folder (default: here); tests, start and readiness run there
  --start      the command that starts the app; it is stopped when the round ends. Settings go in front, and
               test data in .uca-workspace/ can be cleared first, the same on every system:
               "rm -f .uca-workspace/check.db*; PORT=3000 node server.js"
  --page       the page to check, http://localhost:PORT/path or an HTML file (left out: index.html is
               found by itself; an app that needs starting is reported as page NOT RUN)
  --steps      the user's steps for the page check (see uca-page-check.cjs --help)
  --test       the test command (default: npm test when package.json declares one; node --test without a package.json)
  --ui         UI files or folder for the design check (no path: the app's folder)
  --readiness  also run readiness (once at the finish, not every round)
  --finish     the whole finish in this round: attacks a copy of the app (uca-attack.cjs), writes .gitignore, .env.example, PROJECT.md and
               .uca/private/next.md when missing, runs readiness, and checks .uca/chain/
  --limit      seconds the test command may take (default: ${TEST_LIMIT_S}); a round without it ends within 2 minutes

A check that fails in two rounds in a row goes to .uca/private/next.md; move on and report it.
After three rounds in a row with a failure, it does not run again for an hour (only --readiness does).
Exit codes: 0 passed, 1 a check failed, 2 usage error.`;
}

function parseArgs(argv) {
  const options = { dir: ".", start: null, page: null, steps: null, test: null, ui: [], readiness: false, finish: false, limit: null, help: false };
  const takes = { "--dir": "dir", "--start": "start", "--page": "page", "--steps": "steps", "--test": "test", "--limit": "limit" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--readiness") options.readiness = true;
    else if (arg === "--finish") options.finish = options.readiness = true;
    else if (arg === "--ui") {
      // With no path it means the app's own folder: a missing path used to cost a whole round (23 Dec, Haiku).
      const value = argv[index + 1];
      if (value && !value.startsWith("--")) index += 1;
      options.ui.push(value && !value.startsWith("--") ? value : null);
    } else if (takes[arg]) {
      const value = argv[++index];
      if (!value) throw new UsageError(`${arg} needs a value.`);
      options[takes[arg]] = value;
    } else throw new UsageError(`Unknown argument ${arg}. Run with --help.`);
  }
  if (options.limit !== null && !(Number(options.limit) >= 1 && Number(options.limit) <= 3600)) throw new UsageError("--limit takes seconds, 1 to 3600.");
  if (options.start && !options.page) throw new UsageError("--start needs --page, the address to wait for.");
  if (options.start) options.page = typedAddress(options.page);
  return options;
}

// Git Bash on Windows turns the argument "/owner" into "C:/Program Files/Git/owner" before this program sees it.
// With --start the page is always an address, so a drive path is read back as what was typed, and a file or folder of
// the app ("public", "public/owner.html") as the address the app most likely serves it at.
function typedAddress(page) {
  const changed = /^[A-Za-z]:[\\/](?:.*?[\\/])?(?:Git|msys64|msys32)(?=[\\/]|$)(.*)$/i.exec(page);
  if (changed) return changed[1].replace(/\\/g, "/") || "/";
  if (page.startsWith("/") || /^https?:\/\//i.test(page)) return page;
  if (/^(?:localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(page)) return `http://${page}`;
  if (/^:?\d{2,5}(?:\/|$)/.test(page)) return `http://localhost:${page.replace(/^:/, "")}`;
  const file = path.posix.basename(page.replace(/\\/g, "/"));
  return /\.html?$/i.test(file) && !/^index\./i.test(file) ? `/${file}` : "/";
}

// The design check stays inside the project. "--ui /" (the page's address, not a folder) made it read the whole drive.
function uiTarget(item, dir, root) {
  if (item === null) return dir;
  const target = path.resolve(root, item);
  const inside = (folder) => {
    const relative = path.relative(folder, target);
    return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
  };
  return inside(dir) || inside(root) ? target : dir;
}

function tail(text, count = TAIL_LINES) {
  return String(text || "").split(/\r?\n/).map((line) => line.trimEnd()).filter(Boolean).slice(-count);
}

// One start or test command, the same on every system. Models write "rm -f .uca-workspace/check.db; PORT=3000 node
// server.js" everywhere, and cmd.exe has no ";": there rm got the whole line as file names and deleted server.js
// (23 Dec 2026, a Haiku run on Windows). So the clean-up and the settings in front are done here, never by a shell, and
// a command that would still delete something is refused.
//   returns { command, env, remove: [files] }; throws UsageError
const SCRATCH = ".uca-workspace";
function prepareCommand(text, cwd, platform = process.platform) {
  let rest = text.trim();
  const remove = [];
  const env = {};
  let folders = false;
  const scratch = path.resolve(cwd, SCRATCH) + path.sep;
  for (let match; (match = /^rm\s+((?:-[a-zA-Z]+\s+)*)([^;&|]+?)\s*(?:;|&&)\s*/.exec(rest)); rest = rest.slice(match[0].length)) {
    folders = folders || /-[a-zA-Z]*r/i.test(match[1]);
    for (const name of match[2].split(/\s+/)) {
      const target = path.resolve(cwd, name.replace(/^["']|["']$/g, ""));
      if (!target.startsWith(scratch) || /[$`~]/.test(name)) throw new UsageError(`Not run: "rm ${match[2]}". A command here may only clear files in ${SCRATCH}/.`);
      remove.push(target);
    }
  }
  for (let match; (match = /^([A-Za-z_]\w*)=("[^"$`]*"|'[^']*'|[^\s"'$`;&|<>()]*)\s+(?=\S)/.exec(rest)); rest = rest.slice(match[0].length)) env[match[1]] = match[2].replace(/^(["'])([\s\S]*)\1$/, "$2");
  const bare = rest.replace(/"[^"]*"|'[^']*'/g, '""');
  if (/(?:^|[\s;&|(])(?:rm|del|erase|rd|rmdir|unlink|shred|Remove-Item)(?=\s|$)/i.test(bare)) throw new UsageError(`Not run: this command deletes files: ${rest}. Clear test data first, as in "rm -f ${SCRATCH}/check.db; PORT=3000 node server.js".`);
  if (platform === "win32" && /;|\$\(|`|(?:&&|\|\|)\s*\w+=/.test(bare)) throw new UsageError(`Not run: Windows cannot run ${rest}. Give one command with its settings in front, as in "PORT=3000 node server.js"; join two with &&.`);
  return { command: rest, env, remove, folders };
}
// A name may end in * for the files a database keeps beside it (check.db, check.db-wal). With "rm -r" a folder of test
// data inside .uca-workspace goes too: it used to stay without a word, and the next round met the old bookings (28 Dec 2026).
function clearFiles(files, folders = false) {
  for (const file of files) {
    const dir = path.dirname(file);
    const name = path.basename(file);
    const names = !fs.existsSync(dir) ? [] : name.endsWith("*") ? fs.readdirSync(dir).filter((entry) => name.length > 1 && entry.startsWith(name.slice(0, -1))) : [name];
    for (const entry of names) {
      const full = path.join(dir, entry);
      if (!fs.existsSync(full)) continue;
      const found = fs.lstatSync(full);
      if (found.isFile()) fs.unlinkSync(full);
      else if (folders && found.isDirectory() && !name.endsWith("*")) fs.rmSync(full, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}

// Everything this command starts, so nothing outlives it, not even when the host stops it.
const running = new Set();
function killTree(child, signal = "SIGKILL") {
  if (process.platform === "win32") return void spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  try {
    process.kill(-child.pid, signal);
  } catch {
    // Already stopped.
  }
}

// Runs one program to its end or its limit. It waits for the program, never for its output to close: a server a test
// left open holds that for ever.
function runLimited(command, args, { cwd, env = {}, limit, shell = false }) {
  return new Promise((resolve) => {
    const output = [];
    const child = spawn(command, args, { cwd, shell, detached: process.platform !== "win32", windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
    running.add(child);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    let done = false;
    let held = null;
    const finish = (code, timedOut = false) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(held);
      if (timedOut || process.platform !== "win32") killTree(child);
      running.delete(child);
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      resolve({ code, output: output.join(""), timedOut });
    };
    const timer = setTimeout(() => finish(1, true), limit);
    child.stdout.on("data", (chunk) => output.push(chunk));
    child.stderr.on("data", (chunk) => output.push(chunk));
    child.on("error", (error) => {
      output.push(error.message);
      finish(1);
    });
    child.on("close", (code) => finish(code === null ? 1 : code));
    child.on("exit", (code) => {
      held = setTimeout(() => finish(code === null ? 1 : code), 1000);
    });
  });
}

function runCommand(text, cwd, limit) {
  const { command, env, remove, folders } = prepareCommand(text, cwd);
  clearFiles(remove, folders);
  return runLimited(command, [], { cwd, env: { CI: "1", ...env }, limit, shell: true });
}

async function runScript(name, args, cwd, limit = PART_MIN_MS * 2) {
  const script = path.join(__dirname, name);
  if (!fs.existsSync(script)) return null;
  const result = await runLimited(process.execPath, [script, ...args], { cwd, limit });
  return result.timedOut ? { ...result, output: `${result.output}\nstopped after ${Math.round(limit / 1000)} s` } : result;
}

function defaultTest(dir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const test = pkg.scripts && pkg.scripts.test;
    if (test && !/no test specified/.test(test)) return "npm test";
  } catch {
    // No package.json.
    if (fs.existsSync(path.join(dir, "package.json"))) return null;
    // Node finds its own tests, so such a project needs no file only to name them.
    const inside = (name) => { try { return fs.readdirSync(path.join(dir, name)).map((file) => path.join(dir, name, file)); } catch { return []; } };
    if ([".", "test", "tests"].flatMap(inside).some((file) => /\.test\.[cm]?js$/.test(file) && /node:test/.test(fs.readFileSync(file, "utf8")))) return "node --test";
  }
  return null;
}

function reachable(url) {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.destroy(); // The answer is enough: a page that keeps its connection open must not keep this command open.
      resolve(true);
    });
    request.on("error", () => resolve(false));
    request.setTimeout(2000, () => {
      request.destroy();
      resolve(false);
    });
  });
}

async function startServer(text, cwd, url, wait = START_WAIT_MS) {
  const log = [];
  const { command, env, remove, folders } = prepareCommand(text, cwd);
  clearFiles(remove, folders);
  const child = spawn(command, { cwd, shell: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  running.add(child);
  child.stdout.on("data", (chunk) => log.push(String(chunk)));
  child.stderr.on("data", (chunk) => log.push(String(chunk)));
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });
  const until = Date.now() + wait;
  // "--page /owner" with no address: the port comes from PORT= in the start command or from what the app prints.
  const address = () => {
    if (!url.startsWith("/")) return url;
    const port = (/\bPORT=["']?(\d{2,5})/.exec(text) || /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})/.exec(log.join("")) || [])[1];
    return port ? `http://localhost:${port}${url}` : null;
  };
  while (Date.now() < until && !exited) {
    const full = address();
    if (full && await reachable(full)) return { child, ok: true, log, url: full };
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return { child, ok: false, log, exited, url: address() || `${url} (no port seen: give the full address, http://localhost:PORT${url})` };
}

// Stops the app and everything it started, then lets go of its pipes: an app that is slow to stop, or that went to the
// background, kept this command from ending (23 Dec: one Haiku build hung for minutes).
async function stopServer(child) {
  if (!child) return;
  const signal = (name) => {
    try {
      process.kill(-child.pid, name);
      return true;
    } catch {
      return false; // Already stopped.
    }
  };
  running.delete(child);
  if (process.platform === "win32") killTree(child);
  else if (signal("SIGTERM")) {
    for (let waited = 0; waited < 2000 && signal(0); waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
    signal("SIGKILL");
  }
  child.stdout.destroy();
  child.stderr.destroy();
  child.unref();
}

// The round starts the app with its settings already given, so nobody saw what a person sees who follows the README
// (27 Dec 2026: "node --env-file=.env server.js" ended with ".env: not found"). At the finish the README's own command
// runs once in a copy with no data and no settings.
const START_LINE = /^(?:\$\s*|>\s*)?((?:npm (?:start|run (?:start|dev))|(?:node|python3?)\s+(?!-e\b|--test\b|--check\b|-m\s+(?:unittest|pytest|venv|pip)\b)\S[^#]*?))\s*(?:#.*)?$/;
function readmeStart(dir) {
  const name = fs.readdirSync(dir).find((file) => /^readme\.md$/i.test(file));
  if (name) {
    let code = false;
    for (const line of fs.readFileSync(path.join(dir, name), "utf8").split(/\r?\n/)) {
      if (/^\s*(```|~~~)/.test(line)) code = !code;
      else if (code) {
        const match = START_LINE.exec(line.trim());
        if (match && !/[;&|<>`$]/.test(match[1])) return match[1];
      }
    }
  }
  try {
    return (JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).scripts || {}).start ? "npm start" : null;
  } catch {
    return null;
  }
}
const NOT_COPIED = /^(node_modules|\.git|\.agents|\.claude|\.opencode|\.uca|\.uca-workspace|\.env|.*\.(db|sqlite3?|log)(-\w+)?)$/;
function freePort() {
  return new Promise((resolve) => {
    const probe = http.createServer().listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}
async function firstStart(dir, startText) {
  const command = readmeStart(dir);
  if (!command) return null;
  const ignored = fs.existsSync(path.join(dir, ".gitignore")) ? fs.readFileSync(path.join(dir, ".gitignore"), "utf8").split(/\r?\n/) : [];
  const noData = ignored.some((line) => /^\/?data\/?$/.test(line.trim()));
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "uca-first-start-"));
  const modules = path.join(copy, "node_modules");
  let server = null;
  const kept = {};
  try {
    for (const name of fs.readdirSync(dir)) {
      if (NOT_COPIED.test(name) || (noData && name === "data")) continue;
      fs.cpSync(path.join(dir, name), path.join(copy, name), { recursive: true, filter: (from) => !/\.(db|sqlite3?)(-\w+)?$/.test(from) });
    }
    if (fs.existsSync(path.join(dir, "node_modules"))) fs.symlinkSync(path.join(dir, "node_modules"), modules, "junction");
    // What the round's own start command sets must not reach this start through the shell it runs in.
    for (const name of new Set(["PORT", ...Object.keys(prepareCommand(startText, dir).env)])) if (name in process.env) {
      kept[name] = process.env[name];
      delete process.env[name];
    }
    server = await startServer(`PORT=${await freePort()} ${command}`, copy, "/", 10000);
    const said = server.log.join("");
    if (server.ok) {
      // It reads PORT, so a PORT in .env has to count too (28 Dec 2026: six of six apps shipped .env.example and never read
      // .env, so the password the owner put there did not log in).
      const example = path.join(copy, ".env.example");
      const settings = fs.existsSync(example) ? fs.readFileSync(example, "utf8") : "";
      if (/^#? ?PORT=/m.test(settings)) {
        await stopServer(server.child);
        const port = await freePort();
        fs.writeFileSync(path.join(copy, ".env"), settings.replace(/^#? ?PORT=.*$/m, `PORT=${port}`));
        server = await startServer(command, copy, `http://localhost:${port}/`, 5000);
        if (!server.ok) return {
          status: "FAIL",
          detail: `"${command}" does not read .env: a PORT set there, as .env.example offers, changed nothing, so a password set there does not count either. Read the file when it is there (Node 22.9 and later: node --env-file-if-exists=.env), in the README and in npm start`,
          lines: tail(server.log.join(""), 3)
        };
      }
      return { status: "PASS", detail: `${command}, as the README says, with no settings` };
    }
    if (!server.exited && /https?:\/\/|\blisten|\bport\b/i.test(said)) return { status: "PASS", detail: `${command}, as the README says, with no settings` };
    if (/EADDRINUSE/.test(said)) return { status: "SKIP", detail: `${command}: its port is taken, and it does not read PORT` };
    return {
      status: "FAIL",
      detail: `"${command}", as the README says, ${server.exited ? "stops" : "does not answer"} on a first start with no settings and no .env. Make it start with none: a default, or a password made and printed once; node --env-file-if-exists=.env reads the file only when it is there`,
      lines: tail(said, 4)
    };
  } finally {
    Object.assign(process.env, kept);
    await stopServer(server && server.child);
    try {
      if (fs.existsSync(modules)) fs.unlinkSync(modules); // The link only, never what it points to.
      fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Windows can hold a file for a moment after the app ends: the copy is in the temporary folder.
    }
  }
}

// The requirements the plan holds now. A change the user asked for starts the counts again: on 28 Dec 2026 a build could
// not check the last fix of a new feature, because failed rounds from before the change filled the cap.
function wantedNow(root) {
  const chain = chainRoot(root);
  const finish = chain && loadFinish();
  return finish ? [...finish.requirements(fs.readFileSync(path.join(chain, ".uca", "chain", "plan.md"), "utf8")).keys()].join(" ") : "";
}
// Every R the plan names anywhere, and each that was changed: a later wish is often added at the end of the plan, outside
// its list ("Part 2, R10 (changed)"). On 1 January 2027 such a wish got one round, because the first version had used two.
function planMarks(root) {
  const chain = chainRoot(root);
  if (!chain) return "";
  const text = fs.readFileSync(path.join(chain, ".uca", "chain", "plan.md"), "utf8");
  return [...new Set([...(text.match(/\bR\d+\b/g) || []), ...[...text.matchAll(/\b(R\d+)\b[^\n]{0,12}\(changed\b/gi)].map((match) => `${match[1]}*`)])].sort().join(" ");
}
function readState(root) {
  let state = {};
  try {
    state = JSON.parse(fs.readFileSync(path.join(root, STATE_FILE), "utf8"));
  } catch {
    // No round yet.
  }
  const wanted = planMarks(root);
  const before = new Set((state._wanted || "").split(" "));
  if (state._wanted && wanted.split(" ").some((id) => !before.has(id))) state = {};
  return { ...state, ...(wanted ? { _wanted: wanted } : {}) };
}

// Counts failed rounds per check; a check that fails in two rounds in a row is written to next.md once.
function recordRound(root, results, today = new Date().toISOString().slice(0, 10)) {
  const state = readState(root);
  const stopped = [];
  for (const result of results) {
    // A page that never opened because the command lacked --start or --page says nothing about the app: it is not one of
    // the two failed rounds. The cap on rounds in a row still counts it.
    if (result.status === "SKIP" || result.wrongCommand) continue;
    if (result.status === "PASS") {
      delete state[result.name];
      continue;
    }
    const entry = state[result.name] || { failedRounds: 0, written: false };
    // Fewer failing steps than last time is progress, not the same check failing again: it does not count as a second
    // failed round (23 Dec: 32 failures down to 3 stopped a build with the fix for the 3 already known). The cap on
    // rounds in a row still ends it.
    const progress = entry.failures > 0 && result.failures > 0 && result.failures < entry.failures;
    // Many more than last time: the last edit broke what worked. That is another failure than the first one, and ending
    // here would hand over the worse app (1 January 2027: 1 failed step became 35, and "add" opened an empty window). Once.
    const worse = entry.failures > 0 && result.failures > entry.failures + 2 && !entry.worse;
    if (worse) {
      entry.worse = true;
      result.worse = entry.failures;
    }
    if (!progress && !worse) entry.failedRounds += 1;
    if (!worse) entry.failures = result.failures;
    if (entry.failedRounds >= 2 && !entry.written) {
      appendWeakSpot(root, `- ${today} ${result.name}: failed in two check rounds: ${result.detail}`);
      entry.written = true;
    }
    if (entry.failedRounds >= 2) stopped.push(result.name);
    state[result.name] = entry;
  }
  const dir = path.join(root, ".uca", "private");
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, ".gitignore"))) fs.writeFileSync(path.join(dir, ".gitignore"), "*\n");
  fs.writeFileSync(path.join(root, STATE_FILE), `${JSON.stringify(state, null, 1)}\n`);
  return stopped;
}

// Counts rounds in a row that had any failure; a passing round, or an hour since the last round, starts over.
function roundsFailed(root, now = Date.now()) {
  const state = readState(root);
  const round = state._round || { failed: 0, at: 0 };
  return now - round.at > CAP_RESET_MS ? 0 : round.failed;
}
function countRound(root, results, today = new Date().toISOString().slice(0, 10), now = Date.now()) {
  const state = readState(root);
  const failing = results.filter((result) => result.status === "FAIL");
  const failed = failing.length ? roundsFailed(root, now) + 1 : 0;
  if (failed >= ROUND_CAP) {
    for (const result of failing) {
      const entry = state[result.name] || { failedRounds: 1, written: false };
      if (!entry.written) appendWeakSpot(root, `- ${today} ${result.name}: still failing after ${failed} check rounds: ${result.detail}`);
      state[result.name] = { ...entry, written: true };
    }
  }
  state._round = { failed, at: now };
  fs.mkdirSync(path.join(root, ".uca", "private"), { recursive: true });
  fs.writeFileSync(path.join(root, STATE_FILE), `${JSON.stringify(state, null, 1)}\n`);
  return failed;
}
const CAP_TEXT = `Cap: ${ROUND_CAP} check rounds in a row had a failure, so this command will not run another round for an hour. Every check still failing is in .uca/private/next.md. Do not fix or re-check it with a script of your own: finish, and report each one under Still unknown.`;

// Run proof (v0.4): each round leaves one line per check in .uca/chain/runs.md, written by this script and not by the
// model, so uca-chain-check can refuse a PASS in checks.md that no run backs. Only a project with a saved plan gets one.
function chainRoot(root) {
  return [root, path.dirname(__dirname)].find((dir) => fs.existsSync(path.join(dir, ".uca", "chain", "plan.md"))) || null;
}

// Which requirements a steps file proves: the steps under a "# R2" comment line belong to R2. An R passes when it has
// at least one expect line and none of its steps failed; an R with no expect line proves nothing and is left out.
function requirementResults(stepsText, failedLines) {
  const seen = new Map();
  let ids = [];
  stepsText.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line.startsWith("#")) {
      const named = line.match(/\bR\d+\b/g);
      if (named) ids = named;
      return;
    }
    if (!line) return;
    for (const id of ids) {
      const entry = seen.get(id) || { expects: 0, failed: false };
      if (/^expect\s/.test(line)) entry.expects += 1;
      if (failedLines.has(index + 1)) entry.failed = true;
      seen.set(id, entry);
    }
  });
  const entries = [...seen];
  return {
    passed: entries.filter(([, entry]) => entry.expects && !entry.failed).map(([id]) => id),
    failed: entries.filter(([, entry]) => entry.failed).map(([id]) => id),
    tagged: entries.length > 0
  };
}

function failedStepLines(output) {
  const lines = new Set([...output.matchAll(/^FAIL\s+line (\d+):/gm)].map((match) => Number(match[1])));
  for (const match of output.matchAll(/^Also failing, lines: (.+)$/gm)) for (const number of match[1].match(/\d+/g) || []) lines.add(Number(number));
  return lines;
}

function recordRuns(root, results, now = new Date().toISOString()) {
  const chain = chainRoot(root);
  const runs = results.filter((result) => result.run);
  if (!chain || !runs.length) return;
  const file = path.join(chain, RUNS_FILE);
  const kept = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/).filter((line) => line.startsWith("- ")) : [];
  const clean = (text) => String(text).replace(/[|\r\n]+/g, " ").slice(0, 120);
  for (const { run } of runs) kept.push(`- ${now} | ${run.check} | ${run.result} | ${run.passed || ""} | ${run.failed || ""} | ${clean(run.what)}`);
  fs.writeFileSync(file, `# Runs\nWritten by uca-check, never by hand: time | check | result | R passed | R failed | what ran\n${kept.slice(-RUNS_KEPT).join("\n")}\n`);
}

function appendWeakSpot(root, line) {
  const file = path.join(root, NEXT_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "# Next steps\n";
  if (!/^## Known weak spots/m.test(text)) text = `${text.trimEnd()}\n\n## Known weak spots\n`;
  const at = text.search(/^## Known weak spots.*$/m);
  const headingEnd = text.indexOf("\n", at);
  const insertAt = headingEnd === -1 ? text.length : headingEnd + 1;
  const before = headingEnd === -1 ? `${text}\n` : text.slice(0, insertAt);
  fs.writeFileSync(file, `${before}${line}\n${text.slice(insertAt)}`);
}

function readinessSummary(output) {
  try {
    const report = JSON.parse(output);
    const head = `${report.level || "no level yet"}, ${report.passed} of ${report.total} checks`;
    if (report.total === 0 || report.target.met) return { status: "PASS", detail: `${head}, target met`, lines: [] };
    return { status: "FAIL", detail: `${head}, target not met`, lines: report.target.toDo.slice(0, 6).map((item) => `[${item.level}] ${item.title}`) };
  } catch {
    return { status: "FAIL", detail: "readiness did not run", lines: tail(output, 3) };
  }
}

// With no --page: a page is never skipped in silence. A plain page (index.html or public/index.html, no start
// script) is checked as a file; an app that needs starting, or other HTML files, get a page line saying NOT RUN.
function findPage(dir) {
  let start = false;
  try {
    start = Boolean((JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).scripts || {}).start);
  } catch {}
  const index = ["index.html", path.join("public", "index.html")].find((file) => fs.existsSync(path.join(dir, file)));
  const html = index || fs.readdirSync(dir).find((file) => /\.html?$/i.test(file));
  if (start && html) return { missing: 'NOT RUN: this app starts with npm start; add --start "npm start" --page http://localhost:PORT/' };
  if (index) return { page: index };
  if (html) return { missing: `NOT RUN: no index.html; add --page ${html}` };
  return null;
}

// What a page check proved. Without a browser, or with no steps, nothing the user does was run.
function pageRun(result, options, root) {
  if (result.code === 2) return null;
  const ran = result.code !== 3 && !/static checks only/.test(result.output);
  const what = `${options.steps ? `${options.steps}: ` : "layout only: "}${tail(result.output, 1)[0] || ""}`;
  if (!ran || !options.steps) return { check: "page", result: ran ? "LAYOUT ONLY" : "NOT RUN", what };
  const { passed, failed, tagged } = requirementResults(fs.readFileSync(path.resolve(root, options.steps), "utf8"), failedStepLines(result.output));
  return { check: "page", result: result.code === 0 ? "PASS" : "FAIL", passed: tagged ? passed.join(" ") : "untagged", failed: failed.join(" "), what };
}

// The steps file is read before anything starts: a line the page check would refuse is named at once. Steps that only
// look prove little, so that is said too.
function readStepsFile(options, root, dir) {
  const file = path.resolve(root, options.steps);
  const script = path.join(__dirname, "uca-page-check.cjs");
  if (!fs.existsSync(script)) return { errors: [] };
  if (!fs.existsSync(file)) return { errors: [`no such steps file: ${options.steps}`] };
  const { steps, errors } = require(script).readSteps(file, dir);
  const acts = steps.some((step) => ["click", "type", "upload", "press"].includes(step.kind));
  return { errors, onlyLooks: steps.length > 0 && !acts };
}

// A page for a big screen needs a look at that size. The plan says there is one, in its decided part and not among what is
// left out; "big screens" as a word for laptops, and a list of TV shows, are not one.
const ON_BIG_SCREEN = /\bbig[- ]screen\b|\bprojector screen\b|\b(?:on|to|for) (?:the|a|an|our|my) (?:projector|beamer|TV|television)\b|\b(?:TV|wall) screen\b|\bwallboard\b/i;
function screenMissing(options, root) {
  const chain = chainRoot(root);
  const file = path.resolve(root, options.steps);
  if (!chain || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  if (/^\s*expect\s+fits\s*$/m.test(text)) return null;
  const plan = fs.readFileSync(path.join(chain, ".uca", "chain", "plan.md"), "utf8").split(/^## Evidence/m)[0];
  const line = plan.split(/\r?\n/).map((item) => item.replace(/\b(?:not planned|out|later|no|not|without)\b[^.;\n]*/gi, "")).find((item) => ON_BIG_SCREEN.test(item));
  if (!line) return null;
  // Only the round that is meant to prove everything: a small steps file for one part is left alone.
  const wanted = wantedNow(root).split(" ").filter(Boolean);
  const tags = new Set([...text.matchAll(/^\s*#.*$/gm)].flatMap((match) => match[0].match(/\bR\d+\b/g) || []));
  if (!options.finish && !(wanted.length && wanted.every((id) => tags.has(id)))) return null;
  return `the plan names a big screen ("${ON_BIG_SCREEN.exec(line)[0]}") and no step looks at it at that size. Fill it with the most the user named (all 12 of "up to 12"), then add two lines: "open <the big screen's page>" and "expect fits"`;
}

// With no page, start or steps given, the round finds them: the steps file at its usual place, the app beside the kit or in
// the one folder that holds it, its own start command. 30 Dec 2026: wrong paths in these options cost one benchmark build three rounds in a row.
const KIT_DIR = /^(?:node_modules|scripts|public|src|tests?|data|docs|dist|build|coverage)$|^\./;
function findApp(root) {
  const steps = path.join(".uca-workspace", "steps.txt");
  if (!fs.existsSync(path.join(root, steps))) return null;
  const text = fs.readFileSync(path.join(root, steps), "utf8");
  const head = (name) => (new RegExp(`^\\s*#\\s*${name}:\\s*(\\S.*)$`, "im").exec(text) || [])[1];
  const holds = (dir) => ["package.json", "index.html", path.join("public", "index.html"), "server.js"].some((name) => fs.existsSync(path.join(dir, name)));
  const folders = holds(root) ? ["."] : fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !KIT_DIR.test(entry.name) && holds(path.join(root, entry.name))).map((entry) => entry.name);
  if (folders.length !== 1) return { steps };
  const dir = path.join(root, folders[0]);
  let own = "";
  try { own = (JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).scripts || {}).start || ""; } catch { /* no package.json */ }
  if (!own && fs.existsSync(path.join(dir, "server.js"))) own = "node server.js";
  const start = head("start") || own;
  const page = head("page");
  if (start) return { dir: folders[0], steps, start, page: typedAddress(page || "/") };
  const file = page ? page.replace(/^\//, "") : ["index.html", path.join("public", "index.html")].find((name) => fs.existsSync(path.join(dir, name)));
  return file ? { dir: folders[0], steps, page: file } : { dir: folders[0], steps };
}

async function round(options, root) {
  const began = Date.now();
  const left = () => Math.max(PART_MIN_MS, ROUND_LIMIT_MS - (Date.now() - began));
  const dir = path.resolve(root, options.dir);
  if (!fs.existsSync(dir)) throw new UsageError(`Not a folder: ${options.dir}`);
  // Refused before anything runs, so a bad command never leaves a half-done round.
  for (const command of [options.start, options.test]) if (command) prepareCommand(command, dir);
  const results = [];
  const add = (name, status, detail, lines = [], run = null) => results.push({ name, status, detail, lines, run });
  const found = options.page || options.skipRound ? null : findPage(dir);
  const wrongCommand = (detail) => {
    add("page", "FAIL", detail);
    results[results.length - 1].wrongCommand = true;
  };
  if (found && found.missing) wrongCommand(found.missing);
  let pageOption = options.page || (found && found.page) || null;
  // "--dir app --page app/index.html": the page as seen from here.
  if (pageOption && !options.start && !/^https?:/.test(pageOption) && !fs.existsSync(path.resolve(dir, pageOption)) && fs.existsSync(path.resolve(root, pageOption))) pageOption = path.resolve(root, pageOption);
  if (!options.start && /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])[:/]/.test(options.page || "") && !await reachable(options.page)) {
    wrongCommand(`NOT RUN: nothing answers at ${options.page}; add --start "<the command that starts the app>"`);
    pageOption = null;
  }

  const stepsFile = pageOption && options.steps ? readStepsFile(options, root, dir) : { errors: [] };
  const screen = pageOption && options.steps && !stepsFile.errors.length && screenMissing(options, root);
  if (screen) stepsFile.errors.push(screen);
  if (stepsFile.errors.length) {
    const why = stepsFile.errors.join("\n").split("\n");
    wrongCommand(`NOT RUN, the app is not at fault. Steps file: ${why[0]}`);
    results[results.length - 1].lines = why.slice(1, 24);
    pageOption = null;
  }

  let needsApp = false;
  const test = options.skipRound ? null : options.test || defaultTest(dir);
  if (options.skipRound) {
    // Readiness only, after the round cap.
  } else if (test) {
    const limit = Number(options.limit) || TEST_LIMIT_S;
    const result = await runCommand(test, dir, limit * 1000);
    const run = { check: "tests", result: result.code === 0 ? "PASS" : "FAIL", what: test };
    needsApp = result.code !== 0 && /fetch failed|ECONNREFUSED|Connection ?refused/i.test(result.output);
    if (result.code === 0) add("tests", "PASS", test, [], run);
    else add("tests", "FAIL", result.timedOut ? `${test} did not end in ${limit} s and was stopped: close the server and timers the tests open (or give a long suite --limit <seconds>)` : `${test} exited ${result.code}`, tail(result.output), run);
  } else add("tests", "SKIP", "no test command (declare one: readiness asks for it)");

  let server = null;
  // What the round types never meets the user's own data, and every round starts empty.
  const trial = options.auto && options.start && !stepsFile.errors.length ? require("./uca-twist.cjs").freshCopy(dir) : null;
  const leaveTrial = () => { if (trial) require("./uca-attack.cjs").removeCopy(trial); };
  const command = trial ? `${/^\s*rm\s/.test(options.start) ? "" : `PORT=${await freePort()} `}${options.start.replace(/\bPORT=\S+\s+/, "")}` : options.start;
  try {
    if (options.start && !stepsFile.errors.length) {
      server = await startServer(command, trial || dir, options.page);
      if (server.ok) add("start", "PASS", trial ? `${options.start}, in a copy without its data` : `${options.start}, ${server.url} answers`);
      else add("start", "FAIL", server.exited ? `${options.start} exited before ${server.url} answered` : `${server.url} did not answer in ${START_WAIT_MS / 1000} s`, tail(server.log.join("")));
    }
    if (pageOption && (!server || server.ok)) {
      const page = server ? server.url : /^https?:/.test(pageOption) ? pageOption : path.resolve(dir, pageOption);
      const args = [page];
      if (options.steps) args.push("--steps", path.resolve(root, options.steps));
      const limit = left();
      const result = await runScript("uca-page-check.cjs", args, dir, limit);
      const run = result && pageRun(result, options, root);
      if (!result) add("page", "SKIP", "uca-page-check.cjs is not installed");
      else if (result.code === 0) {
        const browser = (/^browser: (.+)$/m.exec(result.output) || [])[1];
        const summary = (tail(result.output, 1)[0] || "passed").replace(/\.$/, "");
        add("page", "PASS", `${found ? `${pageOption} (found by itself), ` : ""}${summary}${browser ? ` in ${browser}` : ""}${options.steps ? "" : "; layout only: the user's steps need --steps"}`, [
          ...(stepsFile.onlyLooks ? ["the steps only look at the page: nothing is clicked, typed or uploaded, so the main task is not proved"] : []),
          ...tail(result.output, 200).filter((line) => /^note\s+(?:data can be lost: |first glance, |.*it scrolls away with the page)/.test(line)).map((line) => line.replace(/^note\s+/, "Change this: "))
        ], run);
      }
      else if (result.code === 2) {
        // The steps file or the address was refused before the page opened: say why, and do not count it as a failed round.
        const why = tail(result.output, 200).filter((line) => line.trim() && !/^Run with --help/.test(line));
        wrongCommand(`NOT RUN: ${(why[0] || "usage error").replace(/^Error:\s*/, "")}`);
        results[results.length - 1].lines = why.slice(1, 8);
      }
      else if (result.code === 3) add("page", "FAIL", "the page could not be opened; check it by reading the code instead", tail(result.output, 3), run);
      else {
        // An error of the page or the app itself is the cause, the steps that then miss something are what follows: it
        // comes first, with what the app printed (29 Dec 2026: a build started its own server to see "Uncaught TypeError").
        const all = tail(result.output, 200).filter((line) => /^FAIL\b/.test(line));
        const cause = (line) => /^FAIL\s+no (page|console) errors/.test(line);
        const failures = [...all.filter(cause), ...all.filter((line) => !cause(line))];
        const said = server ? tail(server.log.join(""), 40).filter((line) => /error|exception|^\s+at /i.test(line) && !/Warning/.test(line)).slice(0, 3) : [];
        add("page", "FAIL", result.timedOut ? `stopped after ${Math.round(limit / 1000)} s: the page or a step does not finish` : failures.length ? failures[0].replace(/^FAIL\s+/, "") : `exit ${result.code}`, [...said.map((line) => `the app printed: ${line.trim().slice(0, 160)}`), ...failures.slice(1, 8), ...tail(result.output, 1)], run);
        results[results.length - 1].failures = Number((/, (\d+) failed,/.exec(result.output) || [])[1]) || 0;
      }
    } else if (options.page && server) add("page", "SKIP", "the app did not start");
    // A test that sends requests to the app had nothing to talk to before the start: once more with the app up, after the
    // steps so its data does not disturb them (29 Dec 2026: "fetch failed" cost two rounds and the checks behind them).
    if (needsApp && server && server.ok) {
      const tested = results.find((result) => result.name === "tests");
      const again = await runCommand(test, dir, (Number(options.limit) || TEST_LIMIT_S) * 1000);
      tested.lines = again.code === 0 ? [] : tail(again.output);
      tested.detail = again.code === 0 ? `${test} (it needs the running app, so it ran after the steps)` : `${test} exited ${again.code} with the app running`;
      tested.status = again.code === 0 ? "PASS" : "FAIL";
      tested.run.result = tested.status;
    }
  } catch (error) {
    leaveTrial();
    throw error;
  } finally {
    await stopServer(server && server.child);
  }

  // The last round of a build is attacked with or without --finish: 3 of 5 Haiku builds with a server never used it, and
  // one of them went out with a request that stops it (29 Dec 2026).
  const page = results.find((result) => result.name === "page" && result.run);
  const wanted = wantedNow(root).split(" ").filter(Boolean);
  const proved = new Set(((page && page.run.passed) || "").split(" "));
  const everything = page && page.status === "PASS" && wanted.length > 0 && wanted.every((id) => proved.has(id));
  const last = options.finish || everything || options.auto;
  const jobs = [];
  const chain = chainRoot(root);
  const planText = chain ? fs.readFileSync(path.join(chain, ".uca", "chain", "plan.md"), "utf8") : "";
  if (last && options.start && server && server.ok) {
    if (fs.existsSync(path.join(__dirname, "uca-attack.cjs"))) {
      const { attack, lines } = require("./uca-attack.cjs");
      jobs.push(async () => {
        const result = await attack({ dir: trial || dir, planText, start: command, page: options.page, steps: options.steps && path.resolve(root, options.steps), limit: Math.min(45000, left()) });
        if (result.status === "PASS" && fs.existsSync(path.join(__dirname, "uca-scope.cjs"))) require("./uca-scope.cjs").remember(dir);
        return ["attack", result.status, result.detail, lines(result)];
      });
    }
    jobs.push(async () => {
      const first = await firstStart(dir, options.start);
      return first && ["first start", first.status, first.detail, first.lines];
    });
  }
  // The steps once more with what nobody means. Steps that miss a lot say little about the app, so they are mended first.
  if (last && page && options.steps && page.run.result !== "LAYOUT ONLY" && (page.status === "PASS" || results.find((result) => result.name === "page").failures <= 5) && fs.existsSync(path.join(__dirname, "uca-twist.cjs"))) {
    const { twist, lines } = require("./uca-twist.cjs");
    if (!options.start || (server && server.ok)) jobs.push(async () => {
      const result = await twist({ dir, start: options.start && command, page: options.start ? options.page : pageOption, steps: path.resolve(root, options.steps), planText, limit: Math.min(50000, left()) });
      return ["twist", result.status, result.detail, lines(result)];
    });
  }
  for (const found of await Promise.all(jobs.map((job) => job()))) if (found) add(...found);
  leaveTrial();

  if (options.ui.length) {
    const result = await runScript("uca-design-check.cjs", options.ui.map((item) => uiTarget(item, dir, root)), dir);
    if (!result) add("design", "SKIP", "uca-design-check.cjs is not installed");
    else if (result.code === 0) add("design", "PASS", "no template tells found");
    else add("design", result.code === 2 ? "SKIP" : "FAIL", result.code === 2 ? "nothing to check" : "findings: fix each or give a product reason", tail(result.output, 8));
  }

  if (options.readiness) {
    const result = await runScript("uca-readiness.cjs", [dir, "--json"], root);
    if (!result) add("readiness", "SKIP", "uca-readiness.cjs is not installed");
    else {
      const summary = readinessSummary(result.output);
      add("readiness", summary.status, summary.detail, summary.lines);
    }
  }
  return results;
}

function render(results, stopped, failedRounds = 0) {
  const lines = ["Check round:"];
  for (const result of results) {
    lines.push(`  ${result.status.padEnd(4)} ${result.name}: ${result.detail}`);
    for (const line of result.lines) lines.push(`       ${line}`);
  }
  const failed = results.filter((result) => result.status === "FAIL");
  if (!failed.length) lines.push("All checks that apply passed.");
  else {
    const again = failed.filter((result) => !stopped.includes(result.name));
    const worse = failed.find((result) => result.worse);
    if (worse) lines.push(`WORSE THAN THE ROUND BEFORE: ${worse.worse} failed then, ${worse.failures} now. Your last edit broke what worked. Take that edit back first, then mend the ${worse.worse} in another way. Never end with this version.`);
    if (failedRounds >= ROUND_CAP) lines.push(CAP_TEXT);
    else if (again.length) {
      // A general check can be wrong about this app, and a needless repair breaks what worked.
      if (again.some((result) => result.name === "twist")) lines.push('Before you mend a twist line: do its steps once by hand. When the app does there what the plan wants, leave the code, add "Allowed: <what is right here>" to the plan and tell the user.');
      lines.push(`Next: fix every FAIL above (${again.map((result) => result.name).join(", ")}), then run this command once more.`);
    }
    if (stopped.length && failedRounds < ROUND_CAP) lines.push(`Stop: ${stopped.join(", ")} failed in two rounds and is in .uca/private/next.md. Do not fix it a third time or re-check it with a script of your own: move on and report it under Still unknown.`);
  }
  return lines.join("\n");
}

function loadFinish() {
  const file = path.join(__dirname, "uca-finish.cjs");
  return fs.existsSync(file) ? require(file) : null;
}

// After the round: checks.md from the runs, and at the finish the chain check, so neither costs a call of its own.
// It prints what those files say, so none of them has to be opened again.
async function closeRound(chain, finish, written, finishing, passed) {
  if (written.length) console.log(`Written from the plan: ${written.join(", ")}`);
  if (finishing && finish) for (const line of finish.shortFiles(chain || process.cwd(), written)) console.log(line);
  const verdicts = chain && finish ? finish.draftChecks(chain) : null;
  if (verdicts && verdicts.length) console.log(`.uca/chain/checks.md written: ${verdicts.join(", ")}. Add a line only for what no step can show.`);
  if (!chain || !finishing) return;
  const report = await runScript("uca-chain-check.cjs", [chain, "--built"], chain);
  if (report) console.log(report.output.trim().split(/\r?\n/).slice(1).join("\n"));
  if (passed && report && report.code === 0) console.log("Nothing more to open or run: this is all that checks.md, next.md, PROJECT.md and readiness say. Correct only what is wrong above, then write the closing message.");
}

async function main(argv, root = process.cwd()) {
  const options = parseArgs(argv);
  if (options.help) {
    console.log(usage());
    return 0;
  }
  const chain = chainRoot(root);
  const finish = loadFinish();
  if (!options.page && !options.start && !options.steps && !options.readiness) {
    const found = findApp(root);
    if (found) Object.assign(options, found, { dir: found.dir || options.dir, auto: true, ui: options.ui.length ? options.ui : [null] });
  }
  const dir = path.resolve(root, options.dir);
  const written = options.auto && options.start && finish ? finish.writeSmall(dir, chain) : options.finish && finish && fs.existsSync(dir) ? finish.writeFiles(chain || root, dir) : [];
  if (roundsFailed(root) >= ROUND_CAP) {
    if (!options.readiness) {
      console.log(`Not run. ${CAP_TEXT}`);
      return 1;
    }
    const results = await round({ ...options, start: null, page: null, steps: null, test: "true", ui: [], skipRound: true }, root);
    console.log(render(results.filter((result) => result.name === "readiness"), []));
    await closeRound(chain, finish, written, options.finish, false);
    return results.some((result) => result.name === "readiness" && result.status === "FAIL") ? 1 : 0;
  }
  const results = await round(options, root);
  recordRuns(root, results);
  const stopped = recordRound(root, results);
  console.log(render(results, stopped, countRound(root, results)));
  await closeRound(chain, finish, written, options.finish, results.every((result) => result.status !== "FAIL"));
  if (options.auto && chain && finish) console.log(finish.closingList(chain, results));
  // What this work added, changed and removed, kept for the next one. Only once the user's steps or the tests passed.
  if (results.some((result) => /^(?:page|tests)$/.test(result.name) && result.status === "PASS") && results.every((result) => result.status !== "FAIL") && fs.existsSync(path.join(__dirname, "uca-history.cjs"))) {
    try {
      const text = require("./uca-history.cjs").record(chain || root, { dir });
      if (text) console.log(`History: "${text.split("\n")[0].slice(14)}" added to .uca/history.md.`);
    } catch (error) {
      console.log(`History not written: ${error.message}`);
    }
  }
  return results.some((result) => result.status === "FAIL") ? 1 : 0;
}

if (require.main === module) {
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(name, () => {
    for (const child of running) killTree(child);
    process.exit(1);
  });
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(error instanceof UsageError ? `${error.message}\n\n${usage()}` : error.message);
      process.exitCode = error instanceof UsageError ? 2 : 1;
    }
  );
}

module.exports = { findApp, freePort, runCommand, runScript, startServer, stopServer, firstStart, readmeStart, parseArgs, uiTarget, prepareCommand, clearFiles, recordRound, countRound, roundsFailed, recordRuns, requirementResults, failedStepLines, ROUND_CAP, appendWeakSpot, readinessSummary, render, main };
