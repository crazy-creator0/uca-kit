#!/usr/bin/env node
"use strict";

// One check round in one command: start the app, run its tests, check the page like the user at phone and laptop
// width, run the design check and (at the finish) readiness, stop the app, and print one short report.
//
//   node scripts/uca-check.cjs [--dir <app folder>] [--start "<start command>"] [--page <url or file>]
//        [--steps <steps file>] [--test "<test command>"] [--ui <file or folder>] [--readiness]
//
// Every check that applies runs, even after an earlier one fails, so one round shows every failure.
// A check that fails in two rounds in a row is written to .uca/private/next.md as a known weak spot, and the
// report says to move on: it is reported as Still unknown, not fixed a third time.
// Three rounds in a row with any failure is the cap: a fourth run within the hour does not run (only --readiness
// still runs), and every check still failing is in next.md (13 Dec: one Haiku build ran 5 rounds and 3 readiness runs).
// It installs nothing and never opens a page outside this computer (the page check allows local pages only).
// Exit codes: 0 every check passed, 1 a check failed, 2 usage error.

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");

const START_WAIT_MS = 20000;
const STEP_TIMEOUT_MS = 180000;
const TAIL_LINES = 6;
const STATE_FILE = path.join(".uca", "private", "check-state.json");
const NEXT_FILE = path.join(".uca", "private", "next.md");
const ROUND_CAP = 3;
const CAP_RESET_MS = 60 * 60 * 1000;

class UsageError extends Error {}

function usage() {
  return `uca-check — one check round in one command, one short report

  node scripts/uca-check.cjs [--dir <app folder>] [--start "<start command>"] [--page <url or file>]
       [--steps <steps file>] [--test "<test command>"] [--ui <file or folder>] [--readiness]

  --dir        the app's folder (default: here); tests, start and readiness run there
  --start      the command that starts the app; it is stopped when the round ends
  --page       the page to check, http://localhost:PORT/path or an HTML file (left out: index.html is
               found by itself; an app that needs starting is reported as page NOT RUN)
  --steps      the user's steps for the page check (see uca-page-check.cjs --help)
  --test       the test command (default: npm test when package.json declares one)
  --ui         UI files or folder for the design check
  --readiness  also run readiness (once at the finish, not every round)

A check that fails in two rounds in a row goes to .uca/private/next.md; move on and report it.
After three rounds in a row with a failure, it does not run again for an hour (only --readiness does).
Exit codes: 0 passed, 1 a check failed, 2 usage error.`;
}

function parseArgs(argv) {
  const options = { dir: ".", start: null, page: null, steps: null, test: null, ui: [], readiness: false, help: false };
  const takes = { "--dir": "dir", "--start": "start", "--page": "page", "--steps": "steps", "--test": "test" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--readiness") options.readiness = true;
    else if (arg === "--ui") {
      const value = argv[++index];
      if (!value) throw new UsageError("--ui needs a file or folder.");
      options.ui.push(value);
    } else if (takes[arg]) {
      const value = argv[++index];
      if (!value) throw new UsageError(`${arg} needs a value.`);
      options[takes[arg]] = value;
    } else throw new UsageError(`Unknown argument ${arg}. Run with --help.`);
  }
  if (options.start && !options.page) throw new UsageError("--start needs --page, the address to wait for.");
  return options;
}

function tail(text, count = TAIL_LINES) {
  return String(text || "").split(/\r?\n/).map((line) => line.trimEnd()).filter(Boolean).slice(-count);
}

function runCommand(command, cwd) {
  const result = spawnSync(command, { cwd, shell: true, encoding: "utf8", timeout: STEP_TIMEOUT_MS, env: { ...process.env, CI: "1" } });
  const output = `${result.stdout || ""}\n${result.stderr || ""}`;
  if (result.error && result.error.code === "ETIMEDOUT") return { code: 1, output: `${output}\nstopped after ${STEP_TIMEOUT_MS / 1000} s` };
  return { code: result.status === null ? 1 : result.status, output };
}

function runScript(name, args, cwd) {
  const script = path.join(__dirname, name);
  if (!fs.existsSync(script)) return null;
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", timeout: STEP_TIMEOUT_MS });
  return { code: result.status === null ? 1 : result.status, output: `${result.stdout || ""}\n${result.stderr || ""}` };
}

function defaultTest(dir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const test = pkg.scripts && pkg.scripts.test;
    if (test && !/no test specified/.test(test)) return "npm test";
  } catch {
    // No package.json: no default test command.
  }
  return null;
}

function reachable(url) {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume();
      resolve(true);
    });
    request.on("error", () => resolve(false));
    request.setTimeout(2000, () => {
      request.destroy();
      resolve(false);
    });
  });
}

async function startServer(command, cwd, url) {
  const log = [];
  const child = spawn(command, { cwd, shell: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (chunk) => log.push(String(chunk)));
  child.stderr.on("data", (chunk) => log.push(String(chunk)));
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });
  const until = Date.now() + START_WAIT_MS;
  while (Date.now() < until && !exited) {
    if (await reachable(url)) return { child, ok: true, log };
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return { child, ok: false, log, exited };
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-child.pid, "SIGTERM");
  } catch {
    // Already stopped.
  }
}

function readState(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, STATE_FILE), "utf8"));
  } catch {
    return {};
  }
}

