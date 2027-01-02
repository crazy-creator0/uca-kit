"use strict";

// Did the right entry change? Used by uca-twist.cjs; it runs nothing by itself.
//
// 2 Jan 2027: every check saw that something changed after a click, and none saw which entry it was. So it makes some
// entries with the steps' own form, presses what stands beside one of them, and compares all entries before and after,
// in what the app stores and, where that does not tell, on the page. Again with a search, in another order, after an
// earlier removal, and with two entries of the same name. A finding is made a second time, slowly, before it is told.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const NAMES = ["Milo", "Bruno", "Zelda", "Alba", "Tessa", "Ivo", "Cleo", "Rufus"];
const REMOVES = /delete|remove|cancel|discard|drop|trash|\btake\b|throw|×|✕|✖|🗑/iu;
const EDITS = /edit|change|rename|correct|amend|modify|update|✎|✏/iu;
const SAVES = /save|update|apply|\bok\b|done|keep|confirm|change|rename|correct|amend|store|set\b|yes|✓|✔/i;
const AGREES = /\byes\b|\bok\b|confirm|\bsure\b|go ahead|delete|remove|take|continue/i;
const SEARCH = /search|\bfind\b|filter|look.?up|query|such|busc|cherch|recherch|cerca|zoek/i;
const TOGETHER = /\b(?:all|every|both|together|whole|others?|rest|pairs?|groups?|at once|only one|everything|everyone)\b/i;
const ORDER_KEY = /^(?:order|sort_?order|pos(?:ition)?|index|idx|rank|sort|seq|updated_?(?:at|on)?|modified|ts|version|rev)$/i;

// ---------- entries of our own ----------
const shift = (text, days) => { const at = new Date(`${text.slice(0, 10)}T12:00:00Z`); at.setUTCDate(at.getUTCDate() + days); return at.toISOString().slice(0, 10) + text.slice(10); };
// Another value of the same kind for entry k, as another entry of the same user would have it.
function other(text, k, close = false) {
  if (!k) return text;
  if (/^\d{4}-\d\d-\d\d/.test(text)) return shift(text, k * 3);
  if (/^\d\d:\d\d$/.test(text)) return `${String(8 + ((Number(text.slice(0, 2)) + k) % 12)).padStart(2, "0")}${text.slice(2)}`;
  if (/^\S+@\S+$/.test(text)) return `${NAMES[k % NAMES.length].toLowerCase()}.${text}`;
  if (/^\d{1,4}$/.test(text)) return String(Number(text) + k);
  if (/^[+\d][\d\s()./-]{5,}$/.test(text)) return text.replace(/\d(?=\D*$)/, (digit) => String((Number(digit) + k) % 10));
  if (/^\d+[.,]\d+$/.test(text)) return text.replace(/^\d+/, (whole) => String(Number(whole) + k));
  return /[\p{L}]{3}/u.test(text) ? `${text}${close ? "" : " "}${NAMES[(k + 3) % NAMES.length]}` : text;
}
// The ways to write the value that names an entry, the friendliest first; the one the form takes is kept.
const tight = (text) => text.replace(/[^\p{L}\p{N}]/gu, "");
const WAYS = [(name, text) => `${name} ${text}`, (name) => name, (name, text) => `${name}${tight(text)}`, (name, text) => `${text} ${name}`];

// [how the name is written, how the other fields differ]: a pattern may forbid spaces, a code may not come twice.
const TRIES = [[0, "far"], [0, "close"], [0, "same"], [2, "close"], [2, "same"], [1, "close"], [3, "far"], [3, "same"]];

