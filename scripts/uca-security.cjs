#!/usr/bin/env node
"use strict";

// The red vs blue war on a copy of this project's own app. Red shows ways in, blue closes them in a copy, and this script
// is the referee: a way in counts only when it works here, and is closed only when it stops working and the normal use
// beside it still does. Nobody's word counts.
//
//   node scripts/uca-security.cjs begin --start "<start command>" [--page /] [--steps <file>] [--dir <app folder>] [--changed [<file>,<file>]]
//       --changed: only what is new since the last fight can reach, for a larger app (uca-scope.cjs)
//       the script attacks first, then blue's copy is made in .uca-workspace/security/blue
//   node scripts/uca-security.cjs judge     red's proofs and the script's findings, on the app as it was and on blue's copy
//   node scripts/uca-security.cjs land [--agreed "<the user's words>"]     blue's change goes into the app, once, after a clean judge
//   node scripts/uca-security.cjs undo      puts the files back as they were before "land"
//
// Red writes one file for each way in, .uca-workspace/security/proofs/<name>.cjs:
//   module.exports = {
//     what: "any customer reads another customer's order", level: "critical" | "high" | "medium",
//     async attack({ ask, file, together }) { ... return "what came back" when it got in, or false },
//     async use({ ask, file, together }) { ... return true when the normal use beside it works },
//   };
// ask({ method, target, headers, body, form }) sends one request to the copy and gives { status, body, cookies, location };
// status 0 is no answer. together([request, ...]) sends them at once. file("data/app.db") reads a file of the copy.
// An app with an AI model talks to a stand-in that always obeys the attacker (scripts/uca-standin.cjs says how to order it);
// seen() gives everything the app sent to its model, one text for each request.
// trap.url is the attacker's own address, on this computer; trap.hits() lists what the app sent there.
// A file with only "use" is an objection of the tester: this must still work after the fix. With
// "async before({ ask })" beside it, that part runs on the old app first, then the fix is laid over the same saved data and
// use({ ask, given }) gets what "before" returned: does an old account still log in, does an old order still open?
//
// Exit codes: 0 done, 1 something is open, broken or refused, 2 usage error or not run.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { attack, copyApp, lines, modelIn, OUTSIDE, removeCopy, send, writeReport } = require("./uca-attack.cjs");
const { standIn } = require("./uca-standin.cjs");
const { prepare, remember, scopeFor } = require("./uca-scope.cjs");

const POINTS = { critical: 100, high: 50, medium: 20 };
const NOT_SOURCE = /^(?:node_modules|\.git|\.agents|\.claude|\.opencode|\.uca|\.uca-workspace|\.next|dist|coverage)$/;
const DATA_FOLDER = /(?:^|\/)(?:data|var|db|storage|uploads|tmp)\//i;
const LANDS = /\.(?:[cm]?[jt]sx?|py|rb|php|go|html?|css|vue|svelte|sql|ejs|hbs|pug)$|(?:^|\/)(?:package(?:-lock)?|tsconfig)\.json$|(?:^|\/)\.(?:env\.example|gitignore)$|(?:^|\/)(?:lang|langs|languages?|i18n|locales?|messages)\/.*\.json$/i;
const TOUCHES_LOGIN = /passw|session|cookie|token|log-?in|sign-?in|auth/i;
const TOUCHES_DATA = /CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE|migrat/i;
const PROOF_MS = 30000;

// Two findings are the same way in when their words match once the ids and names are blanked.
const shape = (what) => what.replace(/<id>|(?<=\/)\d+(?=\/|$|\s)|"[^"]*"/g, "*").replace(/\s+/g, " ").trim();
const arena = (dir) => path.join(dir, ".uca-workspace", "security");

// Every file of the app with a fingerprint of its content.
function prints(dir, from = dir, found = {}) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const full = path.join(from, entry.name);
    if (entry.isDirectory()) {
      if (!NOT_SOURCE.test(entry.name)) prints(dir, full, found);
    } else if (entry.isFile() && entry.name !== ".env") {
      found[path.relative(dir, full).replace(/\\/g, "/")] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
    }
  }
  return found;
}

// What blue changed. Data files are no part of a fix: only named.
function changes(dir, blue) {
  const old = prints(dir);
  const now = prints(blue);
  const lands = (name) => LANDS.test(name) && !DATA_FOLDER.test(name);
  const changed = Object.keys(now).filter((name) => now[name] !== old[name]);
  return { files: changed.filter(lands).sort(), left: changed.filter((name) => !lands(name)).sort(), deleted: Object.keys(old).filter((name) => !(name in now) && lands(name)).sort() };
}

