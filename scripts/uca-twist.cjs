#!/usr/bin/env node
"use strict";

// The user's own steps once more, on a copy, with a twist: a name of spaces only, a date in the year 0202, a date long
// past, a number below zero, the same name in other letters, a double click, a save that fails, the page or the app
// started again, a second round after the first. No model call and no opinion: each finding is something this script did
// and saw. 30 Dec 2026: slips of this kind made up most of the points that nine
// benchmark builds lost, and no check had noticed them.
//
//   node scripts/uca-twist.cjs [--dir <app folder>] [--start "<start command>"] --page <url path or file> --steps <file>
//
// uca-check runs it by itself. Exit codes: 0 nothing found or not run (it says why), 1 findings, 2 usage error.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { makeReport, openBrowser, readSteps, runSteps, watchPage } = require("./uca-page-check.cjs");
const right = require("./uca-right.cjs");
const { screens } = require("./uca-screens.cjs");

const LIMIT_MS = 45000;
const FORMS_MAX = 4;
const SETTLE_MS = 1500;
const SIDE_BY_SIDE = 6;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const LOGIN = /pass(?:word|code)?|\bpin\b|login|log-in|signin|sign-in|search|filter|\bfind\b|query/i;
const AHEAD = /pick.?up|collect|deliver|appoint|book|reserv|\bdue\b|deadline|needed|ready.?by|event|visit/i;
// The same, said by the page around the field: only believed when the steps themselves use a day still to come.
const COMING = /\bupcoming\b|\btomorrow\b|\bafter today\b|\bschedul|\bcoming (?:day|week|month|up)|\bplan (?:an?|your|the)\b|\bqueue\b|\bdepart/i;
const FROM_NOW = /\btomorrow or later\b|\bafter today\b|\bfrom (?:today|now) on\b|\btoday or later\b|\bnot in the past\b|\bfuture (?:day|date)s?\b|\bcoming (?:day|date)s?\b/i;
const GONE_BY = /birth|\bborn\b|bought|purchas|receiv|acquir|record|\blog(?:ged)?\b|happened|visited|finished|since|\bmade\b|\blast\b|\bread\b|found|seen|history|start/i;
const COUNT = /amount|price|cost|\bfee|qty|quantity|how.?many|count|servings|\bsize\b|number.?of|hours|minutes|limit|budget|seats|people|guests|places|stock/i;
const MAY_BE_BELOW = /balance|temperature|adjust|discount|change|refund|offset|points|score/i;
const FAILED = /n[o']t (?:be )?(?:saved|save|stored|added|sent|recorded|reach)|could ?n[o']t|can ?n[o']t|failed|failure|error|\bfull\b|problem|unable|try again|offline|no connection|connection|went wrong|unsaved|no space|storage/i;
const TOUCHES_OLD = /edit|rename|delete|remove|cancel|undo|correct|move/i;
// Buttons that promise to do something to an entry; one for a choice made before it may rightly do nothing.
const PROMISES = /^\W*(?:edit|change|rename|correct|delete|remove)\b(?!.*\b(?:selected|all|filters?)\b)/i;
const CORRECTS = /edit|change|rename|correct|fix|update|delete|remove|undo|cancel|void|reopen|take off|move back/i;

// ---------- what the plan allows ----------
// "Allowed: dates from the year 200" in the plan: what looks like a slip and is right for this app is no finding.
const ALLOWS = {
  year: /\b(?:dates?|days?|years?|centur\w+|b\.?c\.?|ancient|medieval|historic\w*|antique\w*)\b/i,
  past: /\b(?:past|old|older|backdat\w*|earlier|ago|before|already|over|historic\w*|ancient|any (?:date|day)|years?|yesterday|afterwards|late)\b/i,
  below: /below (?:zero|0)|negativ|\bminus\b|less than (?:zero|nothing|0)|under (?:zero|0)|\bdebts?\b|\bowes?\b|overdraw|overdrawn|in the red|deduct|penalt/i,
  same: /\bsame\b|\btwice\b|duplicat|\brepeat|again|more than once|\bidentical\b|\balike\b|several times|as often/i,
  double: /\btwice\b|duplicat|\brepeat|again|more than once|several times|as often|(?:each|every) (?:press|click|tap|push)|double|quick/i,
  blank: /\bblank\b|\bempty\b|without an? \w+|no (?:name|title|text|label)|nameless|anonym|unnamed|\bspaces?\b|\boptional\b/i,
  correct: /(?:can ?not|can't|cannot|never|no (?:way|one|body)|nobody|not (?:be )?|no )[^.]{0,40}(?:chang|edit|correct|remov|delet|undo|undone|alter|tak|eras|withdraw)|permanent|\bfinal\b|append|for ever|forever|stays? (?:as|for|in)|set in stone/i,
  next: /clear|empti|throw|wipe|reset|discard|start(?:s|ing)? (?:over|again|fresh|empty)|forget|\bgone\b|blank|replac|without (?:a )?(?:question|asking)/i,
  restart: /forget|forgot|not (?:be )?(?:kept|saved|stored|remembered)|gone (?:when|after|once)|only while|clears? (?:when|after|once|itself)|session|closing|reload/i,
  save: /(?:not|never|without) (?:be )?(?:sav|stor|kept|keep)|offline/i,
  together: right.TOGETHER
};
ALLOWS.second = ALLOWS.next;
function allowedIn(planText) {
  const lines = [...planText.matchAll(/^[\s*#>-]*allowed\b[^:\n]{0,30}:\s*(.+)$/gim)].flatMap((match) => match[1].split(/;\s+/));
  return new Set(Object.keys(ALLOWS).filter((kind) => lines.some((line) => ALLOWS[kind].test(line))));
}

// ---------- the app: a new copy with no data for every run ----------
function dump(file) {
  try {
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(file);
    try {
      return db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()
        .filter(({ name }) => !/session|token|attempt|login/i.test(name))
        .map(({ name }) => `${name}: ${JSON.stringify(db.prepare(`SELECT * FROM "${name.replace(/"/g, '""')}"`).all(), (key, value) => (typeof value === "bigint" ? String(value) : value))}`).join("\n");
    } finally {
      db.close();
    }
  } catch {
    return fs.readFileSync(file, "latin1");
  }
}
const SKIP_DIR = /^(?:node_modules|\.git|\.agents|\.claude|\.opencode|\.uca|scripts|public|tests?)$/;
function storedIn(dir, before, parts = [], depth = 0, base = dir) {
  let text = "";
  const add = (more) => { parts.push(more); text += `\n${more}`; };
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) text += SKIP_DIR.test(entry.name) || depth > 3 ? "" : storedIn(full, before, parts, depth + 1, base);
    else if (/\.(?:db|sqlite3?)$/i.test(entry.name)) add(dump(full));
    else if (/\.(?:json|csv|jsonl|ndjson|txt|dat)$/i.test(entry.name) && !/^package/.test(entry.name) && !/session|token/i.test(entry.name) && !before.has(path.relative(base, full)) && fs.statSync(full).size < 2000000) add(fs.readFileSync(full, "utf8"));
  }
  return text;
}
// The same as data: each file or database table that can be read as JSON, or its lines and cells as lists.
function dataIn(texts) {
  const json = (text) => { try { return [JSON.parse(text)]; } catch { return []; } };
  return texts.flatMap((text) => {
    const whole = json(text);
    if (whole.length) return whole;
    return text.split(/\r?\n/).filter((line) => line.trim()).map((line) => json(line)[0] ?? json(line.replace(/^\w+: /, ""))[0] ?? line.split(/[,;\t|]/).map((cell) => cell.replace(/^"|"$/g, "").trim()));
  });
}
function namesIn(dir, base = dir, found = new Set()) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIR.test(entry.name)) namesIn(full, base, found); } else if (/(^|[\\/])\.uca-workspace[\\/]/.test(full)) found.add(path.relative(base, full));
  }
  return found;
}

