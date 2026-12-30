#!/usr/bin/env node
"use strict";

// The paperwork a build repeats every time, written from the plan and the runs instead of by the model (23 Dec 2026:
// in the gate 4 runs most of the kit's extra calls were files like these). uca-check calls it; it has no command.
//   draftChecks: .uca/chain/checks.md, one line per requirement, from the runs uca-check recorded
//   writeFiles:  .gitignore, .env.example, PROJECT.md and .uca/private/next.md (uca-check --finish)
// A file that exists is never changed, and in checks.md only the lines marked "(uca-check)" are its own.

const fs = require("node:fs");
const path = require("node:path");
const { decidedOf, parseRuns, pageProof, section, verdictOf } = require("./uca-chain-check.cjs");

const MARK = "(uca-check)";
const TEXT_MAX = 100;
const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
const cut = (text) => (text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX - 1).trimEnd()}…` : text);

// The requirement lines of a plan: "- R1: students book", "R2 the owner sees". A line that only mentions an R, such as
// a build part, does not start with one. A requirement the user dropped needs no verdict.
function requirements(planText) {
  const found = new Map();
  for (const line of decidedOf(planText).split(/\r?\n/)) {
    const match = /^[\s\-*>\d.)]*\**(R\d+)\b\**[\s:.)\-–—]*(.*)$/.exec(line);
    if (!match || found.has(match[1]) || /\(dropped/i.test(line)) continue;
    const text = match[2].replace(/[|*_`]+/g, " ").replace(/\s+/g, " ").trim();
    if (text) found.set(match[1], cut(text));
  }
  return found;
}

// Only the page check can speak for one requirement: a passing test command does not say which R it covers, so an R
// without its own steps is NOT RUN until the model writes a line for it.
function draftChecks(chainRoot) {
  const chain = path.join(chainRoot, ".uca", "chain");
  const wanted = requirements(read(path.join(chain, "plan.md")));
  const runs = parseRuns(read(path.join(chain, "runs.md")));
  if (!wanted.size || !runs.length) return null;
  const file = path.join(chain, "checks.md");
  const old = read(file) || "# Checks\n\n## Decided\n\n## Open\n\n## Evidence\n- .uca/chain/runs.md: every check round, written by uca-check\n\n## Next\n";
  if (!/^## Decided\s*$/m.test(old)) return null;
  const mine = (line) => line.trimEnd().endsWith(MARK);
  const decided = section(old, "## Decided").split(/\r?\n/).filter((line) => line.trim() && !mine(line));
  const written = new Set(decided.filter((line) => verdictOf((line.replace(/^\s*\|/, "").split(/(?<!\\)\|/)[2] || "").trim())).flatMap((line) => line.replace(/^\s*\|/, "").split("|")[0].match(/\bR\d+\b/g) || []));
  const verdicts = [];
  const rows = [];
  for (const [id, text] of wanted) {
    if (written.has(id)) continue;
    const own = runs.filter((run) => run.check === "page" && (run.passed.includes(id) || run.failed.includes(id))).pop();
    const verdict = !own ? "NOT RUN" : own.failed.includes(id) ? "FAIL" : "PASS";
    const note = !own ? pageProof(runs, id) || "no steps of its own" : verdict === "PASS" ? "every step under its line passed" : "a step under its line failed";
    verdicts.push(`${id} ${verdict}`);
    rows.push(`${id} ${text} | ${own ? "page check" : "read"} | ${verdict}: ${note} ${MARK}`);
  }
  const lines = old.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === "## Decided");
  const next = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  const rest = next === -1 ? ["## Open", "", "## Evidence", "", "## Next", ""] : lines.slice(next);
  fs.writeFileSync(file, [...lines.slice(0, start + 1), ...rows, ...decided, "", ...rest].join("\n"));
  return verdicts;
}

const SKIP = new Set(["node_modules", ".git", ".agents", ".claude", ".opencode", ".uca", ".uca-workspace", "scripts", "test", "tests", "dist", "build", "coverage", "data"]);
const ENV_READS = [/process\.env\.([A-Z][A-Z0-9_]*)/g, /process\.env\[\s*["']([A-Z][A-Z0-9_]*)["']/g, /os\.environ(?:\.get\(|\[)\s*["']([A-Z][A-Z0-9_]*)["']/g, /os\.getenv\(\s*["']([A-Z][A-Z0-9_]*)["']/g, /import\.meta\.env\.([A-Z][A-Z0-9_]*)/g];
const NOT_SETTINGS = new Set(["NODE_ENV", "CI", "HOME", "PATH", "MODE", "DEV", "PROD", "SSR", "BASE_URL"]);
function settings(dir, depth = 0, names = new Set()) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (depth < 4) settings(full, depth + 1, names);
    } else if (/\.(m?js|cjs|jsx|tsx?|py)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      for (const pattern of ENV_READS) for (const match of text.matchAll(pattern)) if (!NOT_SETTINGS.has(match[1])) names.add(match[1]);
    }
  }
  return names;
}

