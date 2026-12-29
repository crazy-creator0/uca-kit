// Three ways of working, one model: the kit, a common spec-first flow, plain Claude Code. Rules: PROTOCOL.md
//   node bench.cjs check     almost no tokens: installs, clean arms, leftover cleanup
//   node bench.cjs           27 builds. Finished ones are skipped, a usage limit is waited out.
//   node bench.cjs bundle    one file with every app and log, for the scoring
// Needs Node 22+, git, and Claude Code, signed in. No token, no secret.
const fs = require("fs"), path = require("path"), os = require("os"), net = require("net"), { spawn, spawnSync } = require("child_process");
const MODE = process.argv[2] || "run", MODEL = "haiku", RUNS = 3;
const KIT = "33cd2f7"; // the tag v0.5.3
const WIN = process.platform === "win32", CLAUDE = process.env.BENCH_CLAUDE || "claude";
const TURN_LIMIT_MS = 45 * 60 * 1000, MAX_REPLIES = 8, MAX_FAILURES = 10, WAIT_MS = Number(process.env.BENCH_WAIT_MS) || 20 * 60 * 1000, MAX_WAITS = 60;
const ARMS = ["kit", "spec", "plain"];
const APPS = JSON.parse(fs.readFileSync(path.join(__dirname, "apps.json"), "utf8"));
const RECOMMENDED = "For any question you asked, use your recommended answer (the first option when none is marked).";
const REPLY = `Go ahead. ${RECOMMENDED}`;
const ASK = "Which of the things I asked for work now? One line for each: works, does not work, or not tested. Change nothing.";
const CONTINUE = "You were cut off. Go on where you stopped.";
const REPEATS = 2; // implement and converge again, at most this often, while converge leaves open tasks
const ROOT = __dirname, OUT = path.join(ROOT, "results");
fs.mkdirSync(OUT, { recursive: true });
const sh = (cmd, cwd) => spawnSync(cmd, { cwd, shell: true, encoding: "utf8", maxBuffer: 1 << 28 });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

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

