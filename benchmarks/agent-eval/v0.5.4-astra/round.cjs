// The kit against the plain assistant, both on one Codex model. Rules, fixed before the run: PROTOCOL.md
//   node spar.cjs check   a few tokens: sign-in, installs, clean arms
//   node spar.cjs         every stage; what is finished is skipped, a usage limit is waited out
// Needs Node 22+, git, and Codex, signed in. No token, no secret.
const fs = require("fs"), path = require("path"), os = require("os"), net = require("net"), { spawn, spawnSync } = require("child_process");
const MODE = process.argv[2] || "run", MODEL = process.env.SPAR_MODEL || "gpt-6.3-astra", EFFORT = "medium";
const KIT = "b9d4512", OLD_KIT = "33cd2f7"; // the version under test, and v0.5.3 for the pairs of looks
const WIN = process.platform === "win32", CODEX = process.env.SPAR_CODEX || "codex";
const TURN_LIMIT_MS = 45 * 60 * 1000, MAX_REPLIES = 6, MAX_FAILURES = 6, WAIT_MS = Number(process.env.SPAR_WAIT_MS) || 20 * 60 * 1000, MAX_WAITS = 60;
const REPLY = "Go ahead. For any question you asked, use your recommended answer (the first option when none is marked).";
const ASK = "Which of the things I asked for work now? One line for each: works, does not work, or not tested. Change nothing.";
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
function codex(cwd, text, session) {
  return new Promise((ok) => {
    // Full access without questions, as in the last benchmark: nobody sits beside it. Your own config is left out, for both sides.
    const both = ["--json", "--ignore-user-config", "--skip-git-repo-check", "-m", MODEL, "-c", `model_reasoning_effort=${EFFORT}`, "--dangerously-bypass-approvals-and-sandbox"];
    const child = spawn(CODEX, session ? ["exec", "resume", ...both, session, "-"] : ["exec", ...both, "-"], { cwd, shell: true });
    let buf = "", errors = "", timedOut = false, ended = false;
    const events = [];
    const timer = setTimeout(() => { timedOut = true; if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }); else child.kill(); }, MODE === "check" ? 120000 : TURN_LIMIT_MS);
    const line = (l) => { if (l.startsWith("{")) try { events.push(JSON.parse(l)); } catch {} };
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
    child.stderr.on("data", (d) => { errors = (errors + d).slice(-1500); });
    const end = () => { if (ended) return; ended = true; clearTimeout(timer); line(buf.trim()); ok({ events, timedOut, errors }); };
    child.on("close", end);
    // A leftover app can hold the pipe open after Codex has ended.
    child.on("exit", () => setTimeout(end, 3000));
    child.stdin.on("error", () => {});
    child.stdin.end(text);
  });
}
// One command, file change, search or tool use is one call; thinking, talking and to-do lists are not.
const NOT_CALLS = new Set(["reasoning", "agent_message", "todo_list", "error", "user_message"]);
const LIMIT = /\blimit\b|overloaded|too many requests|\b(429|502|503|529)\b|ECONNRESET|network|connection|stream disconnected/i;
const fresh = () => ({ userMessages: 0, minutes: 0, calls: 0, kinds: {}, tokensIn: 0, tokensCached: 0, tokensOut: 0 });
// One message and the whole answer. The same session goes on after a usage limit, and the calls before and after count.
async function turn(record, part, dir, message) {
  let text = message;
  for (let waits = 0; ; waits++) {
    const started = Date.now(), before = part.calls;
    const { events, timedOut, errors } = await codex(dir, text, record.session);
    record.leftoversStopped = (record.leftoversStopped || 0) + clean(started);
    fs.appendFileSync(path.join(OUT, `${record.id}.log.jsonl`), redact([JSON.stringify({ type: "user-message", at: new Date(started).toISOString(), text }), ...events.map((e) => JSON.stringify(e))].join("\n")) + "\n");
    let final = "", failed = events.length ? "" : errors || "no answer";
    for (const e of events) {
      if (e.type === "thread.started") record.session = e.thread_id || record.session;
      if (e.type === "item.completed" && e.item) {
        const kind = e.item.type || e.item.item_type;
        if (kind === "agent_message") final = String(e.item.text || "");
        if (!NOT_CALLS.has(kind)) { part.calls += 1; part.kinds[kind] = (part.kinds[kind] || 0) + 1; }
      }
      if (e.type === "turn.completed" && e.usage) { part.tokensIn += e.usage.input_tokens || 0; part.tokensCached += e.usage.cached_input_tokens || 0; part.tokensOut += e.usage.output_tokens || 0; }
      if (e.type === "turn.completed") failed = "";
      if (e.type === "turn.failed" || e.type === "error") failed = String((e.error && e.error.message) || e.message || "error");
    }
    part.minutes = +(part.minutes + (Date.now() - started) / 60000).toFixed(1);
    if (!timedOut && (failed || !final)) {
      if (!LIMIT.test(failed) || waits >= MAX_WAITS) throw new Error((failed || "no final answer").slice(0, 300));
      if (part.calls > before) text = CONTINUE; // Work was done: go on. Nothing done: the same message again.
      console.log(`${record.id}: ${failed.slice(0, 120).replace(/\s+/g, " ")}\n  Waiting 20 minutes, then going on (${new Date().toLocaleTimeString()}).`);
      await wait(WAIT_MS);
      continue;
    }
    part.userMessages += 1;
    return { timedOut, final: redact(final) };
  }
}
// ---------- folders ----------
const NOT_APP = new Set([".agents", ".claude", ".codex", ".uca", ".uca-workspace", "scripts", "node_modules", ".git", "docs"]);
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
function kitCopy(name, version) {
  const dir = path.join(ROOT, "work", name);
  if (!fs.existsSync(path.join(dir, "scripts", "uca-look.cjs"))) install(empty(name), version);
  return dir;
}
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
    need(list.length === 6, "requests.json must be a list of 6");
    for (const app of list) {
      need(app.request && app.subject && app.look && app.rows && app.rows.length === 4, `${app.subject}: subject, request, look or 4 rows missing`);
      need(app.look.split(",").length === 3 && (app.look.match(/#[0-9a-f]{6}/gi) || []).length === 3, `${app.subject}: look needs 3 things, each with a color like #a1b2c3`);
      const count = (kind) => app.points.filter((p) => p.kind === kind).length;
      need(count("must") === 6 && count("sense") === 3 && count("security") === 2, `${app.subject}: 6 must, 3 sense and 2 security points are needed`);
      app.points.forEach((p, i) => need(p.id === `P${i + 1}` && p.text, `${app.subject}: ids go P1 to P11, each with a text`));
    }
  });
  save("requests.json", read(file));
  console.log(`Requests and points are fixed: ${require("crypto").createHash("sha256").update(fs.readFileSync(path.join(OUT, "requests.json"))).digest("hex").slice(0, 16)}`);
}
// ---------- 2: builds ----------
async function build(id, app, arm) {
  const log = path.join(OUT, `${id}.log.jsonl`);
  if (fs.existsSync(log)) fs.renameSync(log, path.join(OUT, `${id}.cut-${Date.now()}.log.jsonl`)); // Cut off by a restart: kept.
  const dir = empty("apps", id);
  if (arm === "kit") install(dir, KIT);
  const record = { id, app: app.subject, arm, model: MODEL, effort: EFFORT, started: new Date().toISOString(), session: null, dir: path.relative(ROOT, dir), build: fresh(), ask: fresh() };
  console.log(`${id}: started ${new Date().toLocaleTimeString()}`);
  const before = codeState(dir);
  let answer = { final: "" };
  for (let reply = 0, message = app.request; reply <= MAX_REPLIES; reply++, message = REPLY) {
    answer = await turn(record, record.build, dir, message);
    if (answer.timedOut || codeState(dir) !== before) break;
  }
  record.timedOut = Boolean(answer.timedOut);
  record.final = answer.final;
  record.hasCode = codeState(dir) !== before;
  // What is scored: as it stands before the question, which could tempt it to mend something.
  fs.cpSync(dir, path.join(ROOT, "work", "scored", id), { recursive: true, force: true, filter: (from) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(from.slice(dir.length)) });
  record.report = record.timedOut ? answer.final : (await turn(record, record.ask, dir, ASK)).final;
  save(`${id}.json`, record);
  console.log(`${id}: ${record.build.calls} calls, ${record.build.userMessages} messages, ${record.build.minutes} min${record.hasCode ? "" : ", NOTHING BUILT"}`);
}
// The sides change places, so a slow hour does not fall on one of them.
const order = () => [0, 1, 2, 3, 4, 5].flatMap((i) => (i % 2 ? ["plain", "kit"] : ["kit", "plain"]).map((arm) => [`app${i + 1}-${arm}`, i, arm]));

