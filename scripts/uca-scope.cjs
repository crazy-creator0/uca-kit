#!/usr/bin/env node
"use strict";

// For a larger app: which of its addresses a change can reach, so that an attack goes to those and not to all of them,
// and what the app needs to run in a copy (test data, settings, outside services). Used by uca-attack and uca-security.
//
//   node scripts/uca-scope.cjs [--dir <app folder>] [<file> ...]     prints what the files, or the change, can reach
//
// The change is what differs from the last attack that got nothing in (.uca-workspace/security/*passed.json). Without one,
// and with "allowGit": true in .uca/config.json, it is what Git calls changed. Otherwise everything is attacked.
// A file reaches the addresses it answers; a file without any reaches those of the files that use it, through others too.
// In doubt the answer is "everything": a file of the login, the packages, a file that the main file uses by itself.
//
// "attack" in .uca/config.json, every part may be left out:
//   { "attack": { "seed": "node scripts/seed.js", "settings": { "DATABASE_URL": "postgres://localhost/shop_test" },
//                 "answers": { "/v1/charges": { "id": "ch_1", "paid": true } } } }
// seed runs once in the copy before the app starts. settings are the app's settings in the copy; a database must be on
// this computer, and it is the one thing outside the copy that the attack writes to. An http address in a setting goes to
// a stand-in that answers with "answers", or {}; a service whose address is written in the code is not covered.
// Exit codes: 0 done, 2 usage error.

const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { codeFiles, SERVER, TEST } = require("./uca-history.cjs");

