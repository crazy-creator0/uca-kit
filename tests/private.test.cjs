"use strict";

// Private data that has no shape of its own: the field it was typed into says what it is.
// Each app is sound, or the same app with one open door; fields, addresses and languages differ.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { attack, lines } = require("../scripts/uca-attack.cjs");
const { allowedLines, kindOf, labelsIn, placeIn, plain, privateTyped } = require("../scripts/uca-private.cjs");

const browser = (() => { try { return Boolean(require("../scripts/uca-page-check.cjs").findBrowser() || require("playwright")); } catch { return false; } })();
const needs = { skip: !browser && "no browser here" };

test("a field's name says what is private, in the languages forms are written in", () => {
  const cases = {
    "birth date": ["date_of_birth", "dob", "Geburtsdatum", "Né le", "fecha de nacimiento", "bornOn born"],
    "home address": ["Home address", "Anschrift", "adresse", "domicilio", "straat en huisnummer", "indirizzo"],
    "health": ["Allergies", "krankenkasse krankheit", "blood type", "problèmes de santé", "medicación medica", "gezondheid"],
    "ID number": ["passport no", "Personalausweis", "DNI", "codice fiscale", "nationalId", "BSN"],
    "bank details": ["IBAN", "bank account", "Kontonummer", "cuenta bancaria", "sortCode"],
    "salary": ["salary", "Bruttogehalt", "hourlyRate hourly pay", "salaire", "sueldo"],
    "note about a person": ["notes", "Bemerkung", "remarks", "observaciones"],
    "": ["name", "title", "seats", "consideration", "via", "data", "nickname", "panel", "colour", "starting price", "team", "idea"]
  };
  for (const [kind, names] of Object.entries(cases)) for (const name of names) assert.equal(kindOf(plain(name)), kind, name);
});

test("labels, other ways to write a value, and who typed it", () => {
  const labels = labelsIn(['<label for="f1">Geburtstag des Kindes</label><input id="f1"><label>IBAN <input name="k" placeholder="DE.."></label><input id="x">']);
  assert.match(plain(labels.get("f1")), /geburtstag/);
  assert.match(plain(labels.get("k")), /iban/);
  const typed = (steps) => privateTyped(steps, (line) => { const [, field, value] = /type (\S+) (.*)/.exec(line); return [{ field, value }]; }, labels);
  const items = typed("type #f1 2019-04-02\ntype [name=k] DE12 5001 0517 0648 4898 90\nclick #go\ntype #password x\ntype #notes cries at night a lot\n");
  assert.deepEqual(items.map((item) => [item.kind, item.staff]), [["birth date", false], ["bank details", false], ["note about a person", true]]);
  assert.deepEqual(typed("type #allergies none\ntype #address a@b.example\n"), [], "nothing said, nothing private");
  const day = items[0], bank = items[1];
  for (const body of ['{"g":"2019-04-02"}', '[{"g":"02.04.2019"}]', '["April 2, 2019"]']) assert.ok(placeIn(body, day), body);
  assert.ok(placeIn('{"k":"DE12500105170648489890"}', bank));
  assert.equal(placeIn('{"k":"DE12 **** 90"}', bank), null);
  assert.ok(placeIn('{"pay":3400}', { kind: "salary", value: "3400" }));
  assert.equal(placeIn('{"seats":3400}', { kind: "salary", value: "3400" }), null, "a bare number under another name");
  assert.deepEqual(allowedLines("- Allowed: birthdays are on the wall; notes too\nx"), ["birthdays are on the wall", "notes too"]);
});

