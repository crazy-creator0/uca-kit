#!/usr/bin/env node
"use strict";

// What each finished piece of work added, changed, marked as old and removed, so the next session reads five lines about
// a file before it edits it, and not the whole project. The script compares the code with the last entry: nobody has to
// remember what was done, and a model cannot tell it differently.
//
//   node scripts/uca-history.cjs <file or word> ...        what happened to it, newest first (read this before an edit)
//   node scripts/uca-history.cjs                           the last entries
//   node scripts/uca-history.cjs record --title "<what>"   write an entry now
//
// uca-check writes an entry by itself after a round in which everything passed. The first call only remembers how the
// project looks: history starts there. Compared: the plan's requirements, addresses, tables and their columns, exported
// functions, pages, settings, packages and "@deprecated" marks. What a function does inside is not seen: then the entry
// names the file, no more. Names only are kept, never a value.
// .uca/history.md is for reading and .uca/history.json is the last state; commit both, so that a team shares them.
// Exit codes: 0 done, 1 nothing found or nothing new, 2 usage error.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ENTRIES = path.join(".uca", "history.md");
const STATE = path.join(".uca", "history.json");
const PLAN = path.join(".uca", "chain", "plan.md");
const LEFT_OUT = /^(?:node_modules|\.git|\.agents|\.claude|\.opencode|\.cursor|\.uca|\.uca-workspace|\.next|\.nuxt|\.cache|\.venv|venv|__pycache__|dist|build|target|coverage|vendor|data)$/;
const CODE = /\.(?:[cm]?[jt]sx?|py|rb|php|go|html?|vue|svelte|sql|prisma|css)$/i;
const BUILT = /\.min\.|\.bundle\.|[-.][0-9a-f]{12,}\./; // app-993b89ee64b558b2.js: a build wrote it.
const SETUP = /(?:^|\/)\.|\.config\.[cm]?[jt]s$/; // Settings of a tool: the file counts, what it exports does not.
const TEST = /(?:^|\/)(?:tests?|__tests__|spec)\/|\.(?:test|spec)\./;
const SERVER = /createServer|\b(?:app|router|server|fastify|api|routes?)\.(?:get|post|put|patch|delete|use|route|all)\(|@\w+\.(?:get|post|put|patch|delete|route)\(|\breq(?:uest)?\.url\b|\bpathname\b/;
const MAX_FILES = 3000;
const PER_LINE = 12;
const SHOWN = 6;
const HEAD = "# History\n\nWritten by `node scripts/uca-history.cjs` from the code and the plan, newest first. Before you edit a file: `node scripts/uca-history.cjs <file or word>`.\n";

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
const kitFiles = (dir) => path.resolve(dir, "scripts") === __dirname;

function codeFiles(dir, from = dir, found = []) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (found.length >= MAX_FILES) break;
    const full = path.join(from, entry.name);
    if (entry.isDirectory()) {
      if (!LEFT_OUT.test(entry.name)) codeFiles(dir, full, found);
    } else if (entry.isFile() && CODE.test(entry.name) && !BUILT.test(entry.name) && !(from === path.join(dir, "scripts") && kitFiles(dir) && /^uca/.test(entry.name)) && fs.statSync(full).size < 500000) found.push(path.relative(dir, full).replace(/\\/g, "/"));
  }
  return found;
}

// The names inside brackets, as they are written: "id, { name, phone }".
const inside = (text) => text.replace(/\s+/g, " ").replace(/\s*=\s*(?:\{\s*\}|[^,{}]+)/g, "").replace(/,\s*$/, "").trim().slice(0, 120);

// What one file exports: { name: "(its parameters)" }, or "" for a value.
function exportsOf(text, file) {
  const out = new Map();
  if (/\.py$/.test(file)) {
    for (const match of text.matchAll(/^(?:async\s+)?(?:def|class)\s+([A-Za-z]\w*)\s*(?:\(([^)]*)\))?/gm)) out.set(match[1], `(${inside((match[2] || "").replace(/:\s*[\w.[\]|]+(?:\[[^\]]*\])?/g, ""))})`);
    return out;
  }
  if (!/\.[cm]?[jt]sx?$/.test(file)) return out;
  const parameters = (name) => {
    const found = new RegExp(`function\\s*\\*?\\s*${name}\\s*\\(([^)]*)\\)|\\b${name}\\s*=\\s*(?:async\\s*)?(?:function\\s*)?\\(([^)]*)\\)\\s*(?:=>|\\{|:)`).exec(text);
    return found ? `(${inside((found[1] ?? found[2] ?? "").replace(/\/\*[\s\S]*?\*\//g, ""))})` : "";
  };
  for (const match of text.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function\s*\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/gm)) out.set(match[1], parameters(match[1].replace(/\$/g, "\\$")));
  for (const match of text.matchAll(/^(?:module\.)?exports\s*=\s*\{([^}]*)\}/gm)) for (const part of match[1].split(",")) {
    const name = /^\s*([A-Za-z_]\w*)\s*(?::|$)/.exec(part);
    if (name) out.set(name[1], parameters(name[1]));
  }
  for (const match of text.matchAll(/^(?:module\.)?exports\.([A-Za-z_]\w*)\s*=/gm)) out.set(match[1], parameters(match[1]));
  return out;
}

