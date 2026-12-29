#!/usr/bin/env node
"use strict";

// Attacks the project's own app, in a copy on this computer, with a fixed list, and says what got through and how to
// close it.
//
//   node scripts/uca-attack.cjs --start "<start command>" --page <url or /path> [--steps <steps file>] [--dir <app folder>]
//
// 28 Dec 2026: one request with no login ("//") stopped the server in 7 of 9 booking apps that had passed every check.
// The app is copied to the temporary folder with its test data, started there and stopped again: the project's files and
// data are never touched, and no other address is ever attacked. An app whose data lives outside its folder is not run.
// Tried: odd requests that stop the server, private files, data and actions without a login, made-up session cookies,
// cookie settings, wrong passwords in a row, and code typed into a text field. Nothing found means nothing of this list
// got through; it is not proof that the app is safe.
// uca-check runs this by itself at --finish, and in any round in which every requirement of the plan passed. Exit codes: 0 nothing got through, 1 a finding, 2 usage error or not run.

const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const CODE = /\.(?:[cm]?[jt]sx?|py|rb|php|go|html?|vue|svelte)$/i;
const LEFT_OUT = /^(?:node_modules|\.git|\.agents|\.claude|\.opencode|\.uca|\.next|dist|coverage)$/;
const NOT_APP_CODE = /^(?:tests?|__tests__|spec|scripts|\.uca-workspace)$/i;
const LOGIN = /log-?in|sign-?in|session|auth/i;
const LEAVE = /log-?out|sign-?out/i;
const OWNER = /owner|admin|manage|staff|cancel|delete|remove/i;
const STAFF = /\/(?:owner|admin|staff)\b/i;
const OUTSIDE = /DATABASE|MONGO|REDIS|SUPABASE|FIREBASE|STRIPE|SMTP|MAIL|TWILIO|^PG|^DB_/i;
const WRONG_TRIES = 20;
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
    if (/^\/(?:[\w.~-]|\{id\})/.test(route) && !/\s/.test(route) && !/\.\w{2,5}$/.test(route)) routes.add(route);
  };
  for (const match of code.matchAll(/(['"`])(\/[^'"`\n]*)\1((?:\s*\+\s*(?:[\w.]+(?:\([\w.]*\))?|(['"`])[^'"`\n]*\4))*)/g)) {
    let text = match[2];
    for (const part of match[3].matchAll(/\+\s*(?:(['"`])([^'"`\n]*)\1|[\w.]+(?:\([\w.]*\))?)/g)) text += part[1] ? part[2] : "{id}";
    add(text);
  }
  for (const match of code.matchAll(/\/\^((?:\\\/(?:[\w-]+|\([^)]*\)))+)(?:\\\/\?)?\$?\//g)) add(match[1].replace(/\([^)]*\)/g, "{id}").replace(/\\\//g, "/"));
  return [...routes].slice(0, 60);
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

// One request exactly as written: http.request would tidy up the very addresses this is about.
function send(port, { method = "GET", target = "/", headers = {}, body = null, cut = false, from = null }) {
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
      if (payload) lines.push("Content-Type: application/json", `Content-Length: ${payload.length + (cut ? 100 : 0)}`);
      for (const [name, value] of Object.entries(headers)) lines.push(`${name}: ${value}`);
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      if (payload) socket.write(payload);
      if (cut) setTimeout(finish, 100);
    });
  });
}

// The app's folder with its test data, without what the kit, git and the packages put there. Packages are linked.
function copyApp(dir) {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "uca-attack-"));
  for (const name of fs.readdirSync(dir)) if (!LEFT_OUT.test(name) && name !== ".env") fs.cpSync(path.join(dir, name), path.join(copy, name), { recursive: true });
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

//   returns { status: "PASS" | "FAIL" | "SKIP", detail, findings: [{ what, fix }], tried }
async function attack({ dir, start, page = "/", steps = null, limit = 60000 }) {
  const { freePort, prepareCommand, runScript, startServer, stopServer } = require("./uca-check.cjs");
  const { env } = prepareCommand(start, dir);
  const outside = Object.entries(env).find(([, value]) => path.isAbsolute(value) || /^\w+:\/\//.test(value));
  if (outside) return { status: "SKIP", detail: `not run: ${outside[0]} points outside the app's folder, and only a copy is attacked`, findings: [], tried: 0 };

  const began = Date.now();
  const stepsText = steps && fs.existsSync(steps) ? fs.readFileSync(steps, "utf8") : "";
  const code = appFiles(dir, CODE).map((file) => fs.readFileSync(file, "utf8")).join("\n");
  const findings = [];
  const find = (what, fix) => findings.some((item) => item.what === what) || findings.push({ what, fix });
  const port = /\bPORT=/.test(start) ? await freePort() : Number((/:(\d{2,5})/.exec(page) || [])[1]);
  if (!port) return { status: "SKIP", detail: "not run: no PORT= in --start and no port in --page", findings, tried: 0 };
  const address = `http://localhost:${port}${page.replace(/^https?:\/\/[^/]+/, "") || "/"}`;
  // The data of the last check stays: that is what must not leak. Only the page run below clears it.
  const clean = start.replace(/\bPORT=\S+/, `PORT=${port}`);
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
    if (!await launch()) return { status: "SKIP", detail: "not run: the app did not start in a copy of its folder", findings, tried };

    // 1. Read everything a stranger can read.
    const routes = routesIn(code);
    const ids = new Set(["1"]);
    const fill = (route) => /\{id\}/.test(route) ? [...ids].slice(0, 3).map((id) => route.replace(/\{id\}/g, id)) : [route];
    const answers = new Map();
    for (const route of [...routes].sort((a, b) => a.includes("{id}") - b.includes("{id}"))) for (const target of fill(route)) {
      const answer = await ask({ target });
      answers.set(target, answer);
      for (const match of answer.body.matchAll(/"id"\s*:\s*"?([\w-]{1,40})"?/g)) ids.add(match[1]);
    }
    const closed = [...answers].filter(([target, answer]) => /^40[13]$/.test(String(answer.status)) && !LOGIN.test(target)).map(([target]) => target);
    const loginRoute = routes.filter((route) => LOGIN.test(route) && !LEAVE.test(route) && !route.includes("{id}"));
    const hasLogin = closed.length > 0 || loginRoute.length > 0;
    const personal = personalIn(stepsText);
    const digits = (text) => text.replace(/[^\d]/g, "");
    const shown = (answer) => answer.status === 200 ? personal.find((value) => answer.body.includes(value) || (!value.includes("@") && digits(answer.body).includes(digits(value)))) : null;
    // 29 Dec 2026: an owner page with every name and email open to all passed, because the app had no login to test at all.
    if (!hasLogin) for (const [target, answer] of answers) if (STAFF.test(target) && shown(answer)) find(`GET ${target} gives "${shown(answer)}" to anyone: the app has an owner part and no login at all`, "ask for a password on the server before the owner's addresses, their actions included");
    if (hasLogin) for (const [target, answer] of answers) if (shown(answer)) find(`GET ${target} gives "${shown(answer)}" to anyone, without a login`, "check the login on the server for this address, or leave the personal fields out of its answer");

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

    // 4. The session: made-up cookies, and what the cookie lets a script or another site do.
    const password = (Object.entries(env).find(([name]) => /PASS|PIN\b/i.test(name)) || [])[1];
    const loginBody = (value) => JSON.stringify(Object.fromEntries([...new Set(["password", ...fields.filter((name) => /pass|pin|code/i.test(name))])].map((name) => [name, value])));
    let signIn = null;
    for (const target of loginRoute) {
      const wrong = await ask({ method: "POST", target, body: loginBody("wrong-90210") });
      if (/^4(?:00|01|03|22)$/.test(String(wrong.status))) {
        signIn = { target, status: wrong.status };
        break;
      }
    }
    if (signIn && password) {
      const good = await ask({ method: "POST", target: signIn.target, body: loginBody(password) });
      const cookie = good.cookies[0];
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

    // 6. Wrong passwords in a row, last: it may lock the login.
    if (signIn && alive()) {
      let refused = false;
      const from = Date.now();
      for (let count = 0; count < WRONG_TRIES && !refused; count += 1) {
        const { status } = await ask({ method: "POST", target: signIn.target, body: loginBody(`wrong-${count}`) });
        refused = status !== signIn.status;
      }
      if (!refused && Date.now() - from < WRONG_TRIES * 400) find(`${WRONG_TRIES} wrong passwords in a row, and the login still answers each one`, "after about 10 wrong tries from one address, answer 429 for some minutes; count only the wrong ones");
      // The same computer has a second address to come from (not on a Mac: there the request gets no answer and says nothing).
      if (refused && password) {
        const owner = await ask({ method: "POST", target: signIn.target, body: loginBody(password), from: "127.0.0.2" });
        if (/^4/.test(String(owner.status))) find("a stranger's wrong passwords lock the owner out too: the right password from another address is refused", "count the wrong tries per address (req.socket.remoteAddress, or the one your proxy gives), not in one number for everybody");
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
  } finally {
    Object.assign(process.env, kept);
    await stopServer(server && server.child);
    removeCopy(copy);
  }
  if (findings.length) return { status: "FAIL", detail: `${findings.length} way${findings.length > 1 ? "s" : ""} in, found in a copy of the app. Fix each, and keep a test that sends the same request`, findings, tried };
  return { status: "PASS", detail: `${tried} attacks from a fixed list tried on a copy, none got through (not proof that the app is safe)`, findings, tried };
}

const lines = (result) => result.findings.map(({ what, fix }) => `${what}. Fix: ${fix}.`);

async function main(argv) {
  const options = { "--dir": ".", "--start": null, "--page": "/", "--steps": null };
  for (let index = 0; index < argv.length; index += 2) {
    if (!(argv[index] in options) || !argv[index + 1]) {
      console.log('Usage: node scripts/uca-attack.cjs --start "PORT=3000 node server.js" --page / [--steps <steps file>] [--dir <app folder>]\nAttacks a copy of this project\'s own app on this computer; uca-check --finish runs it by itself.');
      return argv[index] === "--help" ? 0 : 2;
    }
    options[argv[index]] = argv[index + 1];
  }
  if (!options["--start"]) return main(["--start"]);
  const result = await attack({ dir: path.resolve(options["--dir"]), start: options["--start"], page: options["--page"], steps: options["--steps"] && path.resolve(options["--steps"]) });
  console.log([`${result.status} attack: ${result.detail}`, ...lines(result).map((line) => `  ${line}`)].join("\n"));
  return result.status === "PASS" ? 0 : result.status === "FAIL" ? 1 : 2;
}

if (require.main === module) main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
  console.error(error.message);
  process.exit(2);
});

module.exports = { attack, fieldsIn, lines, personalIn, routesIn, stepsWithCode };