// A copy of the app without what it saved so far: test data never meets the user's own.
const DATA_FILE = /\.(?:db|sqlite3?)(?:-\w+)?$|\.log$/i;
function freshCopy(dir) {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "uca-try-"));
  const ignore = path.join(dir, ".gitignore");
  const noData = fs.existsSync(ignore) && fs.readFileSync(ignore, "utf8").split(/\r?\n/).some((line) => /^\/?data\/?(?:\*.*)?$/.test(line.trim()));
  for (const name of fs.readdirSync(dir)) {
    if (/^(?:node_modules|\.git|\.agents|\.claude|\.opencode|\.uca|\.env|coverage)$/.test(name) || (noData && name === "data")) continue;
    fs.cpSync(path.join(dir, name), path.join(copy, name), { recursive: true, filter: (from) => !DATA_FILE.test(from) });
  }
  fs.mkdirSync(path.join(copy, ".uca-workspace"), { recursive: true });
  if (noData) fs.mkdirSync(path.join(copy, "data"), { recursive: true });
  if (fs.existsSync(path.join(dir, "node_modules"))) fs.symlinkSync(path.join(dir, "node_modules"), path.join(copy, "node_modules"), "junction");
  return copy;
}

class App {
  constructor({ dir, start, page }) { Object.assign(this, { dir, start, page, copy: null, server: null }); }
  async fresh() {
    await this.close();
    if (!this.start) return void (this.url = /^https?:/.test(this.page) ? this.page : require("node:url").pathToFileURL(path.resolve(this.dir, this.page)).href);
    this.copy = freshCopy(this.dir);
    this.before = namesIn(this.copy);
    await this.up();
  }
  async up() {
    const { freePort, startServer } = require("./uca-check.cjs");
    this.port = this.port || await freePort();
    const command = /\bPORT=/.test(this.start) ? this.start.replace(/\bPORT=\S+/, `PORT=${this.port}`) : `PORT=${this.port} ${this.start}`;
    this.server = await startServer(this.opened ? command.replace(/^\s*(?:rm\s[^;&]+(?:;|&&)\s*)+/, "") : command, this.copy, `http://localhost:${this.port}${this.page.replace(/^https?:\/\/[^/]+/, "") || "/"}`, 8000);
    this.url = this.server.url;
    if (!this.server.ok) throw new Error("the app did not start in a copy of its folder: the start command has to use the PORT it is given");
  }
  async down() {
    const { stopServer } = require("./uca-check.cjs");
    if (this.server) await stopServer(this.server.child);
    this.server = null;
  }
  async again() { this.opened = true; await this.down(); await this.up(); this.opened = false; }
  stored() { return this.copy ? storedIn(this.copy, this.before) : ""; }
  data() { const parts = []; if (this.copy) storedIn(this.copy, this.before, parts); return dataIn(parts); }
  async close() {
    await this.down();
    if (this.copy) require("./uca-attack.cjs").removeCopy(this.copy);
    this.copy = null;
  }
}

