"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { attack } = require("../scripts/uca-attack.cjs");
const { changedFiles, inScope, prepare, reach, remember, scopeFor } = require("../scripts/uca-scope.cjs");

function folder(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-scope-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) write(dir, name, text);
  return dir;
}
function write(dir, name, text) {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), text);
}

// Two areas, each with an owner action that anybody can use, a shared helper and a login file.
const APP = {
  "server.js": `const http = require("node:http");
const parts = [require("./routes/orders.js"), require("./routes/staff.js")];
http.createServer(async (req, res) => {
  const send = (code, value) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end("<h1>Shop</h1>"); }
    for (const part of parts) if (await part(req, url, send)) return;
    send(404, {});
  } catch { send(400, {}); }
}).listen(process.env.PORT);
`,
  "routes/orders.js": `const { list } = require("../lib/store.js");
module.exports = async (req, url, send) => {
  if (url.pathname === "/api/orders") return send(200, list("orders")), true;
  if (url.pathname === "/api/orders/cancel") return send(200, { ok: true }), true;
};
`,
  "routes/staff.js": `const { pay } = require("../lib/pay.js");
module.exports = async (req, url, send) => {
  if (url.pathname === "/api/staff/login") return send(401, {}), true;
  if (url.pathname === "/api/staff/delete") return send(200, await pay()), true;
};
`,
  "lib/store.js": 'const fs = require("node:fs");\nexports.list = (name) => fs.existsSync(`${name}.json`) ? JSON.parse(fs.readFileSync(`${name}.json`, "utf8")) : [];\n',
  "lib/pay.js": "exports.pay = async () => (await fetch(`${process.env.PAY_URL}/v1/pay`)).json();\n",
  "lib/auth.js": "exports.inside = (req) => Boolean(req.headers.cookie);\n",
  "public/orders.html": '<script>fetch("/api/orders")</script>'
};
const START = "PORT=3000 PAY_URL=https://pay.example.com node server.js";

test("a changed file reaches its own addresses, or those of the files that use it", (t) => {
  const dir = folder(t, APP);
  assert.deepEqual(reach(dir, ["routes/orders.js"]).routes, ["/api/orders", "/api/orders/cancel"]);
  assert.deepEqual(reach(dir, ["lib/store.js"]).files, ["routes/orders.js"]);
  assert.deepEqual(reach(dir, ["lib/pay.js"]).files, ["routes/staff.js"]);
  assert.deepEqual(reach(dir, ["public/orders.html"]).routes, ["/api/orders"]);
  assert.deepEqual(reach(dir, ["public/look.css", "README.md", "tests/a.test.js"]).routes, []);
});

test("in doubt everything is attacked", (t) => {
  const dir = folder(t, { ...APP, "lib/log.js": "exports.log = () => {};\n", "models/tag.js": "exports.tag = 1;\n", "db/schema.sql": "CREATE TABLE a (id INT)" });
  write(dir, "server.js", `${APP["server.js"]}require("./lib/log.js");\n`);
  for (const name of ["server.js", "lib/auth.js", "lib/log.js", "package.json", "models/tag.js", "db/schema.sql", "lib/gone.js"]) assert.ok(reach(dir, [name]).all, name);
});

test("an address is in when the change answers it, also under the prefix it is mounted at", () => {
  const scope = { routes: ["/{id}/notes", "/"] };
  assert.ok(inScope("/orders/{id}/notes", scope));
  assert.ok(!inScope("/orders", scope));
  assert.ok(inScope("/api/orders", { routes: ["/api/orders/{id}"] }), "the list gives the numbers");
});

