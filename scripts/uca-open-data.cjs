"use strict";

// What a stranger gets to read about other people. Used by uca-attack.cjs; it runs nothing by itself.
//
// 29 Dec 2026: a tester saw that the attack judged an address by its name ("owner", "admin"). In ten apps written by
// somebody else, with names of their own, it found none of five open addresses with phones, homes and health notes.
// So the answer decides, not the address: contact details that the app keeps in its data (not a number written in its
// code or its pages) are an open door when no page that a visitor sees shows them. A list the start page shows is
// public by design; when visitors typed those details themselves, the report asks instead of failing.

const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { judge, kindOf, labelsIn, placeIn, placeInPage, plain, privateTyped, sourcesIn } = require("./uca-private.cjs");

const DATA_FILE = /\.(?:json|ndjson|csv|db|sqlite3?|txt)(?:-wal)?$/i;
const NOT_DATA = /^(?:package(?:-lock)?|tsconfig|jsconfig|composer|vercel|manifest)\.json$|^(?:steps?|readme|license|robots|requirements)\b.*\.txt$/i;
const SKIP = /^(?:node_modules|\.git|\.agents|\.claude|\.uca|scripts|tests?|dist|coverage)$/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE = /(?<![\w.:/-])\(?\+?\d[\d ()./-]{6,18}\d(?![\w:-])/g;
const digits = (text) => text.replace(/\D/g, "");

function isPhone(text) {
  const count = digits(text).length;
  return count >= 8 && count <= 15 && !/\d{4}[-./]\d\d?[-./]\d\d?|\d\d?[-./]\d\d?[-./]\d{4}|^\d+\.\d+$/.test(text);
}

// The text a person or a program reads in an answer: every value of JSON, or a page without its tags and scripts.
function valuesIn(body) {
  try {
    const values = [];
    const walk = (value) => {
      if (value && typeof value === "object") Object.values(value).forEach(walk);
      else if (typeof value === "string") values.push(value);
    };
    walk(JSON.parse(body));
    return values;
  } catch {
    return body.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, "\n").replace(/&#(\d+);/g, (all, code) => String.fromCodePoint(Number(code) || 32)).replace(/&nbsp;/g, " ").split("\n");
  }
}

function contactsIn(values) {
  const found = new Map();
  for (const value of values) {
    for (const [mail] of value.matchAll(EMAIL)) found.set(mail.toLowerCase(), mail);
    for (const [phone] of value.replace(EMAIL, " ").matchAll(PHONE)) if (isPhone(phone)) found.set(digits(phone), phone.trim());
  }
  return found;
}

// Everything the app keeps in files, as text. A database file is read as bytes: a stored phone stands in it as it is.
function storedText(dir, from = dir, depth = 0) {
  let text = "";
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const full = path.join(from, entry.name);
    if (entry.isDirectory()) text += SKIP.test(entry.name) || depth > 3 || full === path.join(dir, ".uca-workspace", "security") ? "" : storedText(dir, full, depth + 1);
    else if (DATA_FILE.test(entry.name) && !NOT_DATA.test(entry.name) && !(/\.uca-workspace/.test(from) && /\.txt$/i.test(entry.name)) && fs.statSync(full).size < 20000000) text += `\n${fs.readFileSync(full, "utf8")}`;
  }
  return text;
}

// Short numbers in the data that can stand in an address: whoever knows one guesses the rest. Long random ids are not
// taken: an address with one of those is a key by itself.
function guessableIds(text) {
  const found = new Set();
  for (const match of text.matchAll(/"(\d{1,7})"\s*:\s*[{[]|"(?!\w*(?:price|amount|total|count|age|year))\w{1,20}"\s*:\s*"?([A-Z]{0,4}-?\d{1,7})"?\s*[,}]/g)) found.add(match[1] || match[2]);
  return [...found].slice(0, 200);
}

// Can another computer reach the app? One that listens on 127.0.0.1 only has no strangers.
async function reachable(port) {
  const addresses = Object.values(os.networkInterfaces()).flat().filter((item) => item && !item.internal && item.family === "IPv4").map((item) => item.address);
  if (!addresses.length) return true;
  const tries = await Promise.all(addresses.slice(0, 4).map((host) => new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 1000 });
    const end = (open) => { socket.destroy(); resolve(open); };
    socket.on("connect", () => end(true)).on("error", () => end(false)).on("timeout", () => end(false));
  })));
  return tries.some(Boolean);
}

