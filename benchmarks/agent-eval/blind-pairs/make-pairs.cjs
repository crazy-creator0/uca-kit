"use strict";
// Makes the eight pairs of PROTOCOL.md. node make-pairs.cjs <out folder>: the page for the people, and beside it the key.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const root = path.join(__dirname, "..", "..", "..");
const look = require(path.join(root, "scripts", "uca-look.cjs"));
const { openBrowser } = require(path.join(root, "scripts", "uca-page-check.cjs"));
const out = path.resolve(process.argv[2] || "pairs-out");

const r = (title, note, when, number) => ({ title, note, when, number });
const SPECS = [
  { task: "queue", name: "Walk-in clinic", line: "Who is next, and why they came.", ask: "You are the nurse at a walk-in clinic. All day you call the next patient.", main: "Call in", act: "Move down", things: "iodine bottle #8A4B2A, scrubs #2F7F86, waiting chair #D9822B", rows: [r("Nadia Rahman", "swollen knee, since yesterday", "9:10"), r("Tom Okafor", "cough", "9:20"), r("Lena Fischer", "stitches out", "9:35"), r("Arun Pillai", "blood pressure", "9:50"), r("Maja Nowak", "back pain", "10:05")] },
  { task: "queue", name: "Bike repairs", line: "What is on the stand next.", ask: "You repair bikes. You take one after the other, in the order they came in.", main: "Start this one", act: "Later", things: "inner tube #C2475A, chain grease #4B5A3C, workshop door #2B6CA3", rows: [r("Blue Peugeot", "brake cable, for Ines", "today 12:00"), r("Cargo bike", "flat rear tire, for Milo", "today 15:00"), r("Folding bike", "gears jump, for Dara", "today 17:00"), r("Red racer", "new chain, for Yusuf", "Saturday"), r("Child's bike", "raise the seat, for Ola", "Saturday")] },
  { task: "enter", name: "Market stall", line: "Each sale as it happens.", ask: "You sell at a market. After every sale you quickly type what was sold.", main: "Add sale", act: "Undo", fields: [["What was sold", "Plum jam"], ["How many", "2"], ["Price", "4.50"]], things: "plum #7A3B69, awning stripe #2E7D5B, paper bag #C89B5A", rows: [r("Goat cheese", "1 for 6.00", "11:42"), r("Plum jam", "2 for 9.00", "11:40"), r("Rye bread", "1 for 4.20", "11:37"), r("Honey, large", "1 for 11.00", "11:31"), r("Eggs", "12 for 3.60", "11:30")] },
  { task: "enter", name: "Meter readings", line: "One reading for each flat.", ask: "You walk through a house and write down the water meter of every flat.", main: "Save reading", act: "Correct", fields: [["Flat", "4 B"], ["Reading", "01827"], ["Remark", ""]], things: "copper pipe #B5623A, water #2A78A8, cellar door #5C7A4A", rows: [r("Flat 4 A", "1,204 m³", "just now"), r("Flat 3 B", "988 m³", "2 min ago"), r("Flat 3 A", "1,530 m³", "4 min ago"), r("Flat 2 B", "76 m³, new meter", "9 min ago"), r("Flat 2 A", "1,311 m³", "11 min ago")] },
  { task: "find", name: "Seed library", line: "312 kinds to borrow.", ask: "You are looking for a bean that you can sow in May and that does not grow tall.", main: "", act: "Borrow", search: "bean", cols: ["Kind", "Sow in", "Height", "Packets"], things: "runner bean flower #C8402F, pea pod #4C8A3B, seed drawer #A8713D", rows: [["Blue Lake bean", "May", "180 cm", "4"], ["Borlotti bean", "May", "60 cm", "2"], ["Broad bean Aguadulce", "November", "110 cm", "9"], ["Dwarf bean Saxa", "May", "40 cm", "6"], ["French bean Cupidon", "June", "45 cm", "1"], ["Runner bean Firestorm", "May", "220 cm", "3"]].map((cells) => ({ ...r(cells[0], `sow in ${cells[1]}, ${cells[2]}, ${cells[3]} packets`, cells[1], cells[3]), cells })) },
  { task: "find", name: "Trains from Lund", line: "Today, all platforms.", ask: "You are at the station and want the earliest train that gets you to Malmö.", main: "", act: "Details", search: "Malmö", cols: ["To", "Leaves", "Arrives", "Platform"], things: "platform sign #1F5FA8, signal lamp #C9402E, rail gravel #7D8A4E", rows: [["Malmö C", "14:02", "14:15", "1"], ["Malmö C, all stops", "14:05", "14:27", "4"], ["Malmö Hyllie", "14:12", "14:36", "1"], ["Malmö C", "14:22", "14:35", "1"], ["Malmö C, all stops", "14:35", "14:57", "4"], ["Malmö Hyllie", "14:42", "15:06", "2"]].map((cells) => ({ ...r(cells[0], `leaves ${cells[1]}, arrives ${cells[2]}, platform ${cells[3]}`, cells[1], cells[3]), cells })) },
  { task: "watch", name: "Bakery oven room", line: "What is in the ovens now.", ask: "This hangs on the wall of a bakery. You look up at it from across the room.", main: "", act: "", things: "oven glow #D9662B, blue apron #2E6FA8, rye crust #7A4A2B", huge: ["6", "minutes until the rye comes out"], rows: [r("Rye, oven 1", "6 min left", "6 min", 88), r("Rolls, oven 2", "11 min left", "11 min", 62), r("Baguette, oven 3", "17 min left", "17 min", 40), r("Brioche, oven 4", "24 min left", "24 min", 15)] },
  { task: "learn", name: "Tie your first fly", line: "Six parts, an evening each.", ask: "You want to learn how to tie a fishing fly and are at the second part.", main: "Next: the body", act: "Open", things: "peacock feather #1F7A6B, red thread #C23B3B, cork #B98A55", text: ["Hold the hook so that its bend points away from you. The thread goes on behind the eye, never in front of it: that is where the knot will sit at the end.", "Wind five turns over the loose end, close together, then cut the rest off. If the thread slips round the hook now, the whole fly will turn later. Pull gently: does it stay?"], rows: [r("What you need", "hook, thread, one feather", "done"), r("The first thread", "5 turns that do not slip", "now"), r("The body", "wool, thin at the front", ""), r("The hackle", "one feather, three turns", ""), r("The head", "a knot that holds", ""), r("Try it in water", "a bowl will do", "")] }
];

