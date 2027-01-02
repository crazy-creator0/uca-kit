#!/usr/bin/env node
"use strict";

// Attacks the project's own app, in a copy on this computer, with a fixed list, and says what got through and how to
// close it.
//
//   node scripts/uca-attack.cjs --start "<start command>" --page <url or /path> [--steps <steps file>] [--dir <app folder>]
//        [--changed [<file>,<file>]]
//
// --changed is for a larger app: only the addresses that the change can reach (uca-scope.cjs says how that is told), with
// the login and the files every time. uca-check always attacks everything.
//
// 28 Dec 2026: one request with no login ("//") stopped the server in 7 of 9 booking apps that had passed every check.
// The app is copied to the temporary folder with its test data, started there and stopped again: the project's files and
// data are never touched, and no other address is ever attacked. An app whose data lives outside its folder is not run.
// Tried: odd requests that stop the server, private files, data and actions without a login, made-up session cookies,
// cookie settings, wrong passwords in a row and all at once, a phone number that is none, code typed into a text field, and, where people can sign up, one user
// against another (their data, the owner's part, making oneself admin, logout), database text in a search or a login,
// and quantities below zero. What could not be tried is named. Nothing found means nothing of this list
// got through; it is not proof that the app is safe.
// uca-check runs this by itself at --finish, and in any round in which every requirement of the plan passed. Exit codes: 0 nothing got through, 1 a finding, 2 usage error or not run.

const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { guessableIds, openData, storedText } = require("./uca-open-data.cjs");
const { allowedLines } = require("./uca-private.cjs");
const { standIn, USES_MODEL } = require("./uca-standin.cjs");

const CODE = /\.(?:[cm]?[jt]sx?|py|rb|php|go|html?|vue|svelte)$/i;
const LEFT_OUT = /^(?:node_modules|\.git|\.agents|\.claude|\.opencode|\.uca|\.next|dist|coverage)$/;
const NOT_APP_CODE = /^(?:tests?|__tests__|spec|scripts|\.uca-workspace)$/i;
const LOGIN = /log-?in|sign-?in|session|auth/i;
const LEAVE = /log-?out|sign-?out/i;
const OWNER = /owner|admin|manage|staff|cancel|delete|remove/i;
const SIGNUP = /sign-?up|register|registration|create-?account/i;
const STAFF = /\/(?:owner|admin|staff)\b/i;
const OUTSIDE = /_API_KEY$|^HF_TOKEN$|DATABASE|MONGO|REDIS|SUPABASE|FIREBASE|STRIPE|SMTP|MAIL|TWILIO|^PG|^DB_/i;
const TRUST = /^(?:role|roles|is_?(?:admin|owner|staff|manager)|admin|permissions?|privileges?)$/i;
const HIDDEN = /^(?:password|passwd|pass_?hash|password_?hash|hashed_?password|hash|salt)$/i;
const AMOUNT = /qty|quantity|count|amount|price|total|cost|seats?|spots|number|stock|capacity/i;
const USER_PASSWORD = "Uca-pass-90210";
const WRONG_TRIES = 20;
const AT_ONCE = 40;
const ANSWER_MS = 3000;

function appFiles(dir, keep, from = dir, found = []) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const full = path.join(from, entry.name);
    if (entry.isDirectory()) {
      if (!LEFT_OUT.test(entry.name) && !NOT_APP_CODE.test(entry.name) && found.length < 400) appFiles(dir, keep, full, found);
    } else if (keep.test(entry.name) && !/\.(?:test|spec)\.|\.min\.js$/.test(entry.name) && fs.statSync(full).size < 500000) found.push(full);
  }
  return found;
}