function pkgScripts(dir) {
  try {
    return JSON.parse(read(path.join(dir, "package.json"))).scripts || {};
  } catch {
    return {};
  }
}

function projectCard(chainRoot, dir) {
  const planText = read(path.join(chainRoot, ".uca", "chain", "plan.md"));
  const lines = decidedOf(planText).split(/\r?\n/).map((line) => line.replace(/^[\s\-*>]+/, "").replace(/\*\*/g, "").trim()).filter(Boolean);
  const labelled = (name) => lines.find((line) => new RegExp(`^${name}\\b[^:]{0,20}:`, "i").test(line));
  const brief = ["title", "description", "goal", "main task"].map(labelled).filter(Boolean);
  const choices = lines.filter((line) => /\b(instead of|picked over|rather than|picked:)/i.test(line) && !/^(R\d|main task)/i.test(line));
  const scripts = pkgScripts(dir);
  const run = ["start", "test"].filter((name) => scripts[name]).map((name) => `- ${name === "start" ? "Run" : "Test"}: \`npm ${name}\``);
  const title = (labelled("title") || "").replace(/^title[^:]*:\s*/i, "").split(/\.\s|\s\|\s/)[0].replace(/\.$/, "") || path.basename(path.resolve(dir));
  const part = (heading, items) => (items.length ? `\n## ${heading}\n${items.join("\n")}\n` : "");
  return `# ${title}\n${part("Project brief", brief.map((line) => `- ${line}`))}${part("Requirements", [...requirements(planText)].map(([id, text]) => `- ${id} ${text}`))}${part("Decisions", choices.map((line) => `- ${line}`))}${part("Commands", run)}`;
}

