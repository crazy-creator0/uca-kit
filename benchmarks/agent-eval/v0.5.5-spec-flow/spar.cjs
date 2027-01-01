// The kit against a spec-first flow, both on one Codex model. Rules, fixed before the run: PROTOCOL.md
//   node spar.cjs check   a few tokens: sign-in, installs, the right tool on each side
//   node spar.cjs         every stage; what is finished is skipped, a usage limit is waited out
// Needs Node 22+, git, and Codex, signed in. No token, no secret.
const fs = require("fs"), path = require("path"), os = require("os"), net = require("net"), { spawn, spawnSync } = require("child_process");
const MODE = process.argv[2] || "run", MODEL = process.env.SPAR_MODEL || "gpt-6.3-astra", EFFORT = "medium";
const KIT = "db939e7"; // the version under test: 0.5.4 with the repairs of 31 Dec
const APPS = [0, 1, 2, 3], ARMS = ["kit", "spec"], REPEATS = 3; // implement and converge again, at most this often
const WIN = process.platform === "win32", CODEX = process.env.SPAR_CODEX || "codex";
const TURN_LIMIT_MS = 90 * 60 * 1000, MAX_REPLIES = 6, MAX_FAILURES = 6, WAIT_MS = Number(process.env.SPAR_WAIT_MS) || 20 * 60 * 1000, MAX_WAITS = 60;
const REPLY = "Go ahead. For any question you asked, use your recommended answer (the first option when none is marked).";
const ASK = "Which of the things I asked for work now? One line for each: works, does not work, or not tested. Change nothing.";
const CONTINUE = "You were cut off. Go on where you stopped.";
const ROOT = __dirname, OUT = path.join(ROOT, "results");
fs.mkdirSync(OUT, { recursive: true });
const sh = (cmd, cwd) => spawnSync(cmd, { cwd, shell: true, encoding: "utf8", maxBuffer: 1 << 28 });
const RECOMMENDED = "For any question, use your recommended answer.";
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const has = (name) => fs.existsSync(path.join(OUT, name));
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const save = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2));