// What the steps say: who typed what before any password, and which pages belong to a second person's device.
function readSteps(steps) {
  const typed = [];
  const others = new Set();
  const inside = new Set();
  let device = "main";
  for (const line of steps.split(/\r?\n/)) {
    const [, word, rest = ""] = /^\s*(\w+)\s*(.*)$/.exec(line) || [];
    if (word === "device") device = rest.split(/\s+/)[0] || "main";
    if (word === "open" && device !== "main") others.add(rest.trim().replace(/[?#].*$/, ""));
    if (word !== "type") continue;
    if (/pass|pin\b|secret/i.test(rest.split(/\s+/)[0]) || (device !== "main" && !/@|\d{6}/.test(rest))) inside.add(device);
    else if (!inside.has(device)) typed.push(rest);
  }
  return { typed: typed.join("\n"), others };
}

// The start page and the pages it links to, as a visitor sees them after their scripts ran.
async function visitorPages(origin, start) {
  const { openBrowser } = require("./uca-page-check.cjs");
  const opened = await openBrowser();
  if (!opened) return null;
  const pages = new Map();
  try {
    const page = await opened.browser.newPage({ viewport: { width: 1280, height: 900 } });
    const read = async (target) => {
      try {
        await page.goto(origin + target, { waitUntil: "load", timeout: 8000 });
        await page.waitForTimeout(600);
        const seen = await page.evaluate(() => ({ text: `${document.body.innerText}\n${[...document.querySelectorAll("a[href^='tel:'],a[href^='mailto:']")].map((link) => link.getAttribute("href").replace(/^\w+:/, "")).join("\n")}`, links: [...document.querySelectorAll("a[href]")].filter((link) => link.origin === location.origin).map((link) => link.pathname) }));
        pages.set(target, seen.text);
        return seen.links;
      } catch {
        return [];
      }
    };
    const links = await read(start);
    for (const link of [...new Set(links)].filter((item) => item !== start).slice(0, 5)) await read(link);
  } finally {
    await opened.browser.close();
  }
  return pages;
}

// answers: address -> answer to a request without any login. Returns { findings: [text], checks: [text] }.
async function openData({ answers, dir, steps, port, start, hasLogin, typedIn, allowed = [] }) {
  const findings = [];
  const checks = [];
  const stored = storedText(dir);
  const storedDigits = digits(stored.replace(/[^\d]{3,}/g, (gap) => gap.replace(/\D/g, " ")));
  const visitor = readSteps(steps);
  const own = contactsIn([visitor.typed]);
  const kept = (key, value) => stored.toLowerCase().includes(value.toLowerCase()) || (!value.includes("@") && storedDigits.includes(key)) || own.has(key) || steps.includes(value);
  const open = [];
  for (const [target, answer] of answers) {
    if (answer.status !== 200) continue;
    const contacts = new Map([...contactsIn(valuesIn(answer.body))].filter(([key, value]) => kept(key, value)));
    if (contacts.size) open.push({ target, contacts });
  }
  // Other things a visitor typed, such as a home address or a health note: no shape tells what they are, so it is asked.
  const words = typedIn(visitor.typed.replace(/^/gm, "type ")).map((item) => item.value).filter((value) => value.length >= 8 && /\p{L}.*\s.*\p{L}/u.test(value) && !contactsIn([value]).size && stored.includes(value));
  const told = [...answers].filter(([target, answer]) => answer.status === 200 && !open.some((item) => item.target === target)).map(([target, answer]) => ({ target, values: words.filter((value) => valuesIn(answer.body).some((text) => text.includes(value))) })).filter((item) => item.values.length);
  // What was typed into a field for something private, by a visitor or by the staff: found in an answer to a stranger.
  const sources = sourcesIn(dir, SKIP);
  const fine = new Set(allowed.map((line) => kindOf(plain(line))));
  const secrets = privateTyped(steps, typedIn, labelsIn(sources)).filter((item) => !fine.has(item.kind) && !sources.some((text) => text.includes(item.value)));
  const leaks = [];
  for (const [target, answer] of answers) if (answer.status === 200) for (const item of secrets) {
    const at = placeIn(answer.body, item) || placeInPage(valuesIn(answer.body).join("\n"), item);
    if (at) leaks.push({ target, item, at });
  }
  if ((!open.length && !told.length && !leaks.length) || (!hasLogin && !await reachable(port))) return { findings, checks };
  const pages = await visitorPages(`http://localhost:${port}`, start);
  const shownOn = (key) => {
    if (!pages) return null;
    for (const [target, text] of pages) if (contactsIn([text.replace(/\s*\n\s*/g, "\n")]).has(key) || text.toLowerCase().includes(key)) return target;
    return null;
  };
  let asked = false;
  for (const { target, contacts } of open) {
    const hidden = [...contacts].filter(([key]) => {
      const page = shownOn(key);
      return !page || (page !== start && visitor.others.has(page));
    });
    const [, example] = hidden[0] || [...contacts][0];
    if (hidden.length) {
      const people = hidden.length > 1 ? ` and ${hidden.length - 1} more contact detail${hidden.length > 2 ? "s" : ""}` : "";
      findings.push({ target, what: `GET ${target} gives "${example}"${people} to anyone, without a login` });
    } else if (!asked && [...contacts.keys()].some((key) => own.has(key))) {
      asked = true;
      checks.push(`everyone who opens the app sees the contact details that visitors typed ("${example}"). Right for a public notice board or directory; if not, take them out of the answer of GET ${target} or ask for a login`);
    }
  }
  const visible = (item) => Boolean(pages) && [...pages].some(([page, text]) => (page === start || !visitor.others.has(page)) && placeInPage(text, item));
  const sure = new Map(), unsure = new Map();
  for (const { target, item, at } of leaks) {
    const verdict = judge(item, { ...at, target }, visible(item));
    if (verdict) (verdict === "find" ? sure : unsure).set(target, [...((verdict === "find" ? sure : unsure).get(target) || []), item]);
  }
  const named = (items) => [...new Set(items.map((item) => item.kind))].map((kind) => { const { value } = items.find((item) => item.kind === kind); return `${/^ID/.test(kind) ? "an" : kind === "health" || /^bank/.test(kind) ? "" : "a"} ${kind === "health" ? "something about health" : kind} ("${value.slice(0, 40)}")`.trim(); }).join(" and ");
  for (const [target, items] of sure) findings.push({ target, what: `GET ${target} gives ${named(items)} to anyone, without a login` });
  // One line for all that only the subject can tell.
  const open1 = [...unsure].filter(([target]) => !sure.has(target) && !findings.some((item) => item.target === target));
  if (open1.length) checks.push(`GET ${open1[0][0]} gives ${named(open1[0][1])} to anyone${open1.length > 1 ? `, and so do ${open1.length - 1} more` : ""}. Right if everybody may know it; if it is about a person, leave it out of that answer or ask for a login`);
  for (const { target, values } of told) {
    if (sure.has(target) || unsure.has(target)) continue;
    const hidden = pages && values.find((value) => ![...pages.values()].some((text) => text.includes(value)));
    if (hidden) checks.push(`GET ${target} gives what a visitor typed ("${hidden.slice(0, 40)}") to anyone, and no page for visitors shows it. If it is private, leave it out of that answer or ask for a login`);
  }
  return { findings, checks };
}

module.exports = { contactsIn, guessableIds, isPhone, openData, readSteps, storedText, valuesIn };