function writeFiles(chainRoot, dir) {
  const written = [];
  const add = (base, name, text) => {
    const file = path.join(base, name);
    if (!text || fs.existsSync(file)) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    written.push(name.split(path.sep).join("/"));
  };
  const planText = read(path.join(chainRoot, ".uca", "chain", "plan.md"));
  const ignore = [".env", ".env.*", "!.env.example", ".uca-workspace/", ".uca/private/", "*.db", "*.db-*", "*.sqlite", "*.log"];
  if (fs.existsSync(path.join(dir, "package.json"))) ignore.unshift("node_modules/");
  if (["requirements.txt", "pyproject.toml"].some((name) => fs.existsSync(path.join(dir, name)))) ignore.unshift("__pycache__/", ".venv/");
  // What the running app saved is the user's own data; a data folder the plan lists files for is source.
  if ((fs.existsSync(path.join(dir, "data")) || /\bdata\//.test(planText)) && !/\bdata\/[\w-]+\.(?!db|sqlite)\w+/.test(planText)) ignore.push("data/");
  add(dir, ".gitignore", `${ignore.join("\n")}\n`);
  const names = [...settings(dir)].sort();
  if (names.length) add(dir, ".env.example", `# Copy to .env, then remove the # from a line and give it a value to change it.\n${names.map((name) => `# ${name}=`).join("\n")}\n`);
  add(chainRoot, "PROJECT.md", projectCard(chainRoot, dir));
  // "Extras: IN a; LATER b": only the parts left for later, one line each.
  const left = /\b(later|not in this build|not planned|out of scope)\b|\bout\s*[:)]/i;
  const later = decidedOf(planText).split(/\r?\n/).filter((line) => left.test(line)).flatMap((line) => (/\bin\b[^;]*;/i.test(line) ? line.split(";").filter((item) => left.test(item)) : [line])).map((line) => `- ${line.replace(/^[\s\-*>]+/, "").trim()}`);
  add(chainRoot, path.join(".uca", "private", ".gitignore"), "*\n");
  add(chainRoot, path.join(".uca", "private", "next.md"), `# Next steps\n\n## Backlog\n${later.join("\n") || "- nothing was left for later in the plan"}\n`);
  return written;
}

// The part of the written files a model opened them for: the choices in PROJECT.md and what next.md leaves for later.
function shortFiles(chainRoot, written) {
  const items = (file, heading) => section(read(path.join(chainRoot, file)), heading).split(/\r?\n/).filter((line) => /^\s*[-*]\s/.test(line)).map((line) => `  ${line.trim()}`);
  const out = [];
  const decisions = items("PROJECT.md", "## Decisions");
  if (written.includes("PROJECT.md")) out.push(decisions.length ? "PROJECT.md, Decisions (each: picked, instead of, why, trade-off, when to switch):" : "PROJECT.md has no Decisions yet: add one line per big choice (picked, instead of, why, trade-off, when to switch).", ...decisions);
  else if (decisions.length) out.push(`PROJECT.md: ${decisions.length} decision(s), yours, not changed.`);
  const later = items(path.join(".uca", "private", "next.md"), "## Backlog");
  const weak = items(path.join(".uca", "private", "next.md"), "## Known weak spots");
  if (later.length) out.push(`.uca/private/next.md, Backlog:`, ...later.slice(0, 6));
  if (weak.length) out.push(`.uca/private/next.md, Known weak spots:`, ...weak.slice(0, 6));
  return out;
}

// A small app with a server (uca-check without options): the three files its owner needs. PROJECT.md comes when the work
// goes on another day.
function writeSmall(dir, chainRoot) {
  const written = [];
  const add = (name, text) => {
    const file = path.join(dir, name);
    if (fs.existsSync(file)) return;
    fs.writeFileSync(file, text);
    written.push(name);
  };
  const planText = chainRoot ? read(path.join(chainRoot, ".uca", "chain", "plan.md")) : "";
  add(".gitignore", "node_modules/\n.env\n.env.*\n!.env.example\n.uca-workspace/\n.uca/private/\ndata/\n*.db\n*.db-*\n*.log\n");
  const names = [...settings(dir)].sort();
  if (names.length) add(".env.example", `# Copy to .env, then remove the # from a line and give it a value to change it.\n${names.map((name) => `# ${name}=`).join("\n")}\n`);
  const scripts = pkgScripts(dir);
  if (scripts.start) {
    const title = (/^# (.+)$/m.exec(planText) || [])[1] || path.basename(path.resolve(dir));
    const secret = names.find((name) => /PASS|PIN|SECRET/.test(name));
    add("README.md", `# ${title}\n\n${[...requirements(planText).values()].map((text) => `- ${text}`).join("\n")}\n\n## Start\n\n\x60\x60\x60\nnpm start\n\x60\x60\x60\n\nThe address is printed at the start. It needs Node 22 or later${Object.keys(JSON.parse(read(path.join(dir, "package.json"))).dependencies || {}).length ? "; run \x60npm install\x60 once before" : ""}.\n${names.length ? `\nSettings: copy \x60.env.example\x60 to \x60.env\x60.${secret ? ` The password is \x60${secret}\x60 there; with none set, the first start makes one and prints it.` : ""}\n` : ""}`);
  }
  return written;
}

// What may be said to the user, line by line, from what the round saw and nothing else (30 Dec 2026: in 4 of 9 builds the
// closing message said "works" for something that did not).
function closingList(chainRoot, results) {
  const chain = path.join(chainRoot, ".uca", "chain");
  const wanted = requirements(read(path.join(chain, "plan.md")));
  const runs = parseRuns(read(path.join(chain, "runs.md")));
  const open = results.filter((result) => /^(?:twist|attack|first start)$/.test(result.name) && result.status === "FAIL").flatMap((result) => (result.lines.length ? result.lines : [result.detail]));
  const ran = results.some((result) => result.name === "page" && result.run && /^(?:PASS|FAIL)$/.test(result.run.result));
  const lines = [...wanted].map(([id, text]) => {
    const own = ran && runs.filter((run) => run.check === "page" && (run.passed.includes(id) || run.failed.includes(id))).pop();
    const gap = open.find((line) => new RegExp(`^(?:R\\d+, )*${id}\\b`).test(line));
    return `- ${text.replace(/[.:]$/, "")}: ${!own ? "not tested" : own.failed.includes(id) ? "does not work yet" : gap ? `works, except: ${gap.replace(/^(?:R\d+(?:, )?)+: /, "").replace(/ Fix: .*$/, "")}` : "works (tried in a browser)"}`;
  });
  const rest = open.filter((line) => !/^R\d+/.test(line)).map((line) => `- known gap: ${line.replace(/ Fix: .*$/, "")}`);
  return `Closing list. When no other round follows, give the user these lines, in their language, and claim no more than they say, now or when asked later:\n${[...lines, ...rest.slice(0, 5)].join("\n")}`;
}

module.exports = { MARK, closingList, writeSmall, draftChecks, projectCard, requirements, settings, shortFiles, writeFiles };
