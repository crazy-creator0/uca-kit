"use strict";

// What a stranger can read about other people: the answer decides, not the name of the address.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { contactsIn, guessableIds, readSteps, valuesIn } = require("../scripts/uca-open-data.cjs");
const { attack, routesIn } = require("../scripts/uca-attack.cjs");
const { findBrowser } = require("../scripts/uca-page-check.cjs");

const browser = (() => { try { return Boolean(findBrowser() || require("playwright")); } catch { return false; } })();

test("phones and mail addresses are told from dates, prices and version numbers", () => {
  const found = [...contactsIn(["070-174 06 05", "call +44 7700 900123 now", "Eva.B@post.example", "2026-12-29", "29.12.2026", "2026-12-29T10:00:00", "1200.50", "R12", "12-14"]).values()];
  assert.deepEqual(found.sort(), ["+44 7700 900123", "070-174 06 05", "Eva.B@post.example"].sort());
  assert.deepEqual(valuesIn('{"a":[{"b":"x"}],"n":1767003456}'), ["x"], "a number that is no text is no phone");
  assert.ok(contactsIn(valuesIn("<td>070-174 06 05</td><script>'0701740699'</script>")).size === 1);
});

test("the steps say what a visitor typed and what belongs to a second person", () => {
  const steps = readSteps("type #a Eva Berg\ntype #b 0701740605\ndevice desk\nopen /desk\ntype #word test-1\ntype #c 0701740699\nexpect text x");
  assert.match(steps.typed, /0701740605/);
  assert.doesNotMatch(steps.typed, /0701740699/);
  assert.deepEqual([...steps.others], ["/desk"]);
});

test("numbers to count up come from the data, long random keys do not", () => {
  const ids = guessableIds('{"jobs":{"101":{"x":"a"}},"list":[{"nr":7,"price":300},{"code":"T-12"},{"key":"9f8e7d6c5b4a39281706"}]}');
  assert.deepEqual(ids.sort(), ["101", "7", "T-12"].sort());
});

test("an address written together with its method is found", () => {
  assert.deepEqual(routesIn("switch (key) { case 'GET /bussen': break; case `POST /anmalan`: }"), ["/bussen", "/anmalan"]);
});

// One small app: what its start page shows, and a second address, are the two things that change.
const APP = ({ shows, extra = "" }) => `const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const file = path.join(__dirname, "tavle.json");
http.createServer(async (req, res) => {
  try {
    let body = ""; for await (const part of req) { body += part; if (body.length > 9000) { res.writeHead(413); return res.end(); } }
    const rows = JSON.parse(fs.readFileSync(file, "utf8"));
    const send = (value, type = "application/json") => { res.writeHead(200, { "content-type": type }); res.end(value); };
    if (req.url === "/") return send('<!doctype html><html lang="da"><title>x</title><h1>Tavle</h1><ul id="u"></ul><script>fetch("/raekker").then((r) => r.json()).then((l) => { for (const i of l) { const li = document.createElement("li"); li.textContent = ${shows}; u.append(li); } })</script>', "text/html");
    if (req.url === "/raekker") return send(JSON.stringify(rows));
    ${extra}
    res.writeHead(404); res.end();
  } catch { res.writeHead(400); res.end(); }
}).listen(process.env.PORT);`;
const make = (server, steps) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-open-"));
  fs.writeFileSync(path.join(dir, "server.js"), server);
  fs.writeFileSync(path.join(dir, "tavle.json"), JSON.stringify([{ nr: 41, hvem: "Eva Berg", ring: "070-174 06 05", note: "takes pills for the heart" }]));
  fs.writeFileSync(path.join(dir, "steps.txt"), steps);
  return { dir, start: "PORT=3000 node server.js", page: "/", steps: path.join(dir, "steps.txt") };
};

test("details that no visitor's page shows are a finding; a list the start page shows is not", { skip: !browser && "no browser here" }, async () => {
  const quiet = "open /\nexpect text Tavle\n";
  const leak = await attack(make(APP({ shows: "i.nr" }), quiet));
  assert.match(leak.findings.map((item) => item.what).join("\n"), /GET \/raekker gives "070-174 06 05" to anyone, without a login/);
  const shown = await attack(make(APP({ shows: 'i.hvem + " " + i.ring' }), quiet));
  assert.deepEqual(shown.findings, []);
  assert.deepEqual(shown.checks, [], "contacts the owner put on the start page need no question");
  const board = await attack(make(APP({ shows: 'i.hvem + " " + i.ring' }), "open /\ntype #ring 070-174 06 05\n"));
  assert.deepEqual(board.findings, []);
  assert.match(board.checks.join("\n"), /contact details that visitors typed.*Right for a public notice board/);
});

test("a note that a visitor typed and no page shows is asked about", { skip: !browser && "no browser here" }, async () => {
  const it = make(APP({ shows: "i.nr" }), "");
  fs.writeFileSync(path.join(it.dir, "tavle.json"), JSON.stringify([{ nr: 41, note: "takes pills for the heart" }]));
  fs.writeFileSync(it.steps, "open /\ntype #note takes pills for the heart\n");
  const result = await attack(it);
  assert.match(result.checks.join("\n"), /GET \/raekker gives a note about a person \("takes pills for the heart"\) to anyone\. Right if everybody may know it/);
});

test("a stranger who removes stored data is a finding, whatever the address is called", async () => {
  const extra = `const m = /^\\/raekker\\/(\\d+)$/.exec(req.url);
    if (req.url === "/ind") { res.writeHead(401); return res.end(); }
    if (m && req.method === "DELETE") { if (!OPEN) { res.writeHead(401); return res.end(); } fs.writeFileSync(file, JSON.stringify(rows.filter((r) => r.nr !== Number(m[1])))); return send("{}"); }
    if (m) { const r = rows.find((x) => x.nr === Number(m[1])); if (r) return send(JSON.stringify({ nr: r.nr })); }`;
  const run = async (open) => (await attack(make(APP({ shows: "i.nr", extra: extra.replace("OPEN", open) }), ""))).findings.map((item) => item.what).join("\n");
  assert.match(await run("true"), /DELETE \/raekker\/<id> removes stored data for anyone/);
  assert.doesNotMatch(await run("false"), /DELETE/);
});