// Runs in the page: fills the form many times over, as quickly as the page takes it. Real clicks are only needed for what
// is tested. Returns false when the page must be used step by step.
async function fillMany({ rows, openers, submit, pause }) {
  const find = (selector) => { try { return document.querySelector(selector); } catch { return null; } };
  const open = (item) => Boolean(item && item.getClientRects().length);
  for (const row of rows) {
    for (const opener of openers) if (!open(find(row[0].selector))) { const button = find(opener); if (!button) return false; button.click(); await new Promise((resolve) => setTimeout(resolve, 60)); }
    for (const { selector, text } of row) {
      const field = find(selector);
      if (!field) return false;
      let value = text;
      if (field.tagName === "SELECT") { const option = [...field.options].find((item) => item.label.trim() === text || item.value === text) || [...field.options].find((item) => item.label.toLowerCase().includes(text.toLowerCase())); value = option ? option.value : field.value; }
      const proto = { INPUT: HTMLInputElement, TEXTAREA: HTMLTextAreaElement, SELECT: HTMLSelectElement }[field.tagName];
      if (!proto) return false;
      if (field.maxLength > 0) value = value.slice(0, field.maxLength);
      Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(field, value);
      for (const name of ["input", "change"]) field.dispatchEvent(new Event(name, { bubbles: true }));
    }
    const button = find(submit);
    if (!button) return false;
    for (let wait = 0; wait < 20 && button.isConnected && button.disabled; wait += 1) await new Promise((resolve) => setTimeout(resolve, 25));
    button.click();
    await new Promise((resolve) => setTimeout(resolve, pause));
  }
  return true;
}

// The steps that lead to this form and fill it, without what is only looked at: [openers], and the form's own step.
function wayIn(steps, form, loggedIn) {
  const openers = [];
  for (let at = steps.indexOf(form.step) - 1; at >= 0; at -= 1) {
    const step = steps[at];
    if (/^(?:open|reload|device|press|upload)$/.test(step.kind) || loggedIn(step) || form.saved.includes(step)) break;
    if (step.kind === "click") openers.unshift(step);
  }
  return openers;
}

class Entries {
  constructor({ page, small, stored, form, openers, slow }) { Object.assign(this, { page, small, stored, form, openers, slow, way: -1, plain: "far", made: 1, live: [] }); }
  values(k, way, plain, name) {
    const { main, typed } = this.form;
    const own = () => (main.tag === "SELECT" ? main.options[k % main.options.length] : /[\p{L}]{3}/u.test(main.text) ? WAYS[way](NAMES[k % NAMES.length], main.text) : other(main.text, k * 7 + 1));
    return typed.map(({ field }) => ({ selector: field.selector, tag: field.tag, text: field === main ? (name === undefined ? own() : name) : field.tag === "SELECT" || plain === "same" ? field.text : other(field.text, k, plain === "close") }));
  }
  async put(rows, pause) {
    const quick = this.form.step.kind === "click" && await this.page.evaluate(fillMany, { rows, openers: this.openers.map((step) => step.selector), submit: this.form.step.selector, pause: this.slow ? 1100 : pause }).catch(() => false);
    if (quick) return;
    for (const row of rows.slice(0, 8)) {
      const open = await this.page.isVisible(row[0].selector).catch(() => false);
      await this.small(this.page, [...(open ? [] : this.openers), ...row.map((item) => ({ number: 0, kind: "type", selector: item.selector, text: item.text })), this.form.step]);
    }
  }
  // One more entry; returns the value that names it, or "" when the form takes none.
  async add(name) {
    const k = this.made;
    this.made += 1;
    // The way that worked first; once more after a moment, for an app that takes one entry at a time; then the others.
    const known = this.way >= 0 ? [[this.way, this.plain], "wait", [this.way, this.plain]] : [];
    for (const turn of [...known, ...(name === undefined ? TRIES : known.length ? [] : [[0, "far"]])]) {
      if (turn === "wait") { await sleep(700); continue; }
      const [way, plain] = turn;
      const row = this.values(k, way, plain, name);
      const value = row[this.form.typed.findIndex(({ field }) => field === this.form.main)].text;
      const before = holders(await this.stored(), value).length;
      await this.put([row], 80);
      for (let look = 0; look < 5; look += 1) {
        if (holders(await this.stored(), value).length > before) { Object.assign(this, { way, plain }); this.live.push(value); return value; }
        await sleep(80);
      }
    }
    return "";
  }
}

Entries.prototype.count = async function (names) { const roots = await this.stored(); return names.filter((name) => holders(roots, name).length).length; };

