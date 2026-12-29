"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { attack, fieldsIn, personalIn, routesIn, stepsWithCode } = require("../scripts/uca-attack.cjs");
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
    /GET \/api\/bookings gives "98765 43210" to anyone/, /gives the file (?:\.env|server\.js)/, /POST \/api\/owner\/cancel works for anyone/,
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
test("a login lock that also shuts the owner out is a finding", { skip: process.platform === "darwin" && "no second local address" }, async () => {
  const result = await attack(app(SAFE.replace("const from = req.socket.remoteAddress;", 'const from = "all";'), "textContent"));
  assert.deepEqual(result.findings.map((item) => /lock the owner out too/.test(item.what)), [true], JSON.stringify(result));
});

test("an owner part with people's details and no login at all is a finding; a list for everyone without one is not", async () => {
  const noLogin = (address) => SAFE.replace(' && !inside', ' && false').replace(/\n    if \(url\.pathname === "\/api\/owner\/login"\) \{[\s\S]*?\n    \}/, "").replace("/api/owner/list", address);
  const open = await attack(app(noLogin("/api/owner/list"), "textContent"));
  assert.equal(open.status, "FAIL");
  assert.match(open.findings.map((item) => item.what).join("\n"), /\/api\/owner\/list gives .* no login at all/);
  const family = await attack(app(noLogin("/api/list"), "textContent"));
  assert.doesNotMatch(family.findings.map((item) => item.what).join("\n"), /no login at all/);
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