// The script's attack and the fight of red and blue each have their own last time: the first runs in every build.
const PASSED = { script: path.join(".uca-workspace", "security", "passed.json"), war: path.join(".uca-workspace", "security", "war-passed.json") };
const MODEL = /(?:OPENAI|ANTHROPIC|GEMINI|GOOGLE|OLLAMA|GROQ|MISTRAL|LLM|MODEL)\w*(?:URL|HOST|BASE|ENDPOINT)/;
const LOGIN_CODE = /\b(?:session|cookie|jwt|bearer|password|passwd)\w*\b/i;
const LOGIN_FILE = /auth(?!or)|login|session|permission|middleware|guard|\broles?\b/i;
const MAIN = /\.listen\(|createServer\(|\bexpress\(\)|\bfastify\(|\bFlask\(|\bFastAPI\(|new Hono\(/;
const EVERYTHING = /(?:^|\/)(?:package(?:-lock)?\.json|requirements\.txt|pyproject\.toml|\.env[^/]*|Dockerfile)$/;
const VIEW = /\.(?:css|html?|vue|svelte)$/i;
const LOCAL = /^(?:localhost|127\.0\.0\.1|\[::1\])$/i;

const text = (dir, name) => fs.readFileSync(path.join(dir, name), "utf8");
// The app may sit in a folder of the project, and the settings at the top, where the command runs.
function config(dir) {
  for (const place of [dir, process.cwd()]) {
    const file = path.join(place, ".uca", "config.json");
    if (!fs.existsSync(file)) continue;
    try {
      return JSON.parse(fs.readFileSync(file, "utf8")) || {};
    } catch {
      throw new Error(`not run: ${file} is not valid JSON`);
    }
  }
  return {};
}

// ---------- what changed ----------

function prints(dir) {
  const names = [...codeFiles(dir), ...["package.json", "requirements.txt", "pyproject.toml"].filter((name) => fs.existsSync(path.join(dir, name)))];
  return Object.fromEntries(names.filter((name) => !TEST.test(name)).map((name) => [name, crypto.createHash("sha256").update(text(dir, name).replace(/\r\n/g, "\n")).digest("hex").slice(0, 16)]));
}

// After an attack that got nothing in: the next one may look at what is new since then.
function remember(dir, kind = "script") {
  const file = path.join(dir, PASSED[kind]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const ignore = path.join(path.dirname(file), ".gitignore");
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, "*\n");
  fs.writeFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), files: prints(dir) }, null, 1)}\n`);
}

// { files, since } or null when nobody can tell what changed.
function changedFiles(dir, kind = "script") {
  try {
    const old = JSON.parse(text(dir, PASSED[kind]));
    const now = prints(dir);
    return { files: [...Object.keys(now).filter((name) => now[name] !== old.files[name]), ...Object.keys(old.files).filter((name) => !(name in now))], since: `the last attack that got nothing in (${old.at.slice(0, 10)})` };
  } catch {
    // None passed yet.
  }
  if (config(dir).allowGit !== true) return null;
  const git = spawnSync("git", ["status", "--porcelain", "-z", "--untracked-files=all", "--no-renames", "."], { cwd: dir, encoding: "utf8", timeout: 10000, windowsHide: true });
  const top = spawnSync("git", ["rev-parse", "--show-prefix"], { cwd: dir, encoding: "utf8", timeout: 10000, windowsHide: true });
  if (git.error || git.status !== 0 || top.status !== 0) return null;
  const prefix = top.stdout.trim();
  return { files: git.stdout.split("\0").filter(Boolean).map((row) => row.slice(3)).map((name) => (name.startsWith(prefix) ? name.slice(prefix.length) : name)), since: "the last commit" };
}

// ---------- what it reaches ----------

// The files that use this one. A path that starts with a dot is followed; any other one, such as "@/lib/store", counts
// when it ends like the file: too many rather than too few.
const SPEC = /(?:\brequire\(|\bimport\(|\bfrom\s|\bimport\s)\s*["'`]([^"'`\n]+)["'`]/g;
function usersOf(name, sources) {
  const bare = name.replace(/\.\w+$/, "").replace(/\/(?:index|__init__)$/, "");
  const stem = path.posix.basename(bare).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const py = new RegExp(`^\\s*(?:from\\s+[\\w.]*\\b${stem}\\b\\s+import|from\\s+[\\w.]+\\s+import\\s+[^\\n]*\\b${stem}\\b|import\\s+[\\w., ]*\\b${stem}\\b)`, "m");
  const uses = (other, code) => [...code.matchAll(SPEC)].some(([, spec]) => {
    const asked = (spec.startsWith(".") ? path.posix.join(path.posix.dirname(other), spec) : spec.replace(/^[@~]\//, "")).replace(/\/$/, "");
    const plain = asked.replace(/\.(?:[cm]?[jt]sx?|json|vue|svelte)$/, "").replace(/\/index$/, "");
    return spec.startsWith(".") ? plain === bare || asked === bare : plain.includes("/") && bare.endsWith(plain);
  });
  return [...sources].filter(([other, code]) => other !== name && (/\.py$/.test(other) ? py.test(code) : uses(other, code))).map(([other]) => other);
}

// { all: "why" } or { routes: [...], files: [...] }: the addresses and the files that answer them.
function reach(dir, changed) {
  const { routesIn } = require("./uca-attack.cjs");
  const sources = new Map(codeFiles(dir).filter((name) => !TEST.test(name) && !/\.css$/i.test(name)).map((name) => [name, text(dir, name)]));
  const answers = (name) => !VIEW.test(name) && SERVER.test(sources.get(name) || "") && routesIn(sources.get(name)).length > 0;
  const files = new Set();
  const started = [];
  for (const given of changed) {
    const name = given.replace(/\\/g, "/").replace(/^\.\//, "");
    if (TEST.test(name) || /\.(?:css|md|txt|png|jpe?g|svg|webp|ico|woff2?)$/i.test(name)) continue;
    if (EVERYTHING.test(name)) return { all: `${name} changed` };
    if (!sources.has(name)) {
      if (/\.(?:[cm]?[jt]sx?|py|rb|php|go|sql|prisma)$/i.test(name)) return { all: `${name} is gone or cannot be read` };
      continue;
    }
    started.push(name);
  }
  for (const first of started) {
    const queue = [[first, null]];
    const seen = new Set();
    let found = false;
    while (queue.length) {
      const [name, from] = queue.shift();
      if (seen.has(name)) continue;
      seen.add(name);
      const code = sources.get(name);
      const view = VIEW.test(name) || /\b(?:document|window)\.|from ["']react/.test(code);
      if (!view && MAIN.test(code)) {
        // The main file takes in every router. Only what it does with something else touches everybody.
        if (!from) return { all: `${name} starts the server` };
        if (answers(from)) continue;
        return { all: `${from} is used by ${name}, which starts the server` };
      }
      if (!view && (LOGIN_FILE.test(name) || (!from && !answers(name) && LOGIN_CODE.test(code)))) return { all: `${name} has to do with the login` };
      if (/\.(?:sql|prisma)$/i.test(name)) return { all: `${name} changes how data is saved` };
      if (view || answers(name)) { files.add(name); found = true; }
      if (view) continue;
      // An answered address ends the way up; only another file that answers with its help goes on, not the one that mounts it.
      for (const user of usersOf(name, sources)) if (!answers(name) || (answers(user) && !/\.use\(/.test(sources.get(user)))) queue.push([user, name]);
    }
    // Loaded by a name that is put together while the app runs, or by nobody: a quiet "nothing to attack" would be a guess.
    if (!found) return { all: `nothing shows which address uses ${first}` };
  }
  const routes = [...new Set([...files].flatMap((name) => routesIn(sources.get(name))))];
  return { routes, files: [...files].sort() };
}

// Asked with "--changed": true, or the files themselves. Gives null for everything, with the reason.
function scopeFor(dir, asked, kind = "script") {
  const change = Array.isArray(asked) ? { files: asked, since: null } : changedFiles(dir, kind);
  if (!change) return { all: "no attack has passed here yet, so nobody can tell what is new" };
  return { ...reach(dir, change.files), changed: change.files, since: change.since };
}

// Is this address of the app one of those? A router's own "/<id>" is answered under the prefix it is mounted at. The list
// above an address stays in, because its answer gives the numbers to ask for.
function inScope(route, { routes }) {
  return routes.some((item) => route === item || (item !== "/" && route.endsWith(item)) || item.startsWith(`${route}/`));
}

// ---------- what the app needs in a copy ----------

function standInService(answers = {}) {
  const calls = [];
  const known = Object.entries(answers).sort((a, b) => b[0].length - a[0].length);
  const server = http.createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      const asked = request.url.replace(/\?.*$/, "");
      calls.push(`${request.method} ${asked}`);
      const hit = known.find(([start]) => asked.startsWith(start));
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(hit ? hit[1] : {}));
    });
  });
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}`, calls, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) }));
  });
}

// Puts the settings in front of the start command and the stand-in in place of outside addresses.
//   returns { start, seed, service, refused }; "refused" says why the app must not run
async function prepare(dir, start, port) {
  const { prepareCommand } = require("./uca-check.cjs");
  const { settings = {}, seed = null, answers = {} } = config(dir).attack || {};
  const inStart = prepareCommand(start, dir).env;
  let service = null;
  let front = "";
  let command = start;
  for (const [name, value] of Object.entries({ ...settings, ...inStart }).map(([key, item]) => [key, String(item)])) {
    if (name === "PORT") continue;
    const mine = Object.hasOwn(settings, name) && !Object.hasOwn(inStart, name);
    if (!/^[A-Za-z_]\w*$/.test(name) || /["$`\n]/.test(value)) return { refused: `the setting ${name} has a sign that cannot be passed on` };
    let now = value;
    const address = /^(\w+):\/\/(?:[^/@]*@)?(\[[^\]]*\]|[^/:?]*)(?::(\d+))?(.*)$/.exec(value);
    if (path.isAbsolute(value) || (address && MODEL.test(name) && !LOCAL.test(address[2]))) return { refused: `${name} points outside the app's folder, and only a copy is attacked` };
    if (address && /^https?$/i.test(address[1])) {
      const own = LOCAL.test(address[2]) && address[3] && address[3] === String(inStart.PORT || "");
      if (!own && !service) service = await standInService(answers);
      now = `${own ? `http://localhost:${port}` : service.url}${address[4]}`;
    } else if (address && !(mine && LOCAL.test(address[2]))) {
      if (service) await service.close();
      return { refused: mine ? `${name} in .uca/config.json is not on this computer` : `${name} points outside the app's folder, and only a copy is attacked. A test database on this computer may stand under "attack", "settings" in .uca/config.json` };
    }
    if (mine) front += `${name}="${now}" `;
    else if (now !== value) command = command.split(value).join(now);
  }
  const at = /^\s*(?:rm\s[^;&]+(?:;|&&)\s*)+/.exec(command);
  const cut = at ? at[0].length : 0;
  return { start: `${command.slice(0, cut)}${front}${command.slice(cut)}`, seed: seed && `${front}${seed}`, service };
}

function main(argv) {
  const dir = argv[0] === "--dir" ? path.resolve(argv[1] || ".") : process.cwd();
  const files = argv[0] === "--dir" ? argv.slice(2) : argv;
  if (files.some((name) => name.startsWith("-"))) {
    console.log("Usage: node scripts/uca-scope.cjs [--dir <app folder>] [<file> ...]\nPrints the addresses that the files, or what changed since the last clean attack, can reach.");
    return files[0] === "--help" ? 0 : 2;
  }
  const scope = scopeFor(dir, files.length ? files : true);
  console.log(scope.all ? `Everything: ${scope.all}.` : `${scope.changed.length} changed file(s) reach ${scope.routes.length} address(es): ${scope.routes.join(", ") || "none"}\nAnswered in: ${scope.files.join(", ") || "none"}`);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { changedFiles, inScope, prepare, reach, remember, scopeFor, standInService };
