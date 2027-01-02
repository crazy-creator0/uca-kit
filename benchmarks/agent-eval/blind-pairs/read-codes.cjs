"use strict";
// node read-codes.cjs <key.json> CODE CODE ...: what each person picked, per pair, and the bar of PROTOCOL.md.
const SIGNS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
function readCode(code) {
  const signs = [...code.trim().toUpperCase()].map((sign) => SIGNS.indexOf(sign));
  if (signs.length !== 4 || signs.includes(-1) || (signs[0] * 3 + signs[1] * 5 + signs[2] * 7) % SIGNS.length !== signs[3]) return null;
  return signs[0] * SIGNS.length + signs[1];
}
function main([file, ...codes]) {
  const key = JSON.parse(require("node:fs").readFileSync(file, "utf8"));
  const wrong = codes.filter((code) => readCode(code) === null);
  if (wrong.length || new Set(codes).size !== codes.length) { console.log(`Ask again: ${wrong.join(", ") || "the same code twice"}`); return 1; }
  const won = key.map((pair, at) => codes.filter((code) => pair[(readCode(code) >> at) & 1 ? "b" : "a"] === "new").length);
  key.forEach((pair, at) => console.log(`${pair.pair} ${pair.task}: ${pair.new} over ${pair.old}, ${won[at]} of ${codes.length}`));
  const sum = won.reduce((a, b) => a + b, 0);
  console.log(`new way: ${sum} of ${codes.length * key.length}. ${codes.length < 5 ? "No result yet: five people are needed." : sum >= 24 ? "Bar met." : "BAR MISSED: the old way stays."}`);
  return 0;
}
if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { readCode };