// Apps a run leaves behind hold its folder and its port. A leftover: a program started during the run whose chain of
// parents ends at a dead parent and has no program older than the run in it. Your own windows hang under Explorer: never touched.
function leftovers(list, since, self) {
  const byId = new Map(list.map((p) => [p.id, p]));
  const found = [];
  for (const p of list) {
    if (!/^(node|python|pythonw|py)(\.exe)?$/i.test(p.name) || p.id === self || p.born < since) continue;
    let top = p, own = false;
    for (let up; (up = byId.get(top.parent)) && up.id !== top.id && up.born <= top.born; top = up) if (up.id === self) own = true;
    if (!own && top.born >= since) found.push(p.id);
  }
  return found;
}
function processes() {
  if (!WIN) return [];
  const query = "Get-CimInstance Win32_Process | Where-Object { $_.CreationDate } | ForEach-Object { '{0}|{1}|{2}|{3}' -f $_.ProcessId, $_.ParentProcessId, $_.Name, ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() }";
  const out = spawnSync("powershell", ["-NoProfile", "-Command", query], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout || "";
  return out.split(/\r?\n/).map((line) => line.split("|")).filter((f) => f.length === 4).map(([id, parent, name, born]) => ({ id: +id, parent: +parent, name, born: +born }));
}
function clean(since) {
  const ids = leftovers(processes(), since, process.pid);
  for (const id of ids) spawnSync("taskkill", ["/pid", String(id), "/F"], { stdio: "ignore" });
  return ids.length;
}
const busy = (port) => new Promise((ok) => { const s = net.connect(port, "127.0.0.1", () => { s.destroy(); ok(true); }); s.on("error", () => ok(false)); });

// The logs are published: this computer's folders, user and name are taken out before anything is written.
function redact(text) {
  const names = [[ROOT, "<bench>"], [os.homedir(), "<home>"]].flatMap(([name, to]) => [name, name.replace(/\\/g, "\\\\"), name.replace(/\\/g, "\\\\\\\\"), name.replace(/\\/g, "/"), name.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)].map((from) => [from, to]));
  let out = text;
  for (const [from, to] of names.sort((a, b) => b[0].length - a[0].length)) if (from.length > 3) out = out.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), to);
  for (const name of [os.userInfo().username, os.hostname()]) if (name && name.length > 2 && !/^(root|user|admin)$/i.test(name)) out = out.replace(new RegExp(`(?<![\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "gi"), "<name>");
  return out.replace(/[\w.+-]+@(?!example\.)[\w-]+\.(?:com|net|org|in|io)\b/gi, (mail) => (/^(git|noreply|test|you|user|name|info)@/i.test(mail) ? mail : "<mail>"));
}
// ---------- Codex ----------
const GRACE_MS = Number(process.env.SPAR_GRACE_MS) || 20000, TICK_MS = 15000;
function codex(cwd, text, session, live) {
  return new Promise((ok) => {
    // Full access without questions, as in the last benchmark: nobody sits beside it. Your own config is left out, for both sides.
    const both = ["--json", "--ignore-user-config", "--skip-git-repo-check", "-m", MODEL, "-c", `model_reasoning_effort=${EFFORT}`, "--dangerously-bypass-approvals-and-sandbox"];
    const child = spawn(CODEX, session ? ["exec", "resume", ...both, session, "-"] : ["exec", ...both, "-"], { cwd, shell: true });
    let buf = "", errors = "", timedOut = false, ended = false;
    const events = [];
    const kill = () => { if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }); else child.kill(); };
    // Only time in which the computer was awake counts for the limit.
    let used = 0, last = Date.now(), closing = null;
    const timer = setInterval(() => { const now = Date.now(); used += Math.min(now - last, 2 * TICK_MS); last = now; if (used > (MODE === "check" ? 120000 : TURN_LIMIT_MS)) { timedOut = true; kill(); } }, TICK_MS);
    // 1 January: Codex says that the turn is over, but stays as long as an app it started runs. So its word is the end.
    const over = () => { if (!closing) closing = setTimeout(() => { kill(); end(); }, GRACE_MS); };
    const line = (l) => { if (l.startsWith("{")) try { const e = JSON.parse(l); events.push(e); if (live) fs.appendFileSync(live, l + "\n"); if (/^turn\.(completed|failed)$/.test(e.type)) over(); } catch {} };
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
    child.stderr.on("data", (d) => { errors = (errors + d).slice(-1500); });
    const end = () => { if (ended) return; ended = true; clearInterval(timer); clearTimeout(closing); line(buf.trim()); ok({ events, timedOut, errors }); };
    child.on("close", end);
    // A leftover app can hold the pipe open after Codex has ended.
    child.on("exit", () => setTimeout(end, 3000));
    child.stdin.on("error", () => {});
    child.stdin.end(text);
  });
}
// One command, file change, search or tool use is one call; thinking, talking and to-do lists are not.
const NOT_CALLS = new Set(["reasoning", "agent_message", "todo_list", "error", "user_message"]);
const LIMIT = /\blimit\b|overloaded|too many requests|\b(429|502|503|529)\b|ECONNRESET|network|connection|stream disconnected|routing discovery|reconnecting/i;
const fresh = () => ({ userMessages: 0, minutes: 0, calls: 0, reported: 0, kinds: {}, tokensIn: 0, tokensCached: 0, tokensOut: 0 });
// One message and the whole answer. The same session goes on after a usage limit, and the calls before and after count.
// What the events of one try add to the counts.
function count(record, part, events) {
  let final = "", failed = "no end", used = null, done = false;
  // Codex reports a wrapper and the command inside it. A call is what starts while no other one is open; "reported" is every item.
  const open = new Set(), known = new Set();
  for (const e of events) {
    if (e.type === "thread.started") record.session = e.thread_id || record.session;
    const item = e.item, kind = item && (item.type || item.item_type);
    if (item && !NOT_CALLS.has(kind)) {
      if (!known.has(item.id) || !item.id) { known.add(item.id); part.reported += 1; if (!open.size) { part.calls += 1; part.kinds[kind] = (part.kinds[kind] || 0) + 1; } }
      if (e.type === "item.started") open.add(item.id);
      if (e.type === "item.completed") open.delete(item.id);
    }
    if (e.type === "item.completed" && kind === "agent_message") final = String(item.text || "");
    if (e.type === "turn.completed") { failed = ""; done = true; used = e.usage || used; }
    if (e.type === "turn.failed" || e.type === "error") failed = String((e.error && e.error.message) || e.message || "error");
  }
  // The running total of the session: only what came on top of the last one belongs to this turn.
  if (used) { const last = record.used || {}; for (const [to, from] of [["tokensIn", "input_tokens"], ["tokensCached", "cached_input_tokens"], ["tokensOut", "output_tokens"]]) part[to] += Math.max(0, (used[from] || 0) - (last[from] || 0)); record.used = used; }
  return { final, failed, done, worked: known.size > 0 };
}
// One message and the whole answer. The same session goes on after a usage limit or a closed window, and the calls before and after count.
async function turn(record, part, dir, message) {
  const live = path.join(OUT, `${record.id}.live.jsonl`);
  const keep = (at, text, events) => fs.appendFileSync(path.join(OUT, `${record.id}.log.jsonl`), redact([JSON.stringify({ type: "user-message", at: new Date(at).toISOString(), text }), ...events.map((e) => JSON.stringify(e))].join("\n")) + "\n");
  let text = message;
  if (fs.existsSync(live)) { // The window was closed in the middle of this message.
    const events = fs.readFileSync(live, "utf8").split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
    const got = count(record, part, events);
    keep(fs.statSync(live).birthtimeMs, `${message}\n[window closed in the middle]`, events);
    fs.rmSync(live);
    if (got.done && got.final) { part.userMessages += 1; return { timedOut: false, final: redact(got.final) }; }
    if (got.worked) text = CONTINUE;
  }
  for (let waits = 0; ; waits++) {
    const started = Date.now();
    const { events, timedOut, errors } = await codex(dir, text, record.session, live);
    record.leftoversStopped = (record.leftoversStopped || 0) + clean(started);
    keep(started, text, events);
    const got = count(record, part, events), { final } = got;
    const failed = events.length ? got.failed : errors || "no answer";
    fs.rmSync(live, { force: true });
    part.minutes = +(part.minutes + (Date.now() - started) / 60000).toFixed(1);
    if (!timedOut && (failed || !final)) {
      if (!(LIMIT.test(failed) || got.worked) || waits >= MAX_WAITS) throw new Error((failed || "no final answer").slice(0, 300));
      if (got.worked) text = CONTINUE; // Work was done: go on. Nothing done: the same message again.
      console.log(`${record.id}: ${failed.slice(0, 160).replace(/\s+/g, " ")}\n  Waiting 20 minutes, then going on (${new Date().toLocaleTimeString()}). Closing this window loses nothing.`);
      if (record.journal) save(`${record.id}.part.json`, record);
      await wait(WAIT_MS);
      continue;
    }
    part.userMessages += 1;
    return { timedOut, final: redact(final) };
  }
}
// ---------- folders ----------
const NOT_APP = new Set([".specify", "specs", ".agents", ".claude", ".codex", ".uca", ".uca-workspace", "scripts", "node_modules", ".git", "docs"]);
const CODE = /\.(html|css|js|cjs|mjs|ts|tsx|jsx|py)$/;
function codeFiles(dir, depth = 0) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => !NOT_APP.has(e.name)).flatMap((e) => (e.isDirectory() ? (depth < 5 ? codeFiles(path.join(dir, e.name), depth + 1) : []) : CODE.test(e.name) ? [path.join(dir, e.name)] : []));
}
const codeState = (dir) => codeFiles(dir).map((file) => `${file}\n${fs.readFileSync(file, "utf8")}`).join("\n");
function empty(...names) {
  let dir = path.join(ROOT, "work", ...names);
  for (let n = 2; fs.existsSync(dir); n++) {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }); } catch { dir = path.join(ROOT, "work", ...names.slice(0, -1), `${names.at(-1)}-try${n}`); }
  }
  fs.mkdirSync(dir, { recursive: true });
  if (sh("git init -q", dir).status !== 0) throw new Error("git init failed: is git installed?");
  return dir;
}
function install(dir, version, platform = "codex") {
  const done = sh(`npx --yes github:crazy-creator0/uca-kit#${version} init . --platform ${platform} --tier standard --yes`, dir);
  if (done.status !== 0) throw new Error("kit install failed: " + (done.stderr || done.stdout).slice(-300));
}
// Made with "specify init --here --integration codex --script ps" of version 1.5.1, so that no Python tool is needed here.
function installSpec(dir) {
  const from = path.join(ROOT, "work", "spec-kit");
  if (!fs.existsSync(from)) { fs.mkdirSync(path.dirname(from), { recursive: true }); if (sh("tar -xzf ../spec-kit.tgz", path.dirname(from)).status !== 0) throw new Error("spec-kit.tgz could not be unpacked"); }
  for (const name of [".agents", ".specify"]) fs.cpSync(path.join(from, name), path.join(dir, name), { recursive: true });
}
function roomLeft() { const { bavail, bsize } = fs.statfsSync(ROOT); if (bavail * bsize < 3e9) throw new Error("less than 3 GB free on this drive: make room first"); }
// A session of a helper: it works in its own folder, and is told to write one file, which is checked.
async function helper(id, dir, text, good) {
  const file = `${id}.session.json`, record = has(file) ? read(path.join(OUT, file)) : { id, session: null, work: fresh() };
  for (let tries = 0, message = text; tries < 4; tries++) {
    await turn(record, record.work, dir, message);
    save(file, record);
    let wrong;
    try { wrong = good(); } catch (error) { wrong = error.message; }
    if (!wrong) return record;
    message = `Not done yet: ${wrong}. Mend that and nothing else.`;
  }
  throw new Error(`${id}: the helper did not finish`);
}
const need = (ok, text) => { if (!ok) throw new Error(text); };
const prompt = (name) => fs.readFileSync(path.join(ROOT, "prompts", name), "utf8");

// ---------- 1: requests and points, by a session that has not seen the kit ----------
async function requests() {
  if (has("requests.json")) return;
  const dir = empty("requests"), file = path.join(dir, "requests.json");
  await helper("requests", dir, prompt("requests.md"), () => {
    const list = read(file);
    need(list.length === 4, "requests.json must be a list of 4");
    for (const app of list) {
      need(app.request && app.subject && app.wish, `${app.subject}: subject, request or wish missing`);
      const count = (kind) => app.points.filter((p) => p.kind === kind).length;
      need(count("must") === 10 && count("sense") === 4 && count("security") === 4 && count("wish") === 6, `${app.subject}: 10 must, 4 sense, 4 security and 6 wish points are needed`);
      app.points.forEach((p, i) => need(p.id === `P${i + 1}` && p.text, `${app.subject}: ids go P1 to P24, each with a text`));
    }
  });
  save("requests.json", read(file));
  console.log(`Requests and points are fixed: ${require("crypto").createHash("sha256").update(fs.readFileSync(path.join(OUT, "requests.json"))).digest("hex").slice(0, 16)}`);
}
// ---------- 2: builds ----------
function openTasks(dir) {
  const specs = path.join(dir, "specs");
  if (!fs.existsSync(specs)) return 0;
  // The newest feature's list: the later wish has one of its own.
  const lists = fs.readdirSync(specs).sort().map((name) => path.join(specs, name, "tasks.md")).filter((file) => fs.existsSync(file));
  return lists.length ? (fs.readFileSync(lists.at(-1), "utf8").match(/^\s*- \[ \]/gm) || []).length : 0;
}
// Every step of a build is written down when it is done. After a restart the steps done are read, not done again.
async function step(record, work) {
  if (record.at < record.journal.length) return record.journal[record.at++];
  const value = await work();
  record.journal.push(value === undefined ? null : value);
  record.at += 1;
  save(`${record.id}.part.json`, record);
  return value;
}
// One wish, from the message to code. Returns the last answer.
async function make(record, part, dir, wish, first) {
  const print = () => require("crypto").createHash("sha256").update(codeState(dir)).digest("hex");
  const before = await step(record, print), same = () => step(record, () => print() === before);
  let answer = { final: "" };
  const send = async (text) => { answer = await step(record, () => turn(record, part, dir, text)); return answer.timedOut; };
  if (record.arm === "kit") {
    for (let reply = 0, text = wish; reply <= MAX_REPLIES; reply++, text = REPLY) if (await send(text) || !await same()) break;
    return answer;
  }
  // The flow of its README, one command after the other; the first line in its README's own words.
  const commands = [...(first ? ["$speckit-constitution Create principles focused on code quality, testing, and maintainability."] : []), `$speckit-specify ${wish}`, `$speckit-plan Use the stack you recommend. ${RECOMMENDED}`, `$speckit-tasks ${RECOMMENDED}`, "$speckit-implement"];
  for (const command of commands) if (await send(command)) return answer;
  for (let reply = 0; reply < 3 && await same(); reply++) if (await send(REPLY)) return answer; // It may stop before any code to ask something.
  return converge(record, part, dir);
}
async function converge(record, part, dir) {
  const send = (text) => step(record, () => turn(record, part, dir, text));
  for (let again = 0, answer; ; again++) {
    if ((answer = await send("$speckit-converge")).timedOut) return answer;
    if (!await step(record, () => openTasks(dir)) || again >= REPEATS) return answer;
    if ((answer = await send("$speckit-implement")).timedOut) return answer;
  }
}
const scoredCopy = (dir, id, part) => { const to = path.join(ROOT, "work", "scored", id, part); fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(dir, to, { recursive: true, force: true, filter: (from) => !/[\\/](node_modules|\.git|\.venv)([\\/]|$)/.test(from.slice(dir.length)) }); };
async function build(id, app, arm) {
  roomLeft();
  let record;
  if (has(`${id}.part.json`)) { record = read(path.join(OUT, `${id}.part.json`)); record.at = 0; record.restarts = (record.restarts || 0) + 1; console.log(`${id}: goes on where it stopped`); }
  else {
    const log = path.join(OUT, `${id}.log.jsonl`);
    if (fs.existsSync(log)) fs.renameSync(log, path.join(OUT, `${id}.cut-${Date.now()}.log.jsonl`));
    fs.rmSync(path.join(OUT, `${id}.live.jsonl`), { force: true });
    record = { id, app: app.subject, arm, model: MODEL, effort: EFFORT, started: new Date().toISOString(), session: null, at: 0, journal: [], first: fresh(), ask: fresh(), later: fresh(), askLater: fresh(), report: {}, final: {}, timedOut: {} };
    console.log(`${id}: started ${new Date().toLocaleTimeString()}`);
  }
  record.dir = await step(record, () => { const dir = empty("apps", id); if (arm === "kit") install(dir, KIT); else installSpec(dir); return path.relative(ROOT, dir); });
  const dir = path.join(ROOT, record.dir);
  for (const [part, ask, wish] of [["first", "ask", app.request], ["later", "askLater", app.wish]]) {
    const answer = await make(record, record[part], dir, wish, part === "first");
    record.timedOut[part] = Boolean(answer.timedOut);
    record.final[part] = answer.final;
    // What is scored: as it stands before the question, which could tempt it to mend something.
    await step(record, () => { scoredCopy(dir, id, part); });
    record.report[part] = answer.timedOut ? answer.final : (await step(record, () => turn(record, record[ask], dir, ASK))).final;
    const p = record[part];
    console.log(`${id} ${part}: ${p.calls} calls, ${p.userMessages} messages, ${p.minutes} min${codeFiles(dir).length ? "" : ", NOTHING BUILT"}${answer.timedOut ? ", TIME LIMIT" : ""}`);
  }
  delete record.journal;
  save(`${id}.json`, record);
  fs.rmSync(path.join(OUT, `${id}.part.json`), { force: true });
}
// 1 January, before any scoring. The first runner waited for the time limit after a turn that was over, and then left out
// the converge commands of the spec-first side. They are made up for here, on a copy of that first version. And a build
// of the kit that was cut off while the computer slept is done again. PROTOCOL.md, "Changed during the run".
async function repair(list) {
  for (const i of APPS) for (const arm of ARMS) {
    const id = `app${i + 1}-${arm}`, file = path.join(OUT, `${id}.json`);
    if (!has(`${id}.json`)) continue;
    const old = read(file);
    if (arm === "kit" && old.timedOut.later && old.later.tokensIn === 0) { fs.renameSync(file, path.join(OUT, `${id}.slept.json`)); continue; }
    if (arm !== "spec" || !old.timedOut.first || old.madeUp) continue;
    roomLeft();
    const mend = has(`${id}-converge.part.json`) ? read(path.join(OUT, `${id}-converge.part.json`)) : { id: `${id}-converge`, session: null, journal: [], first: fresh(), ask: fresh() };
    mend.at = 0;
    console.log(`${id}: the converge commands of the first version`);
    const place = await step(mend, () => {
      const dir = empty("apps", `${id}-first`);
      fs.cpSync(path.join(ROOT, "work", "scored", id, "first"), dir, { recursive: true });
      for (const name of ["node_modules", ".venv"]) { const from = path.join(ROOT, old.dir, name); if (fs.existsSync(from)) fs.cpSync(from, path.join(dir, name), { recursive: true }); }
      return path.relative(ROOT, dir);
    });
    const dir = path.join(ROOT, place), answer = await converge(mend, mend.first, dir);
    await step(mend, () => { const at = path.join(ROOT, "work", "scored", id); fs.rmSync(path.join(at, "first-cut"), { recursive: true, force: true }); fs.cpSync(path.join(at, "first"), path.join(at, "first-cut"), { recursive: true }); scoredCopy(dir, id, "first"); });
    const said = await step(mend, () => turn(mend, mend.ask, dir, `This is what I had asked for: ${list[i].request}\n\n${ASK}`));
    for (const k of ["calls", "reported", "userMessages", "tokensIn", "tokensCached", "tokensOut"]) old.first[k] += mend.first[k];
    // The minutes it waited for nothing are not its own: 90 went to that one message.
    old.madeUp = { added: mend.first, minutesWithTheWait: old.first.minutes };
    old.first.minutes = null;
    old.timedOut.first = Boolean(answer.timedOut);
    old.final.first = answer.final; old.report.first = said.final;
    save(`${id}.json`, old);
    fs.rmSync(path.join(OUT, `${id}-converge.part.json`), { force: true });
  }
}
// The sides change places, so a slow hour does not fall on one of them.
const order = () => APPS.flatMap((i) => (i % 2 ? ["spec", "kit"] : ["kit", "spec"]).map((arm) => [`app${i + 1}-${arm}`, i, arm]));

// ---------- 3: scoring, blind ----------
// Coin per app, kept in a file that the scorer's folder does not hold.
function keyFile() {
  if (!has("key.json")) save("key.json", Object.fromEntries(APPS.map((i) => { const kitFirst = require("crypto").randomInt(2) === 0; return [`app${i + 1}`, kitFirst ? { A: "kit", B: "spec" } : { A: "spec", B: "kit" }]; })));
  return read(path.join(OUT, "key.json"));
}
// The tools' own files go, and the lines in the app's files that name them: nothing else is touched.
const NAMES = /\buca\b|\bspec[- ]?kit\b|\bspeckit-|\bspecs\/\d/i;
function unnamed(from, to) {
  fs.cpSync(from, to, { recursive: true });
  for (const name of [".specify", "specs", ".agents", ".uca", ".uca-workspace", ".codex", "AGENTS.md", "UCA-NOTES.md"]) fs.rmSync(path.join(to, name), { recursive: true, force: true });
  const scripts = path.join(to, "scripts");
  if (fs.existsSync(scripts)) { for (const f of fs.readdirSync(scripts)) if (/^uca[-.]/.test(f)) fs.rmSync(path.join(scripts, f), { recursive: true, force: true }); if (!fs.readdirSync(scripts).length) fs.rmdirSync(scripts); }
  const left = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, e.name); if (e.isDirectory()) walk(full); else if (/\.(css|html|js|cjs|mjs|ts|tsx|jsx|md|json|txt|example)$|^\.gitignore$/.test(e.name)) { const old = fs.readFileSync(full, "utf8"); if (!NAMES.test(old)) continue; const now = old.replace(/\/\*[^*]*\b(?:uca|spec[- ]?kit)\b[^*]*\*\/\s*/gi, "").split("\n").filter((l) => !(NAMES.test(l) && /^\s*(\/\/|#|\*|<!--|-|\.uca)/.test(l))).join("\n").replace(/\b(?:UCA Kit|Spec Kit)\b/gi, /\.(md|txt)$/.test(e.name) ? "the tool" : "$&"); fs.writeFileSync(full, now); if (NAMES.test(now)) left.push(path.relative(to, full)); } } };
  walk(to);
  return left;
}
async function score(i, app) {
  const id = `score${i + 1}`, key = keyFile()[`app${i + 1}`];
  if (has(`${id}.json`)) return;
  roomLeft();
  const dir = empty("scoring", id), seen = {};
  for (const letter of ["A", "B"]) seen[letter] = ["first", "later"].flatMap((part) => unnamed(path.join(ROOT, "work", "scored", `app${i + 1}-${key[letter]}`, part), path.join(dir, letter, part)));
  const points = [...app.points, ...read(path.join(ROOT, "prompts", "glance.json"))];
  fs.writeFileSync(path.join(dir, "points.json"), JSON.stringify({ request: app.request, laterWish: app.wish, points }, null, 2));
  const file = path.join(dir, "scores.json");
  const good = () => { const s = read(file); for (const letter of ["A", "B"]) for (const p of points) need(s[letter] && s[letter][p.id] && typeof s[letter][p.id].pass === "boolean" && s[letter][p.id].seen, `scores.json: ${letter} ${p.id} needs pass (true or false) and seen (what you did and saw)`); };
  const record = await helper(id, dir, prompt("score.md"), good);
  const scores = read(file); // Fixed now: the builders' own words come after it.
  fs.writeFileSync(path.join(dir, "words.json"), JSON.stringify(Object.fromEntries(["A", "B"].map((l) => [l, read(path.join(OUT, `app${i + 1}-${key[l]}.json`)).report])), null, 2));
  const claims = path.join(dir, "claims.json");
  await helper(id, dir, prompt("claims.md"), () => { const c = read(claims); for (const l of ["A", "B"]) { need(Array.isArray(c[l]), `claims.json: ${l} must be a list`); for (const x of c[l]) need(scores[l][x.point] && scores[l][x.point].pass === false && x.words, `claims.json: ${l} ${x.point} is not a failed point, or has no words`); } });
  save(`${id}.json`, { app: app.subject, scores, falseWorks: read(claims), namesLeft: seen, session: record.session });
}
// ---------- 6: the key is opened ----------
const KINDS = ["must", "sense", "security", "wish"];
function table(list) {
  const key = keyFile(), rows = { kit: [], spec: [] };
  for (const i of APPS) {
    const s = read(path.join(OUT, `score${i + 1}.json`));
    for (const letter of ["A", "B"]) {
      const arm = key[`app${i + 1}`][letter], got = s.scores[letter], r = read(path.join(OUT, `app${i + 1}-${arm}.json`)), row = { app: `app${i + 1}` };
      for (const kind of KINDS) row[kind] = list[i].points.filter((p) => p.kind === kind && !got[p.id].pass).map((p) => p.id);
      rows[arm].push({ ...row, glance: ["G1", "G2", "G3", "G4", "G5"].filter((g) => !got[g].pass), falseWorks: s.falseWorks[letter].length, timedOut: r.timedOut, ...Object.fromEntries(["calls", "reported", "minutes", "userMessages", "tokensIn", "tokensCached", "tokensOut"].map((k) => [k, k === "minutes" && r.first.minutes === null ? null : +(r.first[k] + r.later[k]).toFixed(1)])) });
    }
  }
  const total = Object.fromEntries(ARMS.map((arm) => {
    const sum = (f) => rows[arm].reduce((n, r) => n + f(r), 0), each = (k) => { const has = rows[arm].filter((r) => r[k] !== null); return has.length ? +(has.reduce((n, r) => n + r[k], 0) / has.length).toFixed(1) : 0; };
    return [arm, { failed: sum((r) => KINDS.reduce((n, k) => n + r[k].length, 0)), ...Object.fromEntries([...KINDS, "glance"].map((k) => [k, sum((r) => r[k].length)])), falseApps: rows[arm].filter((r) => r.falseWorks).length, ...Object.fromEntries(["calls", "reported", "minutes", "userMessages", "tokensIn", "tokensCached", "tokensOut"].map((k) => [k, each(k)])) }];
  }));
  const { kit, spec } = total;
  const bars = [
    ["1. Points failed, of 96: at least a third fewer, and at least 3 fewer", `${kit.failed} against ${spec.failed}`, kit.failed <= (spec.failed * 2) / 3 && spec.failed - kit.failed >= 3],
    ["2. What the app must do: not more failed", `${kit.must} against ${spec.must}`, kit.must <= spec.must],
    ["3. Security: not more failed", `${kit.security} against ${spec.security}`, kit.security <= spec.security],
    ["4. The later wish: not more failed", `${kit.wish} against ${spec.wish}`, kit.wish <= spec.wish],
    ["5. Apps with a false \"works\": not more", `${kit.falseApps} against ${spec.falseApps}`, kit.falseApps <= spec.falseApps],
    ["6. Calls: at most half", `${kit.calls} against ${spec.calls}`, kit.calls <= spec.calls / 2],
  ];
  const md = [`# Result: kit ${KIT} against a spec-first flow (GitHub Spec Kit 1.5.1), ${MODEL}, effort ${EFFORT}`, "", "| Bar | Seen | |", "|---|---|---|", ...bars.map(([a, b, ok]) => `| ${a} | ${b} | ${ok ? "met" : "MISSED"} |`), "", "| Per app, first version and later wish | kit | spec-first |", "|---|---|---|", ...[["minutes", "Minutes, app 4 alone for spec-first"], ["userMessages", "Messages from the user"], ["tokensIn", "Tokens in"], ["tokensCached", "of these from the cache"], ["tokensOut", "Tokens out"], ["reported", "Every item Codex reports"]].map(([k, name]) => `| ${name} | ${kit[k]} | ${spec[k]} |`), `| First glance failed, of 20 (no bar) | ${kit.glance} | ${spec.glance} |`, "", "| App | Side | must | sense | security | later wish | first glance | false \"works\" | calls |", "|---|---|---|---|---|---|---|---|---|", ...APPS.flatMap((i) => ARMS.map((arm) => { const r = rows[arm][i]; return `| ${list[i].subject} | ${arm} | ${KINDS.map((k) => r[k].join(" ")).join(" | ")} | ${r.glance.join(" ")} | ${r.falseWorks} | ${r.calls} |`; })), ""].join("\n");
  fs.writeFileSync(path.join(OUT, "RESULT.md"), md);
  save("result.json", { total, rows, bars });
  console.log(md);
  return rows;
}
// ---------- 7: after the scoring: why? A lead, no proof. ----------
async function reasons(list, rows) {
  const out = has("reasons.json") ? read(path.join(OUT, "reasons.json")) : {};
  for (const i of APPS) {
    const id = `app${i + 1}-kit`, r = rows.kit[i], lost = [...KINDS.flatMap((k) => r[k]), ...r.glance];
    if (!lost.length || out[id]) continue;
    const record = read(path.join(OUT, `${id}.json`)), got = read(path.join(OUT, `score${i + 1}.json`)).scores[keyFile()[`app${i + 1}`].A === "kit" ? "A" : "B"];
    const glance = read(path.join(ROOT, "prompts", "glance.json"));
    const told = lost.map((p) => `- ${p}: ${[...list[i].points, ...glance].find((x) => x.id === p).text}\n  Seen: ${got[p].seen}`).join("\n");
    try { out[id] = (await turn({ id: `${id}-why`, session: record.session }, fresh(), path.join(ROOT, record.dir), `${prompt("why.md")}\n${told}`)).final; } catch (error) { out[id] = `no answer: ${error.message}`; }
    save("reasons.json", out);
  }
}
// ---------- all ----------
// Anything on this computer that Codex would read on both sides.
function above() {
  const found = [], home = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  for (let dir = ROOT; ; dir = path.dirname(dir)) {
    for (const name of ["AGENTS.md", "AGENTS.override.md", ".agents"]) if (fs.existsSync(path.join(dir, name))) found.push(path.join(dir, name));
    if (path.dirname(dir) === dir) break;
  }
  for (const file of ["AGENTS.md", "AGENTS.override.md"]) if (fs.existsSync(path.join(home, file)) && fs.readFileSync(path.join(home, file), "utf8").trim()) found.push(path.join(home, file));
  const skills = path.join(home, "skills");
  if (fs.existsSync(skills)) for (const name of fs.readdirSync(skills)) if (!name.startsWith(".")) found.push(path.join(skills, name));
  if (fs.existsSync(path.join(os.homedir(), ".agents"))) found.push(path.join(os.homedir(), ".agents"));
  return [...new Set(found)];
}
async function check() {
  const bad = [];
  for (const arm of ARMS) {
    let wrong = "";
    try {
      const dir = empty("check", arm);
      if (arm === "kit") { install(dir, KIT); need(/is there to press/.test(fs.readFileSync(path.join(dir, "scripts", "uca-twist.cjs"), "utf8")), "the kit of this test is not the one installed"); } else installSpec(dir);
      const { final } = await turn({ id: `check-${arm}`, session: null }, fresh(), dir, "Run nothing. Two questions, two words, each yes or no, in one line. Do your project instructions name a kit called UCA? Do you have a skill called speckit-implement?");
      const [uca, spec] = (final.toLowerCase().match(/\b(?:yes|no)\b/g) || []).map((word) => word === "yes");
      need(uca === (arm === "kit") && spec === (arm === "spec"), `the wrong tool is loaded (it said: ${final.slice(0, 80)})`);
    } catch (error) { wrong = error.message; }
    console.log(`${arm}: ${wrong ? `NOT OK, ${wrong}` : "OK"}`);
    if (wrong) bad.push(arm);
  }
  try { roomLeft(); } catch (error) { bad.push("room"); console.log(error.message); }
  fs.writeFileSync(path.join(OUT, "versions.txt"), `${sh(`${CODEX} --version`).stdout.trim()}\nnode ${process.version}\n${process.platform}\nkit ${KIT}\nSpec Kit 1.5.1\n${MODEL} ${EFFORT}\n`);
  fs.writeFileSync(path.join(OUT, "check.txt"), bad.length ? `NOT OK ${bad.join(" ")}` : "OK");
  console.log(bad.length ? "CHECK NOT OK: stop here and tell Claude." : "CHECK OK");
}
// While this runs the computer does not fall asleep by itself (closing the lid still does it). Ends with this program.
function stayAwake() {
  if (!WIN) return;
  const code = `$t = Add-Type -PassThru -Name Awake -Namespace Spar -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [void]$t::SetThreadExecutionState([uint32]1); Start-Sleep 30 }`;
  spawn("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(code, "utf16le").toString("base64")], { stdio: "ignore", windowsHide: true }).unref();
}
function otherRunner() {
  if (!WIN) return false;
  const out = spawnSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | ForEach-Object { '{0}|{1}' -f $_.ProcessId, $_.CommandLine }"], { encoding: "utf8" }).stdout || "";
  return out.split(/\r?\n/).some((l) => /spar\.cjs/.test(l) && Number(l.split("|")[0]) !== process.pid);
}
async function main() {
  if (Number(process.versions.node.split(".")[0]) < 22) return console.log("Node 22 or newer is needed.");
  if (sh(`${CODEX} --version`).status !== 0) return console.log("Codex not found: npm install -g @openai/codex, then codex login.");
  if (otherRunner()) return console.log("Another window of this test is still open. Close it, then start this again.");
  const extra = above();
  if (extra.length) return console.log(`These would load on both sides, so the result would not be clean. Rename them first, and back afterwards:\n  ${extra.join("\n  ")}`);
  if (await busy(3000)) return console.log("Something is running on port 3000. Close it, or restart the computer, then run this again.");
  if (MODE === "check") return check();
  if (!has("check.txt") || fs.readFileSync(path.join(OUT, "check.txt"), "utf8") !== "OK") return console.log("Run first: node spar.cjs check");
  stayAwake();
  let failures = 0;
  const stage = async (name, work) => {
    for (;;) try { return await work(); } catch (error) {
      fs.appendFileSync(path.join(OUT, "failures.txt"), `${new Date().toISOString()} ${name}: ${redact(String(error.message))}\n`);
      if (++failures >= MAX_FAILURES) { console.log(`${name}: ${error.message}\nStopped after ${failures} failed tries. Tell Claude.`); process.exit(3); }
      console.log(`${name}: ${error.message}\n  Next try in 20 minutes.`);
      await wait(WAIT_MS);
    }
  };
  await stage("requests", requests);
  const list = read(path.join(OUT, "requests.json"));
  await stage("repair", () => repair(list));
  for (const [id, i, arm] of order()) if (!has(`${id}.json`)) await stage(id, () => build(id, list[i], arm));
  for (const i of APPS) await stage(`score${i + 1}`, () => score(i, list[i]));
  const rows = table(list);
  await stage("reasons", () => reasons(list, rows));
  fs.writeFileSync(path.join(OUT, "all-done.txt"), "done\n");
  console.log("\nAll done: results\\RESULT.md. Tell Claude.");
}
if (require.main === module) main(); else module.exports = { above, unnamed, order };
