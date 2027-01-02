"use strict";

// The main list with no entry, a few, forty and one very long name, on a phone and on a laptop. Used by uca-twist.cjs; it
// runs nothing by itself.
//
// 2 Jan 2027: the page check looked at both widths, but only with the two or three short entries that the steps type in.
// It says only what a person would see: text that ends in the middle and can be read nowhere, things on top of each other,
// a button that no scrolling brings back, a list that says nothing when it is empty.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const LONG = ["Wilhelmina Alexandra Montgomery Featherstone of Upper Kirkby", "Donaudampfschifffahrtsgesellschaftskapitaensmuetzenfabrikant"];
const SIZES = [{ width: 390, height: 800 }, { width: 1280, height: 800 }];
const MANY = 40;

// Runs in the page: every visible text with the place of its element, to compare the empty list with the full one.
function textsNow() {
  const way = (item) => { const parts = []; for (let at = item; at && at !== document.documentElement; at = at.parentElement) parts.unshift(at.id ? `#${at.id}` : `${at.tagName}${[...at.parentElement.children].filter((one) => one.tagName === at.tagName).indexOf(at)}`); return parts.join(">"); };
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const words = walker.currentNode.data.replace(/\s+/g, " ").trim();
    const item = walker.currentNode.parentElement;
    if (!words || item.closest("script, style, template, option, noscript") || !item.getClientRects().length || !item.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    out.push({ words, way: way(item), plain: !item.closest("button, label, th, h1, h2, h3, h4, h5, h6, legend, nav, a, dialog, [role=button], [role=tab], [role=columnheader]"), heading: Boolean(item.closest("h1, h2, h3, h4, h5, h6, legend, caption")), head: Boolean(item.closest("th, [role=columnheader]")) });
  }
  return out;
}
// Runs in the page, after the rows are marked: where the list is, and the part of the page that belongs to it.
function listPlace() {
  const way = (item) => { const parts = []; for (let at = item; at && at !== document.documentElement; at = at.parentElement) parts.unshift(at.id ? `#${at.id}` : `${at.tagName}${[...at.parentElement.children].filter((one) => one.tagName === at.tagName).indexOf(at)}`); return parts.join(">"); };
  const rows = [...document.querySelectorAll("[data-uca-row]")];
  if (rows.length < 2) return null;
  let list = rows[0].parentElement;
  while (list.parentElement && !rows.every((row) => list.contains(row))) list = list.parentElement;
  let part = list;
  while (part.parentElement && !/^(?:BODY|MAIN)$/.test(part.parentElement.tagName) && !part.parentElement.querySelector("h1, form, input:not([type=checkbox]):not([type=radio])")) part = part.parentElement;
  // A heading right before it belongs to it too.
  const title = part.querySelector("h1, h2, h3, h4, h5, h6, caption") || (part.previousElementSibling && /^H[1-6]$/.test(part.previousElementSibling.tagName) ? part.previousElementSibling : null);
  return { list: way(list), part: way(part), beside: [part.previousElementSibling, part.nextElementSibling].filter((item) => item && !item.querySelector("form, input, h1") && !/^(?:FORM|H1|SCRIPT)$/.test(item.tagName)).map(way), title: title ? way(title) : "" };
}
// "" when the empty list says something, "promised" when a heading or the names of its columns stand over nothing, else
// "silent": a small page whose list just is not there yet may be fine as it is.
function silentWhenEmpty(before, after, place) {
  if (!place) return "";
  const inside = (item, at) => item.way === at || item.way.startsWith(`${at}>`);
  if (before.some((item) => inside(item, place.list) && item.plain)) return ""; // It had entries or words of its own.
  const later = new Set(after.map((item) => item.words));
  if (before.some((item) => !later.has(item.words) && /\p{L}{2}|\b0\b/u.test(item.words))) return ""; // Said once, and gone with the first entry.
  if (before.some((item) => item.plain && /\p{L}{2}.*\s.*\p{L}{2}/u.test(item.words) && [place.part, ...place.beside].some((at) => inside(item, at)))) return "";
  if (before.some((item) => (place.title && item.heading && inside(item, place.title)) || (item.head && inside(item, place.part)))) return "promised";
  return place.title ? "" : "silent"; // A list that is hidden with its heading while it is empty promises nothing.
}

