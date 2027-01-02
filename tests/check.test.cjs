"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const SCRIPT = path.join(ROOT, "scripts", "uca-check.cjs");
const { parseArgs, uiTarget, recordRound, render } = require(SCRIPT);

function folder(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uca-check-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  return root;
}

function run(args, cwd) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8" });
}

test("a round runs every check that applies and reports in a few lines", () => {
  const root = folder({ "package.json": JSON.stringify({ scripts: { test: "node -e \"process.exit(0)\"" } }) });
  const result = run([], root);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /PASS tests: npm test/);
  assert.ok(result.stdout.trim().split("\n").length <= 20);
});

test("a failing test keeps the round going and asks for one more round", () => {
  const root = folder({ "page.html": "<!doctype html><html lang=\"en\"><title>x</title><p>hi</p></html>" });
  const result = run(["--test", "node -e \"process.exit(3)\"", "--ui", "page.html"], root);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /FAIL tests: .* exited 3/);
  assert.match(result.stdout, /design: /, "the design check still ran after the test failed");
  assert.match(result.stdout, /FAIL page: NOT RUN: no index\.html; add --page page\.html/, "a page with no --page is never skipped in silence");
  assert.match(result.stdout, /Next: fix every FAIL above \(page, tests\), then run this command once more\./);
  assert.equal(fs.readFileSync(path.join(root, ".uca", "private", ".gitignore"), "utf8"), "*\n");
});

