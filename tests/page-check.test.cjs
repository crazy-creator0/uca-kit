"use strict";

// The bundled page check: steps are parsed strictly, only local pages are opened, a missing browser falls back to
// static checks that say nothing was run, and (where Playwright and a browser exist) a known focus bug is caught.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { main, parseSteps, resolveTarget, staticChecks } = require("../scripts/uca-page-check.cjs");

const GAME = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head>
<body><h1>Score: <span id="score">0</span></h1>
<button id="pause">Pause</button> <button id="restart">Restart</button>
<p id="state">running</p>
<script>
document.getElementById("pause").onclick=()=>{state.textContent=state.textContent==="running"?"paused":"running"};
document.getElementById("restart").onclick=()=>{score.textContent="0";state.textContent="running"};
document.addEventListener("keydown",e=>{if(e.key==="ArrowUp")score.textContent=String(+score.textContent+1)});
</script></body></html>`;

// The steps a user of a game would take: score, pause, then press Space expecting it to stay paused.
const STEPS = "# user steps\npress ArrowUp\nexpect text Score: 1\nclick #pause\nexpect text paused\npress Space\nexpect text paused\n";

function project() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-page-check-"));
  fs.writeFileSync(path.join(dir, "game.html"), GAME);
  fs.writeFileSync(path.join(dir, "steps.txt"), STEPS);
  return dir;
}

async function run(args, cwd, env = {}) {
  const saved = {};
  for (const [key, value] of Object.entries(env)) { saved[key] = process.env[key]; process.env[key] = value; }
  const out = [];
  const err = [];
  try {
    const code = await main(args, { out: (text) => out.push(text), err: (text) => err.push(text), cwd });
    return { code, out: out.join("\n"), err: err.join("\n") };
  } finally {
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
}

function browserAvailable() {
  try {
    require.resolve("playwright");
    return true;
  } catch {
    return false;
  }
}

test("steps are parsed strictly: every kind, comments skipped, unknown lines and long waits refused", () => {
  const { steps, errors } = parseSteps("# c\nclick #a\ntype #name Ada Lovelace\npress Enter\nwait 200\nexpect text Saved\nexpect visible .row\nexpect count li 3\nexpect focus #name\n");
  assert.deepEqual(errors, []);
  assert.deepEqual(steps.map((step) => step.kind), ["click", "type", "press", "wait", "expect-text", "expect-visible", "expect-count", "expect-focus"]);
  assert.equal(steps[1].text, "Ada Lovelace");
  assert.equal(steps[6].count, 3);
  const bad = parseSteps("clik #a\nwait 9000\nexpect txt #b c\n");
  assert.equal(bad.errors.length, 2);
  assert.match(bad.errors[0], /line 2: wait is at most 2000 ms/);
  // Every unknown line is named in one error, followed by every accepted form.
  assert.match(bad.errors[1], /^not a step: line 1: clik #a; line 3: expect txt #b c\. Accepted lines:/);
  for (const form of ["click <selector>", "type <selector> <text>", "press <key>", "wait <ms", "expect text <text>", "expect text <selector> <text>", "expect visible <selector>", "expect count <selector> <n>", "expect focus <selector>"]) {
    assert.ok(bad.errors[1].includes(form), form);
  }
});

test("expect text takes an element first when the first word is a selector; plain words still mean the whole page", () => {
  const { steps, errors } = parseSteps("expect text #score 00\nexpect text .status Game Over\nexpect text [data-role=title] Hi\nexpect text Score: 1\nexpect text Game Over\n");
  assert.deepEqual(errors, []);
  assert.deepEqual(steps.map(({ kind, selector, text }) => [kind, selector, text]), [
    ["expect-text-in", "#score", "00"],
    ["expect-text-in", ".status", "Game Over"],
    ["expect-text-in", "[data-role=title]", "Hi"],
    ["expect-text", undefined, "Score: 1"],
    ["expect-text", undefined, "Game Over"]
  ]);
});

test("the steps Big Pickle wrote on 26 Nov parse with no error, and its text checks name their element", () => {
  const text = fs.readFileSync(path.join(__dirname, "fixtures", "page-check", "snake-steps-2026-11-26.txt"), "utf8");
  const { steps, errors } = parseSteps(text);
  assert.deepEqual(errors, []);
  assert.equal(steps.length, 16);
  const inElement = steps.filter((step) => step.kind === "expect-text-in");
  assert.deepEqual(inElement.map((step) => `${step.selector} ${step.text}`), ["#score 00", "#pauseBtn Resume", "#pauseBtn Pause", "#score 00", "#overlayTitle Game Over"]);
  assert.equal(steps.filter((step) => step.kind === "expect-text").length, 0);
});

test("only local pages are opened: a live site, another scheme or a missing file is refused", async () => {
  const dir = project();
  assert.equal(resolveTarget("http://localhost:5173/app").file, null);
  assert.equal(resolveTarget("http://127.0.0.1:8080/").file, null);
  assert.throws(() => resolveTarget("https://example.com/"), /Only local pages/);
  assert.throws(() => resolveTarget("ftp://localhost/x"), /Only http, https or a file path/);
  assert.throws(() => resolveTarget("missing.html", dir), /No such file/);
  fs.writeFileSync(path.join(dir, "notes.txt"), "x");
  assert.throws(() => resolveTarget("notes.txt", dir), /must be an \.html page/);
  const refused = await run(["https://example.com/"], dir);
  assert.equal(refused.code, 2);
});

test("without a browser it runs static checks, says the steps were not run, and never claims a pass", async () => {
  const dir = project();
  const result = await run(["game.html", "--steps", "steps.txt"], dir, { UCA_PAGE_CHECK_NO_BROWSER: "1" });
  assert.equal(result.code, 0);
  assert.match(result.out, /static checks only: no browser/);
  assert.match(result.out, /6 step\(s\) not run/);
  assert.match(result.out, /STATIC ONLY \(nothing was run in a browser\)/);
  assert.doesNotMatch(result.out, /^PASSED/m);
});

test("static checks can fail: a missing lang, viewport, alt or label is caught", () => {
  const { results } = staticChecks("<html><body><img src=a.png><input id=q></body></html>");
  assert.deepEqual(results.map((item) => item.ok), [false, false, false, false]);
  const good = staticChecks('<html lang="en"><meta name="viewport" content="x"><img src=a alt=""><label for="q">Q</label><input id="q"></html>');
  assert.deepEqual(good.results.map((item) => item.ok), [true, true, true, true]);
});

test("in a browser it catches a pause button that Space presses again, and reports focus", { skip: !browserAvailable() && "Playwright is not installed here" }, async (t) => {
  const dir = project();
  const result = await run(["game.html", "--steps", "steps.txt"], dir);
  if (result.code === 3 || /no browser/.test(result.out)) return t.skip("no browser could start");
  assert.equal(result.code, 1);
  assert.match(result.out, /keyboard focus stays on #pause: Space or Enter will press it again/);
  assert.match(result.out, /FAIL\s+line 7: expect text "paused" \(not on the page\)/);
  assert.match(result.out, /FAILED: \d+ passed, 1 failed/);
  // The same page with focus moved off the button passes.
  fs.writeFileSync(path.join(dir, "game.html"), GAME.replace('state.textContent==="running"?"paused":"running"};', 'state.textContent==="running"?"paused":"running";document.activeElement.blur()};'));
  const fixed = await run(["game.html", "--steps", "steps.txt"], dir);
  assert.equal(fixed.code, 0, fixed.out);
  assert.match(fixed.out, /PASSED: \d+ passed, 0 failed, 0 note\(s\)\./);
});

test("in a browser, expect text <selector> <text> checks that element, names a missing one, and shows a short text on failure", { skip: !browserAvailable() && "Playwright is not installed here" }, async (t) => {
  const dir = project();
  fs.writeFileSync(path.join(dir, "game.html"), GAME.replace("<p id=\"state\">", "<p id=\"state\" style=\"text-transform:uppercase\">"));
  fs.writeFileSync(path.join(dir, "steps.txt"), "press ArrowUp\nexpect text #score 1\nexpect text #state running\nexpect text #score 5\nexpect text #nothing 1\nexpect text #state 1\nexpect text RUNNING\n");
  const result = await run(["game.html", "--steps", "steps.txt"], dir);
  if (result.code === 3 || /no browser/.test(result.out)) return t.skip("no browser could start");
  assert.equal(result.code, 1);
  assert.doesNotMatch(result.out, /FAIL\s+line 2/);
  assert.doesNotMatch(result.out, /FAIL\s+line 3/);
  assert.match(result.out, /FAIL\s+line 4: expect text #score "5" \(#score shows "1"\)/);
  assert.match(result.out, /FAIL\s+line 5: expect text #nothing "1" \(nothing matches; the page has /);
  // "1" is on the page (the score) but not in #state: the element form does not fall back to the whole page.
  assert.match(result.out, /FAIL\s+line 6: expect text #state "1" \(#state shows "RUNNING"\)/);
  // CSS shows "running" as RUNNING: both text forms pass and say the letter case differs.
  assert.match(result.out, /ok\s+line 3: expect text #state "running" \(on screen in other letter case, as CSS can show it\)/);
  assert.match(result.out, /ok\s+line 7: expect text "RUNNING"/);
  assert.match(result.out, /FAILED: \d+ passed, 3 failed/);
});

test("without a browser, a selector in expect text is checked against the HTML ids", async () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, "steps.txt"), "expect text #score 0\nexpect text #missing 0\n");
  const result = await run(["game.html", "--steps", "steps.txt"], dir, { UCA_PAGE_CHECK_NO_BROWSER: "1" });
  assert.equal(result.code, 1);
  assert.match(result.out, /ok\s+line 1: #score exists in the HTML \(not run\)/);
  assert.match(result.out, /FAIL\s+line 2: #missing exists in the HTML \(not run\) \(no element with that id\)/);
});

test("the user check points to the page check, and standard and full install it; the model still writes the steps", () => {
  const root = path.join(__dirname, "..");
  const check = fs.readFileSync(path.join(root, ".agents/skills/testing-and-code-review/parts/user-check.md"), "utf8");
  assert.match(check, /run `node scripts\/uca-page-check\.cjs <page> --steps <file>` with the plan's steps file in `\.uca-workspace\/`/);
  assert.match(check, /Write a script only for what the steps cannot express\./);
  const tiers = JSON.parse(fs.readFileSync(path.join(root, ".agents/tiers.json"), "utf8"));
  for (const tier of ["standard", "full"]) assert.ok(tiers[tier].include.includes("scripts/uca-page-check.cjs"), tier);
  assert.ok(!tiers.lite.include.includes("scripts/uca-page-check.cjs"), "lite ships no workflows or testing skill");
});

// 0.3.13: without Playwright, an installed Chrome, Edge or Chromium runs the same steps.
const { browserCandidates, findBrowser, keyDefinition } = require("../scripts/uca-page-check.cjs");
const { spawn } = require("node:child_process");

test("the browser finder looks where Chrome, Edge and Chromium install on each system, UCA_BROWSER first", () => {
  const windows = browserCandidates("win32", { PROGRAMFILES: "C:\\Program Files", "PROGRAMFILES(X86)": "C:\\Program Files (x86)", LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" });
  assert.ok(windows.some((item) => item.file === "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" && item.name === "installed Chrome"));
  assert.ok(windows.some((item) => item.file === "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" && item.name === "installed Edge"));
  const mac = browserCandidates("darwin", { HOME: "/Users/u" });
  assert.ok(mac.some((item) => item.file === "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"));
  assert.ok(mac.some((item) => item.file === "/Users/u/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"));
  const linux = browserCandidates("linux", { PATH: "/usr/bin:/usr/local/bin" });
  assert.ok(linux.some((item) => item.file === path.join("/usr/bin", "chromium-browser")));
  assert.equal(browserCandidates("linux", { UCA_BROWSER: "/opt/b/chrome", PATH: "" })[0].file, "/opt/b/chrome");
  // Chrome wins over Edge when both are there; nothing found is null.
  const both = new Set(["C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Users\\u\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe"]);
  assert.equal(findBrowser("win32", { PROGRAMFILES: "C:\\Program Files", LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" }, (file) => both.has(file)).name, "installed Chrome");
  assert.equal(findBrowser("win32", {}, () => false), null);
});

test("keys are pressed with the names Playwright uses", () => {
  assert.deepEqual(keyDefinition("Enter"), { key: "Enter", code: "Enter", keyCode: 13, text: "\r" });
  assert.deepEqual(keyDefinition("Space"), { key: " ", code: "Space", keyCode: 32, text: " " });
  assert.equal(keyDefinition("a").code, "KeyA");
  assert.equal(keyDefinition("7").code, "Digit7");
  assert.equal(keyDefinition("F5").keyCode, 116);
  assert.throws(() => keyDefinition("Hyper"), /unknown key/);
});

test("a steps file saved by a Windows editor (a byte-order mark and CRLF lines) parses", () => {
  const { steps, errors } = parseSteps("\uFEFFclick #b\r\nexpect text Done\r\n");
  assert.deepEqual(errors, []);
  assert.deepEqual(steps.map((step) => step.kind), ["click", "expect-text"]);
});

test("with no browser at all, it tells the model not to write its own browser script", async () => {
  const dir = project();
  const result = await run(["game.html", "--steps", "steps.txt"], dir, { UCA_PAGE_CHECK_NO_BROWSER: "1" });
  assert.match(result.out, /Do not write your own browser script: list the steps under Still unknown/);
  const local = await run(["http://localhost:9/"], dir, { UCA_PAGE_CHECK_NO_BROWSER: "1" });
  assert.equal(local.code, 3);
  assert.match(local.err, /Do not write your own browser script/);
});

const installed = findBrowser();

async function bookingSite() {
  const child = spawn(process.execPath, [path.join(__dirname, "fixtures/page-check/booking-server.cjs")], { stdio: ["ignore", "pipe", "ignore"] });
  const port = await new Promise((resolve) => child.stdout.once("data", (chunk) => resolve(String(chunk).trim())));
  return { url: `http://127.0.0.1:${port}/`, stop: () => child.kill() };
}