// Runs in the page: what a person could not read, press or tell apart. "entries" are the names typed in.
function faults({ entries, main, field, openers }) {
  const found = [];
  const box = (rect) => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
  const visible = (item) => Boolean(item) && item.getClientRects().length > 0 && item.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const layer = (item) => { for (let at = item; at && at !== document.body; at = at.parentElement) if (/fixed|sticky/.test(getComputedStyle(at).position) || at.matches("dialog, [role=dialog], [popover]")) return at; return null; };
  // What is left of a box after the parts around it have cut it. "scrolls": the rest can be brought into view.
  const cutBy = (item, from) => {
    const rest = { ...from, scrollX: false, scrollY: false, by: null, hidden: false };
    let position = getComputedStyle(item).position;
    for (let at = item; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      const skip = at !== item && position === "absolute" && style.position === "static" && style.transform === "none";
      if (!skip && at !== document.documentElement && at !== document.body && (style.overflowX !== "visible" || style.overflowY !== "visible")) {
        const edge = at.getBoundingClientRect();
        if (edge.width < 6 || edge.height < 6) return { ...rest, hidden: true };
        const inner = { left: edge.left, right: edge.left + at.clientLeft + at.clientWidth, top: edge.top, bottom: edge.top + at.clientTop + at.clientHeight };
        for (const [axis, low, high, size, full] of [["X", "left", "right", at.clientWidth, at.scrollWidth], ["Y", "top", "bottom", at.clientHeight, at.scrollHeight]]) {
          const way = style[`overflow${axis}`];
          if (way === "visible") continue;
          if (/auto|scroll/.test(way) && full > size + 1) { rest[`scroll${axis}`] = true; rest[low] = Math.max(rest[low], inner[low]); rest[high] = Math.min(rest[high], inner[high]); if (rest[low] > rest[high]) { rest[low] = inner[low]; rest[high] = inner[high]; } } else if (!rest[`scroll${axis}`]) {
            if (rest[low] < inner[low] - 2 || rest[high] > inner[high] + 2) rest.by = rest.by || { at, axis };
            rest[low] = Math.max(rest[low], inner[low]); rest[high] = Math.min(rest[high], inner[high]);
          }
        }
      }
      if (!skip || style.position !== "static") position = at === item ? position : style.position;
      if (style.position === "fixed") return rest;
    }
    // The window itself, when the page does not scroll that way.
    const page = [document.documentElement, document.body].map((one) => getComputedStyle(one));
    if (!rest.scrollX && page.some((style) => /hidden|clip/.test(style.overflowX)) && rest.right > innerWidth + 2 && rest.left >= 0) { rest.by = rest.by || { at: document.body, axis: "X" }; rest.right = innerWidth; }
    if (!rest.scrollY && page.some((style) => /hidden|clip/.test(style.overflowY)) && rest.bottom > innerHeight + 2 && scrollY === 0) { rest.by = rest.by || { at: document.body, axis: "Y" }; rest.bottom = innerHeight; }
    return rest;
  };
  const short = (words) => (words.length > 34 ? `${words.slice(0, 32)}…` : words);

  // ---- every visible line of text ----
  const pieces = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode() && pieces.length < 1500) {
    const node = walker.currentNode, words = node.data.replace(/\s+/g, " ").trim(), item = node.parentElement;
    if (!words || item.closest("script, style, template, noscript, option, svg, [aria-hidden=true], textarea") || !visible(item)) continue;
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter((line) => line.width > 2 && line.height > 2);
    if (!lines.length) continue;
    const whole = box(range.getBoundingClientRect());
    const rest = cutBy(item, whole);
    if (rest.hidden) continue;
    pieces.push({ item, words, lines, whole, rest, layer: layer(item) });
  }
  const long = entries.map((name) => name.toLowerCase());
  const entryOf = (words) => long.findIndex((name) => words.toLowerCase().includes(name) || (words.length > 12 && name.startsWith(words.toLowerCase().slice(0, 12))));
  const lost = new Set();
  for (const { item, words, whole, rest } of pieces) {
    if (!rest.by || !/[\p{L}\p{N}]{2}/u.test(words)) continue;
    const wide = whole.right - whole.left, tall = whole.bottom - whole.top;
    const [seenWide, seenTall] = [Math.max(0, rest.right - rest.left), Math.max(0, rest.bottom - rest.top)];
    const at = entryOf(words);
    const outside = seenWide < 4 || seenTall < 4;
    if (outside) {
      // Wholly outside: a slide that waits its turn, or entries that nothing brings into view.
      if (rest.by.axis === "Y" && at >= 0 && item.closest("[data-uca-row]")) lost.add(at);
      continue;
    }
    if ((wide - seenWide < 4 || rest.by.axis === "Y") && tall - seenTall < Math.min(6, tall / 3)) continue;
    const full = [item, item.parentElement, item.closest("[title]")].some((one) => one && `${one.title || ""} ${one.getAttribute("aria-label") || ""}`.toLowerCase().includes(words.toLowerCase()));
    if (full) continue;
    item.setAttribute("data-uca-cut", "");
    if (!found.some((one) => one.kind === "cut" && one.entry === at && (at >= 0 || one.what.includes(short(words))))) found.push({ kind: "cut", entry: at, words, what: `"${short(words)}" is cut off` });
  }
  if (lost.size) found.push({ kind: "reach", what: `${lost.size} of the entries are outside their box and no scrolling shows them` });

  // ---- things on top of each other ----
  const boxes = [];
  for (const piece of pieces) for (const line of piece.lines) {
    const high = line.bottom - line.top;
    const part = { left: Math.max(line.left, piece.rest.left), right: Math.min(line.right, piece.rest.right), top: Math.max(line.top + high * 0.25, piece.rest.top), bottom: Math.min(line.bottom - high * 0.25, piece.rest.bottom) };
    if (part.right - part.left > 3 && part.bottom - part.top > 2) boxes.push({ ...part, item: piece.item, name: piece.words, layer: piece.layer });
  }
  for (const item of document.querySelectorAll("button, [role=button], input:not([type=hidden]), select, textarea")) if (visible(item)) {
    const whole = box(item.getBoundingClientRect()), rest = cutBy(item, whole);
    if (!rest.hidden && rest.right - rest.left > 6 && rest.bottom - rest.top > 6) boxes.push({ left: rest.left + 2, right: rest.right - 2, top: rest.top + 2, bottom: rest.bottom - 2, item, control: true, name: (item.innerText || item.getAttribute("aria-label") || item.placeholder || item.value || item.id || item.tagName.toLowerCase()).replace(/\s+/g, " ").trim(), layer: layer(item) });
  }
  boxes.sort((a, b) => a.top - b.top);
  search: for (let one = 0; one < boxes.length; one += 1) for (let two = one + 1; two < boxes.length && boxes[two].top < boxes[one].bottom; two += 1) {
    const [a, b] = [boxes[one], boxes[two]];
    if (a.layer !== b.layer || a.item === b.item || a.item.contains(b.item) || b.item.contains(a.item)) continue;
    // A word inside a field (its label, a unit, a clear button) is put there on purpose.
    const fieldOne = [a, b].find((item) => item.control && /^(?:INPUT|SELECT|TEXTAREA)$/.test(item.item.tagName));
    if (fieldOne && [a, b].some((item) => item !== fieldOne && (!item.control || (item.right - item.left) < (fieldOne.right - fieldOne.left) / 2))) continue;
    const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left), high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (wide < 5 || high < 3 || wide * high < 0.06 * Math.min((a.right - a.left) * (a.bottom - a.top), (b.right - b.left) * (b.bottom - b.top))) continue;
    found.push({ kind: "overlap", what: `"${short(a.name)}" and "${short(b.name)}" lie on each other` });
    break search;
  }

  // ---- the page wider than the window ----
  const wider = document.documentElement.scrollWidth - innerWidth;
  if (wider > 8 && !found.some((one) => one.kind === "cut")) found.push({ kind: "wide", what: `the page is ${wider} px wider than the window` });

  // ---- can the main things be pressed? ----
  const get = (selector) => { try { return document.querySelector(selector); } catch { return null; } };
  const blocked = (item) => {
    const whole = box(item.getBoundingClientRect());
    const rest = cutBy(item, whole);
    if (rest.hidden) return "";
    const middle = { x: (whole.left + whole.right) / 2, y: (whole.top + whole.bottom) / 2 };
    const scrolls = rest.scrollX || rest.scrollY;
    if (!scrolls && rest.by && (middle.x < rest.left || middle.x > rest.right || middle.y < rest.top || middle.y > rest.bottom)) return "is outside the part that shows, and no scrolling brings it back";
    const fixed = (() => { for (let at = item; at && at !== document.body; at = at.parentElement) if (getComputedStyle(at).position === "fixed") return at; return null; })();
    if (fixed && !scrolls && (middle.x < 0 || middle.x > innerWidth || middle.y < 0 || middle.y > innerHeight)) return "is outside the window, and no scrolling brings it back";
    // As far as the page goes: what still covers it then cannot be scrolled away.
    const places = ["center", "start", "end"].map((block) => { item.scrollIntoView({ block, inline: "nearest", behavior: "instant" }); const at = item.getBoundingClientRect(); const x = Math.min(Math.max((at.left + at.right) / 2, 1), innerWidth - 1), y = (at.top + at.bottom) / 2; const top = y > 0 && y < innerHeight ? document.elementFromPoint(x, y) : null; return !top || item.contains(top) || top.contains(item) || (item.labels && [...item.labels].some((label) => label.contains(top))) ? null : top; });
    if (places.some((top) => top === null)) return "";
    const over = places[0].closest("nav, header, footer, aside, form, section, div, [id]") || places[0];
    return `lies under "${short((over.innerText || over.id || over.tagName.toLowerCase()).replace(/\s+/g, " ").trim())}", wherever the page is scrolled`;
  };
  const start = { x: scrollX, y: scrollY };
  const first = get(field);
  const targets = visible(first) ? [["the field", first], ["the button", get(main)]] : openers.map((opener) => ["the button", get(opener)]).slice(0, 1);
  const named = (item) => short((item.innerText || item.getAttribute("aria-label") || item.placeholder || item.id || item.name || "").replace(/\s+/g, " ").trim());
  const main0 = targets.filter(([, item]) => visible(item));
  for (const [word, item] of main0) { const why = blocked(item); if (why) { found.push({ kind: "reach", what: `${word} "${named(item)}" ${why}` }); break; } }
  // The last entry and the longest one: their buttons, and the last name under a bar that stays.
  const rows = [...document.querySelectorAll("[data-uca-row]")];
  for (const row of [rows[rows.length - 1], ...rows.filter((item) => long.slice(0, 2).some((name) => item.textContent.toLowerCase().includes(name)))].filter(Boolean)) {
    if (found.some((one) => one.kind === "reach")) break;
    for (const item of [...row.querySelectorAll("button, [role=button], input, select")].filter(visible).slice(0, 4)) { const why = blocked(item); if (why) { found.push({ kind: "reach", what: `"${named(item) || "the box"}" of the entry "${short(row.innerText.replace(/\s+/g, " ").trim())}" ${why}` }); break; } }
  }
  scrollTo(start.x, start.y);
  return { found, shown: main0.length > 0 };
}
// Runs in the page: is this text whole somewhere now?
function wholeNow(name) {
  const wanted = name.toLowerCase();
  for (const item of document.querySelectorAll("body *")) {
    if (!item.getClientRects().length || !item.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (/^(?:INPUT|TEXTAREA)$/.test(item.tagName)) { if (item.value.toLowerCase().includes(wanted) && item.scrollWidth <= item.clientWidth + 2) return true; continue; }
    if (![...item.childNodes].some((node) => node.nodeType === 3 && node.data.toLowerCase().includes(wanted))) continue;
    let whole = item.scrollWidth <= item.clientWidth + 2 || getComputedStyle(item).overflowX === "visible";
    const box = item.getBoundingClientRect();
    for (let at = item; whole && at && at !== document.body; at = at.parentElement) { const style = getComputedStyle(at), edge = at.getBoundingClientRect(); if (/hidden|clip/.test(style.overflowX) && (box.right > edge.right + 2 || at.scrollWidth > at.clientWidth + 2 && at === item)) whole = false; if (/hidden|clip/.test(style.overflowY) && (at.scrollHeight > at.clientHeight + 6 && at === item || box.bottom > edge.bottom + 6)) whole = false; }
    if (whole && box.right <= innerWidth + 2) return true;
  }
  return false;
}

// entries: Entries of uca-right.cjs on a page where the form is open and nothing is saved yet; look marks the rows.
async function screens({ page, entries, look, left, find, ask, tried }) {
  const empty = await page.evaluate(textsNow);
  const names = [];
  for (let at = 0; at < 2; at += 1) { const name = await entries.add(); if (!name) return; names.push(name); }
  const limit = await page.evaluate((selector) => { const field = document.querySelector(selector); return field && field.maxLength > 0 ? field.maxLength : 0; }, entries.form.main.selector).catch(() => 0);
  const long = [];
  const addLong = async (text) => { const name = await entries.add(limit ? text.slice(0, limit).trim() : text); if (name) long.push(name); return Boolean(name); };
  await addLong(LONG[0]);
  await sleep(200);
  const all = () => [...long, ...entries.live.filter((name) => !long.includes(name))];
  const rows = async () => look(all());
  await rows();
  const place = await page.evaluate(listPlace);
  const silent = silentWhenEmpty(empty, await page.evaluate(textsNow), place);
  if (silent) (silent === "promised" ? find : ask)("empty", "with no entry the list shows nothing at all: nobody can tell whether it is empty, still loading or broken", "one line in its place that says it is empty and what to do first");
  tried();
  const openers = entries.openers.map((step) => step.selector);
  const shown = {};
  const told = new Set();
  const see = async (words, tell = find) => {
    for (const size of SIZES) {
      if (left() < 2500) return;
      await page.setViewportSize(size);
      await sleep(200);
      await rows();
      const now = () => page.evaluate(faults, { entries: all(), main: entries.form.step.selector || "", field: entries.form.typed[0].field.selector, openers });
      let got = await now();
      if (!got.found.length && (got.shown || shown[size.width] !== true)) { shown[size.width] = shown[size.width] || got.shown; continue; }
      // Once more after a moment: something may still have been on its way.
      await sleep(350);
      got = await now();
      if (shown[size.width] && !got.shown) got.found.push({ kind: "reach", what: "the form and the button that opens it are gone" });
      shown[size.width] = shown[size.width] || got.shown;
      for (const fault of got.found) {
        if (told.has(fault.kind)) continue;
        if (fault.kind === "cut" && fault.entry >= 0 && await readable(all()[fault.entry])) continue;
        told.add(fault.kind);
        tell(fault.kind, `${words}, ${size.width} px wide: ${fault.what}${fault.kind === "cut" ? " and can be read in full nowhere" : ""}`, FIX[fault.kind]);
      }
    }
  };
  // A name that ends in dots is fine when pressing the entry shows all of it.
  const readable = async (name) => {
    const at = all().indexOf(name);
    const whole = () => page.evaluate(wholeNow, name);
    if (await whole()) return true;
    const count = await page.evaluate((index) => { const row = document.querySelector(`[data-uca-row^="${index}-"]`); return row ? row.querySelectorAll("button, [role=button], a, summary").length + 2 : 0; }, at);
    for (let which = 0; which < Math.min(count, 6); which += 1) {
      const pressed = await page.evaluate(({ index, which: number }) => {
        const row = document.querySelector(`[data-uca-row^="${index}-"]`);
        if (!row) return false;
        const item = [row.querySelector("[data-uca-cut]") || row, row, ...row.querySelectorAll("button, [role=button], a, summary")][number];
        if (!item || /delete|remove|cancel|×|✕|🗑/i.test(`${item === row ? "" : item.innerText} ${item.getAttribute("aria-label") || ""} ${item.title || ""}`)) return false;
        item.click();
        return true;
      }, { index: at, which }).catch(() => false);
      if (!pressed) continue;
      await sleep(200);
      const open = await whole();
      await (page.keyboard || page).press("Escape").catch(() => {});
      if (open) return true;
      await rows();
    }
    return false;
  };
  await see("with 2 short names and a very long one");
  tried();
  if (left() < 4000) return;
  const need = MANY - entries.live.length;
  const more = Array.from({ length: need }, (_, at) => { const k = entries.made + at; return entries.values(k, entries.way, entries.plain, `${entries.values(k, entries.way, entries.plain)[entries.form.typed.findIndex(({ field }) => field === entries.form.main)].text}${/\d$/.test(entries.form.main.text) ? "" : " "}${at + 2}`); });
  await page.setViewportSize(SIZES[0]);
  await entries.put(more, 15);
  await sleep(300);
  const names40 = more.map((row) => row[entries.form.typed.findIndex(({ field }) => field === entries.form.main)].text);
  const kept = await entries.count(names40);
  if (kept >= 8) { // Else the app takes only a few, and that is how it is meant.
    entries.live.push(...names40.slice(0, kept));
    await see(`with ${entries.live.length} entries`);
    tried();
  }
  // One word of 60 letters is rare: the app may well say that nobody is called that.
  await page.setViewportSize(SIZES[0]);
  if (left() > 3000 && await addLong(LONG[1])) await see("with a name of 60 letters in one word", ask);
}
const FIX = {
  cut: "let the text wrap (overflow-wrap: anywhere, min-width: 0 in a flex or grid row), or show all of it when the entry is opened",
  overlap: "give each its own room: no fixed height around text, no negative margin, let the row wrap",
  reach: "let the page or the list scroll, and leave room at its end for a bar that stays",
  wide: "let rows and tables wrap or scroll inside their own box on a narrow window"
};

module.exports = { screens };