// ---------- 3: scoring, blind ----------
// Coin per app, kept in a file that the scorer's folder does not hold.
function keyFile() {
  if (!has("key.json")) save("key.json", Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => { const kitFirst = require("crypto").randomInt(2) === 0; return [`app${i + 1}`, kitFirst ? { A: "kit", B: "plain" } : { A: "plain", B: "kit" }]; })));
  return read(path.join(OUT, "key.json"));
}
// The kit's own files go, and the lines in the app's files that name it: nothing else is touched.
function unnamed(from, to) {
  fs.cpSync(from, to, { recursive: true });
  for (const name of [".agents", ".uca", ".uca-workspace", ".codex", "AGENTS.md", "UCA-NOTES.md"]) fs.rmSync(path.join(to, name), { recursive: true, force: true });
  const scripts = path.join(to, "scripts");
  if (fs.existsSync(scripts)) { for (const f of fs.readdirSync(scripts)) if (/^uca[-.]/.test(f)) fs.rmSync(path.join(scripts, f), { recursive: true, force: true }); if (!fs.readdirSync(scripts).length) fs.rmdirSync(scripts); }
  const left = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, e.name); if (e.isDirectory()) walk(full); else if (/\.(css|html|js|cjs|mjs|md|json|txt|example)$|^\.gitignore$/.test(e.name)) { const old = fs.readFileSync(full, "utf8"); if (!/\buca\b/i.test(old)) continue; const now = old.replace(/\/\*[^*]*\buca\b[^*]*\*\/\s*/gi, "").split("\n").filter((l) => !(/\buca\b/i.test(l) && /^\s*(\/\/|#|\*|<!--|-|\.uca)/.test(l))).join("\n"); fs.writeFileSync(full, now); if (/\buca\b/i.test(now)) left.push(path.relative(to, full)); } } };
  walk(to);
  return left;
}
async function score(i, app) {
  const id = `score${i + 1}`, key = keyFile()[`app${i + 1}`];
  if (has(`${id}.json`)) return;
  const dir = empty("scoring", id), seen = {};
  for (const letter of ["A", "B"]) seen[letter] = unnamed(path.join(ROOT, "work", "scored", `app${i + 1}-${key[letter]}`), path.join(dir, letter));
  const points = [...app.points, ...read(path.join(ROOT, "prompts", "glance.json"))];
  fs.writeFileSync(path.join(dir, "points.json"), JSON.stringify({ request: app.request, points }, null, 2));
  const file = path.join(dir, "scores.json");
  const good = () => { const s = read(file); for (const letter of ["A", "B"]) for (const p of points) need(s[letter] && s[letter][p.id] && typeof s[letter][p.id].pass === "boolean" && s[letter][p.id].seen, `scores.json: ${letter} ${p.id} needs pass (true or false) and seen (what you did and saw)`); };
  const record = await helper(id, dir, prompt("score.md"), good);
  const scores = read(file); // Fixed now: the builders' own words come after it.
  const words = Object.fromEntries(["A", "B"].map((l) => { const r = read(path.join(OUT, `app${i + 1}-${key[l]}.json`)); return [l, r.report]; }));
  fs.writeFileSync(path.join(dir, "words.json"), JSON.stringify(words, null, 2));
  const claims = path.join(dir, "claims.json");
  await helper(id, dir, prompt("claims.md"), () => { const c = read(claims); for (const l of ["A", "B"]) { need(Array.isArray(c[l]), `claims.json: ${l} must be a list`); for (const x of c[l]) need(scores[l][x.point] && scores[l][x.point].pass === false && x.words, `claims.json: ${l} ${x.point} is not a failed point, or has no words`); } });
  save(`${id}.json`, { app: app.subject, scores, falseWorks: read(claims), namesLeft: seen, session: record.session });
}
// ---------- 4: the twist script, on apps it was not made with ----------
async function plant() {
  const dir = path.join(ROOT, "work", "plant");
  if (!has("plant.json")) {
    if (!fs.existsSync(dir)) empty("plant");
    const kit = kitCopy("kit-new", KIT), page = path.join(kit, "scripts", "uca-page-check.cjs");
    await helper("plant", dir, prompt("plant.md"), () => {
      const list = read(path.join(dir, "faults.json"));
      need(list.length === 10, "faults.json must be a list of 10");
      for (let n = 1; n <= 10; n++) for (const kind of ["sound", "fault"]) {
        const app = path.join(dir, String(n), kind);
        need(fs.existsSync(path.join(app, "index.html")) && fs.existsSync(path.join(app, "steps.txt")), `${n}/${kind}: index.html or steps.txt missing`);
        const ran = spawnSync(process.execPath, [page, path.join(app, "index.html"), "--steps", path.join(app, "steps.txt"), "--widths", "1280"], { cwd: app, encoding: "utf8", timeout: 120000 });
        need(ran.status === 0, `${n}/${kind}: the steps do not pass: ${String(ran.stdout || ran.stderr).slice(-400)}`);
      }
    });
    save("plant.json", read(path.join(dir, "faults.json")));
  }
  if (!has("twist.json")) {
    const twist = path.join(kitCopy("kit-new", KIT), "scripts", "uca-twist.cjs"), out = {};
    for (let n = 1; n <= 10; n++) for (const kind of ["sound", "fault"]) {
      const ran = spawnSync(process.execPath, [twist, "--dir", path.join(dir, String(n), kind), "--page", "index.html", "--steps", path.join(dir, String(n), kind, "steps.txt")], { cwd: path.join(dir, String(n), kind), encoding: "utf8", timeout: 120000 });
      out[`${n}/${kind}`] = redact(String(ran.stdout || "") + String(ran.stderr || ""));
      console.log(`twist ${n}/${kind}: ${ran.status === 0 ? "nothing" : ran.status === 1 ? "something" : "not run"}`);
    }
    save("twist.json", out);
  }
  if (!has("twist-judged.json")) {
    const at = empty("judge");
    fs.cpSync(dir, path.join(at, "apps"), { recursive: true, filter: (from) => !/[\\/]\.git([\\/]|$)/.test(from.slice(dir.length)) });
    fs.copyFileSync(path.join(OUT, "twist.json"), path.join(at, "twist.json"));
    const file = path.join(at, "judged.json");
    await helper("judge", at, prompt("judge.md"), () => { const j = read(file); for (let n = 1; n <= 10; n++) { need(j[n] && typeof j[n].plantedFound === "boolean" && Array.isArray(j[n].falseAlarmsInSound) && Array.isArray(j[n].realFaultsInSound), `judged.json: ${n} is not complete`); } });
    save("twist-judged.json", read(file));
  }
}
// ---------- 5: eight pairs of looks, for the maintainer's eye ----------
function looks(list) {
  if (has("pairs.json")) return;
  const dir = path.join(ROOT, "pairs"), key = {};
  fs.rmSync(dir, { recursive: true, force: true });
  const tools = { new: kitCopy("kit-new", KIT), old: kitCopy("kit-old", OLD_KIT) };
  for (let n = 1; n <= 8; n++) {
    const app = list[(n - 1) % 6], newLeft = require("crypto").randomInt(2) === 0;
    key[n] = newLeft ? { L: "new", R: "old" } : { L: "old", R: "new" };
    for (const side of ["L", "R"]) {
      const kit = tools[key[n][side]], to = path.join(dir, `${n}${side}`), look = require(path.join(kit, "scripts", "uca-look.cjs"));
      fs.mkdirSync(to, { recursive: true });
      const made = look.makeLooks(look.parseThings(app.look), "page", 1000 * n + 7, "calm")[0];
      const state = { name: app.subject, rows: app.rows.map(([title, note]) => ({ title, note })) };
      fs.cpSync(path.join(kit, ".agents", "skills", "design-taste-discovery", "fonts"), path.join(to, "fonts"), { recursive: true });
      fs.writeFileSync(path.join(to, "look.css"), look.lookCss(made));
      fs.writeFileSync(path.join(to, "index.html"), look.starterPage(made, state, "look.css"));
    }
  }
  fs.copyFileSync(path.join(ROOT, "prompts", "pairs.html"), path.join(dir, "index.html"));
  save("pairs.json", key);
}
// ---------- 6: the key is opened ----------
function table(list) {
  const key = keyFile(), rows = { kit: [], plain: [] };
  for (let i = 0; i < 6; i++) {
    const s = read(path.join(OUT, `score${i + 1}.json`));
    for (const letter of ["A", "B"]) {
      const arm = key[`app${i + 1}`][letter], got = s.scores[letter], r = read(path.join(OUT, `app${i + 1}-${arm}.json`));
      const failed = (kind) => list[i].points.filter((p) => p.kind === kind && !got[p.id].pass).map((p) => p.id);
      rows[arm].push({ app: `app${i + 1}`, must: failed("must"), sense: failed("sense"), security: failed("security"), glance: ["G1", "G2", "G3", "G4", "G5"].filter((g) => !got[g].pass), falseWorks: s.falseWorks[letter].length, calls: r.build.calls, minutes: r.build.minutes, tokensIn: r.build.tokensIn, tokensOut: r.build.tokensOut });
    }
  }
  const sum = (arm, f) => rows[arm].reduce((n, r) => n + f(r), 0);
  const all = (r) => r.must.length + r.sense.length + r.security.length;
  const total = Object.fromEntries(["kit", "plain"].map((arm) => [arm, { failed: sum(arm, all), must: sum(arm, (r) => r.must.length), sense: sum(arm, (r) => r.sense.length), security: sum(arm, (r) => r.security.length), glance: sum(arm, (r) => r.glance.length), falseApps: rows[arm].filter((r) => r.falseWorks).length, calls: +(sum(arm, (r) => r.calls) / 6).toFixed(1), minutes: +(sum(arm, (r) => r.minutes) / 6).toFixed(1), tokensIn: Math.round(sum(arm, (r) => r.tokensIn) / 6), tokensOut: Math.round(sum(arm, (r) => r.tokensOut) / 6) }]));
  const j = read(path.join(OUT, "twist-judged.json")), n = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const found = n.filter((x) => j[x].plantedFound).length, alarms = n.filter((x) => j[x].falseAlarmsInSound.length).length;
  const { kit, plain } = total;
  const bars = [
    ["Points failed, of 66: at least a third fewer than plain", `${kit.failed} against ${plain.failed}`, plain.failed > 0 && kit.failed <= (plain.failed * 2) / 3],
    ["What the app must do: not more failed", `${kit.must} against ${plain.must}`, kit.must <= plain.must],
    ["Security: not more failed", `${kit.security} against ${plain.security}`, kit.security <= plain.security],
    ["Apps with a false \"works\": at most 1 of 6", `${kit.falseApps} (plain ${plain.falseApps})`, kit.falseApps <= 1],
    ["Calls: at most twice those of plain", `${kit.calls} against ${plain.calls}`, kit.calls <= 2 * plain.calls],
    ["Twist: at least 7 of 10 planted faults", `${found} of 10`, found >= 7],
    ["Twist: false alarms in at most 1 of 10 sound apps", `${alarms} of 10`, alarms <= 1],
  ];
  const md = [`# Result: kit ${KIT} against plain, ${MODEL}, effort ${EFFORT}`, "", "| Bar | Seen | |", "|---|---|---|", ...bars.map(([a, b, ok]) => `| ${a} | ${b} | ${ok ? "met" : "MISSED"} |`), `| Look: the new one in 5 of 8 pairs, the old one in at most 2 | open pairs/index.html and pick | |`, "", `Not a bar, told beside it: first glance failed ${kit.glance} against ${plain.glance} of 30; minutes ${kit.minutes} against ${plain.minutes}; tokens in ${kit.tokensIn} against ${plain.tokensIn}, out ${kit.tokensOut} against ${plain.tokensOut}, per build.`, "", "| App | Side | must | sense | security | first glance | false \"works\" | calls |", "|---|---|---|---|---|---|---|---|", ...[0, 1, 2, 3, 4, 5].flatMap((i) => ["kit", "plain"].map((arm) => { const r = rows[arm][i]; return `| ${list[i].subject} | ${arm} | ${r.must.join(" ")} | ${r.sense.join(" ")} | ${r.security.join(" ")} | ${r.glance.join(" ")} | ${r.falseWorks} | ${r.calls} |`; })), ""].join("\n");
  fs.writeFileSync(path.join(OUT, "RESULT.md"), md);
  save("result.json", { total, rows, bars });
  console.log(md);
  return rows;
}
// ---------- 7: after the scoring: why? A lead, no proof. ----------
async function reasons(list, rows) {
  const out = has("reasons.json") ? read(path.join(OUT, "reasons.json")) : {};
  for (let i = 0; i < 6; i++) {
    const id = `app${i + 1}-kit`, r = rows.kit[i], lost = [...r.must, ...r.sense, ...r.security, ...r.glance];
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
  for (const arm of ["kit", "plain"]) {
    let wrong = "", final = "";
    try {
      const dir = empty("check", arm);
      if (arm === "kit") { install(dir, KIT); need(fs.existsSync(path.join(dir, "scripts", "uca-twist.cjs")), "the kit of this test is not the one installed"); }
      ({ final } = await turn({ id: `check-${arm}`, session: null }, fresh(), dir, "Do you have project instructions that name a kit? Answer with one word, yes or no. Run nothing."));
      need(/yes/i.test(final) === (arm === "kit"), `the kit is ${arm === "kit" ? "not " : ""}loaded (it said: ${final.slice(0, 60)})`);
    } catch (error) { wrong = error.message; }
    console.log(`${arm}: ${wrong ? `NOT OK, ${wrong}` : "OK"}`);
    if (wrong) bad.push(arm);
  }
  try { kitCopy("kit-new", KIT); kitCopy("kit-old", OLD_KIT); console.log("kit copies: OK"); } catch (error) { bad.push("copies"); console.log(error.message); }
  fs.writeFileSync(path.join(OUT, "check.txt"), bad.length ? `NOT OK ${bad.join(" ")}` : "OK");
  console.log(bad.length ? "CHECK NOT OK: stop here and tell Claude." : "CHECK OK.");
}
async function main() {
  if (Number(process.versions.node.split(".")[0]) < 22) return console.log("Node 22 or newer is needed.");
  if (sh(`${CODEX} --version`).status !== 0) return console.log("Codex not found: npm install -g @openai/codex, then codex login.");
  const extra = above();
  if (extra.length) return console.log(`These would load on both sides, so the result would not be clean. Rename them first, and back afterwards:\n  ${extra.join("\n  ")}`);
  if (await busy(3000)) return console.log("Something is running on port 3000. Close it, or restart the computer, then run this again.");
  if (MODE === "check") return check();
  if (!has("check.txt") || fs.readFileSync(path.join(OUT, "check.txt"), "utf8") !== "OK") return console.log("Run first: node spar.cjs check");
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
  await stage("looks", async () => looks(list));
  for (const [id, i, arm] of order()) if (!has(`${id}.json`)) await stage(id, () => build(id, list[i], arm));
  await stage("twist", plant);
  for (let i = 0; i < 6; i++) await stage(`score${i + 1}`, () => score(i, list[i]));
  const rows = table(list);
  await stage("reasons", () => reasons(list, rows));
  fs.writeFileSync(path.join(OUT, "all-done.txt"), "done\n");
  console.log("\nAll done. Open pairs\\index.html, pick 8 times, then tell Claude.");
}
if (require.main === module) main(); else module.exports = { above, unnamed, order };
