#!/usr/bin/env node
"use strict";

// One command after "go ahead": saves the approved plan, puts its layout right, makes its look and prints what the first
// reply with code needs. 30 Dec 2026: nine benchmark builds spent 6 calls each on this before a line of the app.
//
//   node scripts/uca-plan.cjs - <<'PLAN'      the plan as it stood in the chat, with the answers put in
//   node scripts/uca-plan.cjs                 the plan is in .uca/chain/plan.md already
//
// It never sends the plan back: what is missing is printed as "Also build". Exit codes: 0 saved, 1 no plan, 2 usage.

const fs = require("node:fs");
const path = require("node:path");
const { checkPlan, decidedOf, repairPlan } = require("./uca-chain-check.cjs");

const PLAN = path.join(".uca", "chain", "plan.md");
const line = (text, name) => { const found = new RegExp(`^[\\s\\-*>]*\\**${name}\\**\\s*:\\**\\s*(.+)$`, "im").exec(text); return found ? found[1].replace(/[*\x60]/g, "").trim() : ""; };

// The plan as shown in a chat has no kit headings: all of it was decided when the user said "go ahead".
function shape(text) {
  const plain = `${text.replace(/\r\n/g, "\n").trim()}\n`;
  if (/^## Decided\s*$/m.test(plain)) return repairPlan(plain).text;
  const title = /^# .+$/m.exec(plain);
  const body = title ? plain.replace(title[0], "").trim() : plain.trim();
  // A heading of the plan's own may carry a kit name; one level down it stays part of what was decided.
  const inner = body.replace(/^#{1,2}(?=\s)/gm, "###");
  return `${title ? title[0] : "# Plan"}\n\n## Decided\n${inner}\n\n## Open\n- none\n\n## Evidence\n- the user's request and answers; a line marked (assumed) is not from them\n\n## Next\n- none\n`;
}

function makeLook(root, text, io) {
  const { run } = require("./uca-look.cjs");
  const things = line(text, "Look");
  if (!/#[0-9a-f]{3,6}\b/i.test(things)) return;
  const title = (/^# (.+)$/m.exec(text) || [])[1] || line(text, "Title") || "App";
  const stack = line(text, "Stack").split(/instead of|rather than/i)[0];
  const served = /\bserver\b|http|express|fastify|flask|django|sqlite|postgres/i.test(stack) || /\bpublic\//.test(text);
  const out = /\bpublic\//.test(text) || served ? "public" : ".";
  const things3 = things.split("|")[0].replace(/\.\s*$/, "");
  const args = ["--name", title.replace(/^(?:plan|title)\s*[:\-–]\s*/i, "").slice(0, 60), "--things", things3, "--rows", line(text, "Rows") || title, "--out", out];
  if (/\bmood bold\b/i.test(text)) args.push("--mood", "bold");
  // What the user mostly does there decides the arrangement; any other word leaves it to chance, as before.
  const task = (/\b(queue|enter|find|watch|learn)\b/i.exec(line(text, "Task")) || [])[1];
  if (task) args.push("--task", task.toLowerCase());
  if (/\bkind board\b/i.test(text)) args.push("--kind", "board");
  if (run(args, root, io) !== 0) io.out("No look made: pick other things for the Look line and run this again without \"-\", or write your own CSS.");
}

function main(argv, root = process.cwd(), io = { out: (text) => console.log(text), err: (text) => console.error(text) }, input = () => fs.readFileSync(0, "utf8")) {
  if (argv.some((arg) => arg !== "-")) {
    io.err("Usage: node scripts/uca-plan.cjs [-]\n  -   read the plan from the input (<<'PLAN' ... PLAN); without it, .uca/chain/plan.md is read");
    return argv.includes("--help") ? 0 : 2;
  }
  const file = path.join(root, PLAN);
  const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const given = argv.includes("-") ? input() : old;
  if (!given.trim()) {
    io.err(`No plan: give it with "-", or write ${PLAN.split(path.sep).join("/")} first.`);
    return 1;
  }
  const text = shape(given);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (old && old !== text && argv.includes("-")) fs.writeFileSync(path.join(path.dirname(file), "plan.before.md"), old);
  fs.writeFileSync(file, text);
  const ids = new Set(decidedOf(text).match(/\bR\d+\b/g) || []);
  io.out(`Saved .uca/chain/plan.md (${ids.size} requirements).`);
  const missing = checkPlan("plan", text).problems.filter((problem) => !/Evidence is empty|lists the files/.test(problem));
  if (missing.length) io.out(`Also build, and tell the user at the end; do not write the plan again:\n${missing.map((problem) => `- ${problem.replace(/^plan: /, "")}`).join("\n")}`);
  makeLook(root, text, io);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, shape };