// ---------- what is stored about one entry ----------
const same = (a, b) => (typeof a === "string" || typeof a === "number") && String(a).trim().toLowerCase() === b.trim().toLowerCase();
// Every object, or list of its own, that holds this value itself; order numbers do not count as a change.
function holders(roots, value) {
  const found = [];
  const clean = (item) => (item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).filter(([key]) => !ORDER_KEY.test(key))) : item);
  const walk = (item) => {
    if (!item || typeof item !== "object") return;
    if (Array.isArray(item)) {
      for (const part of item) if (same(part, value) || (typeof part === "string" && value.length > 3 && part.includes(value) && !part.includes(`${value} Q`))) found.push(item.length > 1 && item.every((one) => typeof one !== "object") && item.some((one) => typeof one !== "string") ? item : part);
    } else {
      for (const key of Object.keys(item)) if (same(key, value)) found.push({ [key]: item[key] });
      if (Object.values(item).some((part) => same(part, value))) found.push(clean(item));
    }
    Object.values(item).forEach(walk);
  };
  roots.forEach(walk);
  return found.map((item) => JSON.stringify(item));
}

// ---------- what the page shows about it ----------
// Runs in the page. For each value its rows: the largest part of the page around it that holds no other entry. Marks the
// rows and what can be pressed in them, so that a real click can find them.
function lookAtRows({ values, up }) {
  for (const old of document.querySelectorAll("[data-uca-row], [data-uca-act]")) { old.removeAttribute("data-uca-row"); old.removeAttribute("data-uca-act"); }
  const text = (item) => `${item.innerText || ""} ${[...item.querySelectorAll("input:not([type=checkbox]):not([type=radio]), textarea")].map((field) => field.value).join(" ")}`.toLowerCase();
  const wanted = values.map((value) => value.trim().toLowerCase());
  const has = (words, value) => (/^\d+$/.test(value) ? new RegExp(`(?<!\\d)${value}(?!\\d)`).test(words) : words.includes(value));
  const out = values.map(() => []);
  const places = [];
  const leaves = [...document.body.querySelectorAll("*")].filter((item) => !item.closest("option, datalist, script, style, template, [role=status], [role=alert], [aria-live], output") && item.getClientRects().length);
  for (const item of leaves) {
    const own = [...item.childNodes].filter((node) => node.nodeType === 3).map((node) => node.data).join(" ").replace(/\s+/g, " ").toLowerCase();
    const at = wanted.findIndex((value) => has(own, value) || (/^(?:INPUT|TEXTAREA)$/.test(item.tagName) && item.value.trim().toLowerCase() === value && (item.readOnly || item.closest("li, tr, article, [role=listitem]"))));
    if (at >= 0 && !(item.tagName === "BUTTON" && out[at].some(({ row }) => row.contains(item)))) places.push({ at, item });
  }
  for (const place of places) {
    let row = place.item, level = 0;
    const foreign = (box) => places.some((other) => other.item !== place.item && box.contains(other.item) && !(other.at === place.at && row.contains(other.item))) ;
    while (row.parentElement && !/^(?:BODY|MAIN|HTML)$/.test(row.parentElement.tagName) && !row.parentElement.querySelector("h1, form input:not([type=checkbox]):not([type=hidden])") && (up === null ? !foreign(row.parentElement) : level < up)) { row = row.parentElement; level += 1; }
    if (out[place.at].some((had) => had.row === row || had.row.contains(row))) continue;
    out[place.at].push({ row, level });
  }
  const several = out.filter((rows) => rows.length).length > 1;
  return {
    up: several ? Math.min(...out.flat().map((item) => item.level)) : null,
    order: places.map((place) => place.at).filter((at, index, all) => all.indexOf(at) === index),
    entries: out.map((rows, at) => rows.map(({ row }, which) => {
      row.setAttribute("data-uca-row", `${at}-${which}`);
      const controls = [...(row.matches("button, [role=button]") ? [row] : []), ...row.querySelectorAll("button, [role=button], summary, input[type=checkbox], input[type=radio], input[type=button], select, a[href^='#'], a:not([href])")].filter((item) => item.getClientRects().length && !item.disabled);
      // A term with its description, or a table row with its buttons in the next one.
      if (!controls.length && /^(?:DL|TBODY|TABLE)$/.test(row.parentElement.tagName)) for (let next = row.nextElementSibling, far = 0; next && far < 3 && !places.some((place) => next.contains(place.item)); next = next.nextElementSibling, far += 1) controls.push(...[...next.querySelectorAll("button, [role=button], input[type=checkbox], select")].filter((item) => item.getClientRects().length && !item.disabled));
      // Nothing to press beside it: then the entry itself may be what is pressed.
      const alone = !controls.length && [row, ...row.querySelectorAll("*")].find((item) => getComputedStyle(item).cursor === "pointer" || item.onclick || item.tabIndex === 0);
      if (alone) controls.push(alone);
      const heading = (() => { for (let item = row; item && item !== document.body; item = item.parentElement) for (let near = item.previousElementSibling; near; near = near.previousElementSibling) if (/^H[1-6]$/.test(near.tagName)) return near.innerText; return ""; })();
      return {
        text: text(row).replace(/\s+/g, " ").trim(), look: `${row.className} ${[...row.querySelectorAll("*")].map((item) => `${typeof item.className === "string" ? item.className : ""}${item.getAttribute("aria-pressed") || ""}`).join("|")}`,
        checked: [...row.querySelectorAll("input[type=checkbox], input[type=radio], select")].map((item) => (item.tagName === "SELECT" ? item.value : item.checked)).join(), heading: heading.trim(),
        controls: controls.map((item, index) => {
          item.setAttribute("data-uca-act", `${at}-${which}-${index}`);
          const name = alone ? "the entry" : (item.innerText || item.getAttribute("aria-label") || item.title || item.value || (item.type === "checkbox" ? "the box" : item.className) || item.tagName).replace(/\s+/g, " ").trim();
          return { at: `${at}-${which}-${index}`, name, tag: item.tagName, kind: item.type || "", options: item.tagName === "SELECT" ? [...item.options].filter((option) => !option.disabled && option.value !== item.value && option.value).map((option) => option.value) : [] };
        })
      };
    }))
  };
}

