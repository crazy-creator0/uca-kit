"use strict";

// The v0.6 build path: one plan command (uca-plan), the steps with a twist (uca-twist), a check round with no options and
// its closing list, and the first glance.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const plan = require("../scripts/uca-plan.cjs");
const { lines, second, twist } = require("../scripts/uca-twist.cjs");
const { findApp } = require("../scripts/uca-check.cjs");
const { closingList } = require("../scripts/uca-finish.cjs");
const { checkHandoff } = require("../scripts/uca-chain-check.cjs");

const browser = (() => { try { return Boolean(require("../scripts/uca-page-check.cjs").findBrowser() || require("playwright")); } catch { return false; } })();
const needs = { skip: !browser && "no browser here" };

function folder(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-twisted-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
const gone = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

const PLAN = `# Plant sitting

Goal: neighbours take turns. On two phones and one laptop.
- R1 Add a plant with the day it needs water; checked by adding one
- R2 See who waters it
Same person twice: refused.
Stack: one HTML file instead of Vite; trade-off: one device; switch when two people need it
Look: terracotta pot #c4582f, moss #4f7a3a, watering can #2f7f93
Rows: Basil, today; Fern, Friday
How it is checked: steps.
`;

test("one command saves the plan as shown in the chat, makes the look and never sends the plan back", () => {
  const dir = folder({});
  const said = [];
  const io = { out: (text) => said.push(text), err: (text) => said.push(text) };
  try {
    assert.equal(plan.main(["-"], dir, io, () => PLAN), 0);
    const saved = fs.readFileSync(path.join(dir, ".uca", "chain", "plan.md"), "utf8");
    assert.deepEqual(checkHandoff("plan.md", saved).problems, []);
    assert.match(saved, /^# Plant sitting\n\n## Decided\nGoal: neighbours/);
    assert.ok(fs.existsSync(path.join(dir, "look.css")), "one file for one person: the look is beside it");
    const out = said.join("\n");
    assert.match(out, /Saved \.uca\/chain\/plan\.md \(2 requirements\)/);
    assert.match(out, /# R1 Add a plant/);
    assert.match(out, /Basil/);
    assert.match(out, /The first glance answers five things/);
    assert.equal(plan.main(["-"], dir, io, () => PLAN.replace("Look: ", "Task: enter, many a day\nLook: ")), 0);
    assert.match(fs.readFileSync(path.join(dir, "look.css"), "utf8"), /Layout "(?:entry|till|slip)"/);
    // A gap is something to build, and the plan the user approved stays as it is; the plan before it is kept.
    said.length = 0;
    assert.equal(plan.main(["-"], dir, io, () => "# Other\n- R1 book a class\nStack: `server.js` with node:http instead of Express; switch when it grows\nLook: a #c4582f, b #4f7a3a, c #2f7f93\n"), 0);
    assert.match(said.join("\n"), /Also build, and tell the user at the end; do not write the plan again:[\s\S]*sends it twice/);
    assert.ok(fs.existsSync(path.join(dir, "public", "look.css")), "an app with a server keeps its pages in public/");
    assert.match(fs.readFileSync(path.join(dir, ".uca", "chain", "plan.before.md"), "utf8"), /Plant sitting/);
  } finally {
    gone(dir);
  }
  const empty = folder({});
  assert.equal(plan.main([], empty, { out() {}, err() {} }), 1);
  assert.equal(plan.main(["--what"], empty, { out() {}, err() {} }), 2);
  gone(empty);
  assert.equal(plan.shape("## Decided\nR1 x\n## Open\n## Evidence\nR1: user\n## Next\n").startsWith("## Decided\nR1 x"), true);
});

test("a check round with no options finds the steps, the app and its start", () => {
  const steps = { ".uca-workspace/steps.txt": "# R1\nclick #a\n" };
  const cases = [
    [{ ...steps, "index.html": "" }, { dir: ".", page: "index.html", start: undefined }],
    [{ ...steps, "plants/index.html": "" }, { dir: "plants", page: "index.html", start: undefined }],
    [{ ...steps, "server.js": "", "package.json": '{"scripts":{"start":"node server.js"}}' }, { dir: ".", page: "/", start: "node server.js" }],
    [{ ".uca-workspace/steps.txt": "# start: OWNER_PASSWORD=a node server.js\n# page: /counter.html\n# R1\n", "server.js": "" }, { dir: ".", page: "/counter.html", start: "OWNER_PASSWORD=a node server.js" }]
  ];
  for (const [files, wanted] of cases) {
    const dir = folder(files);
    const found = findApp(dir);
    for (const [key, value] of Object.entries(wanted)) assert.equal(found[key], value, `${Object.keys(files)}: ${key}`);
    gone(dir);
  }
  const none = folder({ "index.html": "" });
  assert.equal(findApp(none), null, "without a steps file it stays the round it was");
  gone(none);
});

test("the closing list says works only for what the round saw", () => {
  const dir = folder({
    ".uca/chain/plan.md": "## Decided\nR1 add a plant.\nR2 see who waters\nR3 print it\nR4 remind me\n## Open\n## Evidence\n## Next\n",
    ".uca/chain/runs.md": "# Runs\n- 2026-12-30T00:00:00Z | page | FAIL | R1 R2 | R3 | steps.txt\n"
  });
  const list = closingList(dir, [
    { name: "page", status: "FAIL", run: { result: "FAIL" }, lines: [] },
    { name: "twist", status: "FAIL", lines: ["R2: spaces only are saved as \"Name\". Fix: refuse"] },
    { name: "attack", status: "FAIL", lines: ["GET /x gives a phone to anyone. Fix: login"] }
  ]);
  assert.match(list, /- add a plant: works \(tried in a browser\)/);
  assert.match(list, /- see who waters: works, except: spaces only are saved as "Name"\.\n/);
  assert.match(list, /- print it: does not work yet/);
  assert.match(list, /- remind me: not tested/);
  assert.match(list, /- known gap: GET \/x gives a phone to anyone\./);
  gone(dir);
});

test("a second round types other values of the same form", () => {
  assert.equal(second("Asha"), "Zed Asha");
  assert.match(second("2027-01-03T14:00"), /^2027-01-04T14:00$/);
  assert.notEqual(second("98400 12345"), "98400 12345");
  assert.equal(second("a@example.com"), "za@example.com");
});

// One small list as a model writes it in a hurry, and the same one with every slip taken care of.
const page = (script) => `<!doctype html><html lang="en"><head><title>Plants</title></head><body><h1>Plants</h1>
<form id="add"><label>Name <input id="name"></label><label>Pickup day <input id="day" type="date"></label><button id="go">Add</button></form>
<p id="says" role="status"></p><ul id="list"></ul><button id="next">New season</button>
<script>
const $ = (id) => document.getElementById(id);
let items = JSON.parse(localStorage.getItem("plants") || "[]");
let old = JSON.parse(localStorage.getItem("old") || "[]");
${script}
show();
</script></body></html>`;
const HASTY = page(`
const show = () => { $("list").innerHTML = ""; for (const item of items) { const li = document.createElement("li"); li.textContent = item.name + " " + item.day; $("list").append(li); } };
$("add").onsubmit = (event) => { event.preventDefault(); if (!$("name").value) return; items.push({ name: $("name").value, day: $("day").value, by: "x" }); try { localStorage.setItem("plants", JSON.stringify(items)); } catch {} $("says").textContent = "Saved"; show(); };
$("next").onclick = () => { items = []; localStorage.setItem("plants", "[]"); show(); };`);
const CAREFUL = page(`
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const show = () => { $("list").innerHTML = ""; for (const item of [...items, ...old]) { const li = document.createElement("li"); li.textContent = item.name + " " + item.day; const b = document.createElement("button"); b.textContent = "Edit " + item.name; b.onclick = () => { $("name").value = item.name; }; li.append(b); $("list").append(li); } };
const keep = (nextItems, nextOld, words) => { try { localStorage.setItem("plants", JSON.stringify(nextItems)); localStorage.setItem("old", JSON.stringify(nextOld)); } catch { $("says").textContent = "Not saved: this browser's store is full."; return; } items = nextItems; old = nextOld; $("says").textContent = words; $("add").reset(); show(); };
$("add").onsubmit = (event) => { event.preventDefault(); const name = $("name").value.trim(); if (!name) { $("says").textContent = "Type a name"; return; } if ($("day").value < "2025-12-31") { $("says").textContent = "That day is over"; return; } if (items.some((item) => same(item.name, name))) { $("says").textContent = "It is there already"; return; } keep([...items, { name, day: $("day").value, by: "x" }], old, "Saved"); };
$("next").onclick = () => keep([], [...old, ...items], "New season");`);
// The same page, but it saves in a way that the failed save of this script does not reach: its "Saved" is true.
const DIRECT = CAREFUL.replace(/localStorage\.setItem\("(\w+)", /g, "localStorage.$1 = (");
const STEPS = "# R1 add a plant\ntype #name Basil\ntype #day 2027-03-04\nclick #go\nexpect seen Saved\ntype #name Fern\ntype #day 2027-03-05\nclick #go\nexpect text #list Fern\n";

test("the steps with a twist find what a hasty app lets through, and nothing in a careful one", needs, async () => {
  const both = await Promise.all([["hasty", HASTY], ["careful", CAREFUL], ["direct", DIRECT]].map(async ([name, html]) => {
    const dir = folder({ "index.html": html, "steps.txt": STEPS });
    try {
      return [name, await twist({ dir, page: "index.html", steps: path.join(dir, "steps.txt") })];
    } finally {
      gone(dir);
    }
  }));
  const [hasty, careful, direct] = both.map(([, result]) => result);
  assert.equal(careful.status, "PASS", lines(careful).join("\n"));
  assert.equal(direct.status, "PASS", lines(direct).join("\n"));
  assert.ok(careful.tried >= 8, `${careful.tried} tries`);
  const kinds = new Set(hasty.findings.map((item) => item.kind));
  for (const kind of ["blank", "year", "past", "double", "save", "correct", "next"]) assert.ok(kinds.has(kind), `${kind} is missing in ${[...kinds]}`);
  // Only what contradicts the page itself is a fault: it refuses an empty name and takes one of spaces.
  const sure = hasty.findings.filter((item) => !item.ask).map((item) => item.kind).sort();
  assert.deepEqual(sure, ["blank", "next", "save"]);
  assert.match(lines(hasty).join("\n"), /R1: when the save fails, the page still says after #go "Saved"/);
  assert.equal(lines(hasty).filter((line) => /0202/.test(line)).length, 1);
});

// What an outside round found missing on 31 Dec 2026: other words for the same things.
const listPage = (body, script) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>T</title></head><body>${body}<script>const $ = (id) => document.getElementById(id); let all = JSON.parse(localStorage.getItem("all") || "[]"); const keep = (next) => { try { localStorage.setItem("all", JSON.stringify(next)); } catch { $("says").textContent = "Could not save"; return false; } all = next; show(); return true; }; ${script}; show();</script></body></html>`;
const ROWS = (word) => `const show = () => { $("list").replaceChildren(...all.map((item, at) => { const p = document.createElement("p"); p.append(Object.values(item).join(" ")); const b = document.createElement("button"); b.textContent = "${word}"; b.onclick = () => keep(all.filter((_, i) => i !== at)); p.append(b); return p; })); }`;
const CASES = {
  ferry: { ok: false, kind: "past", steps: "# R1 go\ntype #sail 2027-05-21\nclick #go\nexpect text #list 2027\n", html: listPage('<h1>Harbour</h1><p>Plan a crossing for tomorrow or later.</p><label for="sail">Departure day</label><input id="sail" type="date" min="2000-01-01"><button id="go">Queue crossing</button><h2>Upcoming sailings</h2><p id="says"></p><div id="list"></div>', `${ROWS("Withdraw")}; $("go").onclick = () => { if (!$("sail").reportValidity() || !$("sail").value || all.some((item) => item.day === $("sail").value)) return; keep([...all, { day: $("sail").value }]); $("sail").value = ""; }`) },
  lap: { ok: true, asks: "double", steps: "# R1 lap\ntype #bib 27\nclick #go\nexpect count #list>p 1\n", html: listPage('<h1>Laps</h1><label>Bib <input id="bib"></label><button id="go">Finish lap</button><p id="says"></p><div id="list"></div>', `${ROWS("Void lap")}; $("go").onclick = () => { if ($("bib").value) keep([...all, { bib: $("bib").value, at: Date.now() }]); }`) },
  handles: { ok: false, kind: "same", steps: "# R1 handle\ntype #who Ravi\ntype #handle Finch\nclick #go\nexpect text #list Finch\nexpect text #list Ravi\n", html: listPage('<h1>Radio</h1><form id="f"><label>Operator <input id="who"></label><label>Handle <input id="handle" pattern="[A-Za-z0-9]+"></label><button id="go">Reserve</button></form><p id="says"></p><div id="list"></div>', `${ROWS("Release")}; $("f").onsubmit = (event) => { event.preventDefault(); const who = $("who").value.trim(), handle = $("handle").value; if (!who || !handle || all.some((item) => item.handle === handle)) return; if (keep([...all, { handle, who }])) $("f").reset(); }`) },
  list: { ok: false, kind: "next", steps: "# R1 add\ntype #what Chickpeas\nclick #go\nexpect text #list Chickpeas\n", html: listPage('<h1>Market</h1><button id="fresh">New list</button><form id="f"><label>Item <input id="what"></label><button id="go">Put on list</button></form><p id="says"></p><div id="list"></div>', `${ROWS("Cross off")}; $("fresh").onclick = () => keep([]); $("f").onsubmit = (event) => { event.preventDefault(); const what = $("what").value.trim(); if (what && keep([...all, { what }])) $("f").reset(); }`) },
  asks: { ok: true, asks: "next", steps: "# R1 add\ntype #what Chickpeas\nclick #go\nexpect text #list Chickpeas\n", html: listPage('<h1>Market</h1><button id="fresh">New list</button><form id="f"><label>Item <input id="what"></label><button id="go">Put on list</button></form><p id="says"></p><div id="list"></div>', `${ROWS("Cross off")}; $("fresh").onclick = () => { if (confirm("Empty the list?")) keep([]); }; $("f").onsubmit = (event) => { event.preventDefault(); const what = $("what").value.trim(); if (what && keep([...all, { what }])) $("f").reset(); }`) },
  sheets: { ok: true, asks: "double", steps: "# R1 count\ntype #stock Gloss\nclick #go\nexpect text #list Gloss\n", html: listPage('<h1>Print room</h1><label>Stock <select id="stock"><option>Matte</option><option>Gloss</option></select></label><button id="go">Count sheet</button><p id="says"></p><div id="list"></div>', `const show = () => { $("list").replaceChildren(...all.map((item, at) => { const p = document.createElement("p"); p.append(item); const b = document.createElement("button"); b.textContent = "Subtract"; b.onclick = () => keep(all.filter((_, i) => i !== at)); p.append(b); return p; })); }; $("go").onclick = () => keep([...all, $("stock").value]);`) },
  week: { ok: false, kind: "next", steps: "# R1 add\ntype #what Chickpeas\nclick #go\nexpect text #list Chickpeas\n", html: listPage('<h1>Market</h1><button id="turn">Next page</button><button id="fresh">New week</button><form id="f"><label>Item <input id="what"></label><button id="go">Put on list</button></form><p id="says"></p><div id="list"></div>', `${ROWS("Cross off")}; $("fresh").onclick = () => keep([]); $("turn").onclick = () => { $("says").textContent = "Next"; }; $("f").onsubmit = (event) => { event.preventDefault(); const what = $("what").value.trim(); if (!what || all.some((item) => item.what.toLowerCase() === what.toLowerCase())) return; if (keep([...all, { what }])) $("f").reset(); }`) },
  dead: { ok: false, kind: "dead", steps: "# R1 add\ntype #what Chickpeas\nclick #go\nexpect text #list Chickpeas\n", html: listPage('<h1>Market</h1><form id="f"><label>Item <input id="what"></label><button id="go">Put on list</button></form><p id="says"></p><div id="list"></div>', `const show = () => { $("list").replaceChildren(...all.map((item, at) => { const p = document.createElement("p"); p.append(item.what); for (const [word, act] of [["Remove", () => keep(all.filter((_, i) => i !== at))], ["Edit", () => {  }]]) { const b = document.createElement("button"); b.textContent = word; b.onclick = act; p.append(b); } return p; })); }; $("f").onsubmit = (event) => { event.preventDefault(); const what = $("what").value.trim(); if (!what || all.some((item) => item.what.toLowerCase() === what.toLowerCase())) return; if (keep([...all, { what }])) $("f").reset(); }`) },
  alive: { ok: true, steps: "# R1 add\ntype #what Chickpeas\nclick #go\nexpect text #list Chickpeas\n", html: listPage('<h1>Market</h1><form id="f"><label>Item <input id="what"></label><button id="go">Put on list</button></form><p id="says"></p><div id="list"></div>', `const show = () => { $("list").replaceChildren(...all.map((item, at) => { const p = document.createElement("p"); p.append(item.what); for (const [word, act] of [["Remove", () => keep(all.filter((_, i) => i !== at))], ["Edit", () => { $("what").value = item.what; $("what").focus(); }]]) { const b = document.createElement("button"); b.textContent = word; b.onclick = act; p.append(b); } return p; })); }; $("f").onsubmit = (event) => { event.preventDefault(); const what = $("what").value.trim(); if (!what || all.some((item) => item.what.toLowerCase() === what.toLowerCase())) return; if (keep([...all, { what }])) $("f").reset(); }`) },
  again: { ok: false, kind: "again", steps: "# R1 add\ntype #what Chickpeas\nclick #go\nexpect text #list Chickpeas\n", html: listPage('<h1>Market</h1><form id="f"><label>Item <input id="what"></label><button id="go">Put on list</button></form><p id="says"></p><div id="list"></div>', `${ROWS("Cross off")}; $("f").onsubmit = (event) => { event.preventDefault(); const what = $("what").value.trim(); if (!what || all.some((item) => item.what.toLowerCase() === what.toLowerCase())) return; keep([...all, { what }]); $("f").reset(); }`) },
  pushed: { ok: false, kind: "again", steps: "# R1 add\ntype #what Chickpeas\nclick #go\nexpect text #list Chickpeas\n", html: listPage('<h1>Market</h1><form id="f"><label>Item <input id="what"></label><button id="go">Put on list</button></form><p id="says"></p><div id="list"></div>', `${ROWS("Cross off")}; $("f").onsubmit = (event) => { event.preventDefault(); const what = $("what").value.trim(); if (!what || (JSON.parse(localStorage.getItem("all") || "[]")).some((item) => item.what.toLowerCase() === what.toLowerCase())) return; all.push({ what }); keep(all); }`) }
};

test("the twist goes by what happens, not by the words on the page", needs, async () => {
  await Promise.all(Object.entries(CASES).map(async ([name, item]) => {
    const dir = folder({ "index.html": item.html, "steps.txt": item.steps });
    try {
      const result = await twist({ dir, page: "index.html", steps: path.join(dir, "steps.txt") });
      const sure = result.findings.filter((found) => !found.ask).map((found) => found.kind);
      assert.deepEqual(sure, item.ok ? [] : [item.kind], `${name}: ${lines(result).join("\n")}`);
      assert.equal(result.status, item.ok ? "PASS" : "FAIL", name);
      if (item.ok) assert.ok(lines(result).every((line) => line.startsWith("To decide, no fault by itself, so leave the app as it is: ")), lines(result).join("\n"));
      if (item.asks) assert.ok(result.findings.some((found) => found.ask && found.kind === item.asks), `${name}: ${item.asks} is said`);
    } finally {
      gone(dir);
    }
  }));
});

const SERVER = `const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const file = path.join(__dirname, "data", "plants.json");
fs.mkdirSync(path.dirname(file), { recursive: true });
let items = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
http.createServer(async (req, res) => {
  let body = ""; for await (const part of req) { body += part; if (body.length > 9999) { res.writeHead(413).end(); return; } }
  if (req.url === "/api/plants" && req.method === "POST") {
    let name = ""; try { name = JSON.parse(body).name; } catch {}
    if (typeof name !== "string" || !name) { res.writeHead(400).end("{}"); return; }
    items.push({ name }); fs.writeFileSync(file, JSON.stringify(items));
  }
  if (req.url === "/api/plants") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(items)); return; }
  if (req.url !== "/") { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": "text/html" }).end(fs.readFileSync(path.join(__dirname, "public", "index.html")));
}).listen(process.env.PORT || 3000, () => console.log("http://localhost:" + (process.env.PORT || 3000)));`;
const CLIENT = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Plants</title></head><body><h1>Plants</h1>
<form id="add"><label>Name <input id="name"></label><button id="go">Add</button></form><p id="says" role="status"></p><ul id="list"></ul>
<script>
const show = async () => { const items = await (await fetch("/api/plants")).json(); list.replaceChildren(...items.map((item) => { const li = document.createElement("li"); li.textContent = item.name; const b = document.createElement("button"); b.textContent = "Remove"; b.setAttribute("aria-label", "Remove " + item.name); li.append(b); return li; })); };
add.onsubmit = async (event) => { event.preventDefault(); go.disabled = true; try { const answer = await fetch("/api/plants", { method: "POST", body: JSON.stringify({ name: document.getElementById("name").value }) }); says.textContent = answer.ok ? "Saved" : "Type a name"; add.reset(); await show(); } catch { says.textContent = "Not saved: no connection"; } go.disabled = false; };
show();
</script></body></html>`;

test("one command with no options starts a copy, checks, twists, attacks and prints the closing list; the user's data stays", needs, async () => {
  const mine = '[{"name":"My own fern"}]';
  const dir = folder({
    "server.js": SERVER, "public/index.html": CLIENT, "data/plants.json": mine, ".gitignore": "data/\n",
    "package.json": '{"name":"plants","scripts":{"start":"node server.js"}}',
    ".uca/chain/plan.md": "# Plants\n## Decided\nR1 add a plant\n## Open\n## Evidence\nuser\n## Next\n",
    ".uca-workspace/steps.txt": "# R1 add a plant\ntype #name Basil\nclick #go\nexpect seen Saved\nexpect count #list li 1\n"
  });
  try {
    const out = await new Promise((resolve) => {
      const child = spawn(process.execPath, [path.join(__dirname, "..", "scripts", "uca-check.cjs")], { cwd: dir });
      let text = "";
      child.stdout.on("data", (part) => { text += part; });
      child.stderr.on("data", (part) => { text += part; });
      child.on("close", (code) => resolve({ code, text }));
    });
    assert.equal(out.code, 1, out.text);
    assert.match(out.text, /PASS start: node server\.js, in a copy without its data/);
    assert.match(out.text, /PASS page: /);
    assert.match(out.text, /attack: /);
    assert.match(out.text, /FAIL twist: [\s\S]*spaces only are saved as "Name"/);
    assert.match(out.text, /Before you mend a twist line: do its steps once by hand\.[\s\S]*"Allowed: <what is right here>"/);
    assert.match(out.text, /Closing list\.[\s\S]*- add a plant: works, except: /);
    assert.equal(fs.readFileSync(path.join(dir, "data", "plants.json"), "utf8"), mine);
    assert.match(fs.readFileSync(path.join(dir, "README.md"), "utf8"), /npm start/);
  } finally {
    gone(dir);
  }
});

test("the first glance names what a person cannot see, and is silent on a clear page", needs, async () => {
  const { main } = require("../scripts/uca-page-check.cjs");
  const look = async (body, title) => {
    const dir = folder({ "index.html": `<!doctype html><html lang="en"><head><title>${title}</title></head><body>${body}</body></html>`, "steps.txt": "wait 1\n" });
    const said = [];
    await main(["index.html", "--steps", "steps.txt"], { cwd: dir, out: (text) => said.push(text), err: (text) => said.push(text) });
    gone(dir);
    return said.join("\n").split("\n").filter((line) => /first glance/.test(line)).join("\n");
  };
  const [bad, good] = await Promise.all([
    look(`<nav><button>Week</button><button>Setup</button></nav><label>Name <input></label>${"<button style='background:#036;color:#fff'>Open</button>".repeat(5)}`, "Document"),
    look("<h1>Plants</h1><nav><button aria-current='page'>Week</button><button>Setup</button></nav><label>Name <input></label><button>Add plant</button><p role='status'></p>", "Plants")
  ]);
  assert.equal(good, "");
  for (const words of [/give the page a name/, /no tab shows which one is open/, /buttons look equally important/, /no place for messages/]) assert.match(bad, words);
});

test("two actions with the same strong fill are named once there are entries, one main action is not", needs, async () => {
  const page = (cls) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Pals</title><style>button{background:#1a4d2e;color:#fff}.quiet{background:none;color:#000}</style></head><body><h1>Pals</h1><p role="status"></p><button id="add">Add pal</button><div id="one" hidden><button${cls}>Copy address</button></div><script>add.onclick = () => { one.hidden = false; };</script></body></html>`;
  for (const [cls, found] of [["", true], [' class="quiet"', false]]) {
    const dir = folder({ "index.html": page(cls), "steps.txt": "click #add\nexpect text Copy address\n" });
    try {
      const { spawnSync } = require("node:child_process");
      const ran = spawnSync(process.execPath, [path.join(__dirname, "..", "scripts", "uca-page-check.cjs"), path.join(dir, "index.html"), "--steps", path.join(dir, "steps.txt"), "--widths", "390"], { cwd: dir, encoding: "utf8" });
      assert.equal(/"Add pal" and "Copy address" have the same strong fill/.test(ran.stdout), found, ran.stdout);
    } finally {
      gone(dir);
    }
  }
});