test("what changed is told by the last clean attack, or by Git when it may be asked", (t) => {
  const dir = folder(t, APP);
  assert.equal(changedFiles(dir), null);
  assert.match(scopeFor(dir, true).all, /no attack has passed here yet/);
  remember(dir);
  assert.deepEqual(changedFiles(dir).files, []);
  write(dir, "routes/orders.js", `${APP["routes/orders.js"]}// more\n`);
  write(dir, "lib/new.js", "exports.a = 1;");
  assert.deepEqual(changedFiles(dir).files.sort(), ["lib/new.js", "routes/orders.js"]);
  assert.equal(changedFiles(dir, "war"), null, "the script's own attack says nothing about the fight");

  const repo = folder(t, { "web/a.js": "1", ".uca/config.json": '{"allowGit":true}' });
  const git = (...args) => spawnSync("git", ["-c", "user.name=a", "-c", "user.email=a@b.c", ...args], { cwd: repo });
  if (git("init", "-q").status !== 0) return;
  git("add", "."); git("commit", "-qm", "a");
  write(repo, "web/a.js", "2");
  write(repo, "web/new file.js", "3");
  assert.deepEqual(changedFiles(repo).files.sort(), ["web/a.js", "web/new file.js"]);
});

test("the attack goes to the changed part only, says so, and an outside service is played", async (t) => {
  const dir = folder(t, { ...APP, ".uca/config.json": JSON.stringify({ attack: { seed: "node seed.cjs", answers: { "/v1/pay": { paid: true } } } }), "seed.cjs": 'require("node:fs").writeFileSync("orders.json", JSON.stringify([{ id: 1, name: "Asha", phone: "9876543210" }]))' });
  const [orders, staff, none] = await Promise.all([["routes/orders.js"], ["lib/pay.js"], ["public/look.css"]].map((changed) => attack({ dir, start: START, changed })));
  const said = (result) => result.findings.map((item) => item.what).join("\n");
  assert.match(said(orders), /\/api\/orders\/cancel works for anyone/);
  assert.match(said(orders), /9876543210|phone/, "the seed gave it data to leak");
  assert.doesNotMatch(said(orders), /staff\/delete/);
  assert.match(orders.detail, /ONLY WHAT CHANGED was attacked: \/api\/orders, \/api\/orders\/cancel/);
  assert.match(said(staff), /\/api\/staff\/delete works for anyone/);
  assert.doesNotMatch(said(staff), /orders\/cancel/);
  assert.match(staff.detail, /An outside service was played by a stand-in \((?:GET|POST) \/v1\/pay/);
  assert.equal(none.status, "PASS");
  assert.match(none.detail, /nothing attacked/);
  assert.ok(!fs.existsSync(path.join(dir, "orders.json")), "the seed ran in the copy");
});

test("without --changed everything is attacked as before", async (t) => {
  const result = await attack({ dir: folder(t, APP), start: START });
  const said = result.findings.map((item) => item.what).join("\n");
  assert.match(said, /orders\/cancel/);
  assert.match(said, /staff\/delete/);
  assert.doesNotMatch(result.detail, /ONLY/);
});

test("only a database on this computer, named by the user, is let in", async (t) => {
  const dir = folder(t, {});
  const ready = async (settings, start = "rm -f .uca-workspace/a.db; PORT=3000 node server.js") => {
    write(dir, ".uca/config.json", JSON.stringify({ attack: { settings } }));
    const out = await prepare(dir, start, 4000);
    if (out.service) await out.service.close();
    return out;
  };
  assert.equal((await ready({ DATABASE_URL: "postgres://me@localhost:5432/shop_test", PORT: "9" })).start, 'rm -f .uca-workspace/a.db; DATABASE_URL="postgres://me@localhost:5432/shop_test" PORT=3000 node server.js');
  assert.match((await ready({ DATABASE_URL: "postgres://db.example.com/shop" })).refused, /not on this computer/);
  assert.match((await ready({ DATABASE_URL: "postgres://localhost@db.example.com/shop" })).refused, /not on this computer/);
  assert.match((await ready({}, "PORT=3000 DATABASE_URL=postgres://localhost/shop node server.js")).refused, /points outside/);
  assert.match((await ready({ DATA: path.resolve("/var/data") })).refused, /points outside/);
  assert.match((await ready({ A: "$(rm x)" })).refused, /cannot be passed on/);
  assert.match((await ready({ PAY_URL: "https://pay.example.com/v2" })).start, /PAY_URL="http:\/\/127\.0\.0\.1:\d+\/v2"/);
  assert.match((await ready({}, "PORT=3000 BASE=http://localhost:3000/x node server.js")).start, /BASE=http:\/\/localhost:4000\/x/);
});