// ---------- what the page shows and keeps ----------
const local = (page) => page.evaluate(() => { try { return JSON.stringify({ ...localStorage }); } catch { return ""; } }).catch(() => "");
const shown = (page) => page.evaluate(() => document.body.innerText).catch(() => "");
const items = (text) => (text.match(/[{,]/g) || []).length;
// The same for a list that may be empty at first: its first entry then counts as much as the next one.
const parts = (text) => (text.match(/[{,]|\[(?=[^\]\s])/g) || []).length;
const count = (text, value) => (value ? text.toLowerCase().split(value.toLowerCase()).length - 1 : 0);

// The field a "type" step names, with what the page says about it. A selector may hold spaces: the shortest that names a field wins.
async function fieldOf(page, step) {
  const words = `${step.selector} ${step.text}`.split(" ");
  const choices = words.slice(1).map((_, index) => ({ selector: words.slice(0, index + 1).join(" "), text: words.slice(index + 1).join(" ") }));
  return page.evaluate((list) => {
    for (const { selector, text } of list) {
      let field = null;
      try { field = document.querySelector(selector); } catch { continue; }
      if (!field || !/^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)) continue;
      const label = (field.labels && field.labels[0] ? field.labels[0].innerText : "") || field.getAttribute("aria-label") || field.placeholder || field.name || field.id;
      return { selector, text, tag: field.tagName, type: field.type, value: field.value, around: `${(field.form || field.parentElement).innerText} ${[...document.querySelectorAll("h1, h2, h3, legend")].map((item) => item.innerText).join(" ")} ${(document.querySelector("h1 ~ p") || {}).innerText || ""}`.slice(0, 1200), min: field.min || "", options: field.tagName === "SELECT" ? [...field.options].filter((option) => option.value && !option.disabled).map((option) => option.label.trim()) : [], label: label.replace(/\s+/g, " ").trim().slice(0, 40), about: `${label} ${field.name} ${field.id} ${field.placeholder || ""}`, required: field.required || field.getAttribute("aria-required") === "true" };
    }
    return null;
  }, choices).catch(() => null);
}

const other = (text) => (text === text.toUpperCase() ? text.toLowerCase() : text.toUpperCase());
// Another value of the same form: another name, another number, another day.
function second(text) {
  if (/^\d{4}-\d\d-\d\d/.test(text)) return text.replace(/-(\d\d)(?=$|T)/, (all, day) => `-${String((Number(day) % 27) + 1).padStart(2, "0")}`);
  if (/^\S+@\S+$/.test(text)) return `z${text}`;
  if (/^[\d\s+()-]+$/.test(text)) return text.replace(/\d(?=\D*$)/, (digit) => String((Number(digit) + 3) % 10));
  if (/^\d\d:\d\d/.test(text)) return text;
  return `Zed ${text}`;
}

async function twist({ dir, start = null, page: target, steps: file, planText = "", limit = LIMIT_MS }) {
  const began = Date.now();
  const left = () => limit - (Date.now() - began);
  const text = fs.readFileSync(file, "utf8");
  const { steps, errors } = readSteps(file, dir);
  if (errors.length) return { status: "SKIP", detail: "not run: the steps file has lines it cannot read", findings: [], tried: 0 };
  const lines = text.split(/\r?\n/);
  const wantOf = (number) => { for (let at = number - 1; at >= 0; at -= 1) { const id = /^\s*#.*?\b(R\d+)\b/.exec(lines[at] || ""); if (id) return id[1]; } return ""; };
  const allowed = allowedIn(planText);
  // What the plan's own requirements say: an app that does otherwise is at fault, whatever a general rule thinks.
  const wishes = planText.split(/\r?\n/).filter((line) => !/^[\s*#>-]*allowed\b/i.test(line)).join("\n");
  const findings = [];
  const find = (kind, step, what, fix) => over || allowed.has(kind) || findings.some((item) => item.kind === kind && (kind === "correct" || item.at === step.selector)) || findings.push({ kind, at: step.selector, id: wantOf(step.number), what, fix });
  // What it saw, but what only the subject can judge: told, and never a FAIL.
  const ask = (...found) => { const had = findings.length; find(...found); if (findings.length > had) findings[had].ask = true; };
  let tried = 0;
  let over = false; // What a try says after its time was up, on a page that is being closed, counts for nothing.
  // What this app gives a reason to try, and what of it was really tried: the rest is said, never passed over.
  const wanted = new Set(), done = new Set();
  const did = (kind) => { tried += 1; done.add(kind); };
  const opened = await openBrowser();
  if (!opened) return { status: "SKIP", detail: "not run: no browser", findings, tried };
  const { browser } = opened;
  
  // One run of the steps from an empty start, with something to look or change in between.
  const run = async (make) => {
    const app = new App({ dir, start, page: target });
    apps.add(app);
    await app.fresh();
    const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
    const plain = () => ({ browser, url: app.url, cwd: dir, answer: "", pageErrors: [], consoleErrors: [], refused: [] });
    // A few steps of our own. When one of them finds nothing to type in, the rest would only wait for it too.
    const small = (at, list) => { const own = makeReport(); return runSteps(at, list, own, { ...plain(), before: () => (own.failed || left() < 1000 ? "stop" : "") }); };
    // An app with a server is judged by what the server keeps: what the page remembers beside it, such as the last name
    // typed, is no entry.
    const state = async (at) => (app.server && app.stored().trim()) || `${await local(at)}\n${app.stored()}`;
    const changed = async (at, before, wait = SETTLE_MS) => {
      const until = Date.now() + wait;
      for (;;) {
        const now = await state(at);
        if (now !== before) return now;
        if (Date.now() > until) return null;
        await sleep(100);
      }
    };
    const session = plain();
    // Everything the app keeps, as data: to tell one entry from another.
    const stored = async () => [...dataIn(await page.evaluate(() => Object.values({ ...localStorage })).catch(() => [])), ...app.data()];
    Object.assign(session, make({ app, small, state, changed, plain, stored, answer: (words) => { session.answer = words; } }));
    watchPage(page, session);
    const report = makeReport();
    try {
      await page.goto(app.url, { waitUntil: "load", timeout: 15000 });
      await runSteps(page, steps, report, session);
    } finally {
      await page.close().catch(() => {});
      await app.close();
      apps.delete(app);
    }
    return report;
  };
  const apps = new Set();
  // Several runs side by side, each with its own app, page and data.
  const all = async (tasks) => {
    const queue = [...tasks];
    let timer = null;
    const late = new Promise((resolve) => { timer = setTimeout(() => { over = true; resolve(); }, Math.max(left(), 0)); }); // A try that hangs takes nobody's time.
    await Promise.race([late, Promise.all(Array.from({ length: SIDE_BY_SIDE }, async () => { while (queue.length && left() > 5000) await queue.shift()().catch(() => {}); }))]);
    clearTimeout(timer);
    over = true;
  };

  try {
    // 1. The steps as they are: which clicks save something, and what is there at the end.
    const saves = [];
    const values = new Map(); // What was typed, with the field it was typed in.
    let typed = [];
    let before = "";
    let end = null;
    const isSubmit = (step) => step.kind === "click" || (step.kind === "press" && step.key === "Enter");
    const first = await run(({ app, state, changed }) => ({
      before: async (step, page) => {
        if (step.kind === "type") {
          const field = await fieldOf(page, step);
          if (field) typed.push({ step, field });
        } else if (/^(?:open|device|reload)$/.test(step.kind)) typed = [];
        if (isSubmit(step)) before = await state(page);
      },
      after: async (step, page) => {
        if (!isSubmit(step)) return;
        const now = await changed(page, before, typed.length ? 700 : 300);
        if (now) {
          const next = steps.slice(steps.indexOf(step) + 1);
          const stop = next.findIndex((item) => !/^(?:expect-text|expect-seen|wait)$/.test(item.kind));
          const says = next.slice(0, stop === -1 ? undefined : stop).filter((item) => item.text).map((item) => item.text);
          saves.push({ step, typed, says, before, now });
          for (const { field } of typed) if (/[\p{L}]{3}/u.test(field.text) && field.tag !== "SELECT" && !LOGIN.test(field.about) && count(now, field.text) > count(before, field.text)) values.set(field.text, field.selector);
        }
        if (step.kind === "click" || now) typed = [];
      },
      end: async (pages) => {
        const texts = [];
        for (const page of pages) texts.push(await shown(page));
        const controls = [];
        for (const page of pages) controls.push(await page.evaluate((own) => [...document.querySelectorAll("button, a, [role=button], summary, input, select, textarea, [contenteditable]")].map((item) => `${item.innerText || ""} ${item.getAttribute("aria-label") || ""} ${item.title || ""} ${item.id} ${item.className} ${Object.keys(item.dataset || {}).join(" ")} ${/^(?:INPUT|TEXTAREA)$/.test(item.tagName) && !own.some((selector) => item.matches(selector)) ? item.value : ""}`).join("\n"), [...new Set(values.values())]).catch(() => ""));
        end = { text: texts.join("\n"), controls: controls.join("\n"), stored: `${(await Promise.all(pages.map(local))).join("\n")}\n${app.stored()}` };
        // Opened again, and for an app with a server also started again.
        if (app.server) await app.again();
        const kept = await Promise.all(pages.map(local));
        const reopen = () => Promise.all(pages.map((page) => page.reload({ waitUntil: "load", timeout: 15000 }).catch(() => {})));
        let gone = [];
        for (let look = 0; look < 4; look += 1) {
          await sleep(300);
          // A busy browser can lose the localStorage of a page that has just written it. That is not the app: what was
          // stored is put back and the page opened again. An app that wipes or ignores it at its start still shows it.
          if (look) await Promise.all(pages.map((page, at) => page.evaluate((text) => { for (const [key, value] of Object.entries(JSON.parse(text || "{}"))) localStorage.setItem(key, value); }, kept[at]).catch(() => {})));
          if (look) await sleep(300 * look);
          await reopen();
          await sleep(500);
          const later = `${(await Promise.all(pages.map(shown))).join("\n")}\n${(await Promise.all(pages.map(local))).join("\n")}\n${app.stored()}`;
          gone = [...values.keys()].filter((value) => count(end.text, value) && !count(later, value));
          if (!gone.length) break;
        }
        did("started again");
        const from = gone.length && saves.find((save) => save.typed.some(({ field }) => field.text === gone[0]));
        if (from) find("restart", from.step, `"${gone[0]}" is gone after the ${app.server ? "app was started" : "page was opened"} again`, "save it when it is entered, and load what is saved on every start");
      }
    }));
    if (first.failed > 5) return { status: "SKIP", detail: "not run: the steps themselves do not pass yet", findings, tried };

    const forms = [];
    for (const save of saves) {
      const real = save.typed.filter(({ field }) => !LOGIN.test(field.about) && field.type !== "password");
      if (!real.length || real.length < save.typed.length || forms.some((form) => form.step.selector === save.step.selector)) continue;
      forms.push({ ...save, typed: real });
    }

    // Nothing on any page lets the user put a typed name right again.
    const open = [...values.keys()].filter((value) => count(end.text, value));
    if (open.length) {
      if (!CORRECTS.test(end.controls) && !/[✎✏✕×🗑]/u.test(end.controls) && !open.some((value) => count(end.controls, value))) {
        // No word for it: press what stands beside the entry, one after the other, and see whether it can go or change.
        let way = false;
        await run(({ state }) => ({
          end: async (pages) => {
            for (const page of pages) for (let at = 0; at < 6 && !way && left() > 4000; at += 1) {
              const was = await state(page);
              const there = await page.evaluate(({ value, index, own }) => {
                const near = (item) => { for (let up = item.parentElement, level = 0; up && level < 5 && !/^(?:BODY|MAIN)$/.test(up.tagName); up = up.parentElement, level += 1) if (up.textContent.toLowerCase().includes(value.toLowerCase())) return true; return false; };
                const button = [...document.querySelectorAll("button, [role=button], summary, input[type=checkbox]")].filter((item) => !item.disabled && !own.some((selector) => { try { return item.matches(selector); } catch { return false; } }) && near(item))[index];
                if (button) button.click();
                return Boolean(button);
              }, { value: open[0], index: at, own: saves.map((save) => save.step.selector).filter((selector) => selector && !/nth|:first|:last|\[data-/.test(selector)) }).catch(() => false);
              if (!there) break;
              await sleep(400);
              const now = await state(page);
              const controls = await page.evaluate(() => [...document.querySelectorAll("button, a, input, textarea")].filter((item) => item.getClientRects().length).map((item) => `${item.innerText || ""} ${item.getAttribute("aria-label") || ""} ${item.value || ""}`).join("\n")).catch(() => "");
              way = count(now, open[0]) < count(was, open[0]) || CORRECTS.test(controls) || count(controls, open[0]) > 0;
            }
          }
        }));
        did("correcting an entry");
        const from = saves.find((save) => save.typed.some(({ field }) => field.text === open[0]));
        if (!way) (/\b(?:edit|correct|change|rename|remove|delete|cancel)\w*\b/i.test(wishes) ? find : ask)("correct", from.step, `"${open[0]}" is saved and no page has a way to change or remove it`, "let the user correct a wrong entry (edit, or remove with a question first)");
      }
    }

    // 2. Each form with values nobody means. The page stays open while it refuses; once it saved one, a new start.
    const tasks = [];
    if (forms.length > FORMS_MAX) wanted.add(`${forms.length - FORMS_MAX} more form(s)`);
    for (const form of forms.slice(0, FORMS_MAX)) {
      const names = form.typed.filter(({ field }) => field.tag === "INPUT" && field.type === "text" && field.text.length <= 120 && !/[;\n]|^[\d.,:\s/-]+$/.test(field.text) && !/optional|note|message|comment|remark/i.test(field.about));
      const main = names.find(({ field }) => steps.some((step) => /^expect/.test(step.kind) && step.text && step.text.includes(field.text))) || names[0];
      const probes = [];
      if (main && form.step.kind === "click") probes.push({ kind: "blank", part: main, value: "   ", sure: main.field.required, what: `spaces only are saved as "${main.field.label}"`, fix: "cut the spaces off, then refuse an empty one with a message beside the field" });
      for (const part of form.typed) {
        const { field } = part;
        const day = /^\d{4}-\d\d-\d\d/.exec(field.text);
        if (day) {
          probes.push({ kind: "year", part, value: field.text.replace(/^\d{4}/, "0202"), seen: "0202", sure: /0202|impossible (?:date|year)|wrong year/i.test(wishes) || (field.min && field.min > "0202-12-31"), what: `a date in the year 0202 is saved as "${field.label}" (a slip while typing 2026)`, fix: "refuse a date that cannot be meant, in the page and on the server, and say why" });
          const ahead = AHEAD.test(field.about) ? !/birth|born/i.test(field.about) : Date.parse(day[0]) > Date.now() && COMING.test(field.around) && !GONE_BY.test(field.about);
          if (ahead) probes.push({ kind: "past", part, sure: FROM_NOW.test(field.around) || /(?:past|over|old|earlier)[^.\n]{0,50}(?:refus|not (?:allowed|accepted|taken))|(?:no|refuse[sd]?|only)[^.\n]{0,20}(?:past|future|coming) (?:date|day)/i.test(wishes) || Boolean(field.min && Date.parse(field.min) > Date.now() - 300 * 864e5), value: `${new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)}${field.text.slice(10)}`, what: `a day more than a year ago is saved as "${field.label}" without a word`, fix: "refuse a day that is over, or ask \"this day is over, save anyway?\"" });
        } else if (field.tag === "INPUT" && /^\d+(?:[.,]\d+)?$/.test(field.text) && !MAY_BE_BELOW.test(field.about) && (field.type === "number" || COUNT.test(field.about))) {
          probes.push({ kind: "below", part, value: `-${field.text}`, sure: (field.min !== "" && Number(field.min) >= 0) || /(?:below zero|negative|minus)[^.\n]{0,40}(?:refus|not (?:allowed|accepted|taken))|refus\w*[^.\n]{0,30}(?:below zero|negative|minus)/i.test(wishes), seen: `-${field.text}`, what: `-${field.text} is saved as "${field.label}"`, fix: "refuse a number below zero, in the page and on the server" });
        }
      }
      for (let at = probes.length - 1; at >= 0; at -= 1) if (allowed.has(probes[at].kind)) probes.splice(at, 1);
      const NAMES = { bare: "nothing at all", zero: "zero", blank: "spaces only", year: "the year 0202", past: "a day long over", below: "a number below zero" };
      for (const { kind } of probes) wanted.add(NAMES[kind]);
      if (probes.length) tasks.push(async () => { while (probes.length && left() > 6000) {
        let saved = false;
        await run(({ small, state, changed }) => ({
          before: async (step, page) => {
            if (step !== form.step) return "";
            while (probes.length && !saved && left() > 3000) {
              const probe = probes.shift();
              const was = await state(page);
              did(NAMES[probe.kind]);
              await small(page, form.typed.map(({ step: item }) => (item === probe.part.step ? { ...item, selector: probe.part.field.selector, text: probe.value } : item)));
              const typedIn = await page.evaluate((selector) => (document.querySelector(selector) || {}).value, probe.part.field.selector).catch(() => null);
              if (typedIn !== probe.value) continue; // The field itself does not take it.
              await small(page, [form.step]);
              const now = await changed(page, was, 900);
              if (!now) { if (probe.after) find(probe.after.kind, form.step, `${probe.after.what}, and ${probe.kind === "bare" ? "an empty one" : "0"} is refused`, probe.after.fix); continue; }
              saved = true;
              // A general rule is no fault by itself. It is one when the app contradicts itself: it refuses an empty name and
              // takes one of spaces, it refuses 0 and takes -5.
              if (probe.seen && count(now, probe.seen) <= count(was, probe.seen)) continue;
              const counter = { blank: ["bare", ""], below: ["zero", "0"] }[probe.kind];
              if (counter && !probe.sure) { probes.unshift({ ...probe, kind: counter[0], value: counter[1], seen: undefined, after: probe }); continue; }
              if (probe.after) ask(probe.after.kind, form.step, probe.after.what, probe.after.fix);
              else (probe.sure ? find : ask)(probe.kind, form.step, probe.what, probe.fix);
            }
            return "stop";
          }
        }));
      } });

      // A button in a list row: the second press meets another row, or undoes the first.
      const row = /nth|:first|:last|\b(?:li|tr)\b|\[data-/.test(form.step.selector || "");
      // The same entry twice; and when that is refused, the same in other letters.
      if (main && !row) wanted.add("the same entry twice");
      if (main && !row) tasks.push(async () => {
        await run(({ small, state, changed }) => ({
          before: async (step, page) => {
            if (step !== form.step) return "";
            // Saves the form with this value in this field; with "rest", every other field gets another value.
            const again = async (part, value, rest = false) => {
              const was = await state(page);
              await small(page, [...form.typed.map(({ step: item, field }) => ({ ...item, selector: field.selector, text: item === part.step ? value : rest && field.tag !== "SELECT" ? second(field.text) : field.text })), form.step]);
              const now = await changed(page, was, 900);
              return now && count(now, value) > count(was, value) ? now : null;
            };
            if (!await again(main, main.field.text)) return "stop";
            const exact = await again(main, main.field.text);
            did("the same entry twice");
            if (!exact) {
              // Which field may not come twice? The one that is refused although all others changed.
              for (const part of names) {
                const { text: said } = part.field;
                const rest = form.typed.length > 1;
                if (rest && await again(part, said, true)) continue;
                const saved = await again(part, other(said), rest) ? other(said) : await again(part, `${said} `, rest) ? `${said} ` : "";
                if (saved) { find("same", form.step, `"${said}" twice is refused, but "${saved}" beside it is saved as another one`, "compare without spaces at the ends and without capitals"); break; }
              }
            } else if (/name|person|who/i.test(main.field.about) && /same[^\n]{0,60}twice[^\n]{0,40}refus|duplicates?[^\n]{0,30}refus/i.test(planText)) find("same", form.step, `"${main.field.text}" is saved twice, and the plan says that is refused`, "look for the same entry before saving, on the server too");
            else if (form.typed.length === 1) ask("same", form.step, `"${main.field.text}" is saved twice without a word`, "if it can be there only once, say that it is there already, whatever the capitals and spaces");
            return "stop";
          }
        }));
      });

      // Two quick clicks on the button.
      if (!row && form.step.kind === "click") wanted.add("a double click");
      if (!row && form.step.kind === "click") tasks.push(async () => {
        const grown = (now, was) => (main ? count(now, main.field.text) - count(was, main.field.text) : parts(now) - parts(was));
        const once = grown(form.now, form.before);
        await run(({ state, changed }) => ({
          before: async (step, page) => {
            if (step !== form.step) return "";
            const was = await state(page);
            const twoClicks = (from) => {
              let button = from;
              try { button = typeof from === "string" ? document.querySelector(from) : from; } catch { return false; }
              if (!button) return false;
              const press = (detail) => button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
              press(1);
              setTimeout(() => { if (button.isConnected && !button.disabled) press(2); }, 60);
              return true;
            };
            // text= and other forms that only Playwright knows go through its own locator.
            const there = await page.evaluate(twoClicks, form.step.selector).catch(() => false) || (page.keyboard && await page.locator(form.step.selector).first().evaluate(twoClicks, null, { timeout: 2000 }).catch(() => false));
            if (!there || once <= 0) return "stop";
            did("a double click");
            await changed(page, was);
            await sleep(500);
            const twice = grown(await state(page), was);
            // A form that empties itself meant one entry. One that stays filled may be made to be pressed again and again.
            const filled = main && await page.evaluate((selector) => { const field = document.querySelector(selector); return Boolean(field && field.value); }, main.field.selector).catch(() => false);
            if (twice >= once * 2) (main && !filled ? find : ask)("double", form.step, `a double click on ${form.step.selector} saves ${main ? `"${main.field.text}"` : "the entry"} twice`, "switch the button off until the answer is there, and empty the form after it");
            return "stop";
          }
        }));
      });
    }

    // 2b. The entry that was pressed is the one that changes; and the list with none, a few and many.
    const loggedIn = (step) => step.kind === "type" && LOGIN.test(step.selector);
    for (const form of forms.slice(0, 2)) {
      const names = form.typed.filter(({ field }) => field.tag !== "SELECT" && /^(?:text|textarea|search)$/.test(field.type) && /[\p{L}]{3}/u.test(field.text) && values.has(field.text));
      // No name: then a number the entry goes by, or what was chosen from a list.
      const main = names.find(({ field }) => steps.some((step) => /^expect/.test(step.kind) && step.text && step.text.includes(field.text))) || names[0] || form.typed.find(({ field }) => field.tag === "INPUT" && /^\d{1,6}$/.test(field.text) && count(form.now, field.text) > count(form.before, field.text)) || form.typed.find(({ field }) => field.tag === "SELECT" && field.options.length > 2);
      if (!main) continue;
      const mine = { ...form, main: main.field, saved: saves.map((save) => save.step) };
      const openers = right.wayIn(steps, mine, loggedIn);
      const at = (work) => run(({ small, state, changed, stored, answer }) => ({
        before: async (step, page) => {
          if (step !== form.step) return "";
          await work({ page, small, state, changed, stored, answer }).catch((error) => { if (process.env.UCA_DEBUG) console.error(error); });
          return "stop";
        }
      }));
      wanted.add("which entry changes");
      const scenes = ["plain", "search", "view", "removed", "twins"];
      for (const name of scenes) tasks.push(async () => {
        const once = async (slow) => {
          let got = null;
          await at(({ page, small, state, changed, stored, answer }) => right.scene({ name, page, state, changed, stored, answer, left, together: allowed.has("together"), entries: new right.Entries({ page, small, stored, form: mine, openers, slow }), tried: () => did("which entry changes"), found: (finding) => { got = got || finding; } }));
          return got;
        };
        const first = await once(false);
        if (!first || left() < 4000) return;
        const again = await once(true);
        if (again && again.kind === first.kind) find("right", form.step, again.what, "find the entry by an id of its own that never comes twice and never changes (crypto.randomUUID()), not by its place in the list or its name");
      });
      if (form === forms[0] && /[\p{L}]{3}/u.test(main.field.text) && main.field.tag !== "SELECT") tasks.push(async () => { await at(({ page, small, stored }) => screens({ page, left, entries: new right.Entries({ page, small, stored, form: mine, openers }), look: (list) => page.evaluate(right.lookAtRows, { values: list, up: null }), tried: () => did("none, few and many entries"), find: (kind, what, fix) => find(`screen-${kind}`, form.step, what, fix), ask: (kind, what, fix) => ask(`screen-${kind}`, form.step, what, fix) })); });
    }

    // 3. The save fails: a full or closed store, a server that is not reached.
    const kinds = saves.filter((save, index) => saves.findIndex((item) => item.step.selector === save.step.selector) === index && save.typed.every(({ field }) => !LOGIN.test(field.about)));
    const silent = [];
    if (kinds.length) wanted.add("a failed save");
    for (const save of kinds.slice(0, FORMS_MAX)) tasks.push(async () => {
      await run(({ small, state, changed }) => ({
        before: async (step, page) => {
          if (step !== save.step) return "";
          const was = await shown(page), stored = await local(page);
          const began = await state(page);
          await page.evaluate(() => {
            const { setItem } = Storage.prototype, { send } = XMLHttpRequest.prototype, { fetch } = window;
            window.__ucaMend = () => { Storage.prototype.setItem = setItem; XMLHttpRequest.prototype.send = send; window.fetch = fetch; };
            Storage.prototype.setItem = () => { throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); };
            window.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
            XMLHttpRequest.prototype.send = function () { setTimeout(() => this.dispatchEvent(new Event("error")), 10); };
          });
          const address = page.url();
          await small(page, [step]);
          await sleep(900);
          if (page.url() !== address) return "stop"; // A form sent the plain way: the browser says it itself.
          if ((await local(page)) !== stored) return "stop"; // Saved all the same (localStorage.name = value): nothing failed.
          did("a failed save");
          const now = await shown(page);
          const fresh = now.split("\n").filter((line) => line.trim() && !was.includes(line.trim()));
          const said = save.says.find((words) => !was.includes(words) && now.includes(words));
          if (fresh.some((line) => FAILED.test(line))) {
            // It said so. The user presses again once it works: the entry is there once, not twice and not lost.
            const mine = save.typed.map(({ field }) => field).filter((field) => field.type === "text" && /[\p{L}]{3}/u.test(field.text) && count(save.now, field.text) > count(save.before, field.text))[0];
            if (!mine) return "stop";
            wanted.add("saving again after a failed save");
            await page.evaluate(() => window.__ucaMend());
            await small(page, [step]);
            await changed(page, began);
            await sleep(400);
            const more = count(await state(page), mine.text) - count(began, mine.text), one = count(save.now, mine.text) - count(save.before, mine.text);
            did("saving again after a failed save");
            const typed = await page.evaluate(() => [...document.querySelectorAll("input, textarea")].map((item) => item.value).join("\n")).catch(() => mine.text);
            const button = step.selector || step.key;
            if (more >= one * 2) find("again", step, `the save failed and said so; ${button} pressed again saves "${mine.text}" twice`, "add the entry to the list only after the save worked");
            else if (!more && !count(typed, mine.text) && !count(await shown(page), mine.text)) find("again", step, `the save failed and said so, but "${mine.text}" is gone from the form and was never saved`, "empty the form only after the save worked");
            return "stop";
          }
          const name = step.selector || step.key;
          if (said) find("save", step, `when the save fails, the page still says after ${name} "${said}" and nothing says that it was not saved`, "show the success only after the save worked; else say it was not saved, and keep that on the screen");
          else silent.push({ step, name });
          return "stop";
        }
      }));
    });

    // A button that promises to change or remove an entry and does nothing at all.
    if (values.size) tasks.push(async () => { await run(({ state }) => ({
      end: async ([page]) => {
        let heard = 0;
        page.on("dialog", () => { heard += 1; });
        // Copying, printing and opening a window leave no trace in the page.
        await page.evaluate(() => { window.__ucaHeard = 0; for (const [owner, name] of [[window, "open"], [window, "print"], [navigator.clipboard, "writeText"]]) if (owner) owner[name] = () => { window.__ucaHeard += 1; return name === "writeText" ? Promise.resolve() : null; }; }).catch(() => {});
        const look = async () => `${await state(page)}\n${page.url()}\n${await page.evaluate(() => { const at = document.activeElement; return `${document.documentElement.outerHTML}\n${[...document.querySelectorAll("input, textarea, select, dialog, details")].map((item) => `${item.value} ${item.checked} ${item.open}`).join("|")}\n${scrollY} ${window.__ucaHeard} ${performance.getEntriesByType("resource").length}\n${at && !/^(?:BUTTON|A|BODY)$/.test(at.tagName) ? at.outerHTML : ""}`; })}`;
        const seen = new Set();
        while (seen.size < 4 && left() > 4000) {
          // The gentle ones first: after a removal there may be nothing left to press.
          const name = await page.evaluate(({ source, had }) => {
            for (const item of document.querySelectorAll("[data-uca-press]")) item.removeAttribute("data-uca-press");
            const called = (item) => (item.innerText.trim() || item.getAttribute("aria-label") || item.title || "").replace(/\s+/g, " ");
            const all = [...document.querySelectorAll("button, [role=button]")].filter((item) => item.getClientRects().length && !item.disabled && item.getAttribute("aria-disabled") !== "true" && new RegExp(source, "i").test(called(item)) && !had.includes(called(item).split(" ")[0].toLowerCase()));
            const button = all.find((item) => !/delete|remove/i.test(called(item))) || all[0];
            if (!button) return "";
            button.setAttribute("data-uca-press", "");
            return called(button);
          }, { source: PROMISES.source, had: [...seen] }).catch(() => "");
          if (!name) return;
          seen.add(name.split(" ")[0].toLowerCase());
          const was = await look(), before = heard;
          const pressed = await page.click("[data-uca-press]", { timeout: 1500 }).then(() => true, () => false);
          if (!pressed) continue;
          did("buttons that do nothing");
          await sleep(700);
          if (heard === before && await look() === was) find("dead", { number: steps[steps.length - 1].number, selector: name }, `"${name.slice(0, 40)}" is there to press and nothing happens`, "make it work, or take it away");
          await (page.keyboard || page).press("Escape").catch(() => {});
        }
      }
    })); });

    // 4. A second round after the first, with other names: what the first one left must still be there.
    if (values.size) wanted.add("a second round");
    if (values.size && !steps.some((step) => step.kind === "click" && TOUCHES_OLD.test(step.selector))) {
      const pairs = [...new Map(steps.filter((step) => step.kind === "type").map((step) => [step.text, second(step.text)]))].filter(([from]) => from.length > 1).sort((a, b) => b[0].length - a[0].length);
      const swap = (value) => { const hit = pairs.find(([from]) => value === from) || pairs.find(([from]) => /[\p{L}]{3}/u.test(from) && value.includes(from)); return hit ? value.replace(hit[0], hit[1]) : value; };
      const next = steps.map((step) => (step.text ? { ...step, text: LOGIN.test(step.selector) ? step.text : swap(step.text) } : step));
      tasks.push(async () => { await run(({ app, small, state, plain }) => ({
        end: async (pages) => {
          let kept = await state(pages[0]);
          const there = [...values].filter(([value]) => count(kept, value));
          let now = [];
          let asked = 0;
          pages[0].on("dialog", () => { asked += 1; });
          did("a second round");
          await small(pages[0], [{ number: 0, kind: "open", path: app.server ? new URL(app.url).pathname : "/" }]).catch(() => {});
          await runSteps(pages[0], next, makeReport(), {
            ...plain(),
            before: async (step) => { if (left() < 1500) return "stop"; if (step.kind === "type") now.push(step.selector); else if (/^(?:open|device|reload)$/.test(step.kind)) now = []; return ""; },
            after: async (step, page) => {
              if (!isSubmit(step)) return;
              await sleep(150);
              const after = await state(page);
              const gone = page === pages[0] ? there.filter(([value, field]) => count(kept, value) && !count(after, value) && !now.some((item) => field.startsWith(item))) : [];
              if (gone.length && !asked) find("second", step, `${step.selector || step.key} in a second round throws away ${gone.length} entr${gone.length === 1 ? "y" : "ies"} of the first, such as "${gone[0][0]}", without a question`, "keep the earlier ones where the user finds them, or ask before they go");
              if (page === pages[0]) kept = after;
              if (step.kind === "click") now = [];
            }
          });
        }
      })); });
    }
    // A button for the next one ("New race", "Next round"): the one before it must not go with the click.
    if (values.size) tasks.push(async () => { await run(({ state }) => ({
      end: async ([page]) => {
        let asked = false;
        page.on("dialog", () => { asked = true; });
        for (let index = 0; index < 4 && left() > 3000; index += 1) {
          const was = await state(page);
          asked = false;
          const name = await page.evaluate((at) => {
            window.__ucaNext = window.__ucaNext || [...document.querySelectorAll("button")].filter((item) => item.getClientRects().length && !item.disabled && /^\W*(?:(?:start|begin|open)\s+)?(?:an?\s+|the\s+)?(?:new|next|another|reset|clear|start over)\b/i.test(item.innerText.trim()));
            const button = window.__ucaNext[at];
            if (!button || !button.isConnected) return "";
            button.click();
            return button.innerText.trim().replace(/\s+/g, " ").slice(0, 40);
          }, index).catch(() => "");
          if (!name) return;
          did("a \"New ...\" button");
          await sleep(600);
          const now = await state(page);
          const names = [...values.keys()].filter((value) => count(was, value) && !count(now, value));
          // "Next week" may only turn a page: there, only a name that is gone counts.
          if (!names.length && (items(was) - items(now) < 3 || /\b(?:page|day|week|month|year)\b/i.test(name))) continue;
          // It asked first: whether the earlier one is still wanted is for the subject to say.
          (asked ? ask : find)("next", { number: steps[steps.length - 1].number, selector: name }, `"${name}" throws away what was recorded before it, and no page shows it afterwards`, "keep the earlier ones in a list the user can open");
          return;
        }
      }
    })); });
    await all(tasks);
    over = false;
    if (silent.length) find("save", silent[0].step, `when the save fails, ${[...new Set(silent.map((item) => item.name))].join(", ")} say${silent.length > 1 ? "" : "s"} nothing about it`, "say on the screen that it was not saved and keep what was typed; do it once, where the app saves");
  } catch (error) {
    if (!tried) return { status: "SKIP", detail: `not run: ${String(error.message || error).split("\n")[0].slice(0, 120)}`, findings, tried };
  } finally {
    await browser.close().catch(() => {});
    for (const app of apps) await app.close();
  }
  if (!tried) return { status: "SKIP", detail: "not run: no step saves anything it can see", findings, tried };
  const sure = findings.filter((item) => !item.ask).length;
  const missed = [...wanted].filter((kind) => !done.has(kind));
  return { status: sure ? "FAIL" : "PASS", detail: `${tried} tries nobody means (empty, wrong day, twice, a failed save, started again, a second round), ${sure} finding(s)${findings.length > sure ? `, ${findings.length - sure} to decide` : ""}${missed.length ? `; not tried: ${missed.join(", ")}` : ""}`, findings, tried };
}

const short = (text) => text.replace(/"([^"]{50})[^"]+"/g, '"$1…"');
// One line for each kind of finding: the same slip in three forms is one thing to fix.
const lines = (result) => [...new Set(result.findings.map((item) => item.kind))].filter((kind) => kind !== "past" || !result.findings.some((item) => item.kind === "year")).map((kind) => {
  const all = result.findings.filter((item) => item.kind === kind);
  const same = all.some((item) => !item.ask) ? all.filter((item) => !item.ask) : all;
  const past = kind === "year" && result.findings.some((item) => item.kind === "past");
  const ids = [...new Set(same.map((item) => item.id).filter(Boolean))].join(", ");
  return `${same[0].ask ? "To decide, no fault by itself, so leave the app as it is: " : ""}${ids ? `${ids}: ` : ""}${same.slice(0, 3).map((item) => short(item.what)).join("; ")}${past ? "; so is a day more than a year ago" : ""}. ${same[0].ask ? "Only if the plan or the user wants it" : "Fix"}: ${same[0].fix}${past ? "; for a day that is over, refuse it or ask first" : ""}`;
});

async function main(argv) {
  const options = { "--dir": ".", "--start": null, "--page": null, "--steps": null };
  for (let index = 0; index < argv.length; index += 2) {
    if (!(argv[index] in options) || argv[index + 1] === undefined) {
      console.error('Usage: node scripts/uca-twist.cjs [--dir <app folder>] [--start "<start command>"] --page <url path or file> --steps <file>');
      return argv[index] === "--help" ? 0 : 2;
    }
    options[argv[index]] = argv[index + 1];
  }
  if (!options["--page"] || !options["--steps"]) return main(["--usage"]);
  const plan = path.join(options["--dir"], ".uca", "chain", "plan.md");
  const result = await twist({ dir: path.resolve(options["--dir"]), start: options["--start"], page: options["--page"], steps: path.resolve(options["--steps"]), planText: fs.existsSync(plan) ? fs.readFileSync(plan, "utf8") : "", limit: Number(process.env.UCA_TWIST_LIMIT_MS) || LIMIT_MS });
  console.log(`${result.status} twist: ${result.detail}`);
  for (const line of lines(result)) console.log(`  ${line}`);
  return result.status === "FAIL" ? 1 : 0;
}

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { console.error(error.message); process.exitCode = 2; });

module.exports = { allowedIn, freshCopy, lines, second, twist };
