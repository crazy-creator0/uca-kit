#!/usr/bin/env node
"use strict";

// Checks the agent chain's files: every card in .agents/cards/ has its fields and stays small, and every
// handoff in .uca/chain/ has its four sections in order. Reads only; never writes, never runs anything.
//   node scripts/uca-chain-check.cjs [project dir] [--json]
// Exit 0: all good. 1: something to fix (each problem is named). 2: usage error.

const fs = require("node:fs");
const path = require("node:path");

const CARD_FIELDS = ["Job:", "Reads:", "Writes:", "Done when:"];
const CARD_MAX_TOKENS = 300;
const HANDOFF_SECTIONS = ["## Decided", "## Open", "## Evidence", "## Next"];
const estimateTokens = (text) => Math.ceil(text.length / 4);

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

function check(projectRoot) {
  const cardsDir = path.join(projectRoot, ".agents", "cards");
  const chainDir = path.join(projectRoot, ".uca", "chain");
  const cards = listMarkdown(cardsDir).filter((name) => name !== "FORMAT.md").map((name) => checkCard(name, fs.readFileSync(path.join(cardsDir, name), "utf8")));
  const handoffs = listMarkdown(chainDir).map((name) => checkHandoff(name, fs.readFileSync(path.join(chainDir, name), "utf8")));
  const problems = [...cards, ...handoffs].flatMap((item) => item.problems);
  return { ok: problems.length === 0, cards, handoffs, problems };
}

function main(argv = process.argv.slice(2)) {
  let dir = ".";
  let json = false;
  for (const arg of argv) {
    if (arg === "--json") json = true;
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/uca-chain-check.cjs [project dir] [--json]\nChecks the cards in .agents/cards/ and the handoffs in .uca/chain/.");
      return 0;
    } else if (arg.startsWith("-")) {
      console.error(`Unknown option: ${arg}`);
      return 2;
    } else dir = arg;
  }
  const result = check(path.resolve(dir));
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return result.ok ? 0 : 1;
  }
  console.log(`Cards: ${result.cards.length} (${result.cards.map((card) => `${card.name} ~${card.tokens}`).join(", ") || "none"}). Handoffs: ${result.handoffs.length}.`);
  if (result.ok) console.log("All cards and handoffs have their fields and sections.");
  else for (const problem of result.problems) console.log(`- ${problem}`);
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main();

module.exports = { CARD_FIELDS, CARD_MAX_TOKENS, HANDOFF_SECTIONS, check, checkCard, checkHandoff };