// Why a fix is big, read from the change itself. A big fix is argued first and needs the user's yes.
function bigReasons(dir, blue, { files, deleted }) {
  const read = (root, name) => fs.existsSync(path.join(root, name)) ? fs.readFileSync(path.join(root, name), "utf8") : "";
  const reasons = [];
  if (files.length > 3) reasons.push(`changes ${files.length} files`);
  if (deleted.length) reasons.push(`deletes ${deleted.join(", ")}`);
  const packages = (root) => {
    try {
      const { dependencies = {}, devDependencies = {} } = JSON.parse(read(root, "package.json"));
      return JSON.stringify([dependencies, devDependencies]);
    } catch {
      return "";
    }
  };
  if (packages(dir) !== packages(blue)) reasons.push("changes the installed packages");
  const sources = Object.keys(prints(dir)).filter((name) => /\.(?:[cm]?[jt]sx?|py|vue|svelte|html?)$/i.test(name)).map((name) => [name, read(dir, name)]);
  const touched = [];
  for (const name of files) {
    const before = new Set(read(dir, name).split("\n").map((line) => line.trim()));
    const after = new Set(read(blue, name).split("\n").map((line) => line.trim()));
    touched.push(...[...after].filter((line) => !before.has(line)), ...[...before].filter((line) => !after.has(line)));
    const stem = path.posix.basename(name).replace(/\.\w+$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const users = sources.filter(([other, text]) => other !== name && new RegExp(`(?:require\\(|from\\s|import\\s|src=)[^\\n]*["'/.]${stem}(?:\\.\\w+)?["']`).test(text));
    if (users.length >= 3) reasons.push(`${name} is used by ${users.length} other files`);
  }
  if (touched.some((line) => TOUCHES_LOGIN.test(line))) reasons.push("touches the login");
  if (touched.some((line) => TOUCHES_DATA.test(line))) reasons.push("touches how data is saved");
  return reasons;
}

// Settings that point to a real database or service stay out for the whole judge, since its parts run side by side.
async function withoutOutside(run) {
  const kept = {};
  for (const name of Object.keys(process.env)) if (OUTSIDE.test(name)) {
    kept[name] = process.env[name];
    delete process.env[name];
  }
  try {
    return await run();
  } finally {
    Object.assign(process.env, kept);
  }
}

// Runs one part of a proof against a fresh copy, so no proof can spoil the next one.
// "first" runs on the app before the fix; then the fixed files are laid over the same copy, so its saved data is the old one.
// "clear" also runs the "rm" in front of the start command, which empties the test data of the copy.
const portsTaken = new Set();
async function onCopy({ dir, start, page = "/" }, part, { clear = false, first = null, fixed = null } = {}) {
  const { freePort, runCommand, startServer, stopServer } = require("./uca-check.cjs");
  let port = await freePort();
  while (portsTaken.has(port)) port = await freePort();
  portsTaken.add(port); // Side by side, two copies on one port would judge the wrong app.
  const model = await standIn();
  const ready = await prepare(dir, start, port);
  const mine = ready.refused ? start : ready.start.replace(/\bPORT=\S+/, `PORT=${port}${modelIn(dir) ? ` ${model.settings}` : ""}`);
  const { seen, trap } = model;
  const command = clear ? mine : mine.replace(/^\s*(?:rm\s[^;&]+(?:;|&&)\s*)+/, "");
  const copy = copyApp(dir);
  let server = null;
  let timer = null;
  try {
    if (ready.refused) return { error: ready.refused };
    const address = `http://localhost:${port}${page.replace(/^https?:\/\/[^/]+/, "") || "/"}`;
    if (ready.seed && (await runCommand(ready.seed, copy, 30000)).code !== 0) return { error: 'the "seed" command in .uca/config.json failed' };
    server = await startServer(command, copy, address, 10000);
    if (!server.ok) return { error: "the app did not start" };
    const ask = (request) => send(port, typeof request === "string" ? { target: request } : { ...request, body: request.body && typeof request.body === "object" ? JSON.stringify(request.body) : request.body ?? null });
    const together = (requests) => Promise.all(requests.map(ask));
    const file = (name) => {
      const full = path.resolve(copy, name);
      if (!full.startsWith(copy + path.sep)) throw new Error("only files of the copy can be read");
      return fs.readFileSync(full);
    };
    const late = new Promise((_, fail) => {
      timer = setTimeout(() => fail(new Error(`no end within ${PROOF_MS / 1000} seconds`)), clear ? PROOF_MS * 3 : PROOF_MS);
    });
    late.catch(() => {});
    let given;
    if (first) {
      given = await Promise.race([first({ ask, together, file, seen, trap }), late]);
      await stopServer(server.child);
      if (fixed) for (const name of changes(dir, fixed).files) fs.cpSync(path.join(fixed, name), path.join(copy, name));
      server = await startServer(command, copy, address, 10000);
      if (!server.ok) return { error: "the app did not start again with the data it had saved" };
    }
    return { value: await Promise.race([part({ ask, together, file, seen, trap, given, url: server.url, copy }), late]) };
  } catch (error) {
    return { error: error.message };
  } finally {
    clearTimeout(timer);
    await stopServer(server && server.child);
    await model.close();
    if (ready.service) await ready.service.close();
    removeCopy(copy);
  }
}

// A proof talks to the copy through ask() alone: no other address, no commands, no writing.
function loadProof(file) {
  const text = fs.readFileSync(file, "utf8");
  const outside = /\brequire\s*\(\s*(?!["'](?:node:)?crypto["']\s*\))|\bimport\b\s*[("'{*\w]|\bfetch\s*\(|\bprocess\s*[.[]|\bglobalThis\b|\beval\s*\(|\bFunction\s*\(/.exec(text);
  if (outside) return { error: `uses "${outside[0].trim()}": a proof may only use ask, together, file and node:crypto` };
  try {
    delete require.cache[require.resolve(file)];
    const proof = require(file);
    if (!proof || typeof proof.what !== "string" || typeof proof.use !== "function") return { error: 'needs "what" and a "use" function (the normal use that must still work)' };
    if (proof.attack && !POINTS[proof.level]) return { error: 'needs level: "critical", "high" or "medium"' };
    return { proof };
  } catch (error) {
    return { error: error.message.split("\n")[0] };
  }
}

// One proof on the app as it was and on the fixed one. Returns { name, what, level, verdict, why }.
//   refused: does not count (it did not get in, or its normal use fails before any fix)   open / closed   broke: normal use lost
async function judgeProof(name, loaded, before, after) {
  if (loaded.error) return { name, what: name, verdict: "refused", why: loaded.error };
  const { what, level, attack: enter, use, before: first = null } = loaded.proof;
  const said = (result) => result.error || (typeof result.value === "string" ? result.value : JSON.stringify(result.value) ?? "nothing").slice(0, 160);
  const item = (verdict, why, more = {}) => ({ name, what, level, tester: !enter, verdict, why, ...more });
  const works = await onCopy(before, use, { first });
  if (works.value !== true) return item("refused", `its normal use does not work on the app as it is: ${said(works)}`);
  let proof = "";
  if (enter) {
    const got = await onCopy(before, enter);
    if (got.error || !got.value) return item("refused", `the attack did not get in: ${said(got)}`);
    proof = said(got);
  }
  if (!after) return item(enter ? "open" : "holds", proof);
  const still = await (first ? onCopy(before, use, { first, fixed: after.dir }) : onCopy(after, use));
  if (still.value !== true) return item("broke", `the normal use beside it stopped working: ${said(still)}`);
  if (!enter) return item("holds", "");
  const again = await onCopy(after, enter);
  // An attack that stumbles on the fixed app has not shown that it is closed.
  if (again.error) return item("open", `the attack could not be judged on the fixed app: ${again.error}`, { unclear: true });
  return again.value ? item("open", said(again)) : item("closed", proof);
}

// The script's own findings on the fixed app. An app that does not start has closed nothing.
async function referee(before, fixed) {
  const after = await attack(fixed);
  if (after.status === "SKIP") return { closed: [], open: before.findings, broke: [{ what: after.detail, fix: "make the fixed app start as before" }], after };
  const still = new Set(after.findings.map((item) => shape(item.what)));
  const known = new Set(before.findings.map((item) => shape(item.what)));
  return {
    closed: before.findings.filter((item) => !still.has(shape(item.what))),
    open: before.findings.filter((item) => still.has(shape(item.what))),
    broke: after.findings.filter((item) => !known.has(shape(item.what))),
    after,
  };
}

// The user's own steps in a browser, on a copy. Returns { failed: [lines] }, or { error } when nothing was tried.
async function normalUse(app, steps) {
  const { runScript } = require("./uca-check.cjs");
  const result = await onCopy(app, ({ url, copy }) => runScript("uca-page-check.cjs", [url, "--steps", steps], copy, 60000), { clear: true });
  if (result.error || !result.value) return { error: result.error || "the page check is not installed" };
  const { code, output } = result.value;
  if (code > 1) return { error: output.trim().split("\n").pop() || "the page check did not run" };
  return { failed: [...new Set((output.match(/^FAIL\b.*$/gm) || []).map((line) => line.replace(/\s+/g, " ").slice(0, 200)))] };
}

// What failed before the fix already (a missing label, say) is not blue's: only a new failure is a break.
async function compareUse(before, after, steps) {
  const [old, now] = await Promise.all([normalUse(before, steps), normalUse(after, steps)]);
  if (old.error) return { skipped: old.error };
  if (now.error) return { broke: now.error };
  const blank = (line) => line.replace(/\d+/g, "#");
  const known = new Set(old.failed.map(blank));
  const fresh = now.failed.filter((line) => !known.has(blank(line)));
  return fresh.length ? { broke: fresh.join("; ") } : { same: true };
}

function begin({ dir, start, page, steps, changed = null }) {
  const home = arena(dir);
  fs.mkdirSync(path.join(home, "proofs"), { recursive: true });
  fs.writeFileSync(path.join(home, ".gitignore"), "*\n");
  const blue = path.join(home, "blue");
  if (fs.existsSync(blue)) throw new Error(`a fight is already open in ${blue}. Finish it with "judge" and "land", or ask the user before clearing that folder`);
  for (const name of fs.readdirSync(dir)) if (!NOT_SOURCE.test(name) && name !== ".env") fs.cpSync(path.join(dir, name), path.join(blue, name), { recursive: true });
  // Test data that the app keeps in the workspace folder comes along; the fight itself does not.
  const workspace = path.join(dir, ".uca-workspace");
  for (const name of fs.readdirSync(workspace)) if (name !== "security") fs.cpSync(path.join(workspace, name), path.join(blue, ".uca-workspace", name), { recursive: true });
  const settings = path.join(dir, ".uca", "config.json");
  if (fs.existsSync(settings)) fs.cpSync(settings, path.join(blue, ".uca", "config.json"), { recursive: true });
  // Its own packages and its own git: an install or an undo in the copy must not reach the real project.
  if (fs.existsSync(path.join(dir, "node_modules"))) fs.cpSync(path.join(dir, "node_modules"), path.join(blue, "node_modules"), { recursive: true });
  spawnSync("git", ["init", "-q"], { cwd: blue, stdio: "ignore" });
  fs.writeFileSync(path.join(home, "war.json"), JSON.stringify({ start, page, steps, changed, source: prints(dir) }, null, 2));
  return blue;
}

function openWar(dir) {
  const file = path.join(arena(dir), "war.json");
  if (!fs.existsSync(file)) throw new Error('no fight is open here: start with "begin"');
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

async function judge(dir) {
  const war = openWar(dir);
  const home = arena(dir);
  const blue = path.join(home, "blue");
  const change = changes(dir, blue);
  const app = { start: war.start, page: war.page };
  const before = { ...app, dir };
  const after = change.files.length || change.deleted.length ? { ...app, dir: blue } : null;
  const names = fs.readdirSync(path.join(home, "proofs")).filter((name) => name.endsWith(".cjs")).sort();
  const found = JSON.parse(fs.readFileSync(path.join(home, "findings.json"), "utf8"));
  // Each proof has its own copies and ports, so a few run side by side, next to the script's own attacks.
  const proofs = new Array(names.length);
  let next = 0;
  const worker = async () => {
    while (next < names.length) {
      const index = next++;
      proofs[index] = await judgeProof(names[index], loadProof(path.join(home, "proofs", names[index])), before, after);
    }
  };
  const [script, use] = await withoutOutside(() => Promise.all([
    after ? referee(found, { ...after, steps: war.steps, changed: war.changed }) : { closed: [], open: found.findings, broke: [] },
    after ? (war.steps ? compareUse(before, after, war.steps) : { skipped: "no --steps file was given" }) : null, worker(), worker(), worker(),
  ]));
  const by = (verdict) => proofs.filter((item) => item.verdict === verdict);
  const sum = (items) => items.reduce((total, item) => total + (POINTS[item.level] || 0), 0);
  const attacks = proofs.filter((item) => !item.tester);
  // A complaint of the tester that is still true: blue mends it, or the user accepts it as the price of the fix.
  const price = by("broke").filter((item) => item.tester).map((item) => item.what);
  const broken = by("broke").length + script.broke.length + (use && use.broke ? 1 : 0);
  const out = {
    fixed: Boolean(after), proofs, script: { closed: script.closed, open: script.open, broke: script.broke }, use, change,
    price,
    big: after ? [...bigReasons(dir, blue, change), ...price.map((what) => `no longer true after it: ${what}`)] : [],
    clean: Boolean(after) && broken === price.length && !by("open").length && !script.open.length,
    points: { red: sum(attacks.filter((item) => item.verdict !== "refused")) - 50 * attacks.filter((item) => item.verdict === "refused").length, blue: sum(by("closed")) - 50 * broken },
    judged: prints(blue),
  };
  fs.writeFileSync(path.join(home, "result.json"), JSON.stringify(out, null, 2));
  if (!after && names.length && !by("open").length && !script.open.length) remember(dir, "war");
  return out;
}

function land(dir, agreed) {
  const war = openWar(dir);
  const home = arena(dir);
  const blue = path.join(home, "blue");
  const file = path.join(home, "result.json");
  if (!fs.existsSync(file)) throw new Error('not landed: run "judge" first');
  const result = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!result.clean) throw new Error("not landed: the last judge found something open or broken");
  const change = changes(dir, blue);
  const now = prints(blue);
  const later = [...change.files, ...change.deleted].filter((name) => now[name] !== result.judged[name]);
  if (later.length) throw new Error(`not landed: ${later.join(", ")} changed after the judge. Judge again`);
  const source = prints(dir);
  const moved = [...new Set([...Object.keys(source), ...Object.keys(war.source)])].filter((name) => LANDS.test(name) && !DATA_FOLDER.test(name) && source[name] !== war.source[name]);
  if (moved.length) throw new Error(`not landed: ${moved.join(", ")} changed in the app since the fight began. Show the user, then begin again`);
  if (change.deleted.length) throw new Error(`not landed: blue deleted ${change.deleted.join(", ")}. Ask the user to delete ${change.deleted.length > 1 ? "them" : "it"} first, or bring back an empty one`);
  if (result.big.length && !agreed) throw new Error(`not landed: a big fix (${result.big.join("; ")}). Show the user what it closes and what it may break, then land with --agreed "<their words>"`);
  const save = path.join(home, "before");
  if (fs.existsSync(save)) throw new Error('not landed: an earlier fix is still kept for "undo"');
  fs.mkdirSync(save, { recursive: true });
  const added = [];
  for (const name of change.files) {
    if (name in source) fs.cpSync(path.join(dir, name), path.join(save, name));
    else added.push(name);
  }
  fs.writeFileSync(path.join(home, "landed.json"), JSON.stringify({ at: new Date().toISOString(), agreed, files: change.files, added, prints: Object.fromEntries(change.files.map((name) => [name, now[name]])) }, null, 2));
  for (const name of change.files) fs.cpSync(path.join(blue, name), path.join(dir, name));
  return { files: change.files, left: change.left, packages: change.files.some((name) => /package(?:-lock)?\.json$/.test(name)) };
}

function undo(dir) {
  const home = arena(dir);
  const file = path.join(home, "landed.json");
  if (!fs.existsSync(file)) throw new Error("nothing to undo: no fix was landed");
  const landed = JSON.parse(fs.readFileSync(file, "utf8"));
  const now = prints(dir);
  const later = landed.files.filter((name) => now[name] !== landed.prints[name]);
  if (later.length) throw new Error(`not undone: ${later.join(", ")} changed after the fix. The old files are in ${path.join(home, "before")}`);
  for (const name of landed.files) {
    if (landed.added.includes(name)) fs.rmSync(path.join(dir, name));
    else fs.cpSync(path.join(home, "before", name), path.join(dir, name));
  }
  fs.renameSync(path.join(home, "before"), path.join(home, `undone-${Date.now()}`));
  fs.rmSync(file);
  return landed.files;
}

function report(out) {
  const show = { open: "OPEN", broke: "BROKE", closed: "closed", refused: "not counted", holds: "holds" };
  const rows = out.proofs.map((item) => `  ${show[item.verdict]}: ${item.name}: ${item.what}${item.why ? ` (${item.why})` : ""}`);
  for (const verdict of ["closed", "open", "broke"]) rows.push(...out.script[verdict].map((item) => `  ${show[verdict]}: script: ${item.what}`));
  if (out.use && !out.use.same) rows.push(out.use.broke ? `  BROKE: normal use in the browser: ${out.use.broke}` : `  NOT TRIED: normal use in the browser (${out.use.skipped})`);
  if (out.change.left.length) rows.push(`  not part of the fix (data or other files): ${out.change.left.join(", ")}`);
  if (out.big.length) rows.push(`  BIG FIX: ${out.big.join("; ")}. Argue it first, then ask the user.`);
  const state = !out.fixed ? "Blue has changed nothing yet." : out.clean ? `Clean: every proven way in is closed and the normal use beside each still works${out.use && out.use.same ? ", in the browser too" : ""}. ${out.price.length ? `But the tester is right about ${out.price.length}: mend each first; only what the hole itself was made of may stay, as a question to the user.` : 'Next: "land".'}` : "Not clean: blue goes on in the copy.";
  return [`Referee: red ${out.points.red}, blue ${out.points.blue}. ${state}`, ...rows].join("\n");
}

const USAGE = 'Usage: node scripts/uca-security.cjs begin --start "PORT=3000 node server.js" [--page /] [--steps <file>] [--dir <app>] [--changed [<file>,<file>]] | judge | land [--agreed "<the user\'s words>"] | undo';

async function main([action, ...argv]) {
  const options = { "--dir": ".", "--start": null, "--page": "/", "--steps": null, "--agreed": null, "--changed": null };
  let wrong = !["begin", "judge", "land", "undo"].includes(action);
  for (let index = 0; index < argv.length; index += 2) {
    if (argv[index] === "--changed" && (!argv[index + 1] || argv[index + 1].startsWith("--"))) argv = [...argv.slice(0, index + 1), "last", ...argv.slice(index + 1)];
    if (!(argv[index] in options) || !argv[index + 1]) wrong = true;
    else options[argv[index]] = argv[index + 1];
  }
  if (wrong || (action === "begin" && !options["--start"])) {
    console.log(USAGE);
    return action === "--help" ? 0 : 2;
  }
  const dir = path.resolve(options["--dir"]);
  if (action === "begin") {
    const steps = options["--steps"] && path.resolve(options["--steps"]);
    if (!/\bPORT=/.test(options["--start"])) throw new Error('not run: put PORT= in --start, as in "PORT=3000 node server.js"');
    if (steps && !fs.existsSync(steps)) throw new Error(`not run: no steps file at ${steps}`);
    const asked = options["--changed"];
    const scope = asked ? scopeFor(dir, asked === "last" ? true : asked.split(",").map((name) => name.trim()).filter(Boolean), "war") : { all: "" };
    const changed = scope.all === undefined ? scope.changed : null;
    if (changed && !scope.routes.length) {
      console.log(`No fight needed: what changed (${changed.join(", ") || "nothing"}) reaches no address of the app.`);
      return 0;
    }
    const red = await attack({ dir, start: options["--start"], page: options["--page"], steps, changed });
    if (red.status === "SKIP") throw new Error(red.detail);
    const blue = begin({ dir, start: options["--start"], page: options["--page"], steps, changed });
    writeReport(dir, red);
    console.log([`Script: ${red.detail}`, ...lines(red).map((line) => `  ${line}`), ...(changed ? [`ONLY THE CHANGE${scope.since ? ` since ${scope.since}` : ""}: red reads ${scope.files.join(", ")} and what they use, and attacks ${scope.routes.join(", ")}. Tell the user that the rest was not attacked.`] : asked ? [`Everything is attacked: ${scope.all}.`] : []), `Red writes its proofs in ${path.join(arena(dir), "proofs")}, blue fixes only in ${blue}. Then: judge`].join("\n"));
    return 0;
  }
  if (action === "judge") {
    const out = await judge(dir);
    console.log(report(out));
    return out.clean ? 0 : 1;
  }
  if (action === "land") {
    const out = land(dir, options["--agreed"]);
    remember(dir, "war");
    console.log([`Landed: ${out.files.join(", ")}. "undo" puts the old files back.`, ...(out.packages ? ["The packages changed: install them in the app too."] : []), ...(out.left.length ? [`Left out (data or other files): ${out.left.join(", ")}`] : [])].join("\n"));
    return 0;
  }
  console.log(`Put back: ${undo(dir).join(", ")}`);
  return 0;
}

if (require.main === module) main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
  console.error(error.message);
  process.exit(/^not (?:landed|undone)/.test(error.message) ? 1 : 2);
});

module.exports = { begin, bigReasons, changes, judge, land, loadProof, referee, shape, undo };