const esc = (text) => String(text).replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
function page(spec, id) {
  const { task, rows } = spec;
  // The day or hour has a place of its own in two arrangements; in the others it stands in the line under the name.
  const inLine = task === "queue" && !["agenda", "turn"].includes(id);
  const words = (row) => `<h2>${esc(row.title)}</h2><p>${esc(inLine ? `${row.when}, ${row.note}` : row.note)}</p>`;
  const button = spec.act ? `<button>${esc(spec.act)}</button>` : "";
  const main = spec.main ? `<button class="main">${esc(spec.main)}</button>` : "";
  const list = (cls, items, each) => `<ul class="${cls}">${items.map((row, i) => each(row, i)).join("")}</ul>`;
  const fields = (spec.fields || []).map(([label, value]) => `<label>${esc(label)} <input value="${esc(value)}"></label>`).join("");
  const seek = `<label>Find <input type="search" value="${esc(spec.search || "")}"></label>`;
  const table = spec.cols ? `<table><thead><tr>${spec.cols.map((col) => `<th>${col}</th>`).join("")}<th></th></tr></thead><tbody>${rows.map((row) => `<tr>${row.cells.map((cell) => `<td>${esc(cell)}</td>`).join("")}<td class="number">${button}</td></tr>`).join("")}</tbody></table>` : "";
  const text = (spec.text || []).map((part) => `<p>${esc(part)}</p>`).join("");
  const head = (more = "") => `<header class="head"><h1>${esc(spec.name)}</h1><p>${esc(spec.line)}</p>${more}</header>`;
  const item = (row) => `<li><div>${words(row)}</div>${button}</li>`;
  // What the old arrangements put above their list: the same form, search or text.
  const above = task === "enter" ? `<form class="panel">${fields}${main}</form>` : task === "find" ? `<form class="panel">${seek}</form>` : task === "learn" ? `<section class="panel"><h2>${esc(rows[1].title)}</h2>${text}${main}</section>` : "";
  const top = task === "queue" ? main : "";
  const now = task === "learn" ? 1 : 0;
  switch (id) {
    case "agenda": return `${head(top)}<main class="body">${above}${list("rows agenda", rows, (row, i) => `<li${i === now ? ' class="now"' : ""}><span class="when">${esc(row.when || "")}</span><div>${words(row)}</div>${button}</li>`)}</main>`;
    case "split": return `<div class="split"><header class="side"><h1>${esc(spec.name)}</h1><p>${esc(spec.line)}</p><p class="figure"><b>${rows.length}</b> ${task === "learn" ? "parts" : task === "watch" ? "ovens" : "in the list"}</p>${top}</header><main class="body">${above}${list("rows", rows, item)}</main></div>`;
    // Dots only where something is counted.
    case "counted": return `${head(top)}<main class="body">${above}${list("rows counted", rows, (row) => `<li><div>${words(row)}</div>${row.number ? `<div class="dots">${Array.from({ length: 10 }, (_, n) => `<i${n < (task === "watch" ? row.number / 10 : row.number) ? ' class="taken"' : ""}></i>`).join("")}</div>` : "<span></span>"}${button}</li>`)}</main>`;
    case "ledger": return `<header class="head ledger-bar"><h1>${esc(spec.name)}</h1><p class="figure"><b>${rows.length}</b> ${task === "learn" ? "parts" : task === "watch" ? "ovens" : "in the list"}</p>${top}</header><main class="body">${above}${list("rows ledger", rows, item)}</main>`;
    case "lead": return task === "queue" || !above ? `${head()}<main class="body"><section class="lead"><div>${words(rows[0])}</div>${main}</section>${list("rows", rows.slice(1), item)}</main>` : `${head()}<main class="body">${above}<section class="lead"><div>${words(rows[now])}</div>${button}</section>${list("rows", rows.filter((_, i) => i !== now), item)}</main>`;
    case "cards": return `${head(top)}<main class="body">${above}${list("rows cards", rows, (row, i) => `<li${i === now ? ' class="now"' : ""}><div>${words(row)}</div>${button}</li>`)}</main>`;
    case "index": return `${head(top)}<main class="body">${above}${list("rows index", rows, item)}</main>`;
    case "turn": return `<main class="turn"><section class="side"><h1>${esc(spec.name)}</h1><div>${words(rows[0])}<p>${esc(rows[0].when)}</p></div>${main}</section><section class="body"><h2>Then</h2>${list("rows", rows.slice(1), (row) => `<li><div>${words(row)}</div><span>${esc(row.when)}</span></li>`)}</section></main>`;
    case "entry": return `${head()}<main class="body entry"><form class="panel">${fields}${main}</form><section><h2>Last entries</h2>${list("rows", rows, item)}</section></main>`;
    case "till": return `${head()}<main class="body till"><form class="panel line">${fields}${main}</form>${list("rows", rows, item)}</main>`;
    case "slip": return `<main class="slip"><section class="side"><h1>${esc(spec.name)}</h1><form>${fields}${main}</form></section><section class="body"><h2>Last entries</h2>${list("rows", rows, item)}</section></main>`;
    case "finder": return `${head()}<main class="body finder"><form class="seek">${seek}</form>${table}</main>`;
    case "drawer": return `${head()}<main class="body drawer"><form class="seek">${seek}<label>${esc(spec.cols[1])} <select><option>All</option></select></label></form>${table}</main>`;
    case "register": return `<header class="head ledger-bar"><h1>${esc(spec.name)}</h1><input type="search" aria-label="Find" value="${esc(spec.search)}"></header><main class="body register">${table}</main>`;
    case "wall": return `<main class="wall"><h1>${esc(spec.name)}</h1><p class="huge"><b>${spec.huge[0]}</b>${esc(spec.huge[1])}</p><ul class="more">${rows.slice(1).map((row) => `<li><b>${parseInt(row.when, 10)}</b>${esc(row.title)}</li>`).join("")}</ul></main>`;
    case "tiles": return `${head()}<main class="body">${list("tiles", rows, (row, i) => `<li${i ? "" : ' class="now"'}><b>${parseInt(row.when, 10)} min</b>${esc(row.title)}</li>`)}</main>`;
    case "meters": return `${head()}<main class="body">${list("meters", rows, (row, i) => `<li${i ? "" : ' class="now"'}><span>${esc(row.title)}</span><b>${esc(row.when)}</b><span class="bar"><i style="--part: ${row.number}%"></i></span></li>`)}</main>`;
    case "reader": return `<main class="body reader"><p class="where">${esc(spec.name)}, part 2 of ${rows.length}</p><h1>${esc(rows[1].title)}</h1>${text}${main}</main>`;
    case "stations": return `${head()}<main class="body">${list("stations", rows, (row, i) => `<li${i > 1 ? "" : ` class="${i ? "now" : "done"}"`}><h2>${esc(row.title)}</h2>${i === 1 ? text + main : `<p class="quiet">${esc(row.note)}</p>`}</li>`)}</main>`;
    case "chapter": return `${head()}<main class="body chapter"><nav>${rows.map((row, i) => `<a href="#"${i === 1 ? ' aria-current="true"' : ""}>${esc(row.title)}</a>`).join("")}</nav><article><h2>${esc(rows[1].title)}</h2>${text}${main}</article></main>`;
    default: throw new Error(id);
  }
}