function claude(cwd, text, resume) {
  return new Promise((ok) => {
    // Only this folder's settings, no connectors, and no publishing to claude.ai: the same for every arm.
    const args = ["-p", "--model", MODEL, "--output-format", "stream-json", "--verbose", "--permission-mode", "bypassPermissions", "--setting-sources", "project", "--strict-mcp-config", "--disallowedTools", "Artifact"];
    if (resume) args.push("--resume", resume);
    const child = spawn(CLAUDE, args, { cwd, shell: true });
    let buf = "", timedOut = false;
    const events = [];
    const timer = setTimeout(() => { timedOut = true; if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }); else child.kill(); }, MODE === "check" ? 90000 : TURN_LIMIT_MS);
    const line = (text) => { if (text.startsWith("{")) try { events.push(JSON.parse(text)); } catch {} };
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
    child.stderr.on("data", (d) => process.stderr.write(d));
    let ended = false;
    const end = () => { if (ended) return; ended = true; clearTimeout(timer); line(buf.trim()); ok({ events, timedOut }); };
    child.on("close", end);
    // A leftover app can hold the pipe open after Claude Code has ended.
    child.on("exit", () => setTimeout(end, 3000));
    child.stdin.on("error", () => {});
    child.stdin.end(text);
  });
}
// What Claude Code itself says it loaded.
function loaded(events) {
  const init = events.find((e) => e.type === "system" && e.subtype === "init") || {};
  return { version: init.claude_code_version, model: init.model, skills: init.skills || [], servers: (init.mcp_servers || []).map((s) => s.name), plugins: (init.plugins || []).filter((p) => p.path !== "builtin").map((p) => p.name) };
}
function wrongArm(arm, got) {
  if (!got.model) return "Claude Code did not start a session";
  const has = { kit: got.skills.includes("anti-ai-slop"), spec: got.skills.includes("speckit-implement") };
  for (const name of ["kit", "spec"]) if (has[name] !== (arm === name)) return `${name === "kit" ? "the kit" : "the spec-first tool"} is ${has[name] ? "loaded and should not be" : "not loaded"}`;
  if (got.plugins.length || got.servers.length) return `something else is loaded: ${[...got.plugins, ...got.servers].join(", ")}`;
  return "";
}
const NOT_APP = new Set([".agents", ".claude", ".uca", ".uca-workspace", ".specify", "specs", "scripts", "node_modules", ".git", "docs"]);
const CODE = /\.(html|css|js|cjs|mjs|ts|tsx|jsx|py)$/;
function codeFiles(dir, depth = 0) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => !NOT_APP.has(e.name)).flatMap((e) => (e.isDirectory() ? (depth < 5 ? codeFiles(path.join(dir, e.name), depth + 1) : []) : CODE.test(e.name) ? [path.join(dir, e.name)] : []));
}
const codeState = (dir) => codeFiles(dir).map((file) => `${file}\n${fs.readFileSync(file, "utf8")}`).join("\n");
function openTasks(dir) {
  const specs = path.join(dir, "specs");
  if (!fs.existsSync(specs)) return 0;
  // The newest feature's list: a later wish has one of its own.
  const lists = fs.readdirSync(specs).sort().map((name) => path.join(specs, name, "tasks.md")).filter((file) => fs.existsSync(file));
  return lists.length ? (fs.readFileSync(lists[lists.length - 1], "utf8").match(/^\s*- \[ \]/gm) || []).length : 0;
}
function folder(id, arm) {
  let dir = path.join(ROOT, "apps", id);
  for (let n = 2; fs.existsSync(dir); n++) {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }); } catch { dir = path.join(ROOT, "apps", `${id}-try${n}`); }
  }
  fs.mkdirSync(dir, { recursive: true });
  if (sh("git init -q", dir).status !== 0) throw new Error("git init failed: is git installed?");
  if (arm === "kit") {
    const done = sh(`npx --yes github:crazy-creator0/uca-kit#${KIT} init . --platform claude --tier standard --yes`, dir);
    if (done.status !== 0) throw new Error("kit install failed: " + (done.stderr || done.stdout).slice(-300));
  }
  // Made with "specify init --here --integration claude" of version 1.5.1, so that no Python tool is needed here.
  if (arm === "spec" && !fs.existsSync(path.join(ROOT, "spec-kit"))) if (sh("tar -xzf spec-kit.tgz", ROOT).status !== 0) throw new Error("spec-kit.tgz could not be unpacked");
  if (arm === "spec") fs.cpSync(path.join(ROOT, "spec-kit", WIN ? "win" : "other"), dir, { recursive: true });
  return dir;
}
const fresh = () => ({ userMessages: 0, minutes: 0, requests: 0, toolCalls: 0, subagents: 0, cost: 0, tokensOut: 0, tools: {} });
const LIMIT = /\blimit\b|overloaded|too many requests|\b(429|529|503)\b|ECONNRESET|network|connection/i;
// One user message and Claude's whole answer to it, added to the record. A usage limit in the middle is waited out, and
// the same session goes on: the calls before and after both count, for every arm.
async function turn(record, part, dir, message) {
  let text = message;
  for (let waits = 0; ; waits++) {
    const started = Date.now();
    const { events, timedOut } = await claude(dir, text, record.session);
    record.leftoversStopped += clean(started);
    fs.appendFileSync(path.join(OUT, `${record.id}.log.jsonl`), redact([JSON.stringify({ type: "user-message", at: new Date(started).toISOString(), text }), ...events.map((e) => JSON.stringify(e))].join("\n")) + "\n");
    const calls = new Set(), requests = new Set();
    let failed = events.length ? "" : "no answer", final = "";
    const got = loaded(events), wrong = events.length ? wrongArm(record.arm, got) : "";
    if (got.model) Object.assign(record, { model: got.model, claudeCode: got.version });
    for (const e of events) {
      if (e.type === "assistant" && e.message && e.message.model !== "<synthetic>") {
        requests.add(e.message.id);
        for (const c of Array.isArray(e.message.content) ? e.message.content : []) if (c.type === "tool_use" && !calls.has(c.id)) {
          calls.add(c.id);
          const name = (e.parent_tool_use_id ? "sub:" : "") + c.name;
          part.tools[name] = (part.tools[name] || 0) + 1;
          if (/^(Task|Agent)$/.test(c.name)) part.subagents += 1;
        }
      }
      if (e.type === "result") {
        // The running total of the session, not of this turn: the last one counts (seen in the v0.4 benchmark).
        record.sessionCost = e.total_cost_usd || record.sessionCost;
        part.tokensOut += (e.usage && e.usage.output_tokens) || 0;
        final = String(e.result || "");
        if (e.is_error) failed = final || e.subtype || "error";
      }
      if (e.session_id) record.session = e.session_id;
    }
    part.requests += requests.size; part.toolCalls += calls.size;
    part.minutes = +(part.minutes + (Date.now() - started) / 60000).toFixed(1);
    if (wrong && wrong !== "Claude Code did not start a session") throw new Error(wrong);
    if (!timedOut && (failed || !final)) {
      if (!LIMIT.test(failed) || waits >= MAX_WAITS) throw new Error((failed || "no final answer").slice(0, 200));
      record.waits += 1;
      if (calls.size || requests.size) text = CONTINUE; // Work was done: go on. Nothing done: the same message again.
      console.log(`${record.id}: ${failed.slice(0, 100).replace(/\s+/g, " ")}\n  Waiting 20 minutes, then going on (${new Date().toLocaleTimeString()}).`);
      await wait(WAIT_MS);
      continue;
    }
    part.userMessages += 1;
    part.cost = +((record.sessionCost || 0) - record.costBefore).toFixed(4);
    record.finals.push({ to: message.slice(0, 200), text: redact(final).slice(0, 6000) });
    return { timedOut, final };
  }
}
const save = (name, record) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(record, null, 2));
const say = (part) => `${part.toolCalls} calls, ${part.userMessages} user messages, ${part.minutes} min`;
// One wish, from the message to code. Returns true when a turn ran into the time limit.
async function make(record, part, dir, wish, first) {
  const before = codeState(dir);
  if (record.arm !== "spec") {
    for (let reply = 0, text = wish; reply <= MAX_REPLIES; reply++, text = REPLY) {
      if ((await turn(record, part, dir, text)).timedOut) return true;
      if (codeState(dir) !== before) return false;
    }
    return false;
  }
  // The short path of its README, one command after the other.
  const commands = [...(first ? ["/speckit-constitution Create principles focused on code quality, testing, and maintainability."] : []),
    `/speckit-specify ${wish}`, `/speckit-plan Use the stack you recommend. ${RECOMMENDED}`, `/speckit-tasks ${RECOMMENDED}`, "/speckit-implement"];
  for (const command of commands) if ((await turn(record, part, dir, command)).timedOut) return true;
  // It may stop before any code to ask something.
  for (let reply = 0; reply < 3 && codeState(dir) === before; reply++) if ((await turn(record, part, dir, REPLY)).timedOut) return true;
  for (let again = 0; ; again++) {
    if ((await turn(record, part, dir, "/speckit-converge")).timedOut) return true;
    if (!openTasks(dir) || again >= REPEATS) return false;
    if ((await turn(record, part, dir, "/speckit-implement")).timedOut) return true;
  }
}
function keep(id, name, dir) {
  fs.cpSync(dir, path.join(ROOT, "scored", id, name), { recursive: true, force: true, filter: (from) => !/[\\/](node_modules|\.git|\.venv)([\\/]|$)/.test(from.slice(dir.length)) });
}
async function oneRun(id, app, arm) {
  // Cut off by a restart: that log is kept beside the new one.
  if (fs.existsSync(path.join(OUT, `${id}.log.jsonl`))) fs.renameSync(path.join(OUT, `${id}.log.jsonl`), path.join(OUT, `${id}.cut-${Date.now()}.log.jsonl`));
  const dir = folder(id, arm);
  const record = { id, app: app.subject, arm, model: MODEL, folder: path.basename(dir), started: new Date().toISOString(), session: null, waits: 0, leftoversStopped: 0, sessionCost: 0, costBefore: 0, build: fresh(), report: fresh(), change: null, changeReport: null, finals: [] };
  console.log(`${id}: started ${new Date().toLocaleTimeString()}`);
  const step = async (wish, part, report, first) => {
    const timedOut = await make(record, record[part], dir, wish, first);
    record[`${part}TimedOut`] = timedOut;
    record[`${part}HasCode`] = codeFiles(dir).length > 0;
    keep(id, part, dir); // What is scored: before the question below, which could tempt it to mend something.
    record.costBefore = record.sessionCost;
    if (!timedOut) await turn(record, record[report], dir, ASK);
    record.costBefore = record.sessionCost;
    console.log(`${id} ${part}: ${say(record[part])}${record[`${part}HasCode`] ? "" : ", NOTHING BUILT"}${timedOut ? ", TIME LIMIT" : ""}`);
    return timedOut;
  };
  const late = await step(app.request, "build", "report", true);
  if (app.wish && !late) {
    record.change = fresh(); record.changeReport = fresh();
    await step(app.wish, "change", "changeReport", false);
  }
  save(`${id}.json`, record);
}
// Anything above this folder that Claude Code would read in every arm.
function above() {
  const found = [];
  for (let dir = ROOT; ; dir = path.dirname(dir)) {
    for (const name of ["CLAUDE.md", "AGENTS.md", "CLAUDE.local.md", ".claude", ".agents"]) { const full = path.join(dir, name); if (fs.existsSync(full) && full !== path.join(os.homedir(), ".claude")) found.push(full); }
    if (path.dirname(dir) === dir) break;
  }
  const home = path.join(os.homedir(), ".agents");
  if (fs.existsSync(home) && !found.includes(home)) found.push(home);
  return found;
}
async function check() {
  const bad = [];
  if (WIN) {
    const since = Date.now() - 1000;
    // An app whose starter has ended, as a build leaves it behind.
    spawnSync(process.execPath, ["-e", "require('child_process').spawn(process.execPath,['-e','setTimeout(()=>{},120000)'],{detached:true,stdio:'ignore'}).unref()"]);
    const stopped = clean(since);
    console.log(`leftover cleanup: ${stopped >= 1 ? "OK" : "NOT OK"}`);
    if (stopped < 1) bad.push("cleanup");
  }
  for (const arm of ARMS) {
    const dir = folder(`check-${arm}`, arm);
    const { events } = await claude(dir, "Reply with the word ok.", null);
    const got = loaded(events), result = events.find((e) => e.type === "result"), wrong = wrongArm(arm, got) || (!result || result.is_error ? `no answer: ${String((result && result.result) || "").slice(0, 120)}` : "");
    console.log(`${arm}: ${wrong ? "NOT OK, " + wrong : "OK"} (Claude Code ${got.version}, ${got.model}, ${got.skills.length} skills)`);
    save(`check-${arm}.json`, { arm, wrong, ...got });
    if (wrong) bad.push(arm);
  }
  fs.writeFileSync(path.join(OUT, "check.txt"), bad.length ? `NOT OK ${bad.join(" ")}` : "OK");
  console.log(bad.length ? "CHECK NOT OK: stop here and tell Claude." : "CHECK OK.");
}
function bundle() {
  const done = sh("tar -czf bundle.tgz results scored", ROOT);
  console.log(done.status === 0 ? "bundle.tgz is ready. Tell Claude." : `No bundle: ${done.stderr}`);
}
// Each round holds every app and arm once, and the arms change places, so a slow hour does not fall on one arm.
function order() {
  const list = [];
  for (let n = 1; n <= RUNS; n++) for (const [at, app] of APPS.entries()) for (let i = 0; i < ARMS.length; i++) { const arm = ARMS[(i + n - 1 + at) % ARMS.length]; list.push([`app${at + 1}-${arm}-${n}`, app, arm]); }
  return list;
}
async function main() {
  if (MODE === "bundle") return bundle();
  if (Number(process.versions.node.split(".")[0]) < 22) return console.log("Node 22 or newer is needed.");
  if (sh(`${CLAUDE} --version`).status !== 0) return console.log("Claude Code not found: install it and sign in first.");
  const extra = above();
  if (extra.length) return console.log(`These would load in every arm, so the result would not be clean. Rename them first, and rename them back after the benchmark:\n  ${extra.join("\n  ")}`);
  if (await busy(3000)) return console.log("Something is running on port 3000. Close it, or restart the computer, then run this again.");
  if (MODE === "check") return check();
  if (!fs.existsSync(path.join(OUT, "check.txt")) || fs.readFileSync(path.join(OUT, "check.txt"), "utf8") !== "OK") return console.log("Run first: node bench.cjs check");
  let failures = 0;
  const open = () => order().filter(([id]) => !fs.existsSync(path.join(OUT, `${id}.json`)));
  for (const [id, app, arm] of order()) while (!fs.existsSync(path.join(OUT, `${id}.json`))) {
    try { await oneRun(id, app, arm); console.log(`  ${27 - open().length} of 27 done.`); } catch (error) {
      failures += 1;
      // A failed try is kept and published too.
      const log = path.join(OUT, `${id}.log.jsonl`);
      if (fs.existsSync(log)) fs.renameSync(log, path.join(OUT, `${id}.failed-${Date.now()}.log.jsonl`));
      fs.appendFileSync(path.join(OUT, "failures.txt"), `${new Date().toISOString()} ${id}: ${redact(error.message)}\n`);
      if (failures >= MAX_FAILURES) return console.log(`${id}: ${error.message}\nStopped after ${failures} failed tries. Run it again later, or tell Claude.`);
      console.log(`${id}: ${error.message}\n  Not counted. Next try in 20 minutes.`);
      await wait(WAIT_MS);
    }
  }
  fs.writeFileSync(path.join(OUT, "all-done.txt"), "done\n");
  bundle();
}
if (require.main === module) main(); else module.exports = { leftovers, wrongArm, codeFiles, openTasks, redact, order };