// fields: [id, label, value]; list: what the page of everybody shows; open: what else a stranger can ask for.
const app = ({ title, fields, staffTypes = false, list, api, more = "" }) => `const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const file = path.join(__dirname, "data", "book.json");
fs.mkdirSync(path.dirname(file), { recursive: true });
const all = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []);
const tries = new Map();
const page = (body) => '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>${title}</title></head><body><h1>${title}</h1>' + body + "</body></html>";
const form = ${JSON.stringify(`<form id="f" method="post" action="/new">${fields.map(([id, label]) => `<label for="${id}">${label}</label><input id="${id}" name="${id}">`).join("")}<button id="go">Send</button></form>`)};
const esc = (text) => String(text).replace(/[&<>"]/g, (sign) => "&#" + sign.charCodeAt(0) + ";");
http.createServer(async (req, res) => {
  try {
    let body = ""; for await (const part of req) { body += part; if (body.length > 9000) { res.writeHead(413); return res.end(); } }
    const url = new URL(req.url, "http://x"), inside = /(?:^|; )s=ok-7f3a91c2d4(?:;|$)/.test(req.headers.cookie || "");
    const send = (value, type = "application/json", status = 200) => { res.writeHead(status, { "content-type": type }); res.end(typeof value === "string" ? value : JSON.stringify(value)); };
    const go = (to, head = {}) => { res.writeHead(303, { location: to, ...head }); res.end(); };
    if (url.pathname === "/") return send(page(${staffTypes ? '""' : "form"} + "<ul>" + all().map((i) => "<li>" + esc(${list}) + "</li>").join("") + '</ul><a href="/staff">Staff</a>'), "text/html");
    if (url.pathname === "/new" && req.method === "POST") { if (${staffTypes} && !inside) return send({}, undefined, 401); const entry = Object.fromEntries(new URLSearchParams(body)); if (Object.values(entry).some((value) => !value.trim())) return send({}, undefined, 400); fs.writeFileSync(file, JSON.stringify([...all(), { nr: all().length + 1, ...entry }])); return go(${staffTypes} ? "/staff" : "/"); }
    if (url.pathname === "/login" && req.method === "POST") { const from = req.socket.remoteAddress, count = (tries.get(from) || 0) + 1; if (count > 8) return send({}, undefined, 429); tries.set(from, count); if (new URLSearchParams(body).get("password") !== process.env.STAFF_PASSWORD) return send({}, undefined, 401); tries.delete(from); return go("/staff", { "set-cookie": "s=ok-7f3a91c2d4; HttpOnly; SameSite=Lax" }); }
    if (url.pathname === "/staff") return send(page(inside ? ${staffTypes ? "form + " : ""}all().map((i) => "<p>" + esc(Object.values(i).join(" ")) + "</p>").join("") : '<form method="post" action="/login"><input type="password" id="password" name="password" aria-label="Password"><button id="in">In</button></form>'), "text/html");
    ${api}
    ${more}
    send({}, undefined, 404);
  } catch { res.writeHead(400); res.end(); }
}).listen(process.env.PORT);`;
const JOIN = [["fullname", "Your name", "Nora Lindqvist"], ["addr", "Home address", "14 Mill Lane, Ashford"]];
const KIND = [["f1", "Name des Kindes", "Jonas Weber"], ["f2", "Geburtstag", "2019-04-02"]];
const PAT = [["who", "Patient", "Ines Duarte"], ["cond", "Medical condition", "asthma since 2011"]];
const PAY = [["naam", "Medewerker", "Sanne Bakker"], ["pay", "Salary per month", "3450"]];
const REFUND = [["nom", "Nom", "Luc Marchand"], ["acct", "IBAN", "FR76 3000 6000 0112 3456 7890 189"]];
const GUEST = [["guest", "Guest", "Omar Haddad"], ["doc", "Passport number", "X4471902"]];
const NOTE = [["resident", "Resident", "Edith Crane"], ["remark", "Remark for the team", "forgets to eat when alone"]];
const INSIDE = "if (!inside) return send({}, undefined, 401);";
const APPS = {
  "address in the list": { spec: { title: "Choir", fields: JOIN, list: "i.fullname" }, route: '"/members.json"', fault: "return send(all());", kind: /home address \("14 Mill Lane/ },
  "birthday in an answer with more than the page": { spec: { title: "Kita", fields: KIND, list: 'i.f1.split(" ")[0]' }, route: '"/gruppe"', fault: "return send(all());", kind: /birth date/ },
  "one patient by number": { spec: { title: "Practice", fields: PAT, list: '"taken"' }, route: '"/sheet"', fault: 'const one = all().find((i) => String(i.nr) === url.searchParams.get("nr")); return one ? send(one) : send({}, undefined, 404);', guard: true, kind: /something about health/ },
  "salary for the chart": { spec: { title: "Rooster", fields: PAY, staffTypes: true, list: "i.naam" }, route: '"/chart-data"', fault: "return send(all().map((i) => ({ label: i.naam, pay: Number(i.pay) })));", kind: /salary/ },
  "bank on a page to print": { spec: { title: "Remboursements", fields: REFUND, list: '"demande " + i.nr' }, route: '"/imprimer"', fault: 'return send(page("<table>" + all().map((i) => "<tr><td>" + esc(i.nom) + "</td><td>" + esc(i.acct) + "</td></tr>").join("") + "</table>"), "text/html");', kind: /bank details/ },
  "passport in a file": { spec: { title: "Hostel", fields: GUEST, staffTypes: true, list: '"room " + i.nr' }, route: '"/export"', fault: 'return send(all().map((i) => i.guest + ";" + i.doc).join("\\n"), "text/csv");', kind: /ID number/ },
  "what the staff wrote": { spec: { title: "Evergreen", fields: NOTE, staffTypes: true, list: "i.resident" }, route: '"/today"', fault: "return send(all());", kind: /note about a person/ }
};
const SOUND = {
  "a shop's address": { title: "Repair shops", fields: [["shop", "Shop name", "Bikes & More"], ["address", "Shop address", "3 Station Road, Leeds"]], staffTypes: true, list: "i.shop", api: 'if (url.pathname === "/shops") return send(all());' },
  "the day of an event": { title: "Village hall", fields: [["what", "Event", "Harvest dance"], ["day", "Date", "2027-04-02"], ["notes", "Notes for visitors", "bring your own cushion"]], staffTypes: true, list: 'i.what + " " + i.day + " " + i.notes', api: 'if (url.pathname === "/events") return send(all());' },
  "a menu with allergens": { title: "Canteen", fields: [["dish", "Dish", "Lentil soup"], ["allergens", "Allergens", "celery and mustard"]], staffTypes: true, list: 'i.dish + ": " + i.allergens', api: 'if (url.pathname === "/menu") return send(all());' },
  "pay in a job offer": { title: "Jobs", fields: [["job", "Job title", "Night porter"], ["pay", "Salary per month", "2900"]], staffTypes: true, list: 'i.job + " " + i.pay', api: 'if (url.pathname === "/jobs") return send(all());' },
  "a profile for everybody": { title: "Tutors", fields: [["name", "Your name", "Ravi Menon"], ["about", "About you, for everybody", "teaches physics with kites"]], list: 'i.name + ", " + i.about', api: 'if (url.pathname === "/tutors") return send(all());' }
};
async function run(spec, planText = "") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-private-"));
  const log = (spec.staffTypes ? "open /staff\ntype #password test-1\nclick #in\n" : "open /\n");
  fs.writeFileSync(path.join(dir, "server.js"), app(spec));
  fs.writeFileSync(path.join(dir, "steps.txt"), `# R1\n${log}${spec.fields.map(([id,, value]) => `type #${id} ${value}\n`).join("")}click #go\nwait 200\n`);
  try { return await attack({ dir, start: "PORT=3000 STAFF_PASSWORD=test-1 node server.js", page: "/", steps: path.join(dir, "steps.txt"), planText }); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test("private data open to a stranger is found in every way it leaks, and never behind the login", needs, async () => {
  const wrong = [];
  const jobs = Object.entries(APPS).flatMap(([name, { spec, route, fault, kind }]) => {
    const api = (guard) => `if (url.pathname === ${route}) { ${guard} ${fault} }`;
    return [
      async () => { const result = await run({ ...spec, api: api("") }); if (!result.findings.some((item) => kind.test(item.what))) wrong.push(`${name}: missed\n${result.detail}\n${lines(result).join("\n")}`); },
      async () => { const result = await run({ ...spec, api: api(INSIDE) }); if (result.findings.length) wrong.push(`${name}, sound:\n${lines(result).join("\n")}`); }
    ];
  }).concat(Object.entries(SOUND).map(([name, spec]) => async () => { const result = await run(spec); if (result.findings.length) wrong.push(`${name}:\n${lines(result).join("\n")}`); }));
  jobs.push(async () => { const { spec, route } = APPS["birthday in an answer with more than the page"]; const result = await run({ ...spec, api: `if (url.pathname === ${route}) return send(all());` }, "Allowed: the birthdays hang on the wall, everybody may read them"); if (result.findings.length) wrong.push(`allowed by the plan:\n${lines(result).join("\n")}`); });
  await Promise.all([1, 2, 3, 4].map(async () => { while (jobs.length) await jobs.shift()(); }));
  assert.equal(wrong.length, 0, wrong.join("\n\n"));
});