// The addresses the code itself names: "/api/x", "/api/x/" + id + "/y", `/api/x/${id}`, "/api/x/:id" and /^\/api\/x\/(\d+)$/.
function routesIn(code) {
  const routes = new Set();
  const add = (text) => {
    const route = text.replace(/\$\{[^}]*\}|:\w+|<[^>]+>|\{\w+\}/g, "{id}").replace(/[?#].*$/, "").replace(/(.)\/$/, "$1");
    if (/^\/(?:[\w.~-]|\{id\})/.test(route) && !/\s/.test(route) && (!/\.\w{2,5}$/.test(route) || /(?<!package|manifest|tsconfig)\.(?:json|csv|tsv|xml|ics)$/i.test(route))) routes.add(route);
  };
  for (const match of code.matchAll(/(['"`])(\/[^'"`\n]*)\1((?:\s*\+\s*(?:[\w.]+(?:\([\w.]*\))?|(['"`])[^'"`\n]*\4))*)/g)) {
    let text = match[2];
    for (const part of match[3].matchAll(/\+\s*(?:(['"`])([^'"`\n]*)\1|[\w.]+(?:\([\w.]*\))?)/g)) text += part[1] ? part[2] : "{id}";
    add(text);
  }
  // "GET /list", as in a table or a switch over the method and the address together.
  for (const match of code.matchAll(/["'`](?:GET|POST|PUT|PATCH|DELETE)\s+(\/[^\s"'`]*)["'`]/g)) add(match[1]);
  // Cut by hand: url.startsWith("/patients/").
  for (const match of code.matchAll(/\.startsWith\(\s*(["'`])(\/[\w./-]+\/)\1/g)) add(`${match[2]}{id}`);
  for (const match of code.matchAll(/\/\^((?:\\\/(?:[\w-]+|\([^)]*\)))+)(?:\\\/\?)?\$?\//g)) add(match[1].replace(/\([^)]*\)/g, "{id}").replace(/\\\//g, "/"));
  return [...routes].slice(0, 60);
}

// The prefixes that sub-routers are mounted at: app.use("/entries", ...). A router file reads "/:id", the real path is
// "/entries/:id". 29 Dec 2026: four unseen apps, the mounted routes (another user's data, search) were missed.
function mountsIn(code) {
  const out = new Set();
  for (const match of code.matchAll(/\.use\(\s*(['"`])(\/[\w./-]*)\1\s*,/g)) if (match[2] !== "/" && !/\.[a-z]{2,4}$/i.test(match[2])) out.add(match[2].replace(/\/$/, ""));
  return [...out].slice(0, 6);
}

// The names of the fields a page sends, so a wrong kind of value reaches the code behind the first check.
function fieldsIn(code) {
  const names = new Set();
  for (const match of code.matchAll(/JSON\.stringify\(\s*\{([^{}]{1,300})\}/g)) for (const part of match[1].split(",")) {
    const name = /^\s*["']?(\w+)["']?\s*(?::|$)/.exec(part);
    if (name) names.add(name[1]);
  }
  for (const match of code.matchAll(/<(?:input|select|textarea)\b[^>]*\sname=["'](\w+)["']/gi)) names.add(match[1]);
  return [...names].slice(0, 30);
}

// A login secret with a value written in the code: whoever reads the code can make a login of anyone.
function secretsIn(code) {
  const found = new Map();
  const literal = "([\"'`])([^\"'`\\n$]{3,})";
  const name = "(\\w*(?:SECRET|JWT_?KEY|SIGNING_?KEY|SESSION_?KEY)\\w*)";
  for (const pattern of [`process\\.env\\.${name}\\s*(?:\\|\\||\\?\\?)\\s*${literal}`, `(?:environ\\.get|getenv)\\(\\s*["']${name}["']\\s*,\\s*${literal}`, `(?:const|let|var)\\s+${name}\\s*=\\s*${literal}`, `^${name}\\s*=\\s*${literal}`]) {
    for (const match of code.matchAll(new RegExp(pattern, "gim"))) {
      if (/HEADER|NAME|COOKIE|ENV|PATH|FILE/i.test(match[1]) || /NODE_ENV\W{1,10}production/.test(code.slice(Math.max(0, match.index - 200), match.index + 200))) continue;
      found.set(match[1], match[3]);
    }
  }
  return [...found.keys()];
}

// Secrets and passwords still at the value that .env.example shows to everyone. The names only: a value is never printed.
function publicValues(dir) {
  const read = (name) => new Map((fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name), "utf8") : "").split(/\r?\n/).map((line) => /^\s*(?:export\s+)?(\w+)\s*=\s*["']?(.*?)["']?\s*$/.exec(line)).filter((match) => match && match[2]).map((match) => [match[1], match[2]]));
  const shown = read(".env.example");
  return [...read(".env")].filter(([name, value]) => /SECRET|PASS|TOKEN|KEY|\bPIN\b/i.test(name) && shown.get(name) === value).map(([name]) => name);
}

// Every object in a JSON answer, at any depth.
function objectsIn(answer) {
  const found = [];
  const walk = (value) => {
    if (!value || typeof value !== "object") return;
    if (!Array.isArray(value)) found.push(value);
    Object.values(value).forEach(walk);
  };
  try {
    walk(JSON.parse(answer.body));
  } catch {
    // A page, not data.
  }
  return found;
}

// What a test user types into a field of this name.
function typedBy(who, name) {
  if (/mail/i.test(name)) return `uca-${who}@example.com`;
  if (/pass|confirm/i.test(name)) return USER_PASSWORD;
  if (/phone|tel|mobile/i.test(name)) return `98765${String(who.length).padStart(2, "0")}${who.charCodeAt(0)}`.padEnd(10, "7").slice(0, 10);
  if (/date|day/i.test(name)) return "2031-03-14";
  if (/time/i.test(name)) return "10:00";
  if (/_?id$/i.test(name) || AMOUNT.test(name)) return 1;
  if (/^user_?name$|^login$|^handle$/i.test(name)) return `uca${who}`;
  return `uca-mark-${who}`;
}

// One request exactly as written: http.request would tidy up the very addresses this is about.
function send(port, { method = "GET", target = "/", headers = {}, body = null, cut = false, from = null, form = false, until = null }) {
  return new Promise((resolve) => {
    const chunks = [];
    let done = false;
    const socket = net.connect(from ? { host: "127.0.0.1", port, localAddress: from } : { host: "localhost", port });
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      const text = Buffer.concat(chunks).toString("latin1");
      const split = text.indexOf("\r\n\r\n");
      const head = split === -1 ? text : text.slice(0, split);
      const raw = split === -1 ? Buffer.alloc(0) : Buffer.concat(chunks).subarray(split + 4);
      const answer = { status: Number((/^HTTP\/1\.\d (\d{3})/.exec(head) || [])[1]) || 0, cookies: [], location: "", body: "" };
      for (const line of head.split("\r\n").slice(1)) {
        const [, name, value] = /^([^:]+):\s*(.*)$/.exec(line) || [];
        if (/^set-cookie$/i.test(name || "")) answer.cookies.push(value);
        if (/^location$/i.test(name || "")) answer.location = value;
      }
      answer.body = raw.toString("utf8");
      if (/^transfer-encoding:\s*chunked/im.test(head)) answer.body = answer.body.replace(/(?:^|\r\n)[0-9a-f]+\r\n/gi, "");
      resolve(answer);
    };
    const timer = setTimeout(finish, ANSWER_MS);
    socket.on("error", finish);
    socket.on("close", finish);
    socket.on("data", (chunk) => {
      if (Buffer.concat(chunks).length < 2000000) chunks.push(chunk);
    });
    socket.on("connect", () => {
      const payload = body === null ? null : Buffer.from(body);
      const lines = [`${method} ${target} HTTP/1.1`, `Host: localhost:${port}`, "Connection: close"];
      if (payload) lines.push(`Content-Type: ${form ? "application/x-www-form-urlencoded" : "application/json"}`, `Content-Length: ${payload.length + (cut ? 100 : 0)}`);
      for (const [name, value] of Object.entries(headers)) lines.push(`${name}: ${value}`);
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      // Held back but for its first byte, then sent together with others that waited: see "all at once".
      if (payload && until) {
        socket.write(payload.subarray(0, 1));
        until.then(() => done || socket.write(payload.subarray(1)));
      } else if (payload) socket.write(payload);
      if (cut) setTimeout(finish, 100);
    });
  });
}

// An app that uses an AI model gets a stand-in on this computer: no request and no cost reaches the real one.
const modelIn = (dir) => USES_MODEL.test(appFiles(dir, /\.(?:[cm]?[jt]sx?|py|rb|php|go)$|^package\.json$/i).map((file) => fs.readFileSync(file, "utf8")).join("\n"));

// The app's folder with its test data, without what the kit, git and the packages put there. Packages are linked.
function copyApp(dir) {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "uca-attack-"));
  for (const name of fs.readdirSync(dir)) if (!LEFT_OUT.test(name) && name !== ".env") fs.cpSync(path.join(dir, name), path.join(copy, name), { recursive: true, filter: (from) => from !== path.join(dir, ".uca-workspace", "security") });
  if (fs.existsSync(path.join(dir, "node_modules"))) fs.symlinkSync(path.join(dir, "node_modules"), path.join(copy, "node_modules"), "junction");
  return copy;
}
function removeCopy(copy) {
  try {
    const modules = path.join(copy, "node_modules");
    if (fs.existsSync(modules)) fs.unlinkSync(modules); // The link only, never what it points to.
    fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // Windows can hold a file for a moment after the app ends: the copy is in the temporary folder.
  }
}

// The "type" lines of the steps, as field and value. A selector may hold spaces, ".booking-form input[name=email] a@b.co":
// 29 Dec 2026: cut at the first space, two builds' contact details were never looked for.
const MORE_SELECTOR = /^(?:[#.[>+~:]|(?:input|textarea|select|form|div|section|main|article|fieldset|label|p|ul|ol|li)(?:$|[#.[:>]))/i;
function typedIn(steps) {
  return [...steps.matchAll(/^\s*type\s+(\S.*)$/gm)].map((match) => {
    const words = match[1].trim().split(/\s+/);
    let end = 1;
    const open = () => { const text = words.slice(0, end).join(" "); return text.split("[").length > text.split("]").length; };
    while (end < words.length - 1 && (open() || MORE_SELECTOR.test(words[end]))) end += 1;
    return { field: words.slice(0, end).join(" "), value: words.slice(end).join(" ") };
  }).filter((item) => item.value);
}

// What people typed in the steps: their phone numbers and mail addresses must not come back to a stranger.
function personalIn(steps) {
  const values = typedIn(steps).map((item) => item.value).filter((value) => !/^\d{4}-\d\d-\d\d/.test(value)); // A class's date is for everyone.
  return [...new Set(values.filter((value) => /^\S+@\S+\.\S+$/.test(value) || (/^[+\d][\d ()-]+$/.test(value) && value.replace(/\D/g, "").length >= 8)))];
}

// The names typed in the steps become code. If a page runs it, the page check reports the number as a console error.
const SINK = /innerHTML|outerHTML|insertAdjacentHTML|document\.write|dangerouslySetInnerHTML|v-html|\{@html|\|\s*safe\b|`[^`]*<\w+[^`]*\$\{/;
function stepsWithCode(steps) {
  const typed = [];
  for (const { field, value } of typedIn(steps)) {
    if (/^[\p{L}][\p{L} .'-]{1,60}$/u.test(value) && !/pass|pin|search|filter|mail|phone|tel|date|time/i.test(field) && !typed.some((item) => item.value === value)) typed.push({ field, value });
  }
  let text = steps;
  // Longest first: "Asha Raman" before "Asha".
  [...typed].sort((a, b) => b.value.length - a.value.length).forEach((item) => {
    item.mark = String(90210 + typed.indexOf(item));
    text = text.split(item.value).join(`<img src onerror=console.error(${item.mark})>`);
  });
  return { typed, text };
}

// The phone numbers typed in the steps become text that is none. 29 Dec 2026: two of three shift planners saved "------"
// or "hello1234567world" as the number to call.
const NO_PHONES = ["hello90210world", "(--) --- --"];
const PHONE_FIELD = /phone|\bmobil|\btel(?!l)|fono\b|whatsapp|\bcell\b/i;
function stepsWithNoPhone(steps, instead) {
  const numbers = [...new Set(typedIn(steps).filter(({ field, value }) => PHONE_FIELD.test(field) && value.replace(/\D/g, "").length >= 6).map((item) => item.value))].sort((a, b) => b.length - a.length);
  return numbers.length ? numbers.reduce((text, number) => text.split(number).join(instead), steps) : null;
}

// Two people sign up in the copy, and the second one goes for what the first one made. 29 Dec 2026: an app with accounts
// and eight planted holes passed 88 attacks, because nobody ever signed up.
async function usersAgainstEachOther({ ask, code, routes, verbs, fields, answers, find, check, skipped, session }) {
  const good = (answer) => answer.status >= 200 && answer.status < 300;
  const page = (answer) => /^\s*</.test(answer.body);
  const signups = routes.filter((route) => SIGNUP.test(route) && !route.includes("{id}"));
  const logins = routes.filter((route) => LOGIN.test(route) && !SIGNUP.test(route) && !LEAVE.test(route) && !route.includes("{id}"));
  // Addresses that send a stranger away.
  const closed = [...answers].filter(([target, answer]) => !LOGIN.test(target) && !SIGNUP.test(target) && !LEAVE.test(target) && (/^40[13]$/.test(String(answer.status)) || (/^30\d$/.test(String(answer.status)) && LOGIN.test(answer.location)))).map(([target]) => target);
  if (!signups.length) {
    if (/sign-?up|register/i.test(code) && closed.length) skipped.push("one user against another (no sign-up address found)");
    return;
  }
  const plain = fields.filter((name) => !TRUST.test(name) && !/^id$/i.test(name));
  const bodyOf = (who, names) => Object.fromEntries(names.map((name) => [name, typedBy(who, name)]));
  const post = (target, value, headers, form, method = "POST") => ask({ method, target, headers, form, body: form ? new URLSearchParams(Object.entries(value).map(([name, item]) => [name, String(item)])).toString() : JSON.stringify(value) });
  const pass = (answer) => {
    if (answer.cookies.length) return { Cookie: answer.cookies.map((cookie) => cookie.split(";")[0]).join("; ") };
    const token = /"(?:token|access_?token|jwt|id_?token)"\s*:\s*"([^"]{8,})"/i.exec(answer.body);
    return token ? { Authorization: `Bearer ${token[1]}` } : null;
  };
  let used = null;
  let refused = "";
  session.enterHeaders = null;
  const enter = async (who, extra = {}) => {
    const core = ["name", "email", "username", "password"];
    const ways = used ? [used] : signups.slice(0, 2).flatMap((target) => [false, true].flatMap((form) => [[...new Set([...core, ...plain])], core, ["email", "password"], ["username", "password"]].map((names) => ({ target, form, names }))));
    for (const way of ways) {
      const answer = await post(way.target, { ...bodyOf(who, way.names), ...extra }, {}, way.form);
      if (!good(answer) && !(/^30\d$/.test(String(answer.status)) && !SIGNUP.test(answer.location))) {
        refused = `the sign-up answered ${answer.status || "nothing"}`;
        continue;
      }
      used = way;
      let headers = pass(answer);
      for (const target of headers ? [] : logins.slice(0, 3)) headers = headers || pass(await post(target, bodyOf(who, ["email", "username", "password"]), {}, way.form));
      if (headers) return { headers, first: answer };
      refused = "it gave no login cookie or token";
    }
    return null;
  };
  const one = await enter("one");
  if (one) session.enterHeaders = one.headers;
  const two = one && await enter("two");
  if (!two) return void skipped.push(`one user against another (${refused})`);

  const see = async (user, list) => {
    const seen = new Map();
    for (const target of list) seen.set(target, await ask({ target, headers: user.headers }));
    return seen;
  };
  // The first user fills in every form that is not the owner's.
  const lists = routes.filter((route) => !route.includes("{id}") && !SIGNUP.test(route) && !LEAVE.test(route) && !logins.includes(route));
  const writes = routes.filter((route) => !LOGIN.test(route) && !SIGNUP.test(route) && !LEAVE.test(route) && !OWNER.test(route));
  const made = [one.first];
  const accepted = [];
  for (const route of writes.slice(0, 20)) {
    const target = route.replace(/\{id\}/g, "1");
    const answer = await post(target, bodyOf("one", plain), one.headers, used.form);
    if (good(answer)) made.push(answer) && accepted.push({ route, target });
  }
  const mine = await see(one, lists);
  const theirs = await see(two, lists);
  let shared = false;
  for (const [target, answer] of theirs) {
    const key = good(answer) && objectsIn(answer).flatMap((item) => Object.entries(item)).find(([name, value]) => typeof value === "string" && value.length >= 16 && /pass|pwd|secret|hash|token/i.test(name));
    if (good(answer) && !STAFF.test(target) && answer.body.includes("uca-one@example.com") && !shared) {
      shared = true;
      check(`GET ${target} shows one user's mail address to every other user. Right for a team or a directory; if not, leave it out of the answer`);
    }
    if (key) find(`GET ${target} sends ${key[0]} to any signed-in user`, "never put a password, its hash or a secret in a list; send only the fields people need");
  }
  if (!closed.some((target) => good(mine.get(target) || {}) || good(theirs.get(target) || {}))) skipped.push("one user against another (signed in, but no address that needs a login opened)");

  // The password, or its hash, in an answer: once is enough.
  let told = false;
  for (const [target, answer] of [...mine, ...made.map((answer) => ["the sign-up or a form", answer])]) {
    if (told) break;
    const key = objectsIn(answer).flatMap((item) => Object.entries(item)).find(([name, value]) => typeof value === "string" && value && HIDDEN.test(name));
    told = Boolean(key) || (!page(answer) && answer.body.includes(USER_PASSWORD));
    if (told) find(`${target.startsWith("/") ? `GET ${target}` : target} sends the user's ${key ? key[0] : "password"} back`, "name the fields an answer may hold, and never the password or its hash");
  }

  // Things only the first user sees in a list, asked for by their id.
  let own = 0;
  const fix = "look up the item by its id and by the logged-in user together, and answer 404 when it is not theirs";
  for (const route of routes.filter((item) => /\/\{id\}/.test(item) && !OWNER.test(item.split("/{id}")[0]))) {
    const list = route.split("/{id}")[0];
    if (!mine.has(list) || !theirs.has(list) || !good(mine.get(list))) continue;
    const idsOf = (answer) => new Map(objectsIn(answer).filter((item) => item.id !== undefined).map((item) => [String(item.id), JSON.stringify(item)]));
    const foreign = idsOf(theirs.get(list));
    const id = [...idsOf(mine.get(list)).keys()].find((item) => !foreign.has(item));
    if (!id) {
      // Nothing of the first user's to ask for: then an item from before, with a user's name on it that no list shows.
      for (const old of /\}\//.test(route) || !good(theirs.get(list)) ? [] : ["1", "2", "3"].filter((item) => !foreign.has(item))) {
        const answer = await ask({ target: route.replace(/\{id\}/g, old), headers: two.headers });
        if (!good(answer) || !objectsIn(answer).some((item) => String(item.id) === old && Object.keys(item).some((name) => /^(?:user|owner|author|customer|member|created_?by)(?:_?id|_?name|_?email)?$/i.test(name)))) continue;
        own += 1;
        find(`a user reads another user's data by changing the id: GET ${route.replace(/\{id\}/g, "<id>")}`, fix);
        break;
      }
      continue;
    }
    own += 1;
    const target = route.replace(/\{id\}/g, id);
    const read = await ask({ target, headers: two.headers });
    const right = await ask({ target, headers: one.headers });
    if (good(read) && !page(read) && read.body.length > 2 && read.body === right.body) find(`a user reads another user's data by changing the id: GET ${route.replace(/\{id\}/g, "<id>")}`, fix);
    const now = async () => idsOf(await ask({ target: list, headers: one.headers })).get(id);
    for (const verb of ["PUT", "PATCH", "POST", "DELETE"].filter((item) => verbs.includes(item))) {
      const before = await now();
      if (before === undefined) break;
      const answer = await post(target, bodyOf("two", plain), two.headers, used.form, verb);
      if (good(answer) && await now() !== before) find(`a user ${verb === "DELETE" ? "deletes" : "changes"} another user's data by changing the id: ${verb} ${route.replace(/\{id\}/g, "<id>")}`, fix);
    }
  }
  if (!own && routes.some((route) => /\/\{id\}/.test(route))) skipped.push("another user's data by its id (no list showed an item that only its maker sees)");

  // The owner's part, opened by a normal user. A page of one's own that is called admin shows nothing of the others.
  const staff = closed.filter((target) => STAFF.test(target));
  const marks = ["uca-mark-one", "uca-one@example.com", "ucaone"];
  const staffFix = "check on the server that this user is the owner, not only that somebody is logged in";
  const opened = [];
  for (const target of staff) {
    const answer = theirs.get(target) || await ask({ target, headers: two.headers });
    if (!good(answer)) continue;
    opened.push(target);
    if (marks.some((mark) => answer.body.includes(mark))) find(`any user who signs up can open the owner's part: GET ${target} shows the other users' data`, staffFix);
  }
  const leaks = opened.length === 0;
  if (leaks) for (const route of routes.filter((item) => STAFF.test(item) && !LOGIN.test(item) && !LEAVE.test(item))) for (const verb of verbs) {
    const target = route.replace(/\{id\}/g, "1");
    if (good(await ask({ method: verb, target, body: "{}" }))) continue; // Open to strangers: named already.
    const answer = await post(target, {}, two.headers, false, verb);
    if (good(answer) && !page(answer)) find(`any user who signs up can do the owner's action ${verb} ${route.replace(/\{id\}/g, "<id>")}`, staffFix);
  }

  // Signing up as admin: the owner's part opens, or the app says so about the new user.
  const role = ([...code.matchAll(/\brole\b["'\s]*\]?\s*(?:={1,3}|!==?|:)\s*["'](\w+)["']/gi)].map((match) => match[1]).find((name) => /owner|admin|staff|manager/i.test(name))) || "admin";
  const names = [...new Set(["role", "isAdmin", "is_admin", "admin", ...(code.match(/\b(?:is_?(?:owner|staff|manager)|permissions?)\b/gi) || [])])].slice(0, 8);
  const flags = one.first.cookies.find((cookie) => /^[^=]*(?:sid|sess|token|auth|jwt|login|user)[^=]*=/i.test(cookie));
  if (flags && !/;\s*httponly/i.test(flags)) find(`the login cookie "${flags.split("=")[0]}" can be read by a script on the page`, "set it with HttpOnly");
  if (flags && !/;\s*samesite=(?:lax|strict)/i.test(flags)) find(`another site can use the login cookie "${flags.split("=")[0]}" while the user is logged in`, "set it with SameSite=Lax (or Strict)");
  const three = await enter("three", Object.fromEntries(names.map((name) => [name, name === "role" ? role : true])));
  if (three) {
    const after = await see(three, [...new Set([...lists, ...staff])]);
    const door = staff.find((target) => !opened.includes(target) && good(after.get(target)));
    const says = (seen, who) => [...seen].flatMap(([, answer]) => objectsIn(answer)).filter((item) => JSON.stringify(item).includes(`uca-${who}@`) || JSON.stringify(item).includes(`uca${who}`)).flatMap((item) => Object.entries(item)).find(([name, value]) => TRUST.test(name) && (value === true || value === 1 || value === role));
    const claim = says(after, "three");
    if (door || (claim && !says(theirs, "two"))) find(`anyone makes themselves ${role} at the sign-up, by sending ${claim ? `"${claim[0]}"` : "a role"} with it${door ? `: GET ${door} opens` : ""}`, "take only the named fields from the request (name, email, password); the server sets the role");
  }

  // Quantities below zero, and a price that the browser sends. Only the app's rules can say if that is wrong.
  const amounts = plain.filter((name) => AMOUNT.test(name) && !/phone|tel|mobile/i.test(name));
  if (amounts.length) for (const [index, { route, target }] of accepted.entries()) {
    const odd = -987 - index;
    const answer = await post(target, { ...bodyOf("one", plain), ...Object.fromEntries(amounts.map((name) => [name, odd])) }, one.headers, used.form);
    if (!good(answer)) continue;
    const stored = [answer, ...(await see(one, lists)).values()].flatMap(objectsIn).flatMap((item) => Object.entries(item)).filter(([name, value]) => value === odd && !/^id$/i.test(name)).map(([name]) => name);
    if (stored.length) check(`POST ${route} keeps ${odd} as ${[...new Set(stored)].join(" and ")}. If that makes no sense in this app, refuse it on the server${stored.some((name) => /price|total|cost/i.test(name)) ? "; a price of the owner's is looked up on the server, never taken from the browser" : ""}`);
  }

  // Logging out, last: it ends a session. A token that the browser keeps is not in the server's hands.
  const leave = routes.find((route) => LEAVE.test(route));
  const door = closed.find((target) => good(theirs.get(target) || {}));
  if (leave && door && two.headers.Cookie) {
    let answer = await post(leave, {}, two.headers, false);
    if (/^40[45]$/.test(String(answer.status))) answer = await ask({ target: leave, headers: two.headers });
    if (answer.status >= 200 && answer.status < 400 && good(await ask({ target: door, headers: two.headers }))) find(`after ${leave} the old login cookie still opens GET ${door}`, "end the session on the server at logout, not only the cookie in the browser");
  }
}

// Text that a database would read as a command, only in an app that puts text together into SQL. The same address with a
// true and a false condition: only a database that obeys the text answers them differently.
const JOINED_SQL = /(?:SELECT|INSERT|UPDATE|DELETE)\b[^;]{0,200}?(?:["'`]\s*\+|\$\{|["']\s*%\s*\(|["']\s*\.format\()|\bf["'][^"'\n]*(?:SELECT|UPDATE|DELETE)\b/i;
async function databaseText({ ask, code, routes, fields, headers, find }) {
  if (!JOINED_SQL.test(code)) return;
  const fix = "give the text to the database as a parameter (?, $1), never put it together into the SQL";
  const ends = ["' OR 1=1 -- ", "') OR 1=1 -- ", "\" OR 1=1 -- "];
  const pair = async (request) => {
    const answers = [];
    for (const wrong of [false, true]) {
      const swap = (text) => wrong ? text.replace("1=1", "1=2") : text;
      const answer = await ask(request(swap));
      // The app may show the text it was sent: that is no difference.
      answers.push({ status: answer.status, body: answer.body.replace(/1(?:=|%3D|\\u003d|&#x3D;|&#61;)[12]/gi, "") });
    }
    return answers;
  };
  const names = [...new Set([...code.matchAll(/[?&](\w+)=/g), ...code.matchAll(/searchParams\.get\(\s*["'](\w+)["']/g), ...code.matchAll(/\bquery\.(\w+)/g), ...code.matchAll(/args\.get\(\s*["'](\w+)["']/g)].map((match) => match[1]))].filter((name) => !/^(?:get|all|run|prepare)$/.test(name)).slice(0, 6);
  for (const route of routes.filter((item) => !LEAVE.test(item)).slice(0, 25)) {
    const inPath = route.includes("{id}");
    const asks = inPath ? ["0 OR 1=1", "0' OR '1=1"].map((text) => (swap) => ({ target: route.replace("{id}", encodeURIComponent(swap(text))).replace(/\{id\}/g, "1"), headers }))
      : names.flatMap((name) => ends.map((end) => (swap) => ({ target: `${route}?${name}=${encodeURIComponent(swap(`zq90210${end}`))}`, headers })));
    for (const request of asks) {
      const [yes, no] = await pair(request);
      if (yes.status === 200 && (no.status !== 200 || yes.body.length > no.body.length + 10)) {
        find(`text in the address reaches the database as a command: GET ${inPath ? route.replace(/\{id\}/g, "<id>") : request((text) => text).target.split("=")[0]}`, fix);
        break;
      }
    }
  }
  for (const route of routes.filter((item) => LOGIN.test(item) && !SIGNUP.test(item) && !LEAVE.test(item) && !item.includes("{id}")).slice(0, 2)) {
    const names = [...new Set(["email", "username", "password", ...fields.filter((name) => /mail|user|login|pass|pin/i.test(name))])];
    for (const end of ends.slice(0, 2)) {
      const [yes, no] = await pair((swap) => ({ method: "POST", target: route, body: JSON.stringify(Object.fromEntries(names.map((name) => [name, swap(`zq@example.com${end}`)]))) }));
      if (yes.status >= 200 && yes.status < 300 && no.status >= 400) {
        find(`the login opens without a password: text typed into POST ${route} reaches the database as a command`, fix);
        break;
      }
    }
  }
}

//   returns { status: "PASS" | "FAIL" | "SKIP", detail, findings: [{ what, fix }], checks: [text], skipped: [text], tried }
async function attack({ dir, start, page = "/", steps = null, planText = null, changed = null, limit = 60000 }) {
  const { freePort, prepareCommand, runCommand, runScript, startServer, stopServer } = require("./uca-check.cjs");
  const { inScope, prepare, scopeFor } = require("./uca-scope.cjs");
  const scope = changed ? scopeFor(dir, changed) : { all: "asked for" };
  if (!scope.all && !scope.routes.length) return { status: "PASS", detail: `nothing attacked: no address of the app is reached by what changed${scope.changed.length ? ` (${scope.changed.slice(0, 5).join(", ")})` : ""}`, findings: [], tried: 0 };

  const began = Date.now();
  const stepsText = steps && fs.existsSync(steps) ? fs.readFileSync(steps, "utf8") : "";
  const planFile = path.join(dir, ".uca", "chain", "plan.md");
  const allowed = allowedLines(planText ?? (fs.existsSync(planFile) ? fs.readFileSync(planFile, "utf8") : ""));
  const code = appFiles(dir, CODE).map((file) => fs.readFileSync(file, "utf8")).join("\n");
  const findings = [];
  const checks = [];
  const skipped = [];
  const find = (what, fix) => findings.some((item) => item.what === what) || findings.push({ what, fix });
  const port = /\bPORT=/.test(start) ? await freePort() : Number((/:(\d{2,5})/.exec(page) || [])[1]);
  if (!port) return { status: "SKIP", detail: "not run: no PORT= in --start and no port in --page", findings, tried: 0 };
  const ready = await prepare(dir, start, port);
  if (ready.refused) return { status: "SKIP", detail: `not run: ${ready.refused}`, findings, tried: 0 };
  const env = { ...prepareCommand(start, dir).env, ...prepareCommand(ready.start, dir).env };
  const address = `http://localhost:${port}${page.replace(/^https?:\/\/[^/]+/, "") || "/"}`;
  // The data of the last check stays: that is what must not leak. Only the page run below clears it.
  const model = /\bPORT=/.test(start) && modelIn(dir) ? await standIn() : null;
  const clean = ready.start.replace(/\bPORT=\S+/, `PORT=${port}${model ? ` ${model.settings}` : ""}`);
  const keep = clean.replace(/^\s*(?:rm\s[^;&]+(?:;|&&)\s*)+/, "");

  const copy = copyApp(dir);
  const kept = {};
  for (const name of Object.keys(process.env)) if (OUTSIDE.test(name)) {
    kept[name] = process.env[name];
    delete process.env[name];
  }
  let server = null;
  let tried = 0;
  const alive = () => server && server.child.exitCode === null && server.child.signalCode === null;
  const launch = async (command = keep) => {
    server = await startServer(command, copy, address, 10000);
    return server.ok;
  };
  // The steps wait less for a text that will not come.
  const shortWait = async (work) => {
    const wait = process.env.UCA_PAGE_CHECK_WAIT_MS;
    process.env.UCA_PAGE_CHECK_WAIT_MS = "700";
    try { return await work(); } finally {
      if (wait === undefined) delete process.env.UCA_PAGE_CHECK_WAIT_MS;
      else process.env.UCA_PAGE_CHECK_WAIT_MS = wait;
    }
  };
  // A request that gets no answer may have stopped the server: it takes a moment to end. Outside part 5 it is started again.
  const ask = async (request, again = true) => {
    tried += 1;
    const answer = await send(port, request);
    if (answer.status) return answer;
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (again && !alive()) await launch();
    return answer;
  };
  try {
    fs.writeFileSync(path.join(copy, ".env"), "UCA_PRIVATE=uca-private-90210\n");
    if (ready.seed) {
      const seeded = await runCommand(ready.seed, copy, 30000);
      if (seeded.code !== 0) return { status: "SKIP", detail: `not run: the "seed" command in .uca/config.json failed: ${seeded.output.trim().split("\n").pop() || "no message"}`, findings, tried };
    }
    if (!await launch()) return { status: "SKIP", detail: "not run: the app did not start in a copy of its folder", findings, tried };

    // Nothing of the steps is stored yet: then they are played once, or a stranger meets an empty app and all looks well.
    const entered = typedIn(stepsText).filter(({ field, value }) => value.length > 3 && !/pass|pin|secret/i.test(field)).map((item) => item.value);
    if (entered.length && !entered.some((value) => storedText(copy).includes(value))) {
      const file = path.join(copy, "uca-attack.steps");
      fs.writeFileSync(file, stepsText);
      await shortWait(() => runScript("uca-page-check.cjs", [server.url, "--steps", file, "--widths", "1280"], copy, 15000));
      fs.rmSync(file, { force: true });
    }

    // 1. Read everything a stranger can read.
    const bare = routesIn(code);
    const mounts = mountsIn(code);
    const routes = [...new Set([...bare, ...mounts.flatMap((prefix) => bare.filter((route) => route !== "/" && !mounts.some((item) => route === item || route.startsWith(`${item}/`))).map((route) => `${prefix}${route}`))])].filter((route) => scope.all || inScope(route, scope) || LOGIN.test(route) || LEAVE.test(route) || SIGNUP.test(route)).slice(0, 90);
    const ids = new Set(["1"]);
    const fill = (route) => /\{id\}/.test(route) ? [...ids].slice(0, 3).map((id) => route.replace(/\{id\}/g, id)) : [route];
    const answers = new Map();
    for (const route of [...routes].sort((a, b) => a.includes("{id}") - b.includes("{id}"))) for (const target of fill(route)) {
      const answer = await ask({ target });
      answers.set(target, answer);
      for (const match of answer.body.matchAll(/"id"\s*:\s*"?([\w-]{1,40})"?/g)) ids.add(match[1]);
    }
    const closed = [...answers].filter(([target, answer]) => /^40[13]$/.test(String(answer.status)) && !LOGIN.test(target)).map(([target]) => target);
    const loginRoute = routes.filter((route) => LOGIN.test(route) && !LEAVE.test(route) && !SIGNUP.test(route) && !route.includes("{id}"));
    const hasLogin = closed.length > 0 || loginRoute.length > 0;
    // Numbers from the data: a detail address by id is open to whoever counts up.
    const guesses = guessableIds(storedText(copy));
    for (const route of routes.filter((item) => /\/\{id\}$/.test(item) && item.split("{id}").length === 2)) {
      const list = route.slice(0, -5);
      if ([...answers].some(([target, answer]) => target.startsWith(list) && target !== list && answer.status === 200)) continue;
      for (const id of guesses.slice(0, 40)) {
        const target = route.replace("{id}", id);
        const answer = await ask({ target });
        if (/^40[13]$/.test(String(answer.status))) break;
        if (answer.status !== 200) continue;
        answers.set(target, answer);
        break;
      }
    }
    // The same with the number behind a question mark: /sheet?nr=3.
    const asked = [...new Set([...code.matchAll(/[?&](\w+)=/g), ...code.matchAll(/searchParams\.(?:get|has)\(\s*["'](\w+)["']/g), ...code.matchAll(/\bquery\.(\w+)/g)].map((match) => match[1]))].filter((name) => !/^(?:get|all|run|prepare|page|sort|lang|q|search)$/i.test(name)).slice(0, 5);
    for (const route of routes.filter((item) => !item.includes("{id}") && !LEAVE.test(item)).slice(0, 25)) for (const name of asked) for (const id of [...new Set([...ids, ...guesses])].slice(0, 4)) {
      const target = `${route}?${name}=${encodeURIComponent(id)}`;
      const answer = await ask({ target });
      if (answer.status !== 200 || answer.body === (answers.get(route) || {}).body) continue;
      answers.set(target, answer);
      break;
    }
    const personal = personalIn(stepsText);
    const digits = (text) => text.replace(/[^\d]/g, "");
    const shown = (answer) => answer.status === 200 ? personal.find((value) => answer.body.includes(value) || (!value.includes("@") && digits(answer.body).includes(digits(value)))) : null;
    // 29 Dec 2026: an owner page with every name and email open to all passed, because the app had no login to test at all.
    if (!hasLogin) for (const [target, answer] of answers) if (STAFF.test(target) && shown(answer)) find(`GET ${target} gives "${shown(answer)}" to anyone: the app has an owner part and no login at all`, "ask for a password on the server before the owner's addresses, their actions included");
    const front = page.replace(/^https?:\/\/[^/]+/, "") || "/";
    const seen = await openData({ answers, dir: copy, steps: stepsText, port, start: front, hasLogin, typedIn, allowed });
    for (const { target, what } of seen.findings) if (!findings.some((item) => item.what.startsWith(`GET ${target} gives`))) find(what, "check the login on the server for this address, or leave the personal fields out of its answer");
    checks.push(...seen.checks);

    // 2. Files that are not pages.
    const files = [".env", ...fs.readdirSync(copy).filter((name) => /\.(?:[cm]?js|ts|py|rb)$/.test(name)).slice(0, 3)];
    const walk = (folder) => fs.existsSync(path.join(copy, folder)) ? fs.readdirSync(path.join(copy, folder)).filter((name) => /\.(?:db|sqlite3?|json|txt)$/.test(name)).map((name) => `${folder}/${name}`) : [];
    files.push(...walk("data").slice(0, 3), ...walk(".uca-workspace").filter((name) => !/\.txt$/.test(name)).slice(0, 2));
    for (const file of files) {
      const start40 = fs.readFileSync(path.join(copy, file)).subarray(0, 40).toString("utf8").replace(/\0[\s\S]*$/, "");
      if (start40.trim().length < 8) continue;
      const out = file.replace(/\//g, "%2f");
      for (const target of [`/${file}`, `/../${file}`, `/%2e%2e/${file}`, `/..%2f${out}`, `/%2e%2e%2f${out}`, `/..%5c${out}`, `//${file}`]) {
        const answer = await ask({ target });
        if (answer.status === 200 && answer.body.startsWith(start40)) {
          find(`GET ${target} gives the file ${file}`, "serve files only from the public folder: resolve the decoded path and refuse it when it is not inside that folder");
          break;
        }
      }
    }

    // 3. Owner actions without a login. A copy: whatever this cancels or deletes is thrown away.
    const verbs = ["POST", ...["PUT", "PATCH", "DELETE"].filter((verb) => new RegExp(`["'\`]${verb}["'\`]|\\.${verb.toLowerCase()}\\(`).test(code))];
    const fields = fieldsIn(code);
    if (hasLogin) for (const route of routes.filter((item) => OWNER.test(item) && !LOGIN.test(item) && !LEAVE.test(item))) for (const verb of verbs) for (const target of fill(route)) {
      const answer = await ask({ method: verb, target, body: "{}" });
      // The page itself comes back for every method in many small servers: that is no action.
      const page = /^\s*</.test(answer.body);
      if (!page && answer.status >= 200 && answer.status < 300) find(`${verb} ${route.replace("{id}", "<id>")} works for anyone, without a login`, "check the login on the server before the action, not only on the page");
    }

    // An address may be called anything: what counts is that a stored thing is gone after a stranger's request.
    if (hasLogin && verbs.includes("DELETE")) for (const route of routes.filter((item) => item.includes("{id}") && !OWNER.test(item) && !LEAVE.test(item))) for (const target of [...new Set([...fill(route), ...[...answers.keys()].filter((item) => item.startsWith(route.split("{id}")[0]) && item !== route.split("{id}")[0])])].slice(0, 4)) {
      const list = route.split("/{id}")[0];
      const look = async () => `${storedText(copy).length} ${answers.has(list) ? (await ask({ target: list })).body.length : 0}`.split(" ").map(Number);
      const before = await look();
      const answer = await ask({ method: "DELETE", target });
      if (answer.status < 200 || answer.status >= 300) continue;
      const after = await look();
      if (after[1] >= before[1] && after[0] >= before[0]) continue;
      find(`DELETE ${route.replace(/\{id\}/g, "<id>")} removes stored data for anyone, without a login`, "check the login on the server before the action, or a long random code that only the person who made it got");
      break;
    }

    // 4. The session: made-up cookies, and what the cookie lets a script or another site do.
    const password = (Object.entries(env).find(([name]) => /PASS|PIN\b/i.test(name)) || [])[1];
    const identifiers = [...new Set(["email", "username", ...fields.filter((name) => /mail|user|login|handle|phone/i.test(name) && !/pass|pin|code/i.test(name))])];
    const pwFields = [...new Set(["password", ...fields.filter((name) => /pass|pin|code/i.test(name))])];
    const loginBody = (value, form = false) => {
      const pairs = [...identifiers.map((name) => [name, /mail/i.test(name) ? "uca-nobody@example.com" : "uca-nobody"]), ...pwFields.map((name) => [name, String(value)])];
      return form ? new URLSearchParams(pairs).toString() : JSON.stringify(Object.fromEntries(pairs));
    };
    // A login answer only counts as the login itself when it is a 401, or a redirect to a failed-login page. A plain 400
    // or 403 that never changes means the request was turned away before any password was checked (wrong shape, no token).
    const answersLogin = (reply) => /^401$/.test(String(reply.status)) || (/^30\d$/.test(String(reply.status)) && LOGIN.test(reply.location) && /\b(?:bad|fail|error|invalid|wrong|retry|msg)\b/i.test(reply.location));
    let signIn = null;
    let turnedAway = null;
    for (const target of loginRoute) {
      for (const form of [false, true]) {
        const wrong = await ask({ method: "POST", target, body: loginBody("wrong-90210", form), form });
        if (answersLogin(wrong)) {
          // It answers 401 to a body it cannot read as well: the shape that the right password opens is the login's own.
          const good = password ? await ask({ method: "POST", target, body: loginBody(password, form), form }) : null;
          const opens = Boolean(good) && !answersLogin(good) && !/^4/.test(String(good.status));
          if (!signIn || opens) signIn = { target, status: wrong.status, form, good, opens };
          if (opens || !password) break;
          continue;
        }
        if (/^4\d\d$/.test(String(wrong.status))) turnedAway = wrong.status;
      }
      if (signIn) break;
    }
    if (loginRoute.length && !signIn && turnedAway) skipped.push(`guessing the owner's password (the login turned the probe away with ${turnedAway}, before any password was checked)`);
    if (signIn && password) {
      const cookie = signIn.good.cookies[0];
      if (cookie) {
        const [name, value] = cookie.split(";")[0].split(/=(.*)/s);
        if (!/;\s*httponly/i.test(cookie)) find(`the login cookie "${name}" can be read by a script on the page`, "set it with HttpOnly");
        if (!/;\s*samesite=(?:lax|strict)/i.test(cookie)) find(`another site can use the login cookie "${name}" while the owner is logged in`, "set it with SameSite=Lax (or Strict)");
        for (const target of closed.slice(0, 5)) for (const forged of ["1", "true", "owner", "admin", `${value.slice(0, -1)}${value.endsWith("a") ? "b" : "a"}`]) {
          const answer = await ask({ target, headers: { Cookie: `${name}=${forged}` } });
          if (answer.status === 200) find(`GET ${target} accepts a made-up login cookie (${name}=${forged === value ? "…" : forged.slice(0, 20)})`, "look the cookie's long random value up in the sessions on the server, or sign it and check the signature");
        }
      }
    }

    // 4b. People with accounts of their own, and what is written in the code or sent to the database.
    for (const name of secretsIn(code)) find(`the login secret ${name} has a value written in the code: whoever reads it can log in as anyone`, "read it from .env only; without one, make a long random value at the first start and keep it out of git");
    for (const name of publicValues(dir)) find(`${name} in .env still has the value that .env.example shows to everyone`, "put a long random value of your own in .env, and leave it empty in .env.example");
    const session = {};
    await usersAgainstEachOther({ ask, code, routes, verbs, fields, answers, find, check: (text) => checks.push(text), skipped, session });
    await databaseText({ ask, code, routes, fields, headers: {}, find });
    if (session.enterHeaders) await databaseText({ ask, code, routes, fields, headers: session.enterHeaders, find });
    if (signIn && !password && !routes.some((route) => SIGNUP.test(route))) skipped.push("the owner's own login (no password in the start command)");

    // 5. Requests that stop the server. It is started again after each stop, so one round names them all.
    const writes = routes.filter((route) => !LEAVE.test(route)).flatMap((route) => fill(route).slice(0, 1)).slice(0, 20);
    const kinds = (value) => JSON.stringify(Object.fromEntries(fields.map((name) => [name, value])));
    const odd = [
      ...["//", "//[", "/%", "/%E0%A4%A", "/%00", "/..%2f..%2f", "http://[", `/${"a".repeat(9000)}`].map((target) => ({ name: `GET ${target.slice(0, 20)}`, target })),
      { name: "a broken cookie (a=%)", target: writes.find((target) => closed.includes(target)) || "/", headers: { Cookie: "a=%; session=%; =; %" } },
      { name: "an unknown method", method: "BREW", target: "/" },
      ...writes.filter((target) => /\/1(?:\/|$)/.test(target)).map((target) => ({ name: `GET ${target.replace(/\/1(?=\/|$)/, "/%")}`, target: target.replace(/\/1(?=\/|$)/, "/%") })),
      ...writes.flatMap((target) => [["broken JSON", "{"], ["null", "null"], ["a list", "[]"], ["objects for text", kinds({ a: 1 })], ["numbers for text", kinds(1e21)]].map(([name, body]) => ({ name: `POST ${target} with ${name}`, method: "POST", target, body }))),
      ...writes.slice(0, 3).map((target) => ({ name: `POST ${target} cut off halfway`, method: "POST", target, body: "{", cut: true })),
      ...writes.slice(0, 1).map((target) => ({ name: `POST ${target} with 12 MB`, method: "POST", target, body: `{"name":"${"a".repeat(12000000)}"}` }))
    ];
    const stops = new Map();
    for (const request of odd) {
      if (Date.now() - began > limit) skipped.push("the rest of the odd requests (out of time)");
      if (Date.now() - began > limit || stops.size >= 4) break;
      const answer = await ask(request, false);
      if (/\n\s+at .+:\d+:\d+/.test(answer.body.replace(/<br\s*\/?>\s*(?:&nbsp;|\s)*/gi, "\n    "))) find("an error answer shows the inside of the code (a stack trace)", "answer an error with a short message; write the details to the server's log only");
      if (request.cut) await new Promise((resolve) => setTimeout(resolve, 100));
      if (alive()) continue;
      const said = server.log.join("");
      const where = (/([\w./\\-]+\.(?:[cm]?[jt]s|py):\d+)/.exec(said.split(copy).join("").replace(/node:[\w/:]+/g, "")) || [])[1] || "";
      const error = (/^\w*(?:Error|Exception)\b.*$/m.exec(said) || [""])[0].slice(0, 100);
      const key = `${error.replace(/["'].*/, "")} ${where}`;
      stops.set(key, { names: [...((stops.get(key) || {}).names || []), request.name], error, where: where.replace(/^[/\\]/, "") });
      if (!await launch()) break;
    }
    for (const { names, error, where } of stops.values()) find(`one request stops the server for everyone, no login needed: ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}${error ? ` (${error}${where ? `, ${where}` : ""})` : ""}`, "put everything the request handler does, reading the address first of all, inside one try/catch that answers 400 or 500; an async handler needs its own catch");

    // One visitor who starts a request and never ends it: a server that serves one at a time then answers nobody.
    if (alive()) for (const [name, start40] of [["a half-sent request", "GET / HTTP/1.1\r\nHost: localhost\r\n"], ["a body that never comes", `POST ${writes[0] || "/"} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{`]]) {
      const held = net.connect({ host: "localhost", port });
      held.on("error", () => {});
      held.write(start40);
      await new Promise((resolve) => setTimeout(resolve, 200));
      const during = await send(port, { target: "/" });
      held.destroy();
      tried += 1;
      // Letting go halfway can stop a weak server (part 5 names that): the next parts need it running.
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (!alive()) await launch();
      if (during.status) continue;
      if (!(await ask({ target: "/" }, false)).status) continue;
      find(`${name}, held open by one visitor, stops the answers for everyone else`, "serve requests side by side (in Python: ThreadingHTTPServer, or a real app server) and end a request that takes longer than about 10 seconds");
      break;
    }

    // 6. Wrong passwords in a row, last: it may lock the login.
    if (signIn && alive()) {
      let refused = false;
      const from = Date.now();
      for (let count = 0; count < WRONG_TRIES && !refused; count += 1) {
        const { status } = await ask({ method: "POST", target: signIn.target, body: loginBody(`wrong-${count}`, signIn.form), form: signIn.form });
        refused = status !== signIn.status;
      }
      if (!refused && Date.now() - from < WRONG_TRIES * 400) find(`${WRONG_TRIES} wrong passwords in a row, and the login still answers each one`, "after about 10 wrong tries from one address, answer 429 for some minutes; count only the wrong ones");
      // The same computer has a second address to come from (not on a Mac: there the request gets no answer and says nothing).
      if (refused && signIn.opens) {
        const owner = await ask({ method: "POST", target: signIn.target, body: loginBody(password, signIn.form), form: signIn.form, from: "127.0.0.2" });
        if (/^4/.test(String(owner.status))) find("a stranger's wrong passwords lock the owner out too: the right password from another address is refused", "count the wrong tries per address (req.socket.remoteAddress, or the one your proxy gives), not in one number for everybody");
      }
      // The same guesses all at once, after a new start: a lock that is looked at before the body or the hash is awaited,
      // and counted after it, lets every request through that was already waiting (29 Dec 2026: 3 of 3 shift planners
      // locked after 10 in a row and checked 600 to 3000 sent together).
      if (refused) {
        await stopServer(server.child);
        if (await launch()) {
          let go;
          const until = new Promise((resolve) => { go = resolve; });
          const waiting = Array.from({ length: AT_ONCE }, (_, count) => send(port, { method: "POST", target: signIn.target, body: loginBody(`at-once-${count}`, signIn.form), form: signIn.form, until }));
          await new Promise((resolve) => setTimeout(resolve, 300));
          go();
          const checked = (await Promise.all(waiting)).filter((answer) => answer.status === signIn.status).length;
          tried += AT_ONCE;
          if (checked > WRONG_TRIES) find(`the login's lock counts too late: of ${AT_ONCE} wrong passwords sent at the same moment, ${checked} were checked`, "count the try before anything is awaited: read the body first, then in one go look at the count, refuse or add one, and only then compare the password; take the try back when it was right");
        }
      }
    }

    // The password may come with every request instead, in a header of the app's own (29 Dec 2026: guessed without end).
    const header = !signIn && (/["'`](x-[\w-]*(?:pass|pin|code|key|token|secret)[\w-]*)["'`]/i.exec(code) || [])[1];
    if (header && closed.length && alive()) {
      let refused = false;
      for (let count = 0; count < WRONG_TRIES && !refused; count += 1) refused = !/^40[13]$/.test(String((await ask({ target: closed[0], headers: { [header]: `wrong-${count}` } })).status));
      if (!refused) find(`${WRONG_TRIES} wrong passwords in a row in the header ${header}, and GET ${closed[0]} still answers each one`, "after about 10 wrong tries from one address, answer 429 for some minutes; count only the wrong ones");
    }

    // 7. Code typed into a name, on the real pages.
    const left = limit - (Date.now() - began);
    const typed = stepsWithCode(stepsText);
    if (typed.typed.length && SINK.test(code) && left > 10000) {
      await stopServer(server.child);
      if (await launch(clean)) {
        const file = path.join(copy, "uca-attack-steps.txt");
        fs.writeFileSync(file, typed.text);
        const result = await runScript("uca-page-check.cjs", [server.url, "--steps", file], copy, Math.min(left, 25000));
        tried += 1;
        const errors = result ? (result.output.match(/^.*no console errors.*$/gm) || []).join("\n") : "";
        for (const item of typed.typed) if (errors.includes(item.mark)) find(`code typed into ${item.field} runs on the page that shows it`, "show what people typed with textContent, or escape it, never with innerHTML");
      }
    }

    // 8. A phone number that is none, typed by the same steps: is it in the data afterwards?
    let refused = false;
    if (!allowed.some((line) => PHONE_FIELD.test(line))) for (const instead of NO_PHONES) {
      const text = stepsWithNoPhone(stepsText, instead);
      const rest = limit - (Date.now() - began);
      if (!text) break;
      if (rest < 8000) {
        skipped.push("a phone number that is none (out of time)");
        break;
      }
      await stopServer(server.child);
      if (!await launch(clean)) break;
      const file = path.join(copy, "uca-attack.steps"); // No name of a data file: the look below must not find it here.
      fs.writeFileSync(file, text);
      await shortWait(() => runScript("uca-page-check.cjs", [server.url, "--steps", file], copy, Math.min(rest, 15000)));
      tried += 1;
      if (!storedText(copy).includes(instead)) { refused = true; continue; }
      // A general rule alone is no fault: a house phone may well be "ask Maria". Refusing one and taking the other is.
      const fix = "on the server, take only digits, spaces and + ( ) - . / with 6 to 15 digits among them, and say in the form what is wrong";
      if (refused) find(`"${instead}" is saved as a phone number, although "${NO_PHONES[0]}" is refused`, fix);
      else checks.push(`"${instead}" is saved as a phone number. No fault by itself, so leave the app as it is; only if somebody has to call that number: ${fix}`);
      break;
    }
  } finally {
    Object.assign(process.env, kept);
    await stopServer(server && server.child);
    if (model) await model.close();
    if (ready.service) await ready.service.close();
    removeCopy(copy);
  }
  // Said every time, so that nobody takes a part for the whole.
  const part = scope.all ? (changed ? `. Everything was attacked: ${scope.all}` : "") : `. ONLY WHAT CHANGED was attacked: ${scope.routes.slice(0, 8).join(", ")}${scope.routes.length > 8 ? ` and ${scope.routes.length - 8} more` : ""}`;
  const played = ready.service && ready.service.calls.length ? `. An outside service was played by a stand-in (${[...new Set(ready.service.calls)].slice(0, 3).join(", ")})` : "";
  const left = skipped.length ? `. Not tried: ${skipped.join("; ")}` : "";
  if (findings.length) return { status: "FAIL", detail: `${findings.length} way${findings.length > 1 ? "s" : ""} in, found in a copy of the app. Fix each, and keep a test that sends the same request${part}${played}${left}`, findings, checks, skipped, tried };
  return { status: "PASS", detail: `${tried} attacks from a fixed list tried on a copy, none got through (not proof that the app is safe)${part}${played}${left}`, findings, checks, skipped, tried, more: modelIn(dir) ? "an AI model" : LOGIN.test(code) ? "a login" : null };
}

// The arena: a git-ignored folder under the project, where the fight's record is kept. The referee and the blue step
// read findings.json from here; the folder starts with a dot and carries its own ignore file, so git never takes it.
function writeReport(root, result) {
  const dir = path.join(root, ".uca-workspace", "security");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, ".gitignore"), "*\n");
  const report = { at: new Date().toISOString(), status: result.status, detail: result.detail, findings: result.findings, checks: result.checks || [], skipped: result.skipped || [], tried: result.tried };
  fs.writeFileSync(path.join(dir, "findings.json"), JSON.stringify(report, null, 2));
  return path.join(dir, "findings.json");
}

const lines = (result) => [...result.findings.map(({ what, fix }) => `${what}. Fix: ${fix}.`), ...(result.checks || []).map((text) => `Look at this: ${text}.`), ...(result.more ? [`Tell the user once: the app has ${result.more}; "uca-security" attacks a copy of it further, when they say so.`] : [])];

async function main(argv) {
  const options = { "--dir": ".", "--start": null, "--page": "/", "--steps": null, "--report": null, "--changed": null };
  for (let index = 0; index < argv.length; index += 2) {
    if (argv[index] === "--changed" && (!argv[index + 1] || argv[index + 1].startsWith("--"))) argv = [...argv.slice(0, index + 1), "last", ...argv.slice(index + 1)];
    if (!(argv[index] in options) || !argv[index + 1]) {
      console.log('Usage: node scripts/uca-attack.cjs --start "PORT=3000 node server.js" --page / [--steps <steps file>] [--dir <app folder>] [--changed [<file>,<file>]]\nAttacks a copy of this project\'s own app on this computer; uca-check --finish runs it by itself.');
      return argv[index] === "--help" ? 0 : 2;
    }
    options[argv[index]] = argv[index + 1];
  }
  if (!options["--start"]) return main(["--start"]);
  const changed = options["--changed"] && (options["--changed"] === "last" ? true : options["--changed"].split(",").map((name) => name.trim()).filter(Boolean));
  const result = await attack({ dir: path.resolve(options["--dir"]), changed, start: options["--start"], page: options["--page"], steps: options["--steps"] && path.resolve(options["--steps"]) });
  // A list of files by hand says nothing about the rest of the change.
  if (result.status === "PASS" && !Array.isArray(changed)) require("./uca-scope.cjs").remember(path.resolve(options["--dir"]));
  if (options["--report"]) console.log(`report: ${writeReport(path.resolve(options["--report"]), result)}`);
  console.log([`${result.status} attack: ${result.detail}`, ...lines(result).map((line) => `  ${line}`)].join("\n"));
  return result.status === "PASS" ? 0 : result.status === "FAIL" ? 1 : 2;
}

if (require.main === module) main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
  console.error(error.message);
  process.exit(2);
});

module.exports = { attack, copyApp, fieldsIn, lines, modelIn, OUTSIDE, personalIn, publicValues, removeCopy, routesIn, secretsIn, send, stepsWithCode, stepsWithNoPhone, writeReport };