test("a check that fails in two rounds is written to next.md once, and the report says to move on", () => {
  const root = folder({ ".uca/private/next.md": "# Next steps\n\n## Next milestone\nOnline payments.\n" });
  const failing = [{ name: "page", status: "FAIL", detail: "line 2: expect text #o \"Booked\"", lines: [] }];
  assert.deepEqual(recordRound(root, failing, "2026-12-07"), []);
  assert.deepEqual(recordRound(root, failing, "2026-12-07"), ["page"]);
  assert.deepEqual(recordRound(root, failing, "2026-12-07"), ["page"]);
  const next = fs.readFileSync(path.join(root, ".uca", "private", "next.md"), "utf8");
  assert.match(next, /## Next milestone\nOnline payments\./, "what the model wrote is kept");
  assert.equal(next.match(/page: failed in two check rounds/g).length, 1);
  assert.match(render(failing, ["page"]), /Stop: page failed in two rounds and is in \.uca\/private\/next\.md\. Do not fix it a third time or re-check it with a script of your own: move on and report it under Still unknown\./);
});

test("a pass resets the count, so two failures must be in a row", () => {
  const root = folder({});
  const fail = [{ name: "tests", status: "FAIL", detail: "x", lines: [] }];
  recordRound(root, fail);
  recordRound(root, [{ name: "tests", status: "PASS", detail: "", lines: [] }]);
  assert.deepEqual(recordRound(root, fail), []);
  assert.equal(fs.existsSync(path.join(root, ".uca", "private", "next.md")), false);
});

test("a start command needs the page to wait for, and unknown flags are usage errors", () => {
  assert.throws(() => parseArgs(["--start", "npm start"]), /--start needs --page/);
  assert.throws(() => parseArgs(["--fast"]), /Unknown argument/);
  assert.equal(run(["--fast"], os.tmpdir()).status, 2);
  assert.deepEqual(parseArgs(["--ui", "a", "--ui", "b", "--readiness"]).ui, ["a", "b"]);
  const bare = parseArgs(["--ui", "--readiness"]);
  assert.deepEqual([bare.ui, bare.readiness], [[null], true], "--ui with no path means the app's folder");
});

test("the new-build steps run the round as one command and keep every check", () => {
  const tiers = JSON.parse(fs.readFileSync(path.join(ROOT, ".agents", "tiers.json"), "utf8"));
  for (const tier of ["standard", "full"]) assert.ok(tiers[tier].include.includes("scripts/uca-check.cjs"), tier);
  assert.ok(!tiers.lite.include.includes("scripts/uca-check.cjs"), "lite ships no workflows");
  const small = fs.readFileSync(path.join(ROOT, ".agents", "workflows", "new-project", "small.md"), "utf8");
  const steps = fs.readFileSync(path.join(ROOT, ".agents", "workflows", "new-project", "steps.md"), "utf8");
  assert.match(small, /then `node scripts\/uca-check\.cjs`, all as calls of the same reply/);
  assert.match(steps, /one command when installed: `node scripts\/uca-check\.cjs`/);
  assert.match(steps, /runs the tests, the page check at phone and laptop width and the design check, then stops the app/);
  for (const pack of ["new-app.md", "small-build.md"]) {
    const text = fs.readFileSync(path.join(ROOT, ".agents", "packs", pack), "utf8");
    assert.match(text, /uca-check\.cjs/, pack);
    assert.match(text, /never drop a check/, pack);
  }
});

test("a second device is a step in the same file, so the owner's view needs no script of its own", () => {
  const { parseSteps } = require(path.join(ROOT, "scripts", "uca-page-check.cjs"));
  const parsed = parseSteps("click #book\ndevice owner 1280\nopen /owner\nanswer Teacher ill\nclick #cancel\ndevice main\n");
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.steps.map((step) => step.kind), ["click", "device", "open", "answer", "click", "device"]);
  assert.equal(parsed.steps[1].width, 1280);
  assert.match(parseSteps("open https://example.com/\n").errors[0], /not a step/, "open takes a path on the same local site only");
  assert.match(parseSteps("device owner 50\n").errors[0], /from 200 to 3840/);
  for (const file of [".agents/workflows/new-project/steps.md", ".agents/skills/testing-and-code-review/parts/user-check.md", ".agents/packs/new-app.md"]) {
    assert.match(fs.readFileSync(path.join(ROOT, file), "utf8"), /another device \(the owner's laptop\) is a line in the steps file/i, file);
  }
});

// 9 Dec: in the 0.3.13 yoga run a model never ran the page check. A round with no --page now never skips it in silence.
test("with no --page, index.html is checked by itself and an app that needs starting gets page NOT RUN", () => {
  const plain = folder({ "index.html": '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><h1>Hi</h1></body></html>' });
  const found = run([], plain);
  assert.match(found.stdout, /(PASS|FAIL) page: |page: index\.html/);
  assert.doesNotMatch(found.stdout, /NOT RUN/);
  const app = folder({ "package.json": JSON.stringify({ scripts: { start: "node server.js" } }), "public/index.html": "<p>x</p>" });
  const missing = run([], app);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /FAIL page: NOT RUN: this app starts with npm start; add --start "npm start" --page http:\/\/localhost:PORT\//);
  const other = folder({ "tip.html": "<p>x</p>" });
  assert.match(run([], other).stdout, /FAIL page: NOT RUN: no index\.html; add --page tip\.html/);
  const api = folder({ "package.json": JSON.stringify({ scripts: { test: "node -e \"process.exit(0)\"" } }) });
  assert.doesNotMatch(run([], api).stdout, /page:/);
});

// 23 Dec: one Haiku build ran two rounds without --start, and was told to stop fixing a page that had never opened.
test("a page that never opened because the command lacked --start is not one of the two failed rounds", () => {
  const app = () => folder({ "package.json": JSON.stringify({ scripts: { start: "node server.js" } }), "index.html": "<p>x</p>" });
  for (const [args, says] of [[[], /add --start "npm start"/], [["--page", "http://localhost:9/"], /FAIL page: NOT RUN: nothing answers at http:\/\/localhost:9\/; add --start/]]) {
    const root = app();
    for (let time = 0; time < 2; time += 1) {
      const result = run(args, root);
      assert.equal(result.status, 1, "still a failure, never a silent pass");
      assert.match(result.stdout, says);
      assert.doesNotMatch(result.stdout, /Stop: page/);
    }
    assert.ok(!fs.existsSync(path.join(root, ".uca", "private", "next.md")));
    assert.match(run(args, root).stdout, /Cap: 3 check rounds/, "the cap still ends it");
  }
});

test("three rounds in a row with a failure is the cap: the fourth does not run, each failure is in next.md, and an hour or a pass starts over", () => {
  const { countRound, roundsFailed, ROUND_CAP } = require(SCRIPT);
  assert.equal(ROUND_CAP, 3);
  const root = folder({ "index.html": "<!doctype html><title>t</title><p>hi</p>" });
  const page = [{ name: "page", status: "FAIL", detail: "a", lines: [] }];
  const tests = [{ name: "tests", status: "FAIL", detail: "b", lines: [] }];
  const t0 = 1_000_000;
  assert.equal(countRound(root, page, "2026-12-14", t0), 1);
  assert.equal(countRound(root, tests, "2026-12-14", t0 + 1000), 2, "different checks failing still count");
  assert.equal(countRound(root, tests, "2026-12-14", t0 + 2000), 3);
  assert.match(fs.readFileSync(path.join(root, ".uca", "private", "next.md"), "utf8"), /tests: still failing after 3 check rounds: b/);
  assert.match(render(tests, [], 3), /Cap: 3 check rounds in a row had a failure[\s\S]*report each one under Still unknown/);
  assert.equal(roundsFailed(root, t0 + 3000), 3);
  assert.equal(roundsFailed(root, t0 + 2000 + 61 * 60 * 1000), 0, "an hour later the count starts over");
  assert.equal(countRound(root, [{ name: "tests", status: "PASS", detail: "", lines: [] }], "2026-12-14", t0 + 4000), 0, "a passing round starts over");
  countRound(root, page, "2026-12-14", Date.now());
  countRound(root, page, "2026-12-14", Date.now());
  countRound(root, page, "2026-12-14", Date.now());
  const capped = run([], root);
  assert.equal(capped.status, 1);
  assert.match(capped.stdout, /^Not run\. Cap:/);
});

// v0.4 run proof (23 Dec 2026): a text check cannot prove a check ran, so uca-check leaves the record itself.
const PLAN = "## Decided\nR1 add one\nR2 show the total\n## Open\n## Evidence\n## Next\n";
const runsOf = (root) => fs.readFileSync(path.join(root, ".uca", "chain", "runs.md"), "utf8");

test("steps under a # R2 line belong to R2; an R with no expect line proves nothing", () => {
  const { requirementResults, failedStepLines } = require(SCRIPT);
  const steps = "open /\n# R1 add\nclick #add\nexpect text 1\n# R2, R3: total\nexpect text #total 5\n# a plain comment\nexpect visible #x\n# R4\nclick #y\n";
  assert.deepEqual(requirementResults(steps, new Set([6])), { passed: ["R1"], failed: ["R2", "R3"], tagged: true });
  assert.deepEqual(requirementResults(steps, new Set([8])).failed, ["R2", "R3"], "a plain comment does not end R2");
  assert.deepEqual(requirementResults("click #a\nexpect text 1\n", new Set()), { passed: [], failed: [], tagged: false });
  assert.deepEqual([...failedStepLines("ok    line 2: click\nFAIL  line 6: expect text (x)\nAlso failing, lines: 8, 12\n")], [6, 8, 12]);
});

test("a round is recorded in runs.md only when the project has a saved plan", () => {
  const none = folder({ "package.json": JSON.stringify({ scripts: { test: "node -e \"process.exit(0)\"" } }) });
  run([], none);
  assert.equal(fs.existsSync(path.join(none, ".uca", "chain")), false);
  const root = folder({ ".uca/chain/plan.md": PLAN });
  run(["--test", "node -e \"process.exit(0)\""], root);
  run(["--test", "node -e \"process.exit(3)\""], root);
  const lines = runsOf(root).split("\n").filter((line) => line.startsWith("- "));
  assert.equal(lines.length, 2, "older rounds stay");
  assert.match(lines[0], /\| tests \| PASS \|/);
  assert.match(lines[1], /\| tests \| FAIL \|/);
});

test("with a browser, runs.md names the R that passed and the R that failed; with none, it says NOT RUN", () => {
  const page = '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><button id="add" onclick="n.textContent=1">Add</button><p id="n">0</p><p id="total">0</p></body></html>';
  const root = folder({ ".uca/chain/plan.md": PLAN, "index.html": page, "steps.txt": "# R1\nclick #add\nexpect text #n 1\n# R2\nexpect text #total 5\n" });
  run(["--page", "index.html", "--steps", "steps.txt"], root);
  const line = runsOf(root).split("\n").find((item) => item.includes("| page |"));
  if (/NOT RUN/.test(line)) return assert.match(line, /\| page \| NOT RUN \| {2}\| {2}\|/);
  assert.match(line, /\| page \| FAIL \| R1 \| R2 \|/);
});

test("--page /path finds the port, and an app that will not stop does not hang the round", { skip: process.platform === "win32" && "signals" }, () => {
  const server = 'process.on("SIGTERM", () => {}); require("http").createServer((q, r) => r.end("<p>hi</p>")).listen(0, function () { console.log("on http://localhost:" + this.address().port); });';
  const root = folder({ "server.js": server });
  const started = Date.now();
  const result = run(["--start", "node server.js", "--page", "/owner"], root);
  assert.match(result.stdout, /PASS start: node server\.js, http:\/\/localhost:\d+\/owner answers/);
  assert.ok(Date.now() - started < 60000);
  assert.match(run(["--start", "node -e \"setTimeout(() => {}, 1000)\"", "--page", "/"], root).stdout, /no port seen: give the full address/);
});

test("type accepts a selector with spaces: the shortest one that names a field", () => {
  const page = '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><form id="f"><input name="who" aria-label="who" placeholder="Your name" oninput="o.textContent=this.value"></form><p id="o"></p></body></html>';
  const root = folder({ "index.html": page, ".uca/chain/plan.md": PLAN, "s.txt": '# R1\ntype #f input Asha Rao\nexpect text #o Asha Rao\n# R2\ntype [placeholder="Your name"] Maya K\nexpect text #o Maya K\n' });
  const out = run(["--page", "index.html", "--steps", "s.txt"], root).stdout;
  if (/static|NOT RUN/i.test(runsOf(root))) return;
  assert.match(out, /PASS page/);
  assert.match(runsOf(root), /\| R1 R2 \|/);
});

// 23 Dec 2026, Haiku on Windows: cmd.exe has no ";", so rm took the rest of the start command as file names and
// deleted the user's server.js. Nothing in front of the command reaches a shell now, on any system.
test("a start command clears only .uca-workspace, and never passes the rest of the line to rm", () => {
  const { prepareCommand, clearFiles } = require(SCRIPT);
  const root = folder({ "server.js": "x", ".uca-workspace/check.db": "x", ".uca-workspace/check.db-wal": "x", ".uca-workspace/steps.txt": "x" });
  for (const platform of ["win32", "linux", "darwin"]) {
    const line = 'rm -f .uca-workspace/check.db*; OWNER_PASSWORD="a b" DB_PATH=.uca-workspace/check.db PORT=3000 node server.js';
    const ready = prepareCommand(line, root, platform);
    assert.equal(ready.command, "node server.js", platform);
    assert.deepEqual(ready.env, { OWNER_PASSWORD: "a b", DB_PATH: ".uca-workspace/check.db", PORT: "3000" });
    for (const bad of ["rm -f server.js; node x.js", "rm -rf .uca-workspace/../server.js; node x.js", "rm -rf .uca-workspace; node x.js", "rm -f $HOME/x; node x.js", "node a.js && rm -f server.js", "del server.js & node x.js", "rm -f .uca-workspace/check.db node server.js"]) assert.throws(() => prepareCommand(bad, root, platform), /Not run/, `${platform}: ${bad}`);
    assert.equal(prepareCommand('node -e "a; b"', root, platform).command, 'node -e "a; b"', "a quoted ; is the program's own");
    assert.equal(prepareCommand("npm start", root, platform).command, "npm start");
  }
  assert.throws(() => prepareCommand("npm run seed; node server.js", root, "win32"), /Windows cannot run/);
  clearFiles(prepareCommand("rm -f .uca-workspace/check.db*; node server.js", root).remove);
  fs.mkdirSync(path.join(root, ".uca-workspace", "check-data"), { recursive: true });
  fs.writeFileSync(path.join(root, ".uca-workspace", "check-data", "db.json"), "[]");
  const plain = prepareCommand("rm -f .uca-workspace/check-data; node server.js", root);
  clearFiles(plain.remove, plain.folders);
  assert.ok(fs.existsSync(path.join(root, ".uca-workspace", "check-data", "db.json")), "a folder goes only with -r");
  const whole = prepareCommand("rm -rf .uca-workspace/check-data; node server.js", root);
  clearFiles(whole.remove, whole.folders);
  assert.ok(!fs.existsSync(path.join(root, ".uca-workspace", "check-data")), "the old test data is gone");
  assert.deepEqual(fs.readdirSync(path.join(root, ".uca-workspace")), ["steps.txt"]);
  assert.ok(fs.existsSync(path.join(root, "server.js")));
  assert.equal(run(["--start", "rm -f server.js; node server.js", "--page", "http://localhost:3999/"], root).status, 2);
  assert.ok(fs.existsSync(path.join(root, "server.js")));
});

test("settings in front of a test command reach it", () => {
  const root = folder({ "t.js": "process.exit(process.env.A === 'b c' ? 0 : 1)" });
  assert.match(run(["--test", 'A="b c" node t.js'], root).stdout, /PASS tests/);
});

test("a round with fewer failing steps is progress and does not stop the check; the same count does, and the cap still holds", () => {
  const { countRound, roundsFailed, ROUND_CAP } = require(SCRIPT);
  const root = folder({});
  const page = (failures) => [{ name: "page", status: "FAIL", detail: "x", lines: [], failures }];
  assert.deepEqual(recordRound(root, page(32)), []);
  assert.deepEqual(recordRound(root, page(3)), [], "32 to 3 is progress");
  assert.deepEqual(recordRound(root, page(3)), ["page"], "3 to 3 is not");
  for (let round = 0; round < 3; round += 1) countRound(root, page(9 - round));
  assert.ok(roundsFailed(root) >= ROUND_CAP);
});

test("a page address given as --ui, or changed by Git Bash as --page, never leaves the project", () => {
  const root = folder({ "public/index.html": "<p>hi</p>" });
  assert.equal(uiTarget("public", root, root), path.join(root, "public"));
  assert.equal(uiTarget(".", root, root), root);
  assert.equal(uiTarget(null, root, root), root);
  for (const item of ["/", "/owner", ".."]) assert.equal(uiTarget(item, root, root), root, item);
  const page = (value) => parseArgs(["--start", "node server.js", "--page", value]).page;
  assert.equal(page("C:/Program Files/Git/owner"), "/owner");
  assert.equal(page("C:/Program Files/Git/"), "/");
  assert.equal(page("/owner"), "/owner");
  assert.equal(page("http://localhost:3000/Git/x"), "http://localhost:3000/Git/x");
  assert.equal(parseArgs(["--page", "C:/work/Git/index.html"]).page, "C:/work/Git/index.html", "with no --start a page can be a file");
});

test("a steps file that is refused says why, and is not one of the two failed rounds", () => {
  const root = folder({ "index.html": "<!doctype html><html lang=\"en\"><title>x</title><p>hi</p></html>", "steps.txt": "expect text hi\n".repeat(151) });
  for (let round = 0; round < 2; round += 1) {
    const result = run(["--steps", "steps.txt"], root);
    assert.match(result.stdout, /FAIL page: NOT RUN, the app is not at fault\. Steps file: at most 150 steps, got 151/);
    assert.doesNotMatch(result.stdout, /failed in two rounds/);
  }
});

// 26 Dec 2026, v0.4.1: a Haiku build gave --page the folder "public". The address test threw, the app stayed up and
// this command never ended; the model polled it for ten minutes.
test("a --page that is a file, a folder or a bare port is read as an address, and the round ends", () => {
  const page = (value) => parseArgs(["--start", "node server.js", "--page", value]).page;
  assert.deepEqual(["public", "public/index.html", "public/owner.html", "localhost:3000/owner", ":3000", "3000/owner"].map(page), ["/", "/", "/owner.html", "http://localhost:3000/owner", "http://localhost:3000", "http://localhost:3000/owner"]);
});

test("a test command that never ends is stopped with everything it started, and the round goes on", () => {
  const root = folder({ "hang.js": "const c = require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' }); require('fs').writeFileSync('pid', String(c.pid)); setInterval(() => {}, 1000);" });
  const started = Date.now();
  const result = run(["--test", "node hang.js", "--limit", "2"], root);
  assert.match(result.stdout, /FAIL tests: node hang\.js did not end in 2 s and was stopped: close the server and timers/);
  assert.ok(Date.now() - started < 20000);
  // A stopped program keeps its number until the system clears it away, so look for a few seconds.
  const pid = Number(fs.readFileSync(path.join(root, "pid"), "utf8"));
  const alive = () => { try { return process.kill(pid, 0); } catch { return false; } };
  for (const until = Date.now() + 5000; alive() && Date.now() < until;) spawnSync(process.execPath, ["-e", ""]);
  assert.equal(alive(), false, "its child is gone too");
});

test("tests that pass but leave a program holding their output do not keep the round open", () => {
  const root = folder({ "t.js": "require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'inherit' }).unref();" });
  const started = Date.now();
  assert.match(run(["--test", "node t.js"], root).stdout, /PASS tests/);
  assert.ok(Date.now() - started < 15000);
});

test("a wrong steps file is named before the app starts, with every wrong line at once", () => {
  const root = folder({ "server.js": "require('fs').writeFileSync('started', '1')", "s.txt": "# R1\nhover #a\nupload #file nope.csv\nclick #a\n" });
  const out = run(["--start", "node server.js", "--page", "/", "--steps", "s.txt"], root).stdout;
  assert.match(out, /FAIL page: NOT RUN, the app is not at fault\. Steps file: not a step: line 2: hover #a/);
  assert.match(out, /line 3: no such file to upload: nope\.csv/);
  assert.equal(fs.existsSync(path.join(root, "started")), false);
  assert.match(run(["--start", "node server.js", "--page", "/", "--steps", "none.txt"], root).stdout, /no such steps file: none\.txt/);
});

test("steps that only look at the page pass, and the round says they prove little", () => {
  const root = folder({ "index.html": '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><p>hi</p></body></html>', "s.txt": "expect text hi\n" });
  const out = run(["--page", "index.html", "--steps", "s.txt"], root).stdout;
  if (/could not be opened|static/i.test(out)) return;
  assert.match(out, /PASS page[\s\S]*the steps only look at the page: nothing is clicked, typed or uploaded/);
});

// 27 Dec 2026: a README said "node --env-file=.env server.js", which stops on a first start; the round had set everything itself.
test("at the finish the README's own start command runs once with no settings and no data", async () => {
  const { firstStart, readmeStart } = require(SCRIPT);
  const server = 'if (process.env.NEED && !process.env.OWNER_PASSWORD) { console.error("Set OWNER_PASSWORD first"); process.exit(1); }\nif (require("node:fs").existsSync("shop.db")) { console.error("old data"); process.exit(1); }\nrequire("node:http").createServer((q, a) => a.end("hi")).listen(process.env.PORT || 3000);\n';
  const app = (readme, extra = {}) => folder({ "server.js": server, "README.md": readme, "shop.db": "x", ".env": "OWNER_PASSWORD=mine\n", "node_modules/keep/index.js": "1", ...extra });
  const start = "PORT=3000 OWNER_PASSWORD=test-1 node server.js";

  const good = app("# Shop\nRun it:\n```\nnpm install\nnode server.js   # then open the page\n```\n");
  assert.equal(readmeStart(good), "node server.js");
  const passed = await firstStart(good, start);
  assert.equal(passed.status, "PASS", JSON.stringify(passed));
  assert.ok(fs.existsSync(path.join(good, "node_modules", "keep", "index.js")), "the app's own packages are only linked, never removed");
  assert.ok(fs.existsSync(path.join(good, "shop.db")) && fs.existsSync(path.join(good, ".env")));

  const needsFile = await firstStart(app("```\nnode --env-file=.env server.js\n```\n"), start);
  assert.equal(needsFile.status, "FAIL");
  assert.match(needsFile.detail, /"node --env-file=\.env server\.js", as the README says, stops on a first start.*--env-file-if-exists=\.env/);
  assert.match(needsFile.lines.join("\n"), /\.env/);

  // 28 Dec 2026: .env.example offered a password and a port, and no app read .env.
  const settings = { ".env.example": "# Port\nPORT=3000\nOWNER_PASSWORD=\n" };
  const unread = await firstStart(app("```\nnode server.js\n```\n", settings), start);
  assert.equal(unread.status, "FAIL");
  assert.match(unread.detail, /does not read \.env/);
  const reads = 'try { for (const line of require("node:fs").readFileSync(".env", "utf8").split("\\n")) { const [k, v] = line.split("="); if (v && !process.env[k]) process.env[k] = v; } } catch {}\n' + server;
  const read = await firstStart(app("```\nnode server.js\n```\n", { ...settings, "server.js": reads }), start);
  assert.equal(read.status, "PASS", JSON.stringify(read));

  const needsPassword = await firstStart(app("No command here.", { "package.json": JSON.stringify({ scripts: { start: "NEED=1 node server.js" } }) }), start);
  if (process.platform !== "win32") {
    assert.equal(needsPassword.status, "FAIL");
    assert.match(needsPassword.lines.join("\n"), /Set OWNER_PASSWORD first/);
  }
  assert.equal(await firstStart(folder({ "README.md": "```\nnpm test\nnode --test\n```\n" }), start), null, "no start command: nothing to try");
  assert.equal(readmeStart(folder({ "README.md": "```\nnode server.js; rm -rf x\n```\n" })), null, "one plain command only");
  assert.deepEqual(fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith("uca-first-start-") && fs.statSync(path.join(os.tmpdir(), name)).mtimeMs > Date.now() - 20000 && fs.existsSync(path.join(os.tmpdir(), name, "shop.db"))), [], "data is not copied");
});

test("a requirement added to the plan starts the count of failed rounds again; other plan edits do not", () => {
  const { countRound, roundsFailed } = require(SCRIPT);
  const plan = (text) => `## Decided\nR1 students book a class\n${text}## Open\n## Evidence\n## Next\n`;
  const root = folder({ ".uca/chain/plan.md": plan("") });
  const fail = [{ name: "page", status: "FAIL", detail: "x", lines: [] }];
  for (let round = 0; round < 3; round += 1) countRound(root, fail);
  assert.equal(roundsFailed(root), 3);
  fs.writeFileSync(path.join(root, ".uca", "chain", "plan.md"), plan("Note: tried twice\n"));
  assert.equal(roundsFailed(root), 3, "an edit that adds no requirement keeps the cap");
  fs.writeFileSync(path.join(root, ".uca", "chain", "plan.md"), plan("R2 (changed) a full class has a waitlist\n"));
  assert.equal(roundsFailed(root), 0);
  countRound(root, fail);
  assert.equal(roundsFailed(root), 1);
});

test("a failed page check names the script error first and adds what the app printed", () => {
  const root = folder({
    "server.js": 'require("http").createServer((q, s) => { if (q.url === "/api") { console.error("TypeError: rows is not iterable"); s.statusCode = 500; return s.end(); } s.setHeader("content-type", "text/html"); s.end(\'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><h1>Hi</h1><script>fetch("/api")</script></body></html>\'); }).listen(process.env.PORT);\n',
    "steps.txt": "click #a\nexpect text Never\n"
  });
  const { port } = { port: 20000 + (process.pid % 20000) };
  const result = run(["--start", `PORT=${port} node server.js`, "--page", "/", "--steps", "steps.txt"], root);
  if (/no browser|could not be opened/.test(result.stdout)) return;
  assert.match(result.stdout, /FAIL page: no (page|console) errors/);
  assert.match(result.stdout, /the app printed: TypeError: rows is not iterable/);
});

// 29 Dec 2026: a build whose test needed the running app lost two rounds to "fetch failed", never used --finish, and went
// out with a request that stops its server.
test("a test that needs the running app runs again with it, and the last round is attacked without --finish", (t) => {
  const server = (safe) => `const http = require("node:http");
http.createServer((req, res) => {
  ${safe ? 'if (!/^\\/\\w*$/.test(req.url)) { res.writeHead(400); return res.end(); }' : ""}
  new URL(req.url, "http://localhost");
  res.writeHead(200, { "content-type": "text/html" }); res.end('<!doctype html><html lang="en"><title>x</title><h1>Hello</h1><button onclick="this.textContent=1">Go</button></html>');
}).listen(process.env.PORT);`;
  const at = (port, safe, plan) => {
    const root = folder({ "server.js": server(safe), "api.cjs": `fetch("http://localhost:${port}/").then((answer) => process.exit(answer.ok ? 0 : 1));`, "steps.txt": "# R1\nexpect text Hello\nclick button\n", ".uca/chain/plan.md": `## Decided\n${plan}## Open\n## Evidence\n## Next\n` });
    return run(["--start", `PORT=${port} node server.js`, "--page", "/", "--test", "node api.cjs", "--steps", "steps.txt"], root).stdout;
  };
  const open = at(4951, false, "R1 it says hello\n");
  if (/static checks only|could not be opened|LAYOUT ONLY/.test(open)) return t.skip("no browser here");
  assert.match(open, /PASS tests: node api\.cjs \(it needs the running app/);
  assert.match(open, /FAIL attack: .*\n.*one request stops the server/);
  const clean = at(4952, true, "R1 it says hello\n");
  assert.match(clean, /PASS attack/);
  assert.doesNotMatch(clean, /uca-security/, "no login and no AI: nothing to offer");
  assert.doesNotMatch(at(4953, false, "R1 it says hello\nR2 it says bye\n"), /attack:/, "not before every requirement has passed");
});

// 29 Dec 2026: three of three scoreboards for a projector were checked at phone and laptop width only.
test("a plan with a big screen needs a step that looks at it at that size, before the round that proves everything", () => {
  const page = '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><h1>Hi</h1><button>b</button></body></html>';
  const round = (plan, steps, more = []) => run(["--page", "index.html", "--steps", "s.txt", ...more], folder({ "index.html": page, "s.txt": steps, ".uca/chain/plan.md": `## Decided\n- R1 scores\n- R2 ${plan}\n## Open\n## Evidence\n- "on the big screen"\n## Next\n` })).stdout;
  const all = "# R1\nclick button\n# R2\nexpect text Hi\n";
  assert.match(round("the big screen shows the ranking", all), /NOT RUN, the app is not at fault\. Steps file: the plan names a big screen \("big screen"\).*expect fits/);
  for (const [plan, steps] of [["the big screen shows the ranking", `${all}expect fits\n`], ["the big screen shows the ranking", "# R1\nclick button\nexpect text Hi\n"], ["works on phones and big screens", all], ["a list of TV shows to watch", all], ["a list. Not planned: a big screen", all]]) {
    assert.doesNotMatch(round(plan, steps), /names a big screen/, `${plan} / ${steps}`);
  }
});

// 1 January 2027: one needless repair turned 1 failed step into 35, and "failed in two rounds" ended the build there.
test("a round far worse than the one before asks for the last edit back, once, instead of a stop", () => {
  const root = folder({});
  const page = (failures) => [{ name: "page", status: "FAIL", detail: "x", lines: [], failures }];
  recordRound(root, page(1));
  const broke = page(35);
  const stopped = recordRound(root, broke);
  assert.deepEqual(stopped, []);
  assert.match(render(broke, stopped, 2), /WORSE THAN THE ROUND BEFORE: 1 failed then, 35 now/);
  assert.deepEqual(recordRound(root, page(1)), ["page"], "back at the first failure: that one did not move");
  const again = folder({});
  for (const count of [1, 35]) recordRound(again, page(count));
  assert.deepEqual(recordRound(again, page(40)), ["page"], "only once");
  const close = folder({});
  recordRound(close, page(3));
  assert.deepEqual(recordRound(close, page(4)), ["page"], "one more failed step is the same trouble");
});

test("a changed or added wish anywhere in the plan starts the count of failed rounds again", () => {
  const { countRound, roundsFailed } = require(SCRIPT);
  const plan = (more) => `## Decided\n- R1 notes\n- R2 a list of notes\n${more}`;
  for (const more of ["\n## Part 2 - R2 (changed)\n- notes get a kind\n", "\n## Part 2\n- R3 notes get a kind\n"]) {
    const root = folder({ ".uca/chain/plan.md": plan("") });
    const fail = [{ name: "page", status: "FAIL", detail: "", lines: [], failures: 1 }];
    for (let round = 0; round < 3; round += 1) countRound(root, fail);
    assert.equal(roundsFailed(root), 3);
    fs.writeFileSync(path.join(root, ".uca/chain/plan.md"), plan("- Check: the phone too\n"));
    assert.equal(roundsFailed(root), 3, "another sentence is not a new wish");
    fs.writeFileSync(path.join(root, ".uca/chain/plan.md"), plan(more));
    assert.equal(roundsFailed(root), 0, more);
  }
});

test("Node's own test files run without a package.json; other files and a package.json without a test do not", () => {
  const own = 'require("node:test")("a", () => {});\n';
  assert.match(run([], folder({ "test/a.test.js": own })).stdout, /PASS tests: node --test/);
  // Inside a test run Node skips a second one and calls it passed, so this one runs as if started by hand.
  const { NODE_TEST_CONTEXT: _inside, ...env } = process.env;
  const broken = folder({ "a.test.cjs": 'require("node:test")("a", () => { throw new Error("no"); });\n' });
  assert.match(spawnSync(process.execPath, [SCRIPT], { cwd: broken, encoding: "utf8", env }).stdout, /FAIL tests/);
  assert.doesNotMatch(run([], folder({ "test/a.test.js": "describe('a', () => {});\n" })).stdout, /(PASS|FAIL) tests/);
  assert.doesNotMatch(run([], folder({ "package.json": "{}", "test/a.test.js": own })).stdout, /(PASS|FAIL) tests/);
});