// Everything that can be used now, to see what a press has opened.
function usable() {
  const all = [...document.querySelectorAll("button, [role=button], input[type=button], input[type=submit], input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea")].filter((item) => item.getClientRects().length && !item.disabled && getComputedStyle(item).visibility !== "hidden");
  return all.map((item, index) => {
    const field = /^(?:INPUT|TEXTAREA)$/.test(item.tagName) && !/^(?:button|submit)$/.test(item.type);
    if (!item.hasAttribute("data-uca-was")) item.setAttribute("data-uca-was", `${Date.now()}-${index}`);
    return { id: item.getAttribute("data-uca-was"), field, type: item.type, value: field ? item.value : "", name: (item.innerText || (field ? "" : item.value) || item.getAttribute("aria-label") || item.title || "").replace(/\s+/g, " ").trim(), inForm: Boolean(item.form || item.closest("dialog, [role=dialog]")) };
  });
}

const plainName = (name, values) => values.reduce((text, value) => text.replace(value, ""), name).replace(/[\d"“”]+/g, "").replace(/\s+/g, " ").trim().toLowerCase();

// ---------- one scene: entries, a view of them, and every kind of button pressed on one of them ----------
async function scene({ name, page, entries, stored, state, changed, left, answer, together, found, tried }) {
  const values = () => entries.live;
  const rootsNow = async () => { const roots = await stored(); return new Map(values().map((value) => [value, holders(roots, value)])); };
  let up = null;
  const look = async (list = values()) => { const seen = await page.evaluate(lookAtRows, { values: list, up }); if (up === null && seen.up !== null) up = seen.up; return seen; };
  const count = name === "removed" ? 3 : name === "twins" ? 3 : 4;
  for (let at = 0; at < count; at += 1) if (!await entries.add()) return;
  if (values().length < 3) return;
  await sleep(150);
  let twin = null;
  const done = new Set();
  let view = "";

  // Presses one control of one row, follows it to its end, and says what became of every entry.
  const press = async (value, which, control, hand) => {
    const before = await rootsNow();
    const seenBefore = await look();
    const text = await state(page);
    const was = new Map((await page.evaluate(usable)).map((item) => [item.id, item]));
    const renamed = `${value} Q`;
    answer(renamed);
    const target = (await look()).entries[values().indexOf(value)][which];
    const mark = target && target.controls.find((item) => item.name === control.name && item.kind === control.kind);
    if (!mark) return null;
    if (mark.tag === "SELECT") await page.selectOption(`[data-uca-act="${mark.at}"]`, { value: mark.options[0] }).catch(() => {});
    else if (!await page.click(`[data-uca-act="${mark.at}"]`, { timeout: 1500 }).then(() => true, () => false)) return null;
    let now = await changed(page, text, 350);
    let opened = "";
    let then = "";
    for (let step = 0; step < 3 && !now; step += 1) {
      const fresh = (await page.evaluate(usable)).filter((item) => { const old = was.get(item.id); return !old || (item.field && item.value !== old.value); });
      const fields = fresh.filter((item) => item.field);
      const holds = fields.find((item) => same(item.value, value));
      const foreign = !holds && fields.find((item) => values().some((each) => !same(each, value) && same(item.value, each)));
      if (foreign) { opened = foreign.value; break; }
      if (holds) {
        await page.fill(`[data-uca-was="${holds.id}"]`, renamed, { timeout: 1000 }).catch(() => {});
        const all = (await page.evaluate(usable)).filter((item) => !item.field);
        const save = [...all.filter((item) => !was.has(item.id)), ...all.filter((item) => item.inForm)].find((item) => SAVES.test(item.name) && !/cancel|close/i.test(item.name)) || all.find((item) => SAVES.test(item.name) && !/cancel|close/i.test(item.name) && !(was.get(item.id) || {}).name);
        if (save) await page.click(`[data-uca-was="${save.id}"]`, { timeout: 1000 }).catch(() => {});
        now = await changed(page, text, 350);
        if (!now) { await page.evaluate((id) => { const field = document.querySelector(`[data-uca-was="${id}"]`); if (field) field.focus(); }, holds.id); await (page.keyboard || page).press("Enter").catch(() => {}); now = await changed(page, text, 350); }
        if (!now && entries.form.step.selector && await page.isVisible(entries.form.step.selector).catch(() => false)) { await page.click(entries.form.step.selector, { timeout: 1000 }).catch(() => {}); now = await changed(page, text, 350); }
        break;
      }
      // Pressing it only chose it: what can be done with it now, one thing after the other.
      const acts = (step ? [] : fresh.filter((item) => !item.field && (REMOVES.test(item.name) || EDITS.test(item.name) || control.kind === "checkbox" || control.name === "the entry") && !/close|back|cancel/i.test(item.name)));
      if (!acts.length && !step && /checkbox|radio/.test(control.kind)) acts.push(...(await page.evaluate(usable)).filter((item) => !item.field && /selected|chosen|marked|ticked|picked/i.test(item.name)));
      const act = acts.filter((item) => !done.has(`then ${plainName(item.name, values())}`)).sort((a, b) => REMOVES.test(a.name) - REMOVES.test(b.name))[0];
      if (act && (acts.length > 1 || /checkbox|radio/.test(control.kind) || control.name === "the entry")) { done.add(`then ${plainName(act.name, values())}`); then = act.name; if (acts.some((item) => !done.has(`then ${plainName(item.name, values())}`))) done.delete(`${view}${plainName(control.name, values())}`); }
      const next = (then === (act || {}).name && act) || fresh.find((item) => !item.field && AGREES.test(item.name)) || (fresh.filter((item) => !item.field).length === 1 && fresh.find((item) => !item.field && !/cancel|close|back/i.test(item.name)));
      if (!next) break;
      for (const item of await page.evaluate(usable)) was.set(item.id, item);
      await page.click(`[data-uca-was="${next.id}"]`, { timeout: 1000 }).catch(() => {});
      now = await changed(page, text, 350);
    }
    tried();
    const where = `${hand}${view}, ${control.name === "the entry" ? "press" : `press "${control.name}" on`} "${value}"${then ? `, then "${then}"` : ""}`;
    if (opened) { await (page.keyboard || page).press("Escape").catch(() => {}); return { what: `${where}: it opens "${opened}"`, kind: "wrong" }; }
    if (now) await sleep(250);
    return { before, seenBefore, after: null, renamed, where, now };
  };

  // What the press did to the entries, as a finding or null.
  const judge = async (value, which, got) => {
    if (!got || got.what) return got;
    const { before, renamed, where } = got;
    const roots = await stored();
    const after = new Map(values().map((each) => [each, holders(roots, each)]));
    const isNew = holders(roots, renamed).length > 0;
    const differs = (each) => JSON.stringify(before.get(each)) !== JSON.stringify(after.get(each));
    const chosen = isNew || differs(value);
    const others = values().filter((each) => !same(each, value) && before.get(each).length && differs(each));
    const gone = (each) => after.get(each).length < before.get(each).length;
    if (twin && same(value, twin.value)) {
      const [had, have] = [before.get(value), after.get(value)];
      if (!together && had.length === 2 && !have.length && !isNew) return { what: `${where}, which is there twice: both entries go`, kind: "both" };
      if (!together && had.length === 2 && have.length === 2 && have.every((item) => !had.includes(item)) && had[0] !== had[1]) return { what: `${where}, which is there twice: both entries change`, kind: "both" };
      const own = twin.own(which);
      if (own && had.length === 2 && had.filter((item) => item.includes(own)).length === 1) {
        const mine = had.find((item) => item.includes(own)), its = had.find((item) => item !== mine);
        if (have.includes(mine) && !have.includes(its)) return { what: `${where} with ${own}, where another "${value}" is in the list: the other one ${have.length < 2 && !isNew ? "goes" : "changes"}`, kind: "wrong" };
      }
      return others.length && !chosen ? { what: `${where}: "${others[0]}" ${gone(others[0]) ? "goes" : "changes"} instead`, kind: "wrong" } : null;
    }
    if (others.length && !chosen) return { what: `${where}: "${others[0]}" ${gone(others[0]) ? "goes" : "changes"}, and "${value}" stays as it was`, kind: "wrong" };
    if (others.length && chosen && !together) {
      // The same thing happened to another one too. That another one gives something up for it ("only one is the captain"),
      // or that a number of it moves, is no fault.
      if (gone(value) && !isNew && others.some(gone)) return { what: `${where}: "${others.find(gone)}" goes with it`, kind: "both" };
      const fields = (text) => { try { const item = JSON.parse(text); return item && typeof item === "object" ? Object.entries(item) : []; } catch { return []; } };
      const news = (each) => { const old = new Set(fields(before.get(each)[0]).map((item) => JSON.stringify(item))); return fields(after.get(each)[0]).map((item) => JSON.stringify(item)).filter((item) => !old.has(item) && !/:?\s*(?:false|null|""|0)\]$|,(?:false|null|""|0|-?\d+(?:\.\d+)?)\]$/.test(item)); };
      const mine = new Set(news(value));
      const also = others.find((each) => news(each).some((item) => mine.has(item)));
      if (also) return { what: `${where}: "${also}" changes in the same way`, kind: "both" };
    }
    if (!got.now || others.length || chosen) return null;
    // The store says nothing about single entries (a list of numbers, say): then what the page shows.
    const seen = await look();
    const sign = (rows, full) => JSON.stringify(rows.map((row) => [row.text.replace(/\d+/g, "#"), row.checked, row.heading, full ? row.look : ""]));
    const [old, fresh] = [got.seenBefore.entries, seen.entries];
    const index = values().indexOf(value);
    if (view || !old[index].length || sign(old[index], true) !== sign(fresh[index], true)) return null;
    const moved = values().filter((each, at) => at !== index && old[at].length && sign(old[at], false) !== sign(fresh[at], false));
    return moved.length === 1 ? { what: `${where}: "${moved[0]}" changes, and "${value}" stays as it was`, kind: "wrong" } : null;
  };
  const settle = async (value, got) => {
    const roots = await stored();
    entries.live = values().flatMap((each) => (holders(roots, each).length ? [each] : same(each, value) && got && got.renamed && holders(roots, got.renamed).length ? [got.renamed] : []));
  };

  // Every kind of button once, on a row that is neither the first nor the newest; removals last.
  const rounds = async (pick, hand, most = 4) => {
    for (let round = 0; round < most && left() > 3500; round += 1) {
      while (values().length < 3) if (!await entries.add()) return;
      const seen = await look();
      const shownNow = seen.order.map((at) => values()[at]).filter((value) => seen.entries[values().indexOf(value)].length);
      const value = pick(shownNow);
      if (!value) return;
      const rows = seen.entries[values().indexOf(value)];
      const which = twin && same(value, twin.value) ? Math.min(1, rows.length - 1) : Math.max(0, rows.findIndex((row) => row.controls.length));
      const rank = (item) => (REMOVES.test(item.name) ? 2 : EDITS.test(item.name) ? 1 : 0);
      const control = ((rows[which] || {}).controls || []).filter((item) => !done.has(`${view}${plainName(item.name, values())}`) && (item.tag !== "SELECT" || item.options.length)).sort((a, b) => rank(a) - rank(b))[0];
      if (!control) return;
      done.add(`${view}${plainName(control.name, values())}`);
      const got = await press(value, which, control, hand);
      const finding = await judge(value, which, got);
      await settle(value, got);
      if (finding) { found({ ...finding, scene: name }); return "found"; }
    }
  };
  const middle = (list) => list[Math.floor(list.length / 2)];
  const many = (words) => `make ${values().length} entries${words ? `, ${words}` : ""}`;

  if (name === "plain") return rounds(middle, many(""));
  if (name === "removed") {
    // Numbers given by the length of the list come twice after a removal.
    const seen = await look();
    const first = seen.entries[seen.order[0] ?? 0][0];
    const remove = first && first.controls.find((item) => REMOVES.test(item.name));
    if (!remove) return;
    const gone = values()[seen.order[0]];
    const got = await press(gone, 0, remove, "");
    const finding = await judge(gone, 0, got);
    await settle(gone, got);
    if (finding || values().length !== 2 || !await entries.add()) return;
    await entries.add();
    const newest = values()[2];
    return rounds((list) => (list.includes(newest) ? newest : middle(list)), `make 3 entries, remove the first, make 2 more`);
  }
  if (name === "twins") {
    const value = values()[1];
    const k = entries.made;
    if (!await entries.add(value)) return;
    entries.live.pop();
    // What tells the two apart: a value typed beside the name that the row shows too.
    const { typed, main } = entries.form;
    const beside = (at) => typed.filter(({ field }) => field !== main && field.tag !== "SELECT").map(({ field }) => (entries.plain === "same" ? "" : other(field.text, at, entries.plain === "close"))).filter(Boolean);
    const rows = (await look()).entries[values().indexOf(value)];
    twin = { value, own: (which) => { const row = rows[which]; if (!row) return ""; const [a, b] = [beside(1), beside(k)]; const shows = (list) => list.find((item) => row.text.includes(item.toLowerCase())); const [one, two] = [shows(a.filter((item) => !b.includes(item))), shows(b.filter((item) => !a.includes(item)))]; return one && two ? "" : one || two || ""; } };
    if (rows.length < 2) return;
    return rounds(() => (entries.live.includes(value) ? value : null), `make 3 entries and one more named "${value}"`, 3);
  }
  if (name === "search") {
    const field = await page.evaluate((source) => {
      const item = [...document.querySelectorAll("input")].find((input) => input.getClientRects().length && (input.type === "search" || new RegExp(source, "i").test(`${input.placeholder} ${input.name} ${input.id} ${input.getAttribute("aria-label") || ""} ${input.labels && input.labels[0] ? input.labels[0].innerText : ""}`)));
      if (item) item.setAttribute("data-uca-search", "");
      return Boolean(item);
    }, SEARCH.source);
    if (!field) return;
    await look();
    for (const at of [2, 1, 2]) {
      const value = values()[Math.min(at, values().length - 1)];
      const word = value.split(" ").find((part) => NAMES.includes(part)) || value;
      await page.fill("[data-uca-search]", word, { timeout: 1000 }).catch(() => {});
      await sleep(350);
      let seen = await look();
      if (seen.entries.filter((rows) => rows.length).length === values().length) { await page.evaluate(() => { const item = document.querySelector("[data-uca-search]"); if (item) item.focus(); }); await (page.keyboard || page).press("Enter").catch(() => {}); await sleep(300); seen = await look(); }
      if (!seen.entries[values().indexOf(value)].length) return;
      view = `, search for "${word}"`;
      if (await rounds((list) => (list.includes(value) ? value : null), many(""), 1) === "found") return;
    }
    return;
  }
  if (name === "view") {
    // Another order or a part of the list, by a choice or a button outside the entries.
    const first = (await look()).order;
    const inMain = values()[first[1] ?? 0];
    const gentle = ((await look()).entries[values().indexOf(inMain)][0] || { controls: [] }).controls.find((item) => !REMOVES.test(item.name) && !EDITS.test(item.name));
    if (gentle) { const got = await press(inMain, 0, gentle, ""); await settle(inMain, got); }
    const ways = await page.evaluate(({ own }) => {
      const out = [];
      const visible = (item) => item.getClientRects().length && !item.disabled;
      const inRow = (item) => item.closest("[data-uca-row]");
      for (const item of document.querySelectorAll("select")) if (visible(item) && !inRow(item) && !own.some((selector) => { try { return item.matches(selector); } catch { return false; } })) for (const option of item.options) if (option.value !== item.value && out.length < 6) { const id = `v${out.length}`; item.setAttribute("data-uca-view", `${item.getAttribute("data-uca-view") || ""} ${id}`); out.push({ id, value: option.value, name: `choose "${option.label.trim()}"` }); }
      for (const item of document.querySelectorAll("button, [role=tab], [role=button], th, input[type=checkbox], input[type=radio], a[href^='#']")) {
        const name = (item.innerText || item.getAttribute("aria-label") || item.title || (item.labels && item.labels[0] ? item.labels[0].innerText : "") || "").replace(/\s+/g, " ").trim();
        const about = `${name} ${item.id} ${item.className} ${item.parentElement.className} ${item.parentElement.id} ${item.parentElement.getAttribute("aria-label") || ""}`;
        if (out.length < 9 && visible(item) && !inRow(item) && name && (item.tagName === "TH" ? item.querySelector("button") === null && (getComputedStyle(item).cursor === "pointer" || item.onclick) : item.getAttribute("role") === "tab" || /sort|order|filter|view|a.?[–-].?z|newest|oldest|latest|by (?:name|date)|reverse|↑|↓|⇅|only/i.test(about))) { const id = `v${out.length}`; item.setAttribute("data-uca-view", `${item.getAttribute("data-uca-view") || ""} ${id}`); out.push({ id, name: `press "${name.slice(0, 30)}"` }); }
      }
      return out;
    }, { own: entries.form.typed.map(({ field }) => field.selector) });
    const plain = (await look()).order.join();
    let tries = 0;
    for (const way of ways) {
      if (tries >= 3 || left() < 4000) return;
      const was = await state(page);
      const target = `[data-uca-view~="${way.id}"]`;
      if (way.value !== undefined) await page.selectOption(target, { value: way.value }).catch(() => {});
      else if (!await page.click(target, { timeout: 800 }).then(() => true, () => false)) continue;
      await sleep(250);
      const seen = await look();
      const sorted = (text) => text.replace(/"(?:sort|order|view|filter|dir)\w*":\s*"[^"]*"/gi, "");
      if (sorted(await state(page)) !== sorted(was) && holdersMoved(await stored(), values())) return; // It did something to the entries: that is no view.
      const shownNow = seen.entries.filter((rows) => rows.length).length;
      if (!shownNow || seen.order.join() === plain) continue;
      tries += 1;
      view = `, ${way.name}`;
      if (await rounds((list) => list[list.length > 2 ? 1 : 0], many(""), 2) === "found") return;
      view = "";
    }
  }
}
const holdersMoved = (roots, values) => values.some((value) => !holders(roots, value).length);

module.exports = { Entries, holders, lookAtRows, other, scene, TOGETHER, wayIn };