// Counts failed rounds per check; a check that fails in two rounds in a row is written to next.md once.
function recordRound(root, results, today = new Date().toISOString().slice(0, 10)) {
  const state = readState(root);
  const stopped = [];
  for (const result of results) {
    if (result.status === "SKIP") continue;
    if (result.status === "PASS") {
      delete state[result.name];
      continue;
    }
    const entry = state[result.name] || { failedRounds: 0, written: false };
    entry.failedRounds += 1;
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

async function round(options, root) {
  const dir = path.resolve(root, options.dir);
  if (!fs.existsSync(dir)) throw new UsageError(`Not a folder: ${options.dir}`);
  const results = [];
  const add = (name, status, detail, lines = []) => results.push({ name, status, detail, lines });
  const found = options.page || options.skipRound ? null : findPage(dir);
  if (found && found.missing) add("page", "FAIL", found.missing);
  const pageOption = options.page || (found && found.page) || null;

  const test = options.skipRound ? null : options.test || defaultTest(dir);
  if (options.skipRound) {
    // Readiness only, after the round cap.
  } else if (test) {
    const result = runCommand(test, dir);
    if (result.code === 0) add("tests", "PASS", test);
    else add("tests", "FAIL", `${test} exited ${result.code}`, tail(result.output));
  } else add("tests", "SKIP", "no test command (declare one: readiness asks for it)");

  let server = null;
  try {
    if (options.start) {
      server = await startServer(options.start, dir, options.page);
      if (server.ok) add("start", "PASS", `${options.start}, ${options.page} answers`);
      else add("start", "FAIL", server.exited ? `${options.start} exited before ${options.page} answered` : `${options.page} did not answer in ${START_WAIT_MS / 1000} s`, tail(server.log.join("")));
    }
    if (pageOption && (!server || server.ok)) {
      const page = /^https?:/.test(pageOption) ? pageOption : path.resolve(dir, pageOption);
      const args = [page];
      if (options.steps) args.push("--steps", path.resolve(root, options.steps));
      const result = runScript("uca-page-check.cjs", args, dir);
      if (!result) add("page", "SKIP", "uca-page-check.cjs is not installed");
      else if (result.code === 0) {
        const browser = (/^browser: (.+)$/m.exec(result.output) || [])[1];
        const summary = (tail(result.output, 1)[0] || "passed").replace(/\.$/, "");
        add("page", "PASS", `${found ? `${pageOption} (found by itself), ` : ""}${summary}${browser ? ` in ${browser}` : ""}${options.steps ? "" : "; layout only: the user's steps need --steps"}`);
      }
      else if (result.code === 3) add("page", "FAIL", "the page could not be opened; check it by reading the code instead", tail(result.output, 3));
      else {
        const failures = tail(result.output, 200).filter((line) => /^FAIL\b/.test(line));
        add("page", "FAIL", failures.length ? failures[0].replace(/^FAIL\s+/, "") : `exit ${result.code}`, [...failures.slice(1, 8), ...tail(result.output, 1)]);
      }
    } else if (options.page) add("page", "SKIP", "the app did not start");
  } finally {
    stopServer(server && server.child);
  }

  if (options.ui.length) {
    const result = runScript("uca-design-check.cjs", options.ui.map((item) => path.resolve(root, item)), dir);
    if (!result) add("design", "SKIP", "uca-design-check.cjs is not installed");
    else if (result.code === 0) add("design", "PASS", "no template tells found");
    else add("design", result.code === 2 ? "SKIP" : "FAIL", result.code === 2 ? "nothing to check" : "findings: fix each or give a product reason", tail(result.output, 8));
  }

  if (options.readiness) {
    const result = runScript("uca-readiness.cjs", [dir, "--json"], root);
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
    if (failedRounds >= ROUND_CAP) lines.push(CAP_TEXT);
    else if (again.length) lines.push(`Next: fix every FAIL above (${again.map((result) => result.name).join(", ")}), then run this command once more.`);
    if (stopped.length && failedRounds < ROUND_CAP) lines.push(`Stop: ${stopped.join(", ")} failed in two rounds and is in .uca/private/next.md. Do not fix it a third time or re-check it with a script of your own: move on and report it under Still unknown.`);
  }
  return lines.join("\n");
}

async function main(argv, root = process.cwd()) {
  const options = parseArgs(argv);
  if (options.help) {
    console.log(usage());
    return 0;
  }
  if (roundsFailed(root) >= ROUND_CAP) {
    if (!options.readiness) {
      console.log(`Not run. ${CAP_TEXT}`);
      return 1;
    }
    const results = await round({ ...options, start: null, page: null, steps: null, test: "true", ui: [], skipRound: true }, root);
    console.log(render(results.filter((result) => result.name === "readiness"), []));
    return results.some((result) => result.name === "readiness" && result.status === "FAIL") ? 1 : 0;
  }
  const results = await round(options, root);
  const stopped = recordRound(root, results);
  console.log(render(results, stopped, countRound(root, results)));
  return results.some((result) => result.status === "FAIL") ? 1 : 0;
}

if (require.main === module) {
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

module.exports = { parseArgs, recordRound, countRound, roundsFailed, ROUND_CAP, appendWeakSpot, readinessSummary, render, main };
