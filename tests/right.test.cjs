"use strict";

// The entry that was pressed is the one that changes; the plan's own rules win; the list with none, few and many.
// Each case is a sound page and the same page with one slip, as a person in a hurry makes it.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { allowedIn, lines, twist } = require("../scripts/uca-twist.cjs");
const { holders, other } = require("../scripts/uca-right.cjs");

const browser = (() => { try { return Boolean(require("../scripts/uca-page-check.cjs").findBrowser() || require("playwright")); } catch { return false; } })();
const needs = { skip: !browser && "no browser here" };

const STYLE = "body{font-family:sans-serif;margin:16px} li,td{overflow-wrap:anywhere} li{margin:8px 0}";
function page({ style = "", top = "", bottom = "", list = '<ul id="list"></ul>', empty = "No plants yet. Add the first one.", fields = '<label>Name <input id="name"></label> <label>Bed <input id="bed"></label>', script, title = "Plants" }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${STYLE}${style}</style></head><body>
<h1>${title}</h1>${top}<form id="add">${fields} <button id="go">Add</button></form><p id="says" role="status"></p><h2>In the garden</h2>${list}<p id="none">${empty}</p>${bottom}
<script>const $ = (id) => document.getElementById(id);
let all = JSON.parse(localStorage.getItem("all") || "[]");
const el = (tag, text, click) => { const item = document.createElement(tag); if (text) item.textContent = text; if (click) { item.type = "button"; item.onclick = click; } return item; };
const say = (text) => { $("says").textContent = text; };
const keep = (next) => { try { localStorage.setItem("all", JSON.stringify(next)); } catch { say("Could not save"); return false; } all = next; show(); return true; };
const fresh = () => crypto.randomUUID();
const clean = (id) => $(id).value.trim();
${script}
show();</script></body></html>`;
}
const ADD = (id = "fresh()") => `$("add").onsubmit = (event) => { event.preventDefault(); if (!clean("name")) { say("Type a name"); return; } if (keep([...all, { id: ${id}, name: clean("name"), bed: clean("bed"), done: false }])) { $("add").reset(); say("Saved"); } };`;
const ROWS = (view, act) => `const show = () => { const seen = ${view}; $("none").hidden = all.length > 0; $("list").replaceChildren(...seen.map((item, at) => { const li = el("li"); li.append(el("span", item.name + " " + item.bed + (item.done ? " watered" : "")), ...(${act})(item, at)); return li; })); };`;
const BY_ID = `(item) => [el("button", item.done ? "Dry again" : "Watered", () => keep(all.map((one) => one.id === item.id ? { ...one, done: !one.done } : one))), el("button", "Dig up", () => { if (confirm("Dig up " + item.name + "?")) keep(all.filter((one) => one.id !== item.id)); })]`;
const SEARCH = '<label>Look for <input id="q" type="search"></label>';
const FOUND = `all.filter((item) => item.name.toLowerCase().includes($("q").value.toLowerCase()))`;
const SORT = '<label>Order <select id="by"><option value="new">as planted</option><option value="name">by name</option></select></label>';
const SORTED = `($("by").value === "name" ? [...all].sort((a, b) => a.name.localeCompare(b.name)) : all)`;
const STEPS = "# R1 add a plant\ntype #name Basil\ntype #bed north\nclick #go\nexpect text Basil\nreload\nexpect text Basil\n";
const DIALOG = `let open = null; const start = (key) => { open = key; $("box").showModal(); $("again").value = all.find((one) => one.id === key)?.name ?? all[key]?.name; }; $("box").querySelector("form").onsubmit = () => { const name = clean("again"); if (name) keep(all.map((one, index) => (one.id === open || index === open) ? { ...one, name } : one)); };`;
const BOX = '<dialog id="box"><form method="dialog"><label>New name <input id="again"></label> <button>Keep it</button></form></dialog>';

const CASES = {
  search: {
    sound: page({ top: SEARCH, script: `${ROWS(FOUND, BY_ID)} $("q").oninput = show; ${ADD()}` }),
    fault: page({ top: SEARCH, script: `${ROWS(FOUND, `(item, at) => [el("button", "Watered", () => keep(all.map((one, index) => index === at ? { ...one, done: !one.done } : one)))]`)} $("q").oninput = show; ${ADD()}` })
  },
  sorted: {
    sound: page({ top: SORT, script: `${ROWS(SORTED, BY_ID)} $("by").onchange = show; ${ADD()}` }),
    fault: page({ top: SORT, script: `${ROWS(SORTED, `(item, at) => [el("button", "Dig up", () => keep(all.filter((_, index) => index !== at)))]`)} $("by").onchange = show; ${ADD()}` })
  },
  number: {
    sound: page({ script: `${ROWS("all", BY_ID)} ${ADD("Math.max(0, ...all.map((item) => item.id)) + 1")}` }),
    fault: page({ script: `${ROWS("all", `(item) => [el("button", "Watered", () => { const one = all.find((each) => each.id === item.id); one.done = !one.done; keep([...all]); }), el("button", "Remove", () => { const at = all.findIndex((each) => each.id === item.id); keep(all.filter((_, index) => index !== at)); })]`)} ${ADD("all.length + 1")}` })
  },
  name: {
    sound: page({ script: `${ROWS("all", BY_ID)} ${ADD()}` }),
    fault: page({ script: `${ROWS("all", `(item) => [el("button", "Remove", () => keep(all.filter((one) => one.name !== item.name)))]`)} ${ADD()}` })
  },
  next: {
    sound: page({ list: '<table><tbody id="list"></tbody></table>', script: `const show = () => { $("none").hidden = all.length > 0; $("list").replaceChildren(...all.map((item) => { const tr = el("tr"); const cell = el("td"); cell.append(el("button", "Rename", () => start(item.id))); tr.append(el("td", item.name), el("td", item.bed), cell); return tr; })); }; ${DIALOG} ${ADD()}`, bottom: BOX }),
    fault: page({ list: '<table><tbody id="list"></tbody></table>', script: `const show = () => { $("none").hidden = all.length > 0; $("list").replaceChildren(...all.map((item, at) => { const tr = el("tr"); const cell = el("td"); cell.append(el("button", "Rename", () => start(Math.min(at + 1, all.length - 1)))); tr.append(el("td", item.name), el("td", item.bed), cell); return tr; })); }; ${DIALOG} ${ADD()}`, bottom: BOX })
  },
  marks: {
    // The marks are kept apart, as a list of ids: nothing stored about the entry itself changes.
    sound: page({ script: `let marks = JSON.parse(localStorage.getItem("marks") || "[]"); const mark = (id) => { marks = marks.includes(id) ? marks.filter((one) => one !== id) : [...marks, id]; localStorage.setItem("marks", JSON.stringify(marks)); show(); }; const show = () => { $("none").hidden = all.length > 0; $("list").replaceChildren(...all.map((item) => { const li = el("li"); const box = el("input"); box.type = "checkbox"; box.checked = marks.includes(item.id); box.setAttribute("aria-label", "watered " + item.name); box.onchange = () => mark(item.id); li.append(box, item.name + " " + item.bed); return li; })); }; ${ADD()}` }),
    fault: page({ script: `let marks = JSON.parse(localStorage.getItem("marks") || "[]"); const mark = (id) => { marks = marks.includes(id) ? marks.filter((one) => one !== id) : [...marks, id]; localStorage.setItem("marks", JSON.stringify(marks)); show(); }; const show = () => { $("none").hidden = all.length > 0; $("list").replaceChildren(...all.map((item, at) => { const li = el("li"); const box = el("input"); box.type = "checkbox"; box.checked = marks.includes(item.id); box.setAttribute("aria-label", "watered " + item.name); box.onchange = () => mark(all[all.length - 1].id); li.append(box, item.name + " " + item.bed); return li; })); }; ${ADD()}` })
  },
  captain: {
    // Only one at a time: another entry gives its mark up, and that is right.
    sound: page({ script: `${ROWS("all", `(item) => [el("button", "Next to water", () => keep(all.map((one) => ({ ...one, done: one.id === item.id })))), el("button", "Dig up", () => keep(all.filter((one) => one.id !== item.id)))]`)} ${ADD()}` }),
    fault: page({ script: `${ROWS("all", `(item) => [el("button", "Watered", () => keep(all.map((one) => ({ ...one, done: true }))))]`)} ${ADD()}` })
  }
};

async function run(html, steps = STEPS, plan = "") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-right-"));
  fs.writeFileSync(path.join(dir, "index.html"), html);
  fs.writeFileSync(path.join(dir, "steps.txt"), steps);
  try {
    return await twist({ dir, page: "index.html", steps: path.join(dir, "steps.txt"), planText: plan });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
const sure = (result) => result.findings.filter((item) => !item.ask).map((item) => item.kind);

test("the entry that was pressed is the one that changes", needs, async () => {
  const queue = Object.entries(CASES).flatMap(([name, { sound, fault }]) => [[name, sound, false], [name, fault, true]]);
  const wrong = [];
  await Promise.all([1, 2, 3, 4].map(async () => {
    while (queue.length) {
      const [name, html, planted] = queue.shift();
      const result = await run(html);
      const said = `${name}, ${planted ? "one slip" : "sound"}: ${result.detail}\n${lines(result).join("\n")}`;
      if (sure(result).join() !== (planted ? "right" : "") || result.tried < 8) wrong.push(said);
      // The step to do again by hand is in the line.
      if (planted && !/R1: make .*press ".*" on "/.test(lines(result).join("\n"))) wrong.push(`no step: ${said}`);
    }
  }));
  assert.deepEqual(wrong, []);
});

// ---------- the plan's own rules ----------
test("a line \"Allowed: ...\" in the plan names what is right here, in the user's words", () => {
  const cases = [
    ["Allowed: dates from the year 200, the museum has old things", ["year", "past"]],
    ["- **Allowed:** balances below zero", ["below"]],
    ["Allowed: the same name twice; entries stay as they are and cannot be changed", ["same", "double", "correct"]],
    ["Allowed here: a visit without a name", ["blank"]],
    ["Allowed: a new day starts empty", ["blank", "next", "second"]],
    ["Goal: dates from the year 200", []],
    ["R3 not allowed: negative numbers", []],
    ["", []]
  ];
  for (const [plan, wanted] of cases) for (const kind of wanted.length ? wanted : ["year", "past", "below", "same", "double", "blank", "correct", "next"]) assert.equal(allowedIn(plan).has(kind), wanted.length > 0, `${kind} in "${plan}"`);
  assert.equal(allowedIn("Allowed: negative balances").has("year"), false, "one rule opens one thing");
});

// An app with rules of its own, and the plan that says so; the same app under a plan that says the opposite.
const LEDGER = page({
  title: "Debts of the card club", fields: '<label>Player <input id="name"></label> <label>Amount <input id="bed"></label>', empty: "Nobody owes anything.",
  script: `${ROWS("all", "() => []")} ${ADD()}`
});
const LEDGER_STEPS = STEPS.replace("type #bed north", "type #bed 12");
test("what the plan allows is never a finding, and what it rules out is one", needs, async () => {
  const [open, plain, closed] = await Promise.all([
    run(LEDGER, LEDGER_STEPS, "# Club\n- R1 note what a player owes\nAllowed: amounts below zero; the same player twice; a note cannot be changed afterwards\n"),
    run(LEDGER, LEDGER_STEPS),
    run(LEDGER, LEDGER_STEPS, "# Club\n- R1 note what a player owes\n- R2 a negative amount is refused\n- R3 a wrong note can be removed\n")
  ]);
  assert.deepEqual(open.findings.map((item) => item.kind).filter((kind) => /below|same|double|correct/.test(kind)), [], lines(open).join("\n"));
  assert.deepEqual(sure(plain), [], lines(plain).join("\n"));
  assert.ok(plain.findings.some((item) => item.ask && item.kind === "correct") && plain.findings.some((item) => item.ask && item.kind === "below"), lines(plain).join("\n"));
  assert.match(lines(plain).join("\n"), /To decide, no fault by itself, so leave the app as it is: /);
  assert.deepEqual(sure(closed).sort(), ["below", "correct"], lines(closed).join("\n"));
});

test("an app that contradicts itself is at fault without any plan", needs, async () => {
  const number = (rule) => page({ fields: '<label>Name <input id="name"></label> <label>Seats <input id="bed"></label>', script: `${ROWS("all", BY_ID)} ${ADD().replace("if (keep(", `if (${rule}) { say("Type how many"); return; } if (keep(`)}` });
  const steps = STEPS.replace("type #bed north", "type #bed 12");
  const [zero, both] = await Promise.all([run(number('Number(clean("bed")) === 0'), steps), run(number('!(Number(clean("bed")) > 0)'), steps)]);
  assert.deepEqual(sure(zero), ["below"], lines(zero).join("\n")); // Refuses 0 and takes -12.
  assert.deepEqual(both.findings.filter((item) => item.kind === "below"), []);
});

// ---------- none, a few, forty, a long name ----------
const LIST = (style, more = {}) => page({ style, script: `${ROWS("all", BY_ID)} ${ADD()}`, ...more });
const SCREENS = {
  cut: LIST("#list li{display:flex;gap:8px} #list span{white-space:nowrap;overflow:hidden;width:90px;flex:none;text-overflow:ellipsis}"),
  overlap: LIST("#list li{height:20px;margin:0} #list span{display:block}"),
  reach: LIST("#list{height:200px;overflow:hidden}"),
  empty: LIST("", { empty: "" }),
  wide: LIST("#list li{display:flex;width:700px}")
};
test("the list with none, a few, forty and a long name shows what it holds", needs, async () => {
  const [good, ...bad] = await Promise.all([LIST("#list li{display:flex;flex-wrap:wrap;gap:8px}"), ...Object.values(SCREENS)].map((html) => run(html)));
  assert.deepEqual(sure(good), [], lines(good).join("\n"));
  Object.keys(SCREENS).forEach((kind, at) => assert.ok(sure(bad[at]).includes(`screen-${kind}`), `${kind}: ${sure(bad[at])}\n${lines(bad[at]).join("\n")}\n${bad[at].detail}`));
});
