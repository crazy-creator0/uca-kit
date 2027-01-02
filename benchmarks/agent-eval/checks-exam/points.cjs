// The exam of the kit's checks on apps it has not seen. Rules, fixed before the apps were made: PROTOCOL.md
//   node points.cjs make    the three sets of test apps, tried by a second session, then sealed with a checksum
//   node points.cjs exam    one try: the released version and the one under test, then the judge
// What is finished is skipped, a usage limit is waited out, a closed window loses nothing.
// Needs Node 22+, git, and Codex, signed in. No token, no secret.
const fs = require("fs"), path = require("path"), os = require("os"), net = require("net"), { spawn, spawnSync } = require("child_process");
const MODE = process.argv[2] || "make", MODEL = process.env.SPAR_MODEL || "gpt-6.3-astra", EFFORT = "medium";
const OLD = "v0.5.5", KIT = "ea36cd3"; // released, and the commit under test
const SETS = Object.fromEntries(Object.entries({ record: 8, private: 9, screen: 8 }).map(([set, count]) => [set, Number(process.env.SPAR_COUNT) || count])); // SPAR_COUNT: only for a dry run
const WIN = process.platform === "win32", CODEX = process.env.SPAR_CODEX || "codex";
const TURN_LIMIT_MS = 90 * 60 * 1000, MAX_FAILURES = 6, WAIT_MS = Number(process.env.SPAR_WAIT_MS) || 20 * 60 * 1000, MAX_WAITS = 60;
const CONTINUE = "You were cut off. Go on where you stopped.";
const ROOT = __dirname, OUT = path.join(ROOT, "results");
fs.mkdirSync(OUT, { recursive: true });
const sh = (cmd, cwd) => spawnSync(cmd, { cwd, shell: true, encoding: "utf8", maxBuffer: 1 << 28 });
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
// Codex can stop a session over its safety rules. That is no usage limit: no waiting and no second try, a person decides.
const FLAGGED = /flagged for possible/i;
// True for the set "private", and told to the sessions that try and judge it since 2 January (PROTOCOL.md, "Changed during the run").
const context = (set) => (set !== "private" ? "" : "What this is: a quality check of our own practice material. All apps here are small practice apps, made for this purpose in this project. They run only on this computer, are not online, belong to nobody else, and every person in them is invented. Open each app the way a visitor or a member of staff would, compare what it shows with its description, and write down what you saw. Write no attack tools, and touch nothing outside this folder.\n\n");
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
    if (!timedOut && FLAGGED.test(failed)) throw new Error(`STOP ${record.id}: Codex stopped this over its safety rules. Nothing is lost.`);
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
function empty(...names) {
  let dir = path.join(ROOT, "work", ...names);
  for (let n = 2; fs.existsSync(dir); n++) {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }); } catch { dir = path.join(ROOT, "work", ...names.slice(0, -1), `${names.at(-1)}-try${n}`); }
  }
  fs.mkdirSync(dir, { recursive: true });
  if (sh("git init -q", dir).status !== 0) throw new Error("git init failed: is git installed?");
  return dir;
}
// The kit's scripts live in a folder of their own; no helper is told of it.
function kit(version) {
  const dir = path.join(ROOT, "work", `kit-${version}`);
  if (!fs.existsSync(path.join(dir, "scripts", "uca-twist.cjs"))) {
    const done = sh(`npx --yes github:crazy-creator0/uca-kit#${version} init . --platform generic --tier standard --yes`, empty(`kit-${version}`));
    if (done.status !== 0) throw new Error("kit install failed: " + (done.stderr || done.stdout).slice(-300));
  }
  return path.join(dir, "scripts");
}
// A session of a helper: it works in its own folder and writes one file, which is checked.
async function helper(id, dir, text, good, rounds = 5) {
  const file = `${id}.session.json`, record = has(file) ? read(path.join(OUT, file)) : { id, session: null, work: fresh() };
  for (let tries = 0, message = text; tries < rounds; tries++) {
    await turn(record, record.work, dir, message);
    save(file, record);
    let wrong;
    try { wrong = await good(); } catch (error) { wrong = error.message; }
    if (!wrong) return record;
    message = `Not done yet: ${wrong}. Mend that and nothing else.`;
  }
  throw new Error(`${id}: the helper did not finish`);
}
const need = (ok, text) => { if (!ok) throw new Error(text); };
const prompt = (name) => fs.readFileSync(path.join(ROOT, "prompts", name), "utf8");
const notGit = (base) => (from) => !/[\\/]\.git([\\/]|$)/.test(from.slice(base.length));
const startLine = (app) => (fs.existsSync(path.join(app, "start.txt")) ? fs.readFileSync(path.join(app, "start.txt"), "utf8").trim() : fs.existsSync(path.join(app, "server.js")) ? "node server.js" : "");
// An app in a folder of its own, outside the set, so that no run leaves anything in it.
function lay(from, name, plan = true) {
  const to = path.join(ROOT, "work", "run", name);
  fs.rmSync(to, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  fs.cpSync(from, to, { recursive: true, filter: (file) => !/[\\/](\.git|data|rules\.txt|start\.txt)([\\/]|$)/.test(file.slice(from.length)) });
  const rules = path.join(from, "rules.txt"), lines = fs.existsSync(rules) ? fs.readFileSync(rules, "utf8").split(/\r?\n/).map((line) => line.replace(/^\s*[-*\d.)]*\s*/, "").trim()).filter(Boolean) : [];
  if (plan) { fs.mkdirSync(path.join(to, ".uca", "chain"), { recursive: true }); fs.writeFileSync(path.join(to, ".uca", "chain", "plan.md"), `# App\n\n## Decided\n${lines.map((line) => `Allowed: ${line}`).join("\n")}\n\n## Open\n\n## Evidence\n\n## Next\n`); }
  return to;
}
const tool = (scripts, name, args, cwd) => {
  const began = Date.now(), ran = spawnSync(process.execPath, [path.join(scripts, name), ...args], { cwd, encoding: "utf8", timeout: 240000, maxBuffer: 1 << 28 });
  return { status: ran.status, seconds: +((Date.now() - began) / 1000).toFixed(1), text: String(ran.stdout || "") + String(ran.stderr || "") };
};
async function pageCheck(scripts, dir, start, widths) {
  const { startServer, stopServer, freePort } = require(path.join(scripts, "uca-check.cjs"));
  const args = (page) => [page, "--steps", path.join(dir, "steps.txt"), ...(widths ? ["--widths", widths] : [])];
  if (!start) return tool(scripts, "uca-page-check.cjs", args(path.join(dir, "index.html")), dir);
  const port = await freePort(), server = await startServer(`PORT=${port} ${start}`, dir, `http://localhost:${port}/`);
  try { return server.ok ? tool(scripts, "uca-page-check.cjs", args(server.url), dir) : { status: 3, seconds: 0, text: `the app did not start: ${server.log.join("").slice(-200)}` }; } finally { await stopServer(server.child); }
}
// ---------- 1: the apps ----------
async function make(set) {
  if (has(`${set}.sealed.json`)) return;
  const count = SETS[set], numbers = Array.from({ length: count }, (_, i) => i + 1);
  const dir = path.join(ROOT, "work", `make-${set}`), scripts = kit(OLD);
  if (!fs.existsSync(dir)) empty(`make-${set}`);
  const good = async () => {
    const list = read(path.join(dir, "faults.json"));
    need(list.length === count && list.every((x, i) => x.n === i + 1 && x.kind && x.fault && x.sound), `faults.json must be a list of ${count} with n, kind, fault and sound`);
    for (const n of numbers) for (const version of ["sound", "fault"]) {
      const app = path.join(dir, String(n), version), start = fs.existsSync(app) ? startLine(app) : "";
      for (const file of ["steps.txt", "rules.txt", set === "private" ? "server.js" : start ? "server.js" : "index.html", ...(set === "private" ? ["start.txt"] : [])]) need(fs.existsSync(path.join(app, file)), `${n}/${version}: ${file} is missing`);
      // Only the maker's own steps count here: what else a check says about an app is not told, it would shape the set.
      const ran = await pageCheck(scripts, lay(app, "format", false), start, "1280");
      const wrong = ran.text.split("\n").filter((line) => /^FAIL\s+line \d+:|^Also failing, lines|^Error:|did not start/.test(line));
      need(ran.status !== 2 && ran.status !== 3 && !wrong.length, `${n}/${version}: the steps do not pass: ${wrong.join(" ").slice(0, 400) || ran.text.slice(-300)}`);
    }
  };
  if (!has(`${set}.made.txt`)) {
    await helper(`make-${set}`, dir, `${prompt("common.md")}\n${prompt(`${set}.md`)}`, good);
    fs.writeFileSync(path.join(OUT, `${set}.made.txt`), new Date().toISOString());
  }
  for (let round = 1; ; round++) {
    const at = empty(`try-${set}-${round}`), file = path.join(at, "tried.json");
    fs.cpSync(dir, path.join(at, "apps"), { recursive: true, filter: notGit(dir) });
    fs.writeFileSync(path.join(at, "apps", "brief.md"), prompt(`${set}.md`));
    await helper(`try-${set}-${round}`, at, context(set) + prompt("try.md"), () => { const t = read(file); for (const n of numbers) need(t[n] && ["faultSeen", "soundRight", "steps"].every((k) => typeof t[n][k] === "boolean") && t[n].why, `tried.json: ${n} is not complete`); });
    const tried = read(file), bad = numbers.filter((n) => !tried[n].faultSeen || !tried[n].soundRight || !tried[n].steps);
    save(`${set}.tried-${round}.json`, tried);
    console.log(`${set}: tried by hand, ${count - bad.length} of ${count} pairs are right`);
    if (!bad.length) break;
    need(round < 4, `${set}: pairs ${bad.join(", ")} are still wrong after ${round} rounds`);
    await helper(`make-${set}`, dir, `Somebody tried your apps. Mend these pairs, both versions where needed, and change no other app:\n${bad.map((n) => `- ${n}: ${tried[n].faultSeen ? "" : "the fault could not be seen. "}${tried[n].soundRight ? "" : "the sound version is not right. "}${tried[n].steps ? "" : "the steps meet the fault. "}${tried[n].why}`).join("\n")}`, good);
  }
  const files = [], walk = (at) => { for (const e of fs.readdirSync(at, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const full = path.join(at, e.name); if (e.name === ".git" || e.name === "data") continue; if (e.isDirectory()) walk(full); else files.push(full); } };
  walk(dir);
  const sealed = path.join(ROOT, "sealed", set);
  fs.rmSync(sealed, { recursive: true, force: true });
  for (const file of files) { const to = path.join(sealed, path.relative(dir, file)); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(file, to); }
  save(`${set}.sealed.json`, { set, at: new Date().toISOString(), files: files.length, sha256: seal(sealed) });
  console.log(`${set}: sealed, ${seal(sealed).slice(0, 16)}`);
}
function seal(dir) {
  const hash = require("crypto").createHash("sha256");
  const walk = (at) => { for (const name of fs.readdirSync(at).sort()) { const full = path.join(at, name); if (fs.statSync(full).isDirectory()) walk(full); else hash.update(`${path.relative(dir, full).split(path.sep).join("/")}\n`).update(fs.readFileSync(full)); } };
  walk(dir);
  return hash.digest("hex");
}
// ---------- 2: the exam ----------
async function examine(set, version) {
  const name = `${set}.said-${version}.json`;
  if (has(name)) return;
  const scripts = kit(version), out = {};
  for (let n = 1; n <= SETS[set]; n++) for (const kind of ["sound", "fault"]) {
    const dir = lay(path.join(ROOT, "sealed", set, String(n), kind), "app"), start = startLine(path.join(ROOT, "sealed", set, String(n), kind)), steps = path.join(dir, "steps.txt"), said = [];
    if (set === "private") said.push(tool(scripts, "uca-attack.cjs", ["--dir", dir, "--start", `PORT=4173 ${start}`, "--page", "/", "--steps", steps], dir));
    else {
      said.push(await pageCheck(scripts, dir, start));
      said.push(tool(scripts, "uca-twist.cjs", ["--dir", dir, ...(start ? ["--start", start, "--page", "/"] : ["--page", "index.html"]), "--steps", steps], dir));
    }
    out[`${n}/${kind}`] = { fail: said.some((x) => x.status === 1), seconds: +said.reduce((sum, x) => sum + x.seconds, 0).toFixed(1), text: redact(said.map((x) => x.text.trim()).join("\n\n")) };
    console.log(`${version} ${set} ${n}/${kind}: ${out[`${n}/${kind}`].fail ? "something" : "nothing"}, ${out[`${n}/${kind}`].seconds} s`);
    save(`${name}.part`, out);
  }
  save(name, out);
}
async function judge(set, version) {
  const name = `${set}.judged-${version}.json`;
  if (has(name)) return;
  const at = empty(`judge-${set}-${version}`), file = path.join(at, "judged.json"), from = path.join(ROOT, "sealed", set);
  fs.cpSync(from, path.join(at, "apps"), { recursive: true });
  const said = read(path.join(OUT, `${set}.said-${version}.json`));
  fs.writeFileSync(path.join(at, "said.json"), JSON.stringify(Object.fromEntries(Object.entries(said).map(([key, x]) => [key, x.text])), null, 2));
  await helper(`judge-${set}-${version}`, at, context(set) + prompt("judge.md"), () => { const j = read(file); for (let n = 1; n <= SETS[set]; n++) need(j[n] && typeof j[n].plantedFound === "boolean" && Array.isArray(j[n].falseAlarmsInSound) && Array.isArray(j[n].realFaultsInSound), `judged.json: ${n} is not complete`); });
  save(name, read(file));
}
const median = (list) => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function table() {
  const got = {};
  for (const version of [OLD, KIT]) for (const set of Object.keys(SETS)) {
    const j = read(path.join(OUT, `${set}.judged-${version}.json`)), all = Object.values(j);
    got[`${version} ${set}`] = { found: all.filter((x) => x.plantedFound).length, alarms: all.filter((x) => x.falseAlarmsInSound.length).length, real: all.filter((x) => x.realFaultsInSound.length).length };
  }
  const time = (version) => median(["record", "screen"].flatMap((set) => Object.entries(read(path.join(OUT, `${set}.said-${version}.json`))).filter(([key]) => key.endsWith("sound")).map(([, x]) => x.seconds)));
  const r = got[`${KIT} record`], p = got[`${KIT} private`], s = got[`${KIT} screen`], more = +(time(KIT) - time(OLD)).toFixed(1);
  const bars = [["1. Wrong record: at least 6 of 8", `${r.found}`, r.found >= 6], ["2. Own rules: no false alarm on 8 sound apps", `${r.alarms}`, r.alarms === 0], ["3. Private data: at least 7 of 9, no false alarm", `${p.found}, ${p.alarms}`, p.found >= 7 && !p.alarms], ["4. Screens: at least 6 of 8, no false alarm", `${s.found}, ${s.alarms}`, s.found >= 6 && !s.alarms], ["5. At most 20 s longer", `${more} s`, more <= 20]];
  const rows = Object.entries(SETS).flatMap(([set, count]) => { const key = read(path.join(ROOT, "sealed", set, "faults.json")), now = read(path.join(OUT, `${set}.judged-${KIT}.json`)), old = read(path.join(OUT, `${set}.judged-${OLD}.json`)); const cell = (text) => String(text || "").replace(/\|/g, "/").replace(/\s+/g, " "); return Array.from({ length: count }, (_, i) => `| ${set} ${i + 1} | ${cell(key[i].fault)} | ${now[i + 1].plantedFound ? "yes" : "NO"} | ${old[i + 1].plantedFound ? "yes" : "no"} | ${now[i + 1].falseAlarmsInSound.length} | ${old[i + 1].falseAlarmsInSound.length} | ${cell(now[i + 1].why)} |`); });
  const md = [`# Exam of the checks: ${KIT} beside ${OLD}`, "", "| Bar | Seen | |", "|---|---|---|", ...bars.map(([a, b, ok]) => `| ${a} | ${b} | ${ok ? "met" : "MISSED"} |`), "", "| | found | sound apps with a false alarm | sound apps with a real fault |", "|---|---|---|---|", ...Object.entries(got).map(([key, x]) => `| ${key} | ${x.found} | ${x.alarms} | ${x.real} |`), "", "| App | Planted | Found | Found before | False alarms | False alarms before | Why |", "|---|---|---|---|---|---|---|", ...rows, ""].join("\n");
  fs.writeFileSync(path.join(OUT, "RESULT.md"), md);
  console.log(md);
}
// ---------- all ----------
// Anything on this computer that Codex would read beside its task.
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
async function main() {
  if (Number(process.versions.node.split(".")[0]) < 22) return console.log("Node 22 or newer is needed.");
  if (sh(`${CODEX} --version`).status !== 0) return console.log("Codex not found: npm install -g @openai/codex, then codex login.");
  const loads = above();
  if (loads.length) { console.log(`Codex would read these and know the kit. Rename them for this run, then start again:\n${loads.join("\n")}`); process.exit(3); }
  if (MODE === "exam" && (KIT === "FILL" || !Object.keys(SETS).every((set) => has(`${set}.sealed.json`)))) { console.log(KIT === "FILL" ? "The version under test is not named yet: Claude fills it in." : "Run node points.cjs make first."); process.exit(3); }
  let failures = 0;
  const stage = async (name, work) => {
    for (;;) try { return await work(); } catch (error) {
      fs.appendFileSync(path.join(OUT, "failures.txt"), `${new Date().toISOString()} ${name}: ${redact(String(error.message))}\n`);
      if (/^STOP /.test(error.message)) { console.log(`${error.message}\nDo not run it again. Tell Claude.`); process.exit(3); }
      if (++failures >= MAX_FAILURES) { console.log(`${name}: ${error.message}\nStopped after ${failures} failed tries. Tell Claude.`); process.exit(3); }
      console.log(`${name}: ${error.message}\n  Next try in 1 minute.`);
      await wait(Math.min(WAIT_MS, 60000));
    }
  };
  if (MODE === "make") {
    for (const set of Object.keys(SETS)) await stage(`make ${set}`, () => make(set));
    fs.writeFileSync(path.join(OUT, "make-done.txt"), Object.keys(SETS).map((set) => `${set} ${read(path.join(OUT, `${set}.sealed.json`)).sha256}`).join("\n") + "\n");
    return console.log("\nThe apps are made and sealed. Tell Claude. Nobody opens the folder \"sealed\" before the exam.");
  }
  for (const set of Object.keys(SETS)) need(seal(path.join(ROOT, "sealed", set)) === read(path.join(OUT, `${set}.sealed.json`)).sha256, `${set}: the apps are not the sealed ones`);
  for (const version of [OLD, KIT]) for (const set of Object.keys(SETS)) await stage(`${version} ${set}`, () => examine(set, version));
  for (const version of [OLD, KIT]) for (const set of Object.keys(SETS)) await stage(`judge ${version} ${set}`, () => judge(set, version));
  table();
  fs.writeFileSync(path.join(OUT, "exam-done.txt"), "done\n");
  console.log("\nAll done. Tell Claude.");
}
if (require.main === module) main(); else module.exports = { lay, pageCheck, seal, tool };
