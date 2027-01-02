"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const history = require("../scripts/uca-history.cjs");

const SERVER = `const http = require("node:http");
db.exec("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) > 1), price DECIMAL(10, 2), UNIQUE(name))");
function save(id, name) { return 1; }
http.createServer((req, res) => { if (req.url === "/api/orders") res.end(process.env.SHOP_PIN); });
module.exports = { save, LIMIT: 3 };
`;
const PLAN = "# Plan\n\n## Decided\n- R1: staff add an order\n- R2: the owner sees all orders\n";
function project(files, work) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uca-history-"));
  const write = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  };
  for (const [name, text] of Object.entries(files)) write(name, text);
  const say = (...argv) => {
    const lines = [];
    const code = history.main(argv, root, (text) => lines.push(text));
    return { code, text: lines.join("\n") };
  };
  try { return work({ root, write, say, read: (name) => fs.readFileSync(path.join(root, name), "utf8") }); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test("an entry says what was added, changed, marked as old and removed", () => project({ "server.js": SERVER, "package.json": '{"dependencies":{"left":"1"}}', ".uca/chain/plan.md": PLAN }, ({ root, write, read }) => {
  assert.equal(history.record(root), null, "the first call only remembers the project");
  write("server.js", SERVER.replace("price DECIMAL(10, 2)", "phone TEXT").replace("save(id, name)", "save(order)").replace('"/api/orders"', '"/api/sales"').replace("module.exports = { save,", "/** @deprecated use save */\nfunction put() {}\nmodule.exports = { save, put,"));
  write("package.json", "{}");
  write("public/sales.html", "<h1>Sales</h1>");
  write(".uca/chain/plan.md", PLAN.replace("sees all orders", "sees the orders of today").replace("- R1: staff add an order\n", "- R1: staff add an order (dropped)\n- R3: staff take a phone number\n"));
  const text = history.record(root, { day: "2027-01-02" });
  assert.match(text, /^## 2027-01-02 staff take a phone number|^## 2027-01-02 the owner sees/);
  assert.match(text, /R2 the owner sees the orders of today \(was: the owner sees all orders\)/);
  assert.match(text, /R3 staff take a phone number/);
  assert.match(text, /R1 dropped \(was: staff add an order\)/);
  assert.match(text, /- Added: address \/api\/sales; page public\/sales\.html; put\(\) in server\.js/);
  assert.match(text, /- Changed: table orders: \+phone, -price; save\(order\) in server\.js, was \(id, name\)/);
  assert.match(text, /- Old, do not use in new code: put in server\.js/);
  assert.match(text, /- Removed: address \/api\/orders; package left/);
  assert.match(text, /- Files: .*public\/sales\.html \(new\)/);
  assert.ok(read(".uca/history.md").startsWith("# History\n"));
  assert.equal(history.record(root), null, "nothing new, nothing written");
}));

test("a file or a word brings back only its own lines, newest first", () => project({ "server.js": SERVER, "a.js": "", "b.js": "" }, ({ root, write, say }) => {
  assert.equal(say("server.js").code, 1);
  write("a.js", "export function total(list) {}\n");
  history.record(root, { title: "Totals", day: "2027-01-02" });
  write("b.js", "export const rate = 2;\n");
  history.record(root, { title: "Rates", day: "2027-01-03" });
  const all = say();
  assert.ok(all.text.indexOf("Rates") < all.text.indexOf("Totals"));
  const one = say("./a.js");
  assert.equal(one.code, 0);
  assert.match(one.text, /## 2027-01-02 Totals\n- Added: total\(list\) in a\.js\n- Files: a\.js/);
  assert.doesNotMatch(one.text, /rate/);
  assert.equal(say("payment").code, 1);
}));

test("a change without a name waits for the next entry and is told meanwhile", () => project({ "server.js": SERVER, "a.js": "let x = 1;\n" }, ({ root, write, say }) => {
  history.record(root);
  write("a.js", "let x = 2;\n");
  assert.equal(history.record(root), null);
  assert.match(say().text, /Not in the history yet, changed since the last entry: a\.js/);
  assert.equal(say("record", "--title", "Twice as many").code, 0);
  assert.doesNotMatch(say().text, /Not in the history/);
  assert.match(say("a.js").text, /Twice as many/);
}));

test("values, tests, build output and tool settings stay out", () => project({ "server.js": SERVER }, ({ root, write, read }) => {
  history.record(root);
  write("server.js", `${SERVER}const SECRET = process.env.API_TOKEN || "hunter2hunter2";\n`);
  write("test/a.test.js", 'export function helper() {}\nconst a = "/api/test";');
  write("dist/app.js", "export function built() {}");
  write("app-993b89ee64b558b2.js", "export function hashed() {}");
  write(".eslintrc.js", "module.exports = { rules: {} }");
  const text = history.record(root);
  assert.match(text, /- Added: setting API_TOKEN\n/);
  assert.doesNotMatch(text, /helper|built|hashed|rules|hunter2/);
  assert.doesNotMatch(read(".uca/history.json"), /hunter2/);
}));

test("the names are found in Python, Prisma and file-based routes too", () => project({ "x.py": "", "old.sql": "" }, ({ root, write }) => {
  history.record(root);
  write("x.py", "@app.route('/cakes/<int:id>')\ndef cake(id: int, size: str = 'm'):\n    return 1\n");
  write("schema.prisma", "model Cake {\n  id Int @id\n  name String\n}\n");
  write("app/api/cakes/[id]/route.ts", "export async function GET(request) {}\n");
  write("old.sql", "ALTER TABLE users ADD COLUMN phone TEXT;");
  const text = history.record(root);
  for (const part of ["address /cakes/<id>", "cake(id, size) in x.py", "table Cake (id, name)", "address /api/cakes/<id>", "table users (phone)"]) assert.ok(text.includes(part), `${part} in ${text}`);
}));

test("a broken state file starts again and keeps the entries; wrong options are refused", () => project({ "a.js": "" }, ({ root, write, read, say }) => {
  history.record(root);
  write("a.js", "export function one() {}\n");
  history.record(root);
  write(".uca/history.json", "<<<<<<< HEAD");
  assert.match(say("record").text, /History starts here/);
  assert.match(read(".uca/history.md"), /one\(\) in a\.js/);
  assert.equal(say("record", "--what").code, 2);
  assert.equal(say("--all").code, 2);
}));