async function main() {
  const work = path.join(out, "work");
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(path.join(work, "fonts"), { recursive: true });
  const fonts = path.join(root, ".agents", "skills", "design-taste-discovery", "fonts");
  for (const name of fs.readdirSync(fonts)) fs.copyFileSync(path.join(fonts, name), path.join(work, "fonts", name));
  const { browser } = await openBrowser();
  const view = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  const pairs = [], key = [];
  for (const [at, spec] of SPECS.entries()) {
    const things = look.parseThings(spec.things);
    if (look.problemWith(things)) throw new Error(`${spec.name}: ${look.problemWith(things)}`);
    let seed = (at + 1) * 101, old, fresh;
    for (;; seed += 1) {
      old = look.makeLooks(things, "page", seed)[0];
      const planned = look.makeLooks(things, "page", seed, "calm", spec.task)[0];
      fresh = { ...old, layout: planned.layout, idea: planned.idea };
      const never = look.MAKES.find((make) => make.id === old.make).never || [];
      if (!never.includes(fresh.layout) && fresh.layout !== old.layout) break;
    }
    const shots = [];
    for (const [side, one] of [["old", old], ["new", fresh]]) {
      fs.writeFileSync(path.join(work, "look.css"), look.lookCss(one));
      const file = path.join(work, `${at + 1}-${side}.html`);
      fs.writeFileSync(file, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${look.lookCss(one)}</style></head><body>${page(spec, one.layout)}</body></html>`);
      await view.goto(`file://${file}`);
      await view.waitForTimeout(250);
      const picture = path.join(work, `${at + 1}-${side}.jpg`);
      await view.screenshot({ path: picture, type: "jpeg", quality: 82 });
      shots.push({ side, picture });
    }
    if (crypto.randomInt(2)) shots.reverse();
    key.push({ pair: at + 1, task: spec.task, seed, a: shots[0].side, b: shots[1].side, old: old.layout, new: fresh.layout, make: old.make });
    pairs.push({ ask: spec.ask, a: fs.readFileSync(shots[0].picture).toString("base64"), b: fs.readFileSync(shots[1].picture).toString("base64") });
  }
  await browser.close();
  fs.writeFileSync(path.join(out, "key.json"), JSON.stringify(key, null, 2));
  const html = fs.readFileSync(path.join(__dirname, "page.html"), "utf8").replace("/*PAIRS*/[]", () => JSON.stringify(pairs));
  fs.writeFileSync(path.join(out, "index.html"), html);
  console.log(`${pairs.length} pairs, ${Math.round(html.length / 1024)} KB`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