// The result lines without the browser's name and without the wording of a timeout, which the two drivers say differently.
function verdicts(out) {
  return out.split("\n").filter((line) => !/^browser: /.test(line)).map((line) => line.replace(/\(.*Timeout 3000ms exceeded.*\)$/, "(timeout)"));
}

test("without Playwright an installed browser runs the steps: the focus bug is caught the same way", { skip: !installed && "no Chrome, Edge or Chromium here" }, async () => {
  const dir = project();
  const result = await run(["game.html", "--steps", "steps.txt"], dir, { UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" });
  assert.equal(result.code, 1, result.out + result.err);
  assert.match(result.out, /^browser: installed \w+ \(no Playwright\)$/m);
  assert.match(result.out, /keyboard focus stays on #pause: Space or Enter will press it again/);
  assert.match(result.out, /FAIL\s+line 7: expect text "paused" \(not on the page\)/);
  if (browserAvailable()) assert.deepEqual(verdicts(result.out), verdicts((await run(["game.html", "--steps", "steps.txt"], dir)).out));
});

// 1 January 2027: "open /#1" on the open page waited for a load that never comes, and a sound app was called broken.
test("an address that only moves within the open page opens, in both browsers' ways", { skip: !installed && "no Chrome, Edge or Chromium here" }, async () => {
  const html = '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><h1>Care book</h1><p id="at">list</p><script>const show=()=>{at.textContent=location.hash?"animal "+location.hash.slice(1):"list"};addEventListener("hashchange",show);show()</script></body></html>';
  const server = require("node:http").createServer((request, response) => response.writeHead(200, { "content-type": "text/html" }).end(html));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const dir = project();
  fs.writeFileSync(path.join(dir, "hash.txt"), "open /#1\nexpect text animal 1\nopen /#2\nexpect text animal 2\nopen /\nexpect text list\n");
  try {
    for (const env of [{ UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" }, ...(browserAvailable() ? [{}] : [])]) {
      const result = await run([`http://127.0.0.1:${server.address().port}/`, "--steps", "hash.txt"], dir, env);
      assert.doesNotMatch(result.out, /Timeout|^FAIL/m, result.out + result.err);
      assert.equal(result.code, 0, result.out + result.err);
    }
  } finally {
    server.close();
  }
});

test("without Playwright two devices, a prompt, a confirm and Playwright's text selectors work on a local site", { skip: !installed && "no Chrome, Edge or Chromium here" }, async () => {
  const steps = path.join(__dirname, "fixtures/page-check/booking-steps.txt");
  const outputs = [];
  for (const env of [{ UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" }, ...(browserAvailable() ? [{}] : [])]) {
    const site = await bookingSite();
    try {
      outputs.push(await run([site.url, "--steps", steps], process.cwd(), env));
    } finally {
      site.stop();
    }
  }
  const [result] = outputs;
  assert.equal(result.code, 1, result.out + result.err);
  // The one planted failure is the missing element; the bookings, the owner's view, the prompt answer and the keys pass.
  assert.deepEqual(result.out.split("\n").filter((line) => /^FAIL\s/.test(line)).map((line) => line.split(":")[0]), ["FAIL  line 20"]);
  assert.match(result.out, /note\s+after line 12, keyboard focus stays on #cancel/);
  assert.match(result.out, /FAILED: \d+ passed, 1 failed/);
  if (outputs[1]) assert.deepEqual(verdicts(result.out), verdicts(outputs[1].out), "Playwright and the installed browser agree");
});

test("without Playwright page errors, console errors and overflow are caught, and the browser profile is removed", { skip: !installed && "no Chrome, Edge or Chromium here" }, async () => {
  // Its own temp folder: other test files open browsers at the same time, and theirs were counted here (CI, 26 Dec).
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "uca-profile-"));
  const env = { UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1", TMPDIR: temp, TEMP: temp, TMP: temp };
  const site = await bookingSite();
  try {
    const boom = await run([`${site.url}#boom`, "--widths", "390"], process.cwd(), env);
    assert.match(boom.out, /FAIL\s+no page errors \(missingFn is not defined\)/);
    assert.match(boom.out, /FAIL\s+no console errors \(planted console error\)/);
    const wide = await run([`${site.url}#wide`, "--widths", "390"], process.cwd(), env);
    assert.match(wide.out, /FAIL\s+no horizontal overflow \(\d+px wider than the window\)/);
    assert.match(wide.out, /ok\s+no console errors/);
    // 9 Dec: a page wider than the window that cannot scroll sideways (overflow-x clip) is a note, not a failure.
    const clipped = await run([`${site.url}#clipped`, "--widths", "390"], process.cwd(), env);
    assert.match(clipped.out, /note\s+no sideways scroll, but \d+px of the page is cut off by overflow-x hidden or clip/);
    assert.doesNotMatch(clipped.out, /FAIL\s+no horizontal overflow/);
    // 9 Dec gate-4 run: text that arrives after a fetch failed the step, and the model then wrote its own browser
    // script. An expect line now looks again for up to 3 s; text that never comes still fails.
    const steps = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "uca-late-")), "steps.txt");
    fs.writeFileSync(steps, "expect text #msg Booked later\nexpect text Never shown\n");
    const late = await run([`${site.url}#late`, "--widths", "390", "--steps", steps], process.cwd(), env);
    assert.match(late.out, /ok\s+line 1: expect text #msg "Booked later"/);
    assert.match(late.out, /FAIL\s+line 2: expect text "Never shown"/);
    // 9 Dec: a request the app refuses on purpose (409) is a note; a missing file (404) still fails.
    const refused = await run([`${site.url}#refused`, "--widths", "390"], process.cwd(), env);
    assert.match(refused.out, /ok\s+no console errors/);
    assert.match(refused.out, /note\s+the app refused 1 request\(s\) \(status 409\)/);
    const missing = await run([`${site.url}#missing`, "--widths", "390"], process.cwd(), env);
    assert.match(missing.out, /FAIL\s+no console errors \(Failed to load resource: the server responded with a status of 404/);
  } finally {
    site.stop();
  }
  assert.deepEqual(fs.readdirSync(temp).filter((name) => name.startsWith("uca-page-check-browser-")), []);
});

// 23 Dec benchmark: three of three kit booking apps passed "expect text Booked" while the message was off the phone screen.
test("expect seen fails on text the user would have to scroll to, in both browsers' drivers", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-seen-"));
  const page = path.join(dir, "index.html");
  fs.writeFileSync(page, "<!doctype html><html lang=\"en\"><title>x</title><p id=\"top\"></p><div style=\"height:3000px\">List</div><button onclick=\"document.querySelector('#top').textContent='Booked above';document.querySelector('#near').textContent='Booked near'\">Book</button><p id=\"near\" role=\"status\"></p><div style=\"height:3000px\"></div><p>Far below</p></html>");
  const steps = path.join(dir, "steps.txt");
  fs.writeFileSync(steps, "click button\nexpect text Booked above\nexpect seen Booked near\nexpect seen Booked above\nexpect seen Far below\nexpect seen Nowhere\n");
  for (const env of [{}, { UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" }]) {
    const result = await run([page, "--widths", "390", "--steps", steps], process.cwd(), env);
    if (result.code === 3 || /static checks only/.test(result.out)) return t.skip("no browser here");
    assert.match(result.out, /ok\s+line 2: expect text "Booked above"/);
    assert.match(result.out, /ok\s+line 3: expect seen "Booked near"/);
    assert.match(result.out, /FAIL\s+line 4: expect seen "Booked above".*off screen \(\d+ px above the window\)/);
    assert.match(result.out, /FAIL\s+line 5: expect seen "Far below".*off screen \(\d+ px below the window\)/);
    assert.match(result.out, /FAIL\s+line 6: expect seen "Nowhere".*not on the page; its message area says "Booked near"/);
  }
});

// 9 Dec 2026 design eval: a kit build spent 22 shell calls on its own headless-Chrome scripts, because the page check
// could not show a moment of an animation or test reduced motion, and the headless clock froze the animation.
test("frame and motion reduce parse, with limits", () => {
  const { steps, errors } = parseSteps("frame 0\nframe 1500\nmotion reduce\n");
  assert.deepEqual(errors, []);
  assert.deepEqual(steps.map((step) => step.kind), ["frame", "frame", "motion-reduce"]);
  assert.equal(steps[1].ms, 1500);
  assert.match(parseSteps("frame 90000\n").errors[0], /frame is at most 60000 ms/);
  assert.match(parseSteps("frame 1\n".repeat(9)).errors[0], /at most 8 frame lines/);
  assert.match(parseSteps("clik\n").errors[0], /frame <ms/);
});

test("frame sets every animation to a moment and saves a picture; motion reduce reaches the page; both drivers agree", { skip: !installed && !browserAvailable() && "no browser here" }, async () => {
  const outputs = [];
  for (const env of [...(installed ? [{ UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" }] : []), ...(browserAvailable() ? [{}] : [])]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-page-check-motion-"));
    for (const name of ["intro.html", "steps.txt"]) fs.copyFileSync(path.join(__dirname, "fixtures/page-check/motion", name), path.join(dir, name));
    try {
      const result = await run(["intro.html", "--steps", "steps.txt", "--widths", "390"], dir, env);
      assert.equal(result.code, 0, result.out + result.err);
      assert.match(result.out, /line 1: frame 0: 1 animation\(s\) and 1 animated SVG\(s\) set to 0 ms, saved \.uca-workspace\/frames\/frame-0ms-main-390\.png/);
      assert.match(result.out, /line 3: motion reduce: reduced motion on, page reloaded/);
      // Reduced motion removes the CSS animation and the page's own matchMedia sees it; the SVG one stays.
      assert.match(result.out, /line 5: frame 1000: 0 animation\(s\) and 1 animated SVG\(s\)[^\n]*frame-1000ms-main-390-reduced\.png/);
      const frames = path.join(dir, ".uca-workspace", "frames");
      const start = fs.readFileSync(path.join(frames, "frame-0ms-main-390.png"));
      const end = fs.readFileSync(path.join(frames, "frame-2000ms-main-390.png"));
      assert.ok(start.length > 0 && end.length > 0 && !start.equals(end), "the two moments differ");
      outputs.push(result.out);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (outputs.length === 2) assert.deepEqual(verdicts(outputs[0]), verdicts(outputs[1]), "Playwright and the installed browser agree");
});

test("frame on a page with no declared animation says the picture is the page as it is", { skip: !installed && !browserAvailable() && "no browser here" }, async () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, "steps.txt"), "frame 500\n");
  const result = await run(["game.html", "--steps", "steps.txt", "--widths", "390"], dir);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /note\s+line 1: no CSS, Web Animations or SVG animation found: the picture shows the page as it is now/);
});

// v0.4.1: three of three expense builds wrote their own script to test an import, for want of an upload line.
const IMPORT = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>t</title></head><body>
<label id="pick" for="file">Import a file</label><input id="file" type="file" hidden><div id="drop"><input name="second" type="file" aria-label="second"></div>
<p id="msg" role="status"></p><ul id="rows"></ul><label>Category <select id="cat"><option value="f">Food</option><option value="h">Household</option></select></label><button id="go">Save it</button><p id="tel">+919840012345</p>
<script>
const rows = JSON.parse(localStorage.rows || "[]"); const show = () => { document.querySelector("#rows").innerHTML = rows.map((row) => "<li>" + row + "</li>").join(""); };
for (const input of document.querySelectorAll("input")) input.addEventListener("change", async () => { let added = 0; for (const row of (await input.files[0].text()).trim().split("\\n")) if (!rows.includes(row)) { rows.push(row); added += 1; } localStorage.rows = JSON.stringify(rows); show(); msg.textContent = added + " added"; input.value = ""; });
cat.onchange = () => { msg.textContent = "moved to " + cat.value; }; show();
</script></body></html>`;
test("upload gives a file input its file, a select takes its option, reload keeps what was saved; both drivers agree", { skip: !installed && !browserAvailable() && "no browser here" }, async () => {
  const dir = project();
  fs.mkdirSync(path.join(dir, ".uca-workspace"));
  fs.writeFileSync(path.join(dir, "import.html"), IMPORT);
  fs.writeFileSync(path.join(dir, "bank october.csv"), "a\nb\n");
  fs.writeFileSync(path.join(dir, ".uca-workspace", "next.csv"), "b\nc\n");
  const steps = path.join(dir, ".uca-workspace", "steps.txt");
  fs.writeFileSync(steps, "upload #file bank october.csv\nexpect seen 2 added\nupload #pick next.csv\nexpect seen 1 added\nupload #drop .uca-workspace/next.csv\nexpect seen 0 added\nupload #file \"bank october.csv\"\nexpect seen 0 added\nselect #cat Household\nexpect seen \"moved to h\"\nreload\nexpect count #rows li 3\n");
  const drivers = [...(browserAvailable() ? [{}] : []), ...(installed ? [{ UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" }] : [])];
  for (const env of drivers) {
    const result = await run(["import.html", "--steps", ".uca-workspace/steps.txt", "--widths", "390"], dir, env);
    assert.doesNotMatch(result.out, /FAIL\s+line/, result.out + result.err);
    assert.match(result.out, /PASSED/);
  }
  fs.writeFileSync(steps, "type #nmae Asha\nclick #save\nupload #go next.csv\nexpect text +91 98400 12345\ntype #cat Travel\nexpect visible #file\n");
  for (const env of drivers) {
    const out = (await run(["import.html", "--steps", ".uca-workspace/steps.txt", "--widths", "390"], dir, { ...env, UCA_PAGE_CHECK_WAIT_MS: "400" })).out;
    assert.match(out, /line 1: type #nmae \(nothing matches; the page has #cat\)/, out);
    assert.match(out, /line 2: click #save \(nothing matches; the page has #go\)/);
    assert.match(out, /line 3: upload #go \(.*/);
    assert.match(out, /line 4: [^\n]*\(the page writes it "\+919840012345"\)/);
    assert.match(out, /line 5: type #cat \(no option "Travel"; it has Food, Household\)/);
    assert.match(out, /line 6: [^\n]*hidden, disabled or covered/);
  }
});

test("other words for the same step are read as that step, and a wrong steps file ends in seconds", { skip: !installed && !browserAvailable() && "no browser here" }, async () => {
  const { steps, errors } = parseSteps("goto http://localhost:3000/owner\nvisit /\nopen http://127.0.0.1:3000\nfill #a \"Asha Rao\"\nexpect seen \"Booked.\"\nexpect text say \"hi\" now\n");
  assert.deepEqual(errors, []);
  assert.deepEqual(steps.map((step) => step.path || step.text), ["/owner", "/", "/", "Asha Rao", "Booked.", 'say "hi" now']);
  const dir = project();
  fs.writeFileSync(path.join(dir, "steps.txt"), "expect visible #nothing\n".repeat(40));
  const started = Date.now();
  const result = await run(["game.html", "--steps", "steps.txt", "--widths", "390"], dir, { UCA_PAGE_CHECK_WAIT_MS: "1000" });
  assert.equal(result.code, 1);
  assert.ok(Date.now() - started < 45000, `${Date.now() - started} ms`);
});

// 26 Dec 2026: a select far down the page was changed without scrolling to it, so its message counted as off screen; and
// "404" with no file name left a build with two missing fonts it could not find.
test("a select is scrolled to before it changes, and a missing file is named; both drivers agree", { skip: !installed && !browserAvailable() && "no browser here" }, async () => {
  const dir = project();
  const site = require("node:http").createServer((request, response) => {
    if (request.url !== "/") return response.writeHead(404).end();
    response.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title><link rel="icon" href="data:,"></head><body><div style="height:3000px"></div><select id="cat" aria-label="Category" onchange="msg.textContent=\'Category saved.\'"><option>Food</option><option>Travel</option></select><p id="msg"></p><img alt="" src="/missing.png?key=1"></body></html>');
  });
  await new Promise((resolve) => site.listen(0, "127.0.0.1", resolve));
  try {
    fs.writeFileSync(path.join(dir, "s.txt"), "type #cat Travel\nexpect seen Category saved.\n");
    for (const env of [...(browserAvailable() ? [{}] : []), ...(installed ? [{ UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" }] : [])]) {
      const { out } = await run([`http://127.0.0.1:${site.address().port}/`, "--steps", "s.txt", "--widths", "390"], dir, env);
      assert.doesNotMatch(out, /FAIL\s+line/, out);
      assert.match(out, /no console errors \(Failed to load resource[^\n]*\/missing\.png\)/);
    }
  } finally {
    site.closeAllConnections();
    site.close();
  }
});

// 27 Dec 2026: "Booked" above the list was in view with three classes and 150 px above the screen with eight.
test("a message across the list from the pressed button gets a note, one that stays in view does not; both drivers agree", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-leave-"));
  const steps = path.join(dir, "steps.txt");
  fs.writeFileSync(steps, "expect seen Classes\nclick #go\nexpect seen Booked\n");
  const row = "<li>A <button>Book</button></li>";
  const page = ({ above = "", below = "", script = "", rows = row + row }) => `<!doctype html><html lang="en"><title>x</title><h1>Classes</h1>${above}<ul>${rows}</ul><button id="go">Book my place</button>${below}<script>document.querySelector("#go").onclick = () => { const m = document.querySelector("#m"); m.textContent = "Booked"; ${script} };</script></html>`;
  const cases = [
    ["across", { above: '<p id="m"></p>' }, true],
    ["one-row", { above: '<p id="m"></p>', rows: row }, true],
    ["fixed", { above: '<p id="m" style="position:fixed;bottom:0"></p>' }, false],
    ["scrolled", { above: '<p id="m"></p>', script: "m.scrollIntoView();" }, false],
    ["focused", { above: '<p id="m" tabindex="-1"></p>', script: "m.focus();" }, false],
    ["field", { above: '<input id="name" aria-label="Name"><p id="m"></p>', script: 'document.querySelector("#name").focus();' }, false],
    ["beside", { below: '<p id="m"></p>' }, false]
  ];
  for (const env of [{}, { UCA_PAGE_CHECK_NO_PLAYWRIGHT: "1" }]) for (const [name, parts, noted] of cases) {
    const file = path.join(dir, `${name}.html`);
    fs.writeFileSync(file, page(parts));
    const result = await run([file, "--widths", "390", "--steps", steps], process.cwd(), env);
    if (result.code === 3 || /static checks only/.test(result.out)) return t.skip("no browser here");
    assert.equal(result.code, 0, `${name}: ${result.out}`);
    assert.equal(/note\s+line 3: expect seen "Booked": in view now, but it scrolls away/.test(result.out), noted, `${name}: ${result.out}`);
  }
  // The same answer checked with "expect text": only the first line after the press, and only for a text that is new.
  for (const [lines, noted] of [["click #go\nexpect text Booked\n", true], ["click #go\nexpect text Classes\nexpect text Booked\n", false]]) {
    fs.writeFileSync(steps, lines);
    const result = await run([path.join(dir, "across.html"), "--widths", "390", "--steps", steps], process.cwd());
    assert.equal(/expect text "Booked": in view now, but it scrolls away/.test(result.out), noted, result.out);
  }
});

// 29 Dec 2026: 5 of 13 known faults in 12 finished apps were of these kinds; the clean apps gave no finding.
test("in a browser it names text nobody can read, broken values and fields on each other, and leaves sound pages alone", { skip: !browserAvailable() && "Playwright is not installed here" }, async () => {
  const dir = project();
  const page = (body) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body style="background:#1d2e14;color:#fff">${body}</body></html>`;
  fs.writeFileSync(path.join(dir, "bad.html"), page('<div style="background:#fff"><label for="n">Your name</label><input id="n"></div><p>Yoga, Invalid Date</p><div style="display:flex;width:200px"><input aria-label="a" id="a" style="width:150px;flex:none;margin-right:-30px"><input aria-label="b" id="b" style="width:150px;flex:none"></div>'));
  const bad = await run(["bad.html"], dir);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /FAIL\s+all text can be read against what is behind it \("Your name" is nearly the color behind it, contrast 1\.0 on /);
  assert.match(bad.out, /FAIL\s+the page shows no broken value \(.*shows Invalid Date/);
  assert.match(bad.out, /FAIL\s+no field lies on another \(#a and #b/);
  assert.equal(bad.out.match(/can be read against/g).length, 1, "said once, not once per width");
  fs.writeFileSync(path.join(dir, "good.html"), page('<button disabled style="background:#333;color:#444">Full</button><p style="background:linear-gradient(#fff,#eee);color:#eee">On a picture</p><p>Nan Undefinedson, <code>undefined</code></p><p style="opacity:0">hidden</p><div style="position:relative;width:200px"><input aria-label="Search" style="width:200px"><button style="position:absolute;right:2px;top:0">x</button></div>'));
  const good = await run(["good.html"], dir);
  assert.equal(good.code, 0, good.out);
});

// 29 Dec 2026: in 3 of 3 pub quiz scoreboards the last teams were below the edge of the projector.
test("expect fits fails a big screen with rows below its edge or in a part that scrolls, and leaves one that fits alone", { skip: !browserAvailable() && "Playwright is not installed here" }, async () => {
  const dir = project();
  const page = (css, rows) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title><style>body{margin:0}li{height:120px}${css}</style></head><body><a href="#list" style="position:absolute;top:-60px">Skip to the list</a><ol id="list">${Array.from({ length: rows }, (_, i) => `<li>Team ${i + 1}</li>`).join("")}</ol><p style="position:absolute;top:3000px;width:1px;height:1px;overflow:hidden">for readers</p><p style="position:fixed;bottom:-80px;opacity:0">Saved</p></body></html>`;
  fs.writeFileSync(path.join(dir, "fits.txt"), "expect fits\nexpect text Team 1\n");
  const say = async (name, css, rows) => {
    fs.writeFileSync(path.join(dir, name), page(css, rows));
    return run([name, "--steps", "fits.txt", "--widths", "1280"], dir);
  };
  const [tall, inside, fits] = await Promise.all([say("tall.html", "", 12), say("inside.html", "ol{height:900px;overflow:auto}", 12), say("fits.html", "", 8)]);
  assert.match(tall.out, /FAIL\s+line 1: expect fits \(at 1920x1080 3 text\(s\) are out of view, such as "Team 12"/);
  assert.match(inside.out, /FAIL\s+line 1: expect fits \(at 1920x1080 4 text\(s\) are out of view/);
  assert.equal(fits.code, 0, fits.out);
});

test("a page that loses data between two tabs or turns a mistyped number into 0 gets a note; a sound one does not", { skip: !browserAvailable() && "Playwright is not installed here" }, async () => {
  const dir = project();
  const page = (script) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><label for="n">Price</label><input id="n"><script>${script}</script></body></html>`;
  const save = 'function save(list) { localStorage.setItem("invoices", JSON.stringify(list)); }';
  fs.writeFileSync(path.join(dir, "bad.html"), page(`${save} n.oninput = () => save([parseFloat(n.value) || 0]);`));
  const bad = await run(["bad.html"], dir);
  assert.equal(bad.code, 0, bad.out);
  assert.equal(bad.out.match(/data can be lost: the data is kept in the browser and two open tabs/g).length, 1, "said once, not once per width");
  assert.match(bad.out, /taken as 0 without a word \(parseFloat\(n\.value\) \|\| 0\)/);
  fs.writeFileSync(path.join(dir, "good.html"), page(`${save} addEventListener("storage", () => location.reload()); localStorage.setItem("best", 7);`));
  assert.doesNotMatch((await run(["good.html"], dir)).out, /data can be lost/);
});

test("an import that empties stored data when a column is missing gets a note; one that refuses, asks or keeps it does not", { skip: !browserAvailable() && "Playwright is not installed here" }, async () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, "students.csv"), 'Name,Phone,Fee\n"Kumar, V",98400 11111,1500\nDivya,98400 22222,1800\n');
  fs.writeFileSync(path.join(dir, "import.txt"), "upload #file students.csv\nexpect text Loaded 2\n");
  const page = (guard) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>t</title></head><body><label for="file">Students</label><input id="file" type="file"><p id="say"></p><script>
addEventListener("storage", () => location.reload());
file.onchange = async () => {
  const [head, ...rows] = (await file.files[0].text()).trim().split("\\n").map((line) => line.match(/("[^"]*"|[^,]+)/g));
  const old = JSON.parse(localStorage.getItem("s") || "[]");
  const list = rows.map((row, i) => Object.fromEntries(["Name", "Phone", "Fee"].map((name) => [name, row[head.indexOf(name)] || ""])));
  const missing = ["Name", "Phone", "Fee"].filter((name) => !head.includes(name));
  ${guard}
  localStorage.setItem("s", JSON.stringify(list));
  say.textContent = "Loaded " + list.length;
};</script></body></html>`;
  for (const [name, guard, bad] of [["wipes", "", true], ["refuses", 'if (missing.length) { say.textContent = "No column " + missing; return; }', false], ["asks", 'if (missing.length && !confirm("Go on without?")) return;', false], ["keeps", "list.forEach((s, i) => missing.forEach((m) => { s[m] = old[i][m]; }));", false]]) {
    fs.writeFileSync(path.join(dir, `${name}.html`), page(guard));
    const { code, out } = await run([`${name}.html`, "--steps", "import.txt"], dir);
    assert.equal(code, 0, out);
    (bad ? assert.match : assert.doesNotMatch)(out, /data can be lost: the file without its column "\w+" was taken as good/, name);
  }
});
