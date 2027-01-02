#!/usr/bin/env node
"use strict";

// Checks the agent chain's files: every card in .agents/cards/ has its fields and stays small, and every
// handoff in .uca/chain/ has its four sections in order. It runs nothing, and writes only plan.md: a layout slip there
// (a heading in another form, sections out of order, no Open or Next) is repaired and named, not sent back.
//   node scripts/uca-chain-check.cjs [project dir] [--built] [--json]
// Exit 0: all good. 1: something to fix (each problem is named). 2: usage error.

const fs = require("node:fs");
const path = require("node:path");

const CARD_FIELDS = ["Job:", "Reads:", "Writes:", "Done when:"];
const CARD_MAX_TOKENS = 300;
const HANDOFF_SECTIONS = ["## Decided", "## Open", "## Evidence", "## Next"];
// Line endings do not count: a Windows checkout (CRLF) must not push a card over the limit.
const estimateTokens = (text) => Math.ceil(text.replace(/\r/g, "").length / 4);

function listMarkdown(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(".md")).map((entry) => entry.name).sort();
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function checkCard(name, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  if (!/^# Card: \S/.test(lines[0] || "")) problems.push(`${name}: the first line must be "# Card: <name>"`);
  for (const field of CARD_FIELDS) {
    if (!lines.some((line) => line.startsWith(field))) problems.push(`${name}: missing a line starting "${field}"`);
  }
  const tokens = estimateTokens(text);
  if (tokens > CARD_MAX_TOKENS) problems.push(`${name}: about ${tokens} tokens; a card stays at or under ${CARD_MAX_TOKENS} so a small model can load it`);
  return { name, tokens, problems };
}

function checkHandoff(name, text) {
  const problems = [];
  const headings = text.split(/\r?\n/).filter((line) => line.startsWith("## ")).map((line) => line.trim());
  const found = HANDOFF_SECTIONS.map((section) => headings.indexOf(section));
  HANDOFF_SECTIONS.forEach((section, index) => {
    if (found[index] === -1) problems.push(`${name}: missing "${section}"`);
  });
  const present = found.filter((index) => index !== -1);
  if (present.some((value, index) => index > 0 && value < present[index - 1])) problems.push(`${name}: sections must come in the order ${HANDOFF_SECTIONS.join(", ")}`);
  return { name, problems };
}

// The layout of plan.md, put right without a word of its content changed: "# Decided:" or "**Decided**" becomes
// "## Decided", the four sections come in order, and a missing Open or Next is added as "- none". Evidence is never
// made up: it is the one section only the writer can fill. (4 of 6 benchmark builds ran this check twice.)
function repairPlan(text) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const repaired = [];
  let fenced = false;
  const lines = text.split(/\r?\n/).map((line) => {
    if (/^\s*(\x60{3}|~~~)/.test(line)) fenced = !fenced;
    const match = !fenced && (/^\s*#{1,4}\s*\**(?:\d+[.)]\s*)?(decided|open|evidence|next)\b(?: (?:questions?|steps?))?\s*:?\**\s*:?\s*$/i.exec(line) || /^\s*\*\*(decided|open|evidence|next)(?: (?:questions?|steps?))?\s*:?\*\*\s*:?\s*$/i.exec(line));
    if (!match) return line;
    const heading = `## ${match[1][0].toUpperCase()}${match[1].slice(1).toLowerCase()}`;
    if (line.trimEnd() !== heading) repaired.push(`"${line.trim()}" is now "${heading}"`);
    return heading;
  });
  const at = (heading) => lines.findIndex((line) => line === heading);
  if (at("## Decided") === -1) {
    const first = lines.findIndex((line) => /\bR1\b/.test(line));
    const next = Math.min(...HANDOFF_SECTIONS.map(at).filter((index) => index !== -1), lines.length);
    if (first === -1 || first > next) return { text, repaired: [] };
    const title = lines.findIndex((line) => /^# \S/.test(line));
    lines.splice(title !== -1 && title < first ? title + 1 : 0, 0, "", "## Decided");
    repaired.push('added "## Decided"');
  }
  // Each section keeps everything up to the next of the four, a "## Stack" heading of its own included.
  const starts = lines.flatMap((line, index) => (HANDOFF_SECTIONS.includes(line) ? [index] : []));
  const blocks = starts.map((start, index) => ({ heading: lines[start], body: lines.slice(start, starts[index + 1]) }));
  const order = blocks.map((block) => HANDOFF_SECTIONS.indexOf(block.heading));
  if (new Set(order).size !== order.length) return { text, repaired: [] }; // The same section twice: which one counts is the writer's call.
  if (order.some((value, index) => index > 0 && value < order[index - 1])) repaired.push("sections put in order");
  for (const heading of ["## Open", "## Next"]) {
    if (blocks.some((block) => block.heading === heading)) continue;
    blocks.push({ heading, body: [heading, "- none", ""] });
    repaired.push(`added "${heading}"`);
  }
  if (!repaired.length) return { text, repaired };
  blocks.sort((a, b) => HANDOFF_SECTIONS.indexOf(a.heading) - HANDOFF_SECTIONS.indexOf(b.heading));
  const body = blocks.map((block) => block.body.join(eol).trimEnd()).join(eol + eol);
  const head = lines.slice(0, starts[0]).join(eol).trimEnd();
  return { text: `${head ? head + eol + eol : ""}${body}${eol}`, repaired };
}

// plan.md is what the user approves, so its Decided section is checked for the fields a sound plan needs. Each
// check is a plain word test, never a judgment of the choices; a miss names what to add.
const OUTSIDE = /\b(supabase|firebase|stripe|paypal|razorpay|square|auth0|clerk|twilio|sendgrid|mongodb atlas|planetscale|neon|vercel|netlify|hosted|api key|cloud database)\b/i;
function section(text, heading) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return "";
  const end = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n");
}
// What a plan decided: from "## Decided" up to the next of the four sections. A "## Stack" or "## Files" heading in
// between is part of it (23 Dec: Haiku wrote them as headings and was told twice that they were missing).
function decidedOf(planText) {
  const lines = planText.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === "## Decided");
  if (start === -1) return "";
  const end = lines.findIndex((line, index) => index > start && HANDOFF_SECTIONS.includes(line.trim()));
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n");
}
// The build order: a "Build order:" or "Parts:" line, its own text and the list lines right after it. null when the plan has none.
function buildParts(decided) {
  const lines = decided.split(/\r?\n/);
  const start = lines.findIndex((line) => /^\W*(build order|parts)\b/i.test(line));
  if (start === -1) return null;
  const out = [lines[start].replace(/^\W*(build order|parts)\b[^:]*:?/i, "")];
  for (const line of lines.slice(start + 1)) {
    if (/^\s*[-*]\s+(?![A-Za-z]:[\\/])[A-Za-z][\w ]{0,20}:/.test(line)) break; // the next labelled line, such as "- Check: ...", never a drive such as "- C:/..."
    if (/^\s*(\d+[.)]|[-*])\s/.test(line)) out.push(line);
    else break;
  }
  return out.join("\n");
}
// Only the pick counts: what follows "instead of", "alternatives" or "switch to" names what was not chosen.
function pickedText(decided) {
  return decided.replace(/\b(instead of|rather than|picked over|over|vs\.?|versus|alternatives?|not picked|switch(?:es)? to|move to)\b[^.;\n]*/gi, "");
}
function underHeading(decided, heading) {
  const lines = decided.split(/\r?\n/);
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return "";
  const end = lines.findIndex((line, index) => index > start && /^#/.test(line));
  return lines.slice(start, end === -1 ? undefined : end).join("\n");
}
// A form other people send: a booking, a sign-up, an order. "Track my books" and "in time order" are not one.
const SENDS = /\bbook(?:s|ing)? (?:a|an|the|their|one|classes|places?|seats?|tables?|rooms?|slots?|appointments?)\b|\bbookings?\b|\breserv(?:e|es|ing|ations?)\b|\bsign(?:s|ing)?[- ]?ups?\b|\bRSVPs?\b|\benrol\w*|\bregister(?:s|ing)? (?:for|to|with)\b|\b(?:place|send)s? (?:an? )?orders?\b|\bpre-?orders?\b/i;
const ADDS_UP = /\btotals?\b|\bso far\b|\b(?:still|copies|left|hours|minutes|amount|money)\s+(?:needed|to go|left|spent|owed)\b|\bhow (?:many|much)\b[^.\n]*\b(?:made|done|left|spent|needed|used|owed)\b|\baverages?\b|\bbalance\b|\bsum of\b/i;
const RIGHTS = /\b(?:wrong|mistaken?|mistakes?|typos?|slips?)\b|\b(?:edit|correct|undo|amend|remove|delete|change|revers|adjust)\w*\b[^.\n]{0,40}\b(?:entry|entries|note|notes|run|runs|amount|number|count|minutes|hours|mark|marks|score|scores|record|it|them|one|own)\b/i;
function checkPlan(name, text) {
  const problems = [];
  const decided = decidedOf(text);
  if (!decided.trim()) return { name, problems };
  if (!/\bR1\b/.test(decided)) problems.push(`${name}: no requirements: number them R1, R2... in the user's words`);
  if (!/\b(phone|laptop|desktop|computer|tablet|device)s?\b/i.test(decided)) problems.push(`${name}: say who uses it and on which devices the data must be seen`);
  // The stack line with the list or, under a heading, the paragraphs that follow it: a plan often puts the alternatives
  // there (23 Dec: three of five Haiku builds rewrote a sound plan for this, one ran this check six times).
  const stack = [listAfter(decided, /^\W*stack\b/i) || "", underHeading(decided, /^#{2,}\s.*\bstack\b/i), ...decided.split(/\r?\n/).filter((line) => /\bstack\b/i.test(line))].join(" ").replace(/\s+/g, " ").trim();
  if (!stack) problems.push(`${name}: no stack line`);
  else {
    if (!/\b(instead of|over|vs\.?|versus|rather than|alternatives?|rejected|not picked)\b/i.test(stack)) problems.push(`${name}: the stack line names no alternative it was picked over, e.g. "Stack: Node http instead of Express; switch when there are two servers"`);
    if (!/\b(switch\w*|mov(?:e|ing) to|chang(?:e|ing) to|upgrade|revisit|outgrow\w*|until)\b/i.test(stack)) problems.push(`${name}: the stack line does not say what would make you switch, e.g. "switch when there are two servers"`);
  }
  // Only the pick can need a stand-in, not "over a cloud database" or "switch to Supabase later".
  const picked = pickedText(decided).split(/\r?\n/).filter((line) => !/^\W*(later|not planned|out)\b/i.test(line)).join("\n");
  // "Not hosted on the internet" names no service (29 Dec 2026: refused three times in one build).
  const used = picked.replace(/\b(?:no|not|never|without|none)\b[^.,;:()\n]*/gi, "");
  if (OUTSIDE.test(used) && !/\b(local|stand-in|stand in|offline|on this computer|fallback)\b/i.test(decided)) problems.push(`${name}: an outside service needs a local stand-in so the main task works with no account`);
  // A plan with a server names its files, so the build can be held to them (10 Dec: 2 of 5 saved plans dropped the list).
  const namesFiles = /^\W*files\b/im.test(decided) || new Set(decided.match(/[\w./-]+\.(?:m?js|cjs|jsx|tsx?|html|css|py)\b/g)).size >= 3;
  if (/\b(server|http|express|api)\b/i.test(stack) && !namesFiles) problems.push(`${name}: a plan with a server lists the files you will create (a "Files:" line)`);
  // 26 and 27 Dec 2026: in five of six booking apps the same person could book one class twice; no plan said what should happen.
  const wants = decided.split(/\r?\n/).filter((line) => /\bR\d+\b/.test(line)).join("\n");
  if (SENDS.test(wants) && !/\b(twice|same (person|student|guest|customer|user|email)|double[- ]?book|duplicates?|already (booked|signed|registered|on))/i.test(decided)) problems.push(`${name}: say what happens when the same person sends it twice, e.g. "Same person twice: refused, by email, with a message"`);
  // 1 January 2027: in a job book, built by two different ways of working, a wrong "35" could not be put right, and every total after it stayed wrong.
  if (ADDS_UP.test(wants) && !RIGHTS.test(decided)) problems.push(`${name}: numbers add up to a total: say how a wrong one is put right, e.g. "A wrong entry: whoever entered it can edit or remove it, and the total follows"`);
  if (!/\b(check|verif|test)/i.test(decided)) problems.push(`${name}: say how each requirement will be checked`);
  // Each build part names the R it builds, so a planned R that no part builds shows up before the build, not at the test.
  const parts = buildParts(decided);
  if (parts) {
    // "R1-R4", "R1 to R4" and "R1…R4" name every one between.
    const built = new Set(parts.match(/\bR\d+\b/g) || []);
    for (const [, from, to] of parts.matchAll(/\bR(\d+)\s*(?:-|–|—|\.{2,3}|…|to|through)\s*R?(\d+)\b/g)) for (let id = Number(from); id <= Math.min(Number(to), 99); id += 1) built.add(`R${id}`);
    if (!built.size) problems.push(`${name}: each build part names the requirements it builds, e.g. "2. Booking form (R1, R3)"`);
    else for (const id of new Set(decided.split(/\r?\n/).filter((line) => !/\(dropped/i.test(line)).join("\n").match(/\bR\d+\b/g))) if (!built.has(id)) problems.push(`${name}: ${id} is in no build part: add it to the part that builds it`);
  }
  if (!section(text, "## Evidence").trim()) problems.push(`${name}: Evidence is empty: say where each requirement came from (the user's words, a file, assumed)`);
  return { name, problems };
}

// checks.md is the Tester's verdicts, one `item | level | result` line each. The level cell holds only the level used:
// script, page check, one look, read or hand over; notes go after the verdict ("PASS: 23 of 23"). Only the first three
// can PASS (11 Dec: one snake run counted 6 of 12 read-only checks as checked). Status and notes stay apart, so no word
// list has to guess what a note means. Every R in plan.md needs a line.
function verdictOf(cell = "") {
  const plain = cell.replace(/^[\s*_\x60✅❌⚠✔☑\uFE0F]+/u, "");
  return plain.match(/^(PASS|FAIL|NOT RUN|NOT CHECKED)(?=_|\b)/i)?.[1].toUpperCase();
}

const LEVEL = /^(script|page check|one look|read|hand over)$/i;
const PASS_LEVEL = /^(script|page check|one look)$/i;
function passProblem(level) {
  const name = level.replace(/[*_\x60]/g, "").trim();
  if (!LEVEL.test(name)) return `has level "${name}": the level cell holds only script, page check, one look, read or hand over; notes go after the result ("PASS: ..."), or mark it NOT RUN`;
  if (!PASS_LEVEL.test(name)) return `has level "${name}": only script, page check or one look can PASS, so mark it NOT RUN or run it`;
}

function checkChecks(name, text, planText = "") {
  const problems = [];
  const covered = new Set();
  const rejected = new Set();
  const planDecided = decidedOf(planText);
  const known = new Set(planDecided.match(/\bR\d+\b/g) || []);
  const wanted = new Set(planDecided.split(/\r?\n/).filter((line) => !/\(dropped/i.test(line)).join("\n").match(/\bR\d+\b/g) || []);
  let verdicts = 0;
  for (const line of section(text, "## Decided").split(/\r?\n/)) {
    const row = line.trim().replace(/^[-*]\s+/, "").replace(/^\||\|$/g, "");
    const cells = row.split(/(?<!\\)\|/).map((cell) => cell.trim());
    if (cells.length < 2) continue;
    if (cells.length >= 4 && /^\d+$/.test(cells[0]) && /\bR\d+\b/.test(cells[1])) cells.shift();
    const [item, level, result] = cells;
    const ids = item.match(/\bR\d+\b/g) || [];
    const verdict = verdictOf(result);
    if (!verdict) {
      if (/^dropped\b/i.test(level) && ids.length && ids.every((id) => known.has(id) && !wanted.has(id))) continue;
      if (ids.length || verdictOf(level)) problems.push(name + ': expected "item | level | result" for ' + item);
      continue;
    }
    const problem = verdict === "PASS" && passProblem(level.replace(/\s+/g, " "));
    if (problem) {
      problems.push(name + ': "' + item + '" ' + problem);
      for (const id of ids) rejected.add(id);
      continue;
    }
    verdicts++;
    for (const id of ids) covered.add(id);
  }
  if (!verdicts && !problems.length) problems.push(name + ': no verdicts: one line per requirement, then per step, as "item | level | PASS, FAIL or NOT RUN"');
  for (const id of wanted) if (!covered.has(id) && !rejected.has(id)) problems.push(`${name}: ${id} from plan.md has no verdict`);
  // A change after "go ahead" edits an R in plan.md; it never drops one silently (v0.4 G3).
  if (known.size) for (const id of covered) if (!known.has(id)) problems.push(`${name}: ${id} has a verdict but is not in plan.md: put it back, or mark it "(dropped by the user)" there`);
  return { name, problems };
}

// runs.md is written by uca-check, one line per check it ran. A PASS for an R stands only when a run backs it: the
// project's tests passed on their last run (script), or the steps under "# R2" passed the last time they ran (page
// check). "one look" leaves no run, so it is not held to this. A check with no R only needs some run of its kind.
function parseRuns(text) {
  return text.split(/\r?\n/).filter((line) => line.startsWith("- ")).map((line) => {
    const [time, check, result, passed = "", failed = "", what = ""] = line.slice(2).split("|").map((cell) => cell.trim());
    const ids = (cell) => cell.match(/\bR\d+\b/g) || [];
    return { time, check, result, untagged: passed === "untagged", passed: ids(passed), failed: ids(failed), what };
  });
}
// The look is made after "go ahead", so the plan has to carry it: in the 0.4.1 run on Windows four of
// six builds forgot it once the user had answered and made a plain page in their own colors. New pages only: an existing page keeps its look.
const LOOK_LINE = /^\W*(look|brand|visual style)\b[^:\n]*:|\buca-look\b/im;
const LOOK_COMMAND = `node scripts/uca-look.cjs --name "<product>" --things "<thing> #hex, ..." --rows "<title>, <when or how much>; ..." --out <page folder>`;
function needsLook(projectRoot, planText) {
  if (!/\.html\b|\bhtml (page|file)/i.test(decidedOf(planText)) || !fs.existsSync(path.join(projectRoot, "scripts", "uca-look.cjs"))) return false;
  return !walk(projectRoot).some((file) => /\.(html|css|jsx|tsx|vue|svelte)$/.test(file));
}

function lastRun(runs, test) {
  return runs.filter(test).pop();
}
function pageProof(runs, id) {
  const pages = runs.filter((run) => run.check === "page" && /^(PASS|FAIL)$/.test(run.result));
  const own = lastRun(pages, (run) => run.passed.includes(id) || run.failed.includes(id));
  if (own) return own.failed.includes(id) ? `its steps failed in the last page check` : "";
  const last = pages[pages.length - 1];
  if (!last) return "no page check ran its steps in a browser";
  if (last.untagged) return last.result === "PASS" ? "" : `the last page check failed; put a "# ${id}" line above its steps so a pass can be told apart`;
  return `no steps under a "# ${id}" line with an expect ran in the page check`;
}
function scriptProof(runs) {
  const last = lastRun(runs, (run) => run.check === "tests");
  if (!last) return "no test command ran (own script: --test \"node <script>\")";
  return last.result === "PASS" ? "" : "the last test run failed";
}
function checkRuns(name, text, runs) {
  const reasons = new Map();
  // An R that already has a FAIL line is reported as failing: its other lines may say which part of it passed.
  const admitted = new Set(section(text, "## Decided").split(/\r?\n/).filter((line) => verdictOf((line.split(/(?<!\\)\|/)[2] || "").trim()) === "FAIL").flatMap((line) => line.split("|")[0].match(/\bR\d+\b/g) || []));
  for (const line of section(text, "## Decided").split(/\r?\n/)) {
    const cells = line.trim().replace(/^[-*]\s+/, "").replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((cell) => cell.trim());
    if (cells.length >= 4 && /^\d+$/.test(cells[0]) && /\bR\d+\b/.test(cells[1])) cells.shift();
    const [item = "", level = "", result] = cells;
    const kind = level.replace(/[*_\x60]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
    if (verdictOf(result) !== "PASS" || !/^(script|page check)$/.test(kind)) continue;
    const ids = item.match(/\bR\d+\b/g) || [];
    const reasonFor = (id) => {
      const page = pageProof(runs, id);
      if (admitted.has(id) && runs.some((run) => run.failed.includes(id))) return "";
      return kind === "page check" || !page ? page : scriptProof(runs);
    };
    const found = ids.length ? ids.map((id) => [id, reasonFor(id)]) : [[`"${item}"`, runs.some((run) => run.check === "page" || kind === "script") ? "" : "no check of that kind ran"]];
    for (const [id, reason] of found) if (reason) reasons.set(reason, [...new Set([...(reasons.get(reason) || []), id])]);
  }
  return [...reasons].map(([reason, ids]) => `${name}: PASS for ${ids.join(", ")} has no run behind it: ${reason}. Run it with node scripts/uca-check.cjs, or mark it NOT RUN`);
}

// --built: what was built that the approved plan does not name (files, packages, addresses the pages load).
// A report for the user, never a failure: a file outside the plan may be right, so it is shown, not deleted.
const SKIP_DIRS = new Set(["node_modules", ".git", ".agents", ".claude", ".opencode", "scripts", ".uca", ".uca-workspace", "data", "dist", "build", "coverage"]);
const CODE = /\.(m?js|cjs|jsx|tsx?|html|css|py|vue|svelte)$/;
function walk(dir, base = dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walk(full, base));
    else out.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return out;
}
function listAfter(decided, label) {
  const lines = decided.split(/\r?\n/);
  const at = lines.findIndex((line) => label.test(line));
  if (at === -1) return null;
  const out = [lines[at]];
  for (const line of lines.slice(at + 1)) {
    if (/^\s*[-*]\s+(?![A-Za-z]:[\\/])[A-Za-z][\w ]{0,20}:/.test(line) || !/^\s*([-*]|\d+[.)])\s/.test(line)) break;
    out.push(line);
  }
  return out.join("\n");
}
function scope(projectRoot, planText) {
  const decided = decidedOf(planText);
  if (!decided.trim()) return [];
  const notes = [];
  const files = walk(projectRoot);
  const filesText = listAfter(decided, /^\W*files\b/i);
  if (filesText) {
    const named = [...filesText.matchAll(/(?:[\w.-]+\/)*[\w.-]+\.\w+/g)].map((match) => match[0]);
    // Either side may carry more folders: the plan can name an absolute path, or a bare file name for a file in a folder.
    const inPlan = (file) => named.some((name) => file === name || file.endsWith("/" + name) || name.endsWith("/" + file));
    // look.css is written by uca-look when the user picks a look, so it is the kit's file, not one outside the plan.
    const extra = files.filter((file) => CODE.test(file) && !/(^|\/)look\.css$/.test(file) && !/(^|\/)tests?\//.test(file) && !/\.test\.\w+$/.test(file) && !inPlan(file));
    if (extra.length) notes.push(`files not in the plan: ${extra.join(", ")}`);
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"));
    const deps = Object.keys(Object.assign({}, pkg.dependencies, pkg.devDependencies));
    const picked = pickedText(decided);
    const extra = deps.filter((dep) => !new RegExp(`(^|[^\\w@/-])${dep.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\b`, "i").test(picked));
    if (extra.length) notes.push(`packages not in the plan: ${extra.join(", ")}`);
  } catch (error) {
    if (error.code !== "ENOENT") notes.push(`package.json could not be read: ${error.message}`);
  }
  const pages = files.filter((file) => /\.(html|css)$/.test(file) || /^(public|static)\//.test(file) && CODE.test(file));
  const hosts = new Set();
  for (const file of pages) for (const match of fs.readFileSync(path.join(projectRoot, file), "utf8").matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.add(match[1].toLowerCase());
  const extraHosts = [...hosts].filter((host) => !/^(localhost|127\.0\.0\.1|www\.w3\.org)$/.test(host) && !decided.toLowerCase().includes(host.replace(/^www\./, "")));
  if (extraHosts.length) notes.push(`pages load from addresses the plan does not name: ${extraHosts.join(", ")}`);
  return notes;
}

function check(projectRoot, { built = false } = {}) {
  const cardsDir = path.join(projectRoot, ".agents", "cards");
  const chainDir = path.join(projectRoot, ".uca", "chain");
  const cards = listMarkdown(cardsDir).filter((name) => name !== "FORMAT.md").map((name) => checkCard(name, fs.readFileSync(path.join(cardsDir, name), "utf8")));
  const handoffs = listMarkdown(chainDir).filter((name) => name !== "runs.md").map((name) => {
    const text = fs.readFileSync(path.join(chainDir, name), "utf8");
    const result = checkHandoff(name, text);
    if (name === "plan.md") {
      result.problems.push(...checkPlan(name, text).problems);
      if (needsLook(projectRoot, text) && !LOOK_LINE.test(decidedOf(text))) result.problems.push(`${name}: no look for the page: add "Look: <thing> #hex, <thing> #hex, <thing> #hex" with 3 or 4 real things from the subject, or "Look: <the user's brand>"`);
    }
    if (name === "checks.md") {
      const plan = path.join(chainDir, "plan.md");
      result.problems.push(...checkChecks(name, text, fs.existsSync(plan) ? fs.readFileSync(plan, "utf8") : "").problems);
      // Held to the runs only where uca-check can write them; lite and a copied card have no such script.
      const runsFile = path.join(chainDir, "runs.md");
      const hasRuns = fs.existsSync(runsFile);
      if (hasRuns || fs.existsSync(path.join(projectRoot, "scripts", "uca-check.cjs"))) result.problems.push(...checkRuns(name, text, hasRuns ? parseRuns(fs.readFileSync(runsFile, "utf8")) : []));
    }
    return result;
  });
  const problems = [...cards, ...handoffs].flatMap((item) => item.problems);
  const planFile = path.join(chainDir, "plan.md");
  const outside = built && fs.existsSync(planFile) ? scope(projectRoot, fs.readFileSync(planFile, "utf8")) : [];
  return { ok: problems.length === 0, cards, handoffs, problems, outside };
}

function main(argv = process.argv.slice(2)) {
  let dir = ".";
  let json = false;
  let built = false;
  for (const arg of argv) {
    if (arg === "--json") json = true;
    else if (arg === "--built") built = true;
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/uca-chain-check.cjs [project dir] [--built] [--json]\nChecks the cards in .agents/cards/ and the handoffs in .uca/chain/.\n--built also lists what was built outside the approved plan (files, packages, addresses): tell the user; it never fails the check.");
      return 0;
    } else if (arg.startsWith("-")) {
      console.error(`Unknown option: ${arg}`);
      return 2;
    } else dir = arg;
  }
  const planPath = path.join(path.resolve(dir), ".uca", "chain", "plan.md");
  let repaired = [];
  if (fs.existsSync(planPath)) {
    const fixed = repairPlan(fs.readFileSync(planPath, "utf8"));
    repaired = fixed.repaired;
    if (repaired.length) fs.writeFileSync(planPath, fixed.text);
  }
  const result = check(path.resolve(dir), { built });
  if (json) {
    console.log(JSON.stringify({ ...result, repaired }, null, 2));
    return result.ok ? 0 : 1;
  }
  console.log(`Cards: ${result.cards.length} (${result.cards.map((card) => `${card.name} ~${card.tokens}`).join(", ") || "none"}). Handoffs: ${result.handoffs.length}.`);
  if (repaired.length) console.log(`Layout of plan.md repaired, nothing to do: ${repaired.join("; ")}.`);
  if (result.ok) {
    console.log("All cards and handoffs have their fields and sections.");
    if (fs.existsSync(planPath) && needsLook(path.resolve(dir), fs.readFileSync(planPath, "utf8"))) console.log(`After "go ahead", before the first page (not when the user has a brand): ${LOOK_COMMAND}`);
  } else {
    for (const problem of result.problems) console.log(`- ${problem}`);
    if (result.problems.length > 1) console.log("Fix all of them in one edit, then run this once more.");
  }
  if (built) console.log(result.outside.length ? `Outside the plan (put under ## Open in checks.md and tell the user; do not delete to pass):\n${result.outside.map((note) => `- ${note}`).join("\n")}` : "Built within the plan: no files, packages or addresses outside it.");
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main();

module.exports = { CARD_FIELDS, CARD_MAX_TOKENS, HANDOFF_SECTIONS, check, checkCard, checkChecks, checkHandoff, checkPlan, checkRuns, decidedOf, pageProof, parseRuns, repairPlan, scope, section, verdictOf };
