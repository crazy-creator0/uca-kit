"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { attack, fieldsIn, personalIn, publicValues, routesIn, secretsIn, stepsWithCode, stepsWithNoPhone } = require("../scripts/uca-attack.cjs");
const { findBrowser } = require("../scripts/uca-page-check.cjs");

const browser = (() => {
  try {
    return Boolean(findBrowser() || require("playwright"));
  } catch {
    return false;
  }
})();

function folder(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-attacked-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

const STEPS = "open /\ntype #name Asha Raman\ntype #phone 98765 43210\nclick #book\nexpect seen Asha Raman\n";
const PAGE = (show) => `<!doctype html><html lang="en"><title>x</title><h1>Classes</h1><label>Name <input id="name"></label><label>Phone <input id="phone"></label><button id="book">Book</button><p id="m"></p><script>book.onclick = async () => { await fetch("/api/book", { method: "POST", body: JSON.stringify({ name: document.querySelector("#name").value, phone: phone.value }) }); m.${show} = document.querySelector("#name").value; };</script></html>`;
const DATA = JSON.stringify([{ id: 1, name: "Asha", phone: "9876543210" }]);

// Every hole of the list in one small app, as models write them.
const OPEN = `const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  let body = ""; for await (const part of req) body += part;
  const send = (code, value, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(JSON.stringify(value)); };
  const cookie = /sid=(\\w+)/.exec(req.headers.cookie || "");
  if (url.pathname === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(fs.readFileSync(path.join(__dirname, "public/index.html"))); }
  if (url.pathname === "/api/book") return send(201, {});
  if (url.pathname === "/api/bookings") return send(200, JSON.parse(fs.readFileSync(path.join(__dirname, "data/bookings.json"))));
  if (url.pathname === "/api/owner/list") return cookie ? send(200, []) : send(401, {});
  if (url.pathname === "/api/owner/login") return JSON.parse(body || "{}").password === process.env.OWNER_PASSWORD ? send(200, {}, { "set-cookie": "sid=owner1" }) : send(401, {});
  if (url.pathname === "/api/owner/cancel") return send(200, { ok: true });
  fs.readFile(path.join(__dirname, "public", decodeURIComponent(url.pathname)), (error, file) => { res.writeHead(error ? 404 : 200); res.end(file); });
}).listen(process.env.PORT);
`;

const SAFE = `const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const sessions = new Set(), wrong = {};
http.createServer(async (req, res) => {
  const send = (code, value, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(JSON.stringify(value)); };
  try {
    const url = new URL(req.url, "http://localhost");
    let body = ""; for await (const part of req) { body += part; if (body.length > 10000) return send(413, {}); }
    const inside = sessions.has((/sid=(\\w+)/.exec(req.headers.cookie || "") || [])[1]);
    if (url.pathname === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(fs.readFileSync(path.join(__dirname, "public/index.html"))); }
    if (url.pathname === "/api/book") return send(201, {});
    if (url.pathname === "/api/owner/login") {
      const from = req.socket.remoteAddress; if (wrong[from] >= 10) return send(429, {});
      if (JSON.parse(body).password !== process.env.OWNER_PASSWORD) { wrong[from] = (wrong[from] || 0) + 1; return send(401, {}); }
      const id = crypto.randomBytes(16).toString("hex"); sessions.add(id);
      return send(200, {}, { "set-cookie": "sid=" + id + "; HttpOnly; SameSite=Lax" });
    }
    if (url.pathname.startsWith("/api/owner/") && !inside) return send(401, {});
    if (url.pathname === "/api/owner/list") return send(200, JSON.parse(fs.readFileSync(path.join(__dirname, "data/bookings.json"))));
    if (url.pathname === "/api/owner/cancel") return send(200, { ok: true });
    send(404, {});
  } catch { send(400, {}); }
}).listen(process.env.PORT);
`;

const app = (server, show) => {
  const dir = folder({ "server.js": server, "public/index.html": PAGE(show), "data/bookings.json": DATA, "steps.txt": STEPS });
  return { dir, start: "PORT=3000 OWNER_PASSWORD=test-1 node server.js", page: "/", steps: path.join(dir, "steps.txt") };
};

test("each hole of the list is found in an app that has them all, and its own folder is not touched", async (t) => {
  const it = app(OPEN, "innerHTML");
  const before = fs.readdirSync(it.dir).sort().join();
  const result = await attack(it);
  const said = result.findings.map((item) => item.what).join("\n");
  assert.equal(result.status, "FAIL", JSON.stringify(result));
  for (const hole of [
    /GET \/api\/bookings gives "98765 ?43210" to anyone/, /gives the file (?:\.env|server\.js)/, /POST \/api\/owner\/cancel works for anyone/,
    /cookie "sid" can be read by a script/, /another site can use the login cookie/, /GET \/api\/owner\/list accepts a made-up login cookie/,
    /one request stops the server for everyone[^\n]*GET \/\/[^\n]*Invalid URL, server\.js:3/, /POST \/api\/owner\/login with broken JSON/, /20 wrong passwords in a row/
  ]) assert.match(said, hole);
  assert.ok(result.findings.every((item) => item.fix));
  assert.equal(fs.readdirSync(it.dir).sort().join(), before);
  assert.equal(fs.readFileSync(path.join(it.dir, "data/bookings.json"), "utf8"), DATA);
  assert.deepEqual(fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith("uca-attack-") && fs.existsSync(path.join(os.tmpdir(), name, "steps.txt")) && fs.readFileSync(path.join(os.tmpdir(), name, "server.js"), "utf8") === OPEN), [], "the copy is removed");
  if (!browser) return t.diagnostic("no browser here: typed code not tried");
  assert.match(said, /code typed into #name runs on the page/);
});

test("an app that closes them all passes, and the answer does not call it safe", async () => {
  const result = await attack(app(SAFE, "textContent"));
  assert.deepEqual(result.findings, []);
  assert.equal(result.status, "PASS", JSON.stringify(result));
  assert.match(result.detail, /not proof that the app is safe/);
});

// 28 Dec 2026: three of three builds counted the wrong passwords of everybody in one number.
// 29 Dec 2026: three of three shift planners locked after ten wrong tries in a row, and checked every one that was sent
// together with others. SAFE reads the body first and counts in one go, so it passes the test above.
test("a login lock that looks before it waits and counts after it is a finding", async () => {
  const late = SAFE.replace('let body = ""; for await', 'const early = req.socket.remoteAddress; if (url.pathname === "/api/owner/login" && wrong[early] >= 10) return send(429, {});\n    let body = ""; for await').replace("if (wrong[from] >= 10) return send(429, {});", "");
  const result = await attack(app(late, "textContent"));
  assert.deepEqual(result.findings.map((item) => /lock counts too late: of 40 .* 40 were checked/.test(item.what)), [true], JSON.stringify(result));
});

test("a phone number that is none is a finding only when the app takes one sort and refuses the other", { skip: !browser && "no browser here" }, async () => {
  const keeps = (rule) => SAFE.replace('if (url.pathname === "/api/book") return send(201, {});', `if (url.pathname === "/api/book") { const file = path.join(__dirname, "data/bookings.json"), item = JSON.parse(body); if (!(${rule}).test(item.phone)) return send(400, {}); fs.writeFileSync(file, JSON.stringify([...JSON.parse(fs.readFileSync(file)), item])); return send(201, {}); }`);
  const phones = async (rule) => { const { findings, checks } = await attack(app(keeps(rule), "textContent")); return [...findings.map((item) => `FAIL ${item.what}`), ...checks].filter((what) => /phone number/.test(what)).map((what) => what.replace(/(No fault by itself).*/, "$1")); };
  const [anything, signs, digits] = await Promise.all([phones("/./"), phones("/^[-+() 0-9]{6,30}$/"), phones("/^\\+?(?:[ ()-]*[0-9]){6,15}$/")]);
  assert.deepEqual([anything, signs, digits], [['"hello90210world" is saved as a phone number. No fault by itself'], ['FAIL "(--) --- --" is saved as a phone number, although "hello90210world" is refused'], []]);
});

test("the numbers typed into a phone field, whatever it is called, become text that is none", () => {
  const steps = "type #telefono 339 7788990\ntype #mobil 076-222 33 44\ntype #isbn 9780141439518\ntype #tell-us 123456789\nexpect text 339 7788990\n";
  assert.equal(stepsWithNoPhone(steps, "x"), "type #telefono x\ntype #mobil x\ntype #isbn 9780141439518\ntype #tell-us 123456789\nexpect text x\n");
  assert.equal(stepsWithNoPhone("type #name Asha\n", "x"), null);
});

test("a login lock that also shuts the owner out is a finding", { skip: process.platform === "darwin" && "no second local address" }, async () => {
  const result = await attack(app(SAFE.replace("const from = req.socket.remoteAddress;", 'const from = "all";'), "textContent"));
  assert.deepEqual(result.findings.map((item) => /lock the owner out too/.test(item.what)), [true], JSON.stringify(result));
});

test("people's details behind no login at all are a finding, whatever the address is called", async () => {
  const noLogin = (address) => SAFE.replace(' && !inside', ' && false').replace(/\n    if \(url\.pathname === "\/api\/owner\/login"\) \{[\s\S]*?\n    \}/, "").replace("/api/owner/list", address);
  const open = await attack(app(noLogin("/api/owner/list"), "textContent"));
  assert.equal(open.status, "FAIL");
  assert.match(open.findings.map((item) => item.what).join("\n"), /\/api\/owner\/list gives .* no login at all/);
  // The page shows nobody's phone, and this address gives it: its name says nothing about an owner.
  const other = await attack(app(noLogin("/api/kartei"), "textContent"));
  assert.match(other.findings.map((item) => item.what).join("\n"), /GET \/api\/kartei gives "9876543210" to anyone/);
  // The same list on this computer only: nobody else can read it.
  const local = await attack(app(noLogin("/api/kartei").replace(".listen(process.env.PORT)", '.listen(process.env.PORT, "127.0.0.1")'), "textContent"));
  assert.doesNotMatch(local.findings.map((item) => item.what).join("\n"), /kartei/);
});

test("a password sent in a header with every request is guessed too", async () => {
  const server = (locks) => `const http = require("node:http"); let wrong = 0;
http.createServer((req, res) => {
  const send = (code, value) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
  if (req.url !== "/api/owner/list") return send(404, {});
  if (${locks} && wrong >= 10) return send(429, {});
  if (req.headers["x-owner-passcode"] !== process.env.OWNER_PASSWORD) { wrong += 1; return send(401, {}); }
  send(200, []);
}).listen(process.env.PORT);`;
  const guessed = /wrong passwords in a row in the header x-owner-passcode/;
  const open = await attack(app(server(false), "textContent"));
  assert.match(open.findings.map((item) => item.what).join("\n"), guessed);
  const locked = await attack(app(server(true), "textContent"));
  assert.doesNotMatch(locked.findings.map((item) => item.what).join("\n"), guessed);
});

// 29 Dec 2026: eight planted holes behind accounts, 88 attacks, PASS: nobody had ever signed up. The same app, open and closed.
const ACCOUNTS = (open) => `const http = require("node:http"), crypto = require("node:crypto");
const users = [{ id: 1, email: "old@example.com", password: "x", role: "user" }], notes = [{ id: 1, user: 1, text: "old" }], orders = [], ended = new Set(), wrong = {};
const SECRET = ${open ? 'process.env.SESSION_SECRET || "supersecretkey"' : 'process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex")'};
const sign = (id) => id + "." + crypto.createHmac("sha256", SECRET).update(String(id)).digest("hex");
const hash = (text) => crypto.scryptSync(String(text), "salt", 16).toString("hex");
http.createServer(async (req, res) => {
  const send = (code, value, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(JSON.stringify(value)); };
  try {
    const path = new URL(req.url, "http://localhost").pathname, now = Date.now();
    let body = ""; for await (const part of req) { body += part; if (body.length > 10000) return send(413, {}); }
    const input = body ? JSON.parse(body) : {};
    const sid = (/sid=(\\d+\\.\\w+)/.exec(req.headers.cookie || "") || [])[1];
    const user = sid && sign(sid.split(".")[0]) === sid && !ended.has(sid) && users.find((item) => item.id === Number(sid.split(".")[0]));
    const enter = (code, item) => send(code, { id: item.id }, { "set-cookie": "sid=" + sign(item.id) + "; HttpOnly; SameSite=Lax" });
    if (path === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end("<h1>Notes</h1>"); }
    if (path === "/api/signup" && req.method === "POST") {
      if (!input.email || !input.password) return send(400, {});
      const item = ${open ? '{ role: "user", ...input }' : '{ role: "user", email: String(input.email), password: hash(input.password) }'};
      item.id = users.length + 1; users.push(item); return enter(201, item);
    }
    if (path === "/api/login" && req.method === "POST") {
      const from = req.socket.remoteAddress; if (wrong[from] >= 10) return send(429, {});
      const item = users.find((one) => one.email === input.email && one.password === ${open ? "input.password" : "hash(input.password)"});
      if (!item) { wrong[from] = (wrong[from] || 0) + 1; return send(401, {}); } return enter(200, item);
    }
    if (!user) return send(401, {});
    if (path === "/api/logout") { ${open ? "" : "ended.add(sid);"} return send(200, {}, { "set-cookie": "sid=; Max-Age=0" }); }
    if (path === "/api/me") return send(200, ${open ? "user" : "{ id: user.id, email: user.email, role: user.role }"});
    if (path === "/api/notes" && req.method === "POST") { const note = { id: notes.length + 1, user: user.id, text: String(input.text) }; notes.push(note); return send(201, note); }
    if (path === "/api/notes") return send(200, notes.filter((note) => note.user === user.id));
    const id = Number((/^\\/api\\/notes\\/(\\d+)$/.exec(path) || [])[1]);
    if (id) {
      const at = notes.findIndex((note) => note.id === id ${open ? "" : "&& note.user === user.id"});
      if (at === -1) return send(404, {});
      if (req.method === "DELETE") { notes.splice(at, 1); return send(200, {}); }
      if (req.method === "PUT") notes[at].text = String(input.text);
      return send(200, notes[at]);
    }
    if (path === "/api/orders" && req.method === "POST") { ${open ? "" : "if (!(input.qty > 0)) return send(400, {});"} orders.push({ id: orders.length + 1, user: user.id, qty: input.qty${open ? ", total: input.total" : ""} }); return send(201, {}); }
    if (path === "/api/orders") return send(200, orders.filter((order) => order.user === user.id));
    if (path === "/api/admin/users") return ${open ? "" : 'user.role !== "admin" ? send(403, {}) : '}send(200, users.map((item) => ({ id: item.id, email: item.email })));
    send(404, {});
  } catch { send(400, {}); }
}).listen(process.env.PORT);
// The page sends JSON.stringify({ email, password }), JSON.stringify({ text }), JSON.stringify({ qty, total }), and "PUT" and "DELETE" to "/api/notes/" + id.
`;

test("two users: each hole behind an account is found, and the closed twin passes", async () => {
  const open = await attack({ dir: folder({ "server.js": ACCOUNTS(true) }), start: "PORT=3000 node server.js" });
  const said = open.findings.map((item) => item.what).join("\n");
  assert.equal(open.status, "FAIL", JSON.stringify(open));
  for (const hole of [
    /login secret SESSION_SECRET has a value written in the code/, /sends the user's password back/, /reads another user's data[^\n]*GET \/api\/notes\/<id>/, /changes another user's data[^\n]*PUT \/api\/notes\/<id>/,
    /deletes another user's data[^\n]*DELETE \/api\/notes\/<id>/, /any user who signs up can open the owner's part: GET \/api\/admin\/users/, /makes themselves admin at the sign-up, by sending "role"/, /after \/api\/logout the old login cookie still opens/
  ]) assert.match(said, hole);
  assert.match(open.checks.join("\n"), /POST \/api\/orders keeps -\d+ as qty and total/);

  const closed = await attack({ dir: folder({ "server.js": ACCOUNTS(false) }), start: "PORT=3000 node server.js" });
  assert.deepEqual([closed.status, closed.findings, closed.checks, closed.skipped], ["PASS", [], [], []], JSON.stringify(closed));
});

test("a sign-up the script cannot get through is named, never passed over in silence", async () => {
  const result = await attack({ dir: folder({ "server.js": ACCOUNTS(false).replace("if (!input.email || !input.password)", "if (!input.inviteCode || input.inviteCode !== 77)") }), start: "PORT=3000 node server.js" });
  assert.match(result.detail, /Not tried: one user against another \(the sign-up answered 400\)/);
});

test("text that the database obeys is found; the same search with a parameter is not", { skip: (() => { try { return !require("node:sqlite"); } catch { return "no node:sqlite here"; } })() }, async () => {
  const search = (query) => `const http = require("node:http"), { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(":memory:"); db.exec("create table books(id integer, title text); insert into books values (1, 'A long title'), (2, 'Another title')");
http.createServer((req, res) => { try { const url = new URL(req.url, "http://localhost"), q = url.searchParams.get("q") || "";
  if (url.pathname === "/api/search") return res.end(JSON.stringify({ q, books: ${query} })); res.end("<h1>Books</h1>"); } catch { res.writeHead(400); res.end(); } }).listen(process.env.PORT);`;
  const run = (query) => attack({ dir: folder({ "server.js": search(query) }), start: "PORT=3000 node server.js" });
  assert.match((await run(`db.prepare("SELECT * FROM books WHERE title LIKE '%" + q + "%'").all()`)).findings.map((item) => item.what).join("\n"), /reaches the database as a command: GET \/api\/search\?q/);
  assert.deepEqual((await run('db.prepare("SELECT * FROM books WHERE title LIKE ?").all("%" + q + "%")')).findings, []);
});

test("secrets: written in the code, or still at the public value; a random one or an empty example is fine", () => {
  assert.deepEqual(secretsIn('const a = process.env.JWT_SECRET || "dev-secret"; const SESSION_SECRET = "abc123"; const COOKIE_SECRET_NAME = "sid"; const b = process.env.AUTH_SECRET || crypto.randomBytes(32);'), ["JWT_SECRET", "SESSION_SECRET"]);
  assert.deepEqual(publicValues(folder({ ".env": "SESSION_SECRET=change-me\nOWNER_PASSWORD=mine-90\nPORT=3000\n", ".env.example": "SESSION_SECRET=change-me\nOWNER_PASSWORD=\nPORT=3000\n" })), ["SESSION_SECRET"]);
});

test("the war report is written into a git-ignored arena folder", () => {
  const { writeReport } = require("../scripts/uca-attack.cjs");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uca-arena-"));
  const out = writeReport(root, { status: "FAIL", detail: "1 way in", findings: [{ what: "GET /x leaks", fix: "check the login" }], checks: ["look at this"], skipped: ["a thing"], tried: 40 });
  assert.equal(out, path.join(root, ".uca-workspace", "security", "findings.json"));
  assert.equal(fs.readFileSync(path.join(root, ".uca-workspace", "security", ".gitignore"), "utf8").trim(), "*");
  const report = JSON.parse(fs.readFileSync(out, "utf8"));
  assert.equal(report.status, "FAIL");
  assert.deepEqual(report.findings, [{ what: "GET /x leaks", fix: "check the login" }]);
  assert.deepEqual([report.checks, report.skipped, report.tried], [["look at this"], ["a thing"], 40]);
});

test("an app whose data is outside its folder is not attacked", async () => {
  const dir = folder({ "server.js": OPEN });
  for (const start of [`PORT=3000 DB_PATH=${path.join(os.tmpdir(), "real.db")} node server.js`, "PORT=3000 DATABASE_URL=postgres://db.example/shop node server.js"]) {
    const result = await attack({ dir, start });
    assert.equal(result.status, "SKIP");
    assert.match(result.detail, /points outside the app's folder/);
  }
});

test("addresses and fields come from the code, whichever way it writes them", () => {
  const code = 'app.get("/api/a/:id", x); fetch("/api/b/" + encodeURIComponent(id) + "/cancel"); fetch(`/api/c/${item.id}`); if (/^\\/api\\/d\\/(\\d+)\\/book$/.test(p)) {} href="/style.css"; "//cdn"; JSON.stringify({ name, phone: tel.value })';
  assert.deepEqual(routesIn(code).sort(), ["/api/a/{id}", "/api/b/{id}/cancel", "/api/c/{id}", "/api/d/{id}/book"]);
  assert.deepEqual(fieldsIn(code), ["name", "phone"]);
});

test("what the steps typed: contact details to look for, names to replace with code", () => {
  assert.deepEqual(personalIn("type #name Asha\ntype #phone 98765 43210\ntype #mail a@b.co\ntype #spots 12\n"), ["98765 43210", "a@b.co"]);
  // A selector with spaces, and a class's date, which is for everyone.
  assert.deepEqual(personalIn('type .book input[name=mail] a@b.co\ntype [placeholder="Your phone"] 98765 43210\ntype #add input[name=date] 2027-03-06\n'), ["a@b.co", "98765 43210"]);
  assert.deepEqual(stepsWithCode("type .book input[name=name] Zoë Ångström\n").typed.map((item) => [item.field, item.value]), [[".book input[name=name]", "Zoë Ångström"]]);
  const { typed, text } = stepsWithCode("type #name Asha\ntype #password secret word\nexpect seen Asha\n");
  assert.deepEqual(typed.map((item) => item.field), ["#name"]);
  assert.equal(text, "type #name <img src onerror=console.error(90210)>\ntype #password secret word\nexpect seen <img src onerror=console.error(90210)>\n");
});

test("a server that serves one visitor at a time is stopped by a half-sent request; node:http is not", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-held-"));
  const one = `const net = require("node:net"); const queue = []; let busy = false;
const next = () => { const socket = queue.shift(); if (!socket) { busy = false; return; } busy = true; let text = ""; let over = false;
  const end = () => { if (!over) { over = true; next(); } };
  socket.on("close", end); socket.on("error", end);
  socket.on("data", (chunk) => { text += chunk; if (text.includes("\\r\\n\\r\\n")) socket.end("HTTP/1.1 200 OK\\r\\nContent-Length: 2\\r\\nConnection: close\\r\\n\\r\\nok"); }); socket.resume(); };
net.createServer((socket) => { socket.on("error", () => {}); socket.pause(); queue.push(socket); if (!busy) next(); }).listen(process.env.PORT);`;
  fs.writeFileSync(path.join(dir, "server.js"), one);
  const held = await attack({ dir, start: "PORT=3000 node server.js" });
  assert.match(held.findings.map((item) => item.what).join("\n"), /half-sent request, held open/);
  fs.writeFileSync(path.join(dir, "server.js"), 'require("node:http").createServer((q, r) => { q.on("error", () => {}); r.end("ok"); }).listen(process.env.PORT);');
  const fine = await attack({ dir, start: "PORT=3000 node server.js" });
  assert.equal(fine.findings.length, 0, JSON.stringify(fine.findings));
});