// { table: [columns] }, from CREATE TABLE, ALTER TABLE and a Prisma schema.
function tablesOf(text) {
  const out = new Map();
  for (const match of text.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["'`[]?(\w+)["'`\]]?\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/gi)) {
    const columns = match[2].replace(/--[^\n]*/g, "").replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "").split(",").map((part) => (/^\s*["'`[]?(\w+)/.exec(part) || [])[1]).filter((name) => name && !/^(?:primary|foreign|unique|check|constraint|key|index)$/i.test(name));
    out.set(match[1], columns);
  }
  for (const match of text.matchAll(/^model\s+(\w+)\s*\{([^}]*)\}/gm)) out.set(match[1], match[2].split("\n").map((row) => (/^\s*(\w+)\s+\w/.exec(row) || [])[1]).filter(Boolean));
  return out;
}

// Everything that has a name in this project: { "address /api/x": "", "table orders": "id, total", ... } and a
// fingerprint of each file.
function look(dir) {
  const { routesIn } = require("./uca-attack.cjs");
  const facts = {};
  const files = {};
  const columns = new Map();
  for (const file of codeFiles(dir)) {
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    files[file] = crypto.createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex").slice(0, 12);
    if (TEST.test(file) || SETUP.test(file)) continue;
    if (/\.html?$/i.test(file)) facts[`page ${file}`] = "";
    else if (!/\.(?:css|vue|svelte)$/i.test(file) && SERVER.test(text)) for (const route of routesIn(text)) facts[`address ${route.replace(/\{id\}/g, "<id>")}`] = "";
    // Frameworks that take the address from the place of the file: app/api/x/route.ts, pages/api/x.ts.
    const placed = /(?:^|\/)app\/(.*\/)?route\.[cm]?[jt]s$|(?:^|\/)pages\/(api\/.+?)(?:\/index)?\.[cm]?[jt]s$/.exec(file);
    if (placed) facts[`address /${(placed[1] || placed[2] || "").replace(/\([^)]*\)\//g, "").replace(/\[+\.*(\w+)\]+/g, "<$1>").replace(/\/$/, "")}`] = "";
    for (const [name, list] of tablesOf(text)) columns.set(name, [...new Set([...(columns.get(name) || []), ...list])]);
    for (const match of text.matchAll(/ALTER\s+TABLE\s+["'`[]?(\w+)["'`\]]?\s+ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?["'`[]?(\w+)/gi)) columns.set(match[1], [...new Set([...(columns.get(match[1]) || []), match[2]])]);
    for (const [name, parameters] of exportsOf(text, file)) facts[`export ${name} in ${file}`] = parameters;
    for (const match of text.matchAll(/@deprecated\b[^\n*]*[\s\S]{0,200}?(?:function\s*\*?|const|let|class|def)\s+([A-Za-z_]\w*)/g)) facts[`old ${match[1]} in ${file}`] = "";
  }
  for (const [name, list] of columns) facts[`table ${name}`] = list.join(", ");
  const finish = path.join(__dirname, "uca-finish.cjs");
  if (fs.existsSync(finish)) for (const name of require(finish).settings(dir)) facts[`setting ${name}`] = "";
  try {
    const pkg = JSON.parse(read(path.join(dir, "package.json")));
    for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) facts[`package ${name}`] = "";
  } catch {
    // No package.json, or one that cannot be read.
  }
  return { facts, files };
}

// The plan's requirements, the whole text of each, and those that were dropped are left out.
function wanted(root) {
  const finish = path.join(__dirname, "uca-finish.cjs");
  const text = read(path.join(root, PLAN));
  return text && fs.existsSync(finish) ? Object.fromEntries(require(finish).requirements(text)) : {};
}

function loadState(root) {
  try {
    const state = JSON.parse(read(path.join(root, STATE)));
    return state && state.version === 1 && state.facts && state.files && state.requirements ? state : null;
  } catch {
    return null; // None yet, or two branches met in it: it starts again from the code as it is now.
  }
}

// Written next to the file and moved over it, so a link that a cloned project ships is replaced and never followed.
function put(root, name, text) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const fresh = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(fresh, text, { flag: "wx" });
  fs.renameSync(fresh, file);
}
const save = (root, now) => put(root, STATE, `${JSON.stringify({ version: 1, requirements: now.requirements, facts: now.facts, files: now.files }, null, 1)}\n`);

// What other people notice first comes first. The exports of one file are one part: "save(id), load(id) in store.js".
const ORDER = ["address", "table", "page", "setting", "export", "package"];
const rank = (key) => ORDER.indexOf(key.split(" ")[0]);
function said(list) {
  const out = [];
  const places = new Map();
  for (const [key, detail] of [...list].sort((a, b) => rank(a[0]) - rank(b[0]))) {
    const [, kind, name, file] = /^(export|old) (\S+) in (.+)$/.exec(key) || [];
    if (!kind) out.push(detail ? `${key} (${detail})` : key);
    else if (places.has(file)) places.get(file).names.push(name + detail);
    else {
      const place = { file, names: [name + detail] };
      places.set(file, place);
      out.push(place);
    }
  }
  return out.map((item) => (typeof item === "string" ? item : `${item.names.slice(0, PER_LINE).join(", ")}${item.names.length > PER_LINE ? ` and ${item.names.length - PER_LINE} more` : ""} in ${item.file}`));
}
function difference(before, now) {
  const out = { wanted: [], added: [], changed: [], old: [], removed: [], files: [] };
  for (const [id, text] of Object.entries(now.requirements)) {
    if (!(id in before.requirements)) out.wanted.push(`${id} ${text}`);
    else if (before.requirements[id] !== text) out.wanted.push(`${id} ${text} (was: ${before.requirements[id]})`);
  }
  for (const id of Object.keys(before.requirements)) if (!(id in now.requirements)) out.wanted.push(`${id} dropped (was: ${before.requirements[id]})`);
  const added = [];
  const old = [];
  for (const [key, detail] of Object.entries(now.facts).sort((a, b) => rank(a[0]) - rank(b[0]))) {
    if (!Object.hasOwn(before.facts, key)) (key.startsWith("old ") ? old : added).push([key, detail]);
    else if (before.facts[key] !== detail) {
      const was = before.facts[key].split(", ").filter(Boolean);
      const is = detail.split(", ").filter(Boolean);
      if (!key.startsWith("table ")) out.changed.push(`${said([[key, detail]])[0]}, was ${before.facts[key] || "a value"}`);
      else {
        const parts = [...is.filter((name) => !was.includes(name)).map((name) => `+${name}`), ...was.filter((name) => !is.includes(name)).map((name) => `-${name}`)];
        if (parts.length) out.changed.push(`${key}: ${parts.join(", ")}`);
      }
    }
  }
  out.added = said(added);
  out.old = said(old);
  out.removed = said(Object.entries(before.facts).filter(([key]) => !Object.hasOwn(now.facts, key) && !key.startsWith("old ")));
  for (const [file, print] of Object.entries(now.files)) if (before.files[file] !== print) out.files.push(before.files[file] ? file : `${file} (new)`);
  for (const file of Object.keys(before.files)) if (!(file in now.files)) out.files.push(`${file} (deleted)`);
  return out;
}

const some = (list) => (list.length > PER_LINE ? `${list.slice(0, PER_LINE).join("; ")}; and ${list.length - PER_LINE} more` : list.join("; "));
function entry(title, change, day) {
  const rows = [["Wanted", change.wanted], ["Added", change.added], ["Changed", change.changed], ["Old, do not use in new code", change.old], ["Removed", change.removed], ["Files", change.files]];
  return `## ${day} ${title.replace(/\s+/g, " ").replace(/^#+\s*/, "").trim().slice(0, 100)}\n${rows.filter(([, list]) => list.length).map(([name, list]) => `- ${name}: ${some(list)}`).join("\n")}\n`;
}

// Writes an entry when something with a name changed, or when a title says what it was. Without one, a change inside
// known files waits for the next entry, which then names those files too. Returns the text, or null.
function record(root, { dir = root, title = null, day = new Date().toISOString().slice(0, 10) } = {}) {
  const before = loadState(root);
  const now = { ...look(dir), requirements: wanted(root) };
  if (!before) {
    save(root, now);
    return null;
  }
  const change = difference(before, now);
  const named = change.wanted.length + change.added.length + change.changed.length + change.old.length + change.removed.length;
  if (!named && !(title && change.files.length)) return null;
  const first = ["added", "changed", "old", "removed"].find((kind) => change[kind].length);
  const about = title || (change.wanted.length ? change.wanted[0].replace(/^R\d+ /, "").replace(/ \(was: .*$/, "") : `${first}: ${change[first][0]}`);
  const text = entry(about, change, day);
  const old = read(path.join(root, ENTRIES));
  const rest = old.includes("\n## ") ? old.slice(old.indexOf("\n## ") + 1) : "";
  put(root, ENTRIES, `${HEAD}\n${text}${rest ? `\n${rest}` : ""}`);
  save(root, now);
  return text;
}

const entriesOf = (root) => read(path.join(root, ENTRIES)).split(/^(?=## )/m).filter((text) => text.startsWith("## ")).map((text) => text.trim());

// The title of each entry that names one of the words, with only the lines that do. A file is found by its path too.
function find(root, asked) {
  const words = asked.map((word) => word.toLowerCase().replace(/\\/g, "/").replace(/^\.\//, "")).filter((word) => word.length > 1);
  const hits = [];
  for (const text of entriesOf(root)) {
    const [title, ...rows] = text.split("\n");
    const parts = rows.map((row) => {
      const at = row.indexOf(": ");
      const found = row.slice(at + 2).split("; ").filter((part) => words.some((word) => part.toLowerCase().includes(word)));
      return found.length ? `${row.slice(0, at)}: ${found.join("; ")}` : "";
    }).filter(Boolean);
    const inTitle = words.some((word) => title.toLowerCase().includes(word));
    if (!parts.length && !inTitle) continue;
    // A file alone says only that it was touched: what the entry was about is then the useful line.
    const wantedRow = rows.find((row) => row.startsWith("- Wanted: "));
    hits.push([title, ...(inTitle ? rows : parts.some((row) => row.startsWith("- Wanted: ")) || !wantedRow ? parts : [wantedRow, ...parts])].join("\n"));
  }
  return hits;
}

// Work done since the last entry, so nobody takes the history for complete when it is not.
function openWork(root, dir = root) {
  const before = loadState(root);
  return before ? difference(before, { ...look(dir), requirements: wanted(root) }) : null;
}

function main(argv, root = process.cwd(), out = console.log) {
  const usage = 'Usage: node scripts/uca-history.cjs [<file or word> ...]\n       node scripts/uca-history.cjs record --title "<what was done>"\nShows or writes what each finished piece of work added, changed and removed.';
  if (argv[0] === "--help" || argv[0] === "-h") return out(usage), 0;
  if (argv[0] === "record") {
    if (argv.length !== 1 && !(argv.length === 3 && argv[1] === "--title" && argv[2].trim())) return out(usage), 2;
    const first = !loadState(root);
    const text = record(root, { title: argv[2] || null });
    out(first ? "History starts here: the project as it is now is remembered, and the next entry tells what changed." : text ? `Written to ${ENTRIES.replace(/\\/g, "/")}:\n${text}` : "Nothing new with a name since the last entry. With --title it is written all the same when a file changed.");
    return first || text ? 0 : 1;
  }
  if (argv.some((word) => word.startsWith("-"))) return out(usage), 2;
  const change = openWork(root);
  if (!change) {
    record(root);
    out("No history yet. It starts now: the next entry will tell what changed from here.");
    return 1;
  }
  const hits = argv.length ? find(root, argv) : entriesOf(root);
  out(hits.length ? hits.slice(0, SHOWN).join("\n\n") : argv.length ? `Nothing about ${argv.join(", ")} in the history.` : "No entry yet.");
  if (hits.length > SHOWN) out(`\n${hits.length - SHOWN} older in ${ENTRIES.replace(/\\/g, "/")}.`);
  if (change.files.length) out(`\nNot in the history yet, changed since the last entry: ${some(change.files)}.`);
  return hits.length ? 0 : 1;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

module.exports = { codeFiles, SERVER, TEST, difference, entriesOf, exportsOf, find, look, main, openWork, record, tablesOf };
