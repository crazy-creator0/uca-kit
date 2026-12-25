// Benchmark: kit v0.4, no kit, superpowers. Claude Code headless, Node 18+, git, signed in. Rules: PROTOCOL.md
//   node bench.cjs check     no tokens: installs, clean arms, leftover cleanup
//   node bench.cjs           Haiku: 18 builds, 9 of them with a change afterwards. Finished runs are skipped.
//   node bench.cjs sonnet    Sonnet: 6 builds, 3 with a change
//   node bench.cjs fix       fix turns from fixes.json, after the blind scoring
const fs = require("fs"), path = require("path"), os = require("os"), net = require("net"), { spawn, spawnSync } = require("child_process");
const MODE = process.argv[2] || "haiku", MODEL = MODE === "sonnet" ? "sonnet" : "haiku", RUNS = MODE === "sonnet" ? 1 : 3;
const KIT = "4c22677", SUPER = { tag: "v7.1.0", commit: "522986dabe61efd8bee711a6ffe30df679cf6195" };
const WIN = process.platform === "win32", TURN_LIMIT_MS = 45 * 60 * 1000, MAX_REPLIES = 8, MAX_FAILURES = 10, WAIT_MS = 20 * 60 * 1000;
const ARMS = ["kit", "nokit", "super"];
const PROMPTS = {
  yoga: "Build a booking app for my small yoga studio. Students book a class from their phones, and I see every booking on my laptop and can cancel a class.",
  money: "Build an expense tracker for my family. Every month I download a CSV file from my bank (bank-october.csv in this folder is one) and import it. Then I want to see how much we spent per month and per category, and fix a category when it is wrong. The files overlap by a few days, so the same payment must not count twice."
};
const CHANGE = "Also: when a class is full, a student can join a waitlist, and the owner sees the waitlist.";
const REPLY = "Go ahead. For any question you asked, use your recommended answer (the first option when none is marked).";
const ROOT = __dirname, OUT = path.join(ROOT, "results"), PLUGIN = path.join(ROOT, "superpowers");
fs.mkdirSync(OUT, { recursive: true });
const sh = (cmd, cwd) => spawnSync(cmd, { cwd, shell: true, encoding: "utf8", maxBuffer: 1 << 28 });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// Apps a run leaves behind hold its folder and its port. A leftover: a node process started during the run whose chain of
// parents ends at a dead parent and has no program older than the run in it. Your own windows hang under Explorer: never touched.
function leftovers(list, since, self) {
  const byId = new Map(list.map((p) => [p.id, p]));
  const found = [];
  for (const p of list) {
    if (!/^node(\.exe)?$/i.test(p.name) || p.id === self || p.born < since) continue;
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

function claude(cwd, text, arm, resume) {
  return new Promise((ok) => {
    // Only this folder's settings, no connectors, and no publishing to claude.ai: the same for every arm.
    const args = ["-p", "--model", MODEL, "--output-format", "stream-json", "--verbose", "--permission-mode", "bypassPermissions", "--setting-sources", "project", "--strict-mcp-config", "--disallowedTools", "Artifact"];
    if (arm === "super") args.push("--plugin-dir", WIN ? `"${PLUGIN}"` : `'${PLUGIN}'`);
    if (resume) args.push("--resume", resume);
    const child = spawn("claude", args, { cwd, shell: true });
    let buf = "", timedOut = false;
    const events = [];
    const timer = setTimeout(() => { timedOut = true; if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }); else child.kill(); }, MODE === "check" ? 60000 : TURN_LIMIT_MS);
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
  const kit = got.skills.includes("anti-ai-slop"), sup = got.plugins.includes("superpowers"), others = got.plugins.filter((name) => name !== "superpowers");
  if (!got.model) return "Claude Code did not start a session";
  if (kit !== (arm === "kit")) return kit ? "the kit's skills are loaded" : "the kit's skills are not loaded";
  if (sup !== (arm === "super")) return sup ? "superpowers is loaded" : "superpowers is not loaded";
  if (others.length || got.servers.length) return `something else is loaded: ${[...others, ...got.servers].join(", ")}`;
  return "";
}
function hasCode(dir, depth = 0) {
  const skip = new Set([".agents", ".claude", ".uca", ".uca-workspace", "scripts", "node_modules", ".git", ".worktrees", "worktrees", ".superpowers", "docs"]);
  return fs.readdirSync(dir, { withFileTypes: true }).some((e) => !skip.has(e.name) && ((e.isFile() && (e.name === "package.json" || /\.(html|js|cjs|mjs|ts|tsx|jsx|py)$/.test(e.name))) || (e.isDirectory() && depth < 2 && hasCode(path.join(dir, e.name), depth + 1))));
}
function folder(id, prompt, arm) {
  let dir = path.join(ROOT, id);
  for (let n = 2; fs.existsSync(dir); n++) {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }); } catch { dir = path.join(ROOT, `${id}-try${n}`); }
  }
  fs.mkdirSync(dir, { recursive: true });
  if (sh("git init -q", dir).status !== 0) throw new Error("git init failed: is git installed?");
  if (arm === "kit") {
    const done = sh(`npx --yes github:crazy-creator0/uca-kit#${KIT} init . --platform claude --tier standard --yes`, dir);
    if (done.status !== 0) throw new Error("kit install failed: " + (done.stderr || done.stdout).slice(-300));
  }
  if (prompt === "money") fs.copyFileSync(path.join(ROOT, "bank-october.csv"), path.join(dir, "bank-october.csv"));
  return dir;
}
const fresh = () => ({ userMessages: 0, minutes: 0, requests: 0, toolCalls: 0, subagents: 0, cost: 0, tokensOut: 0, tools: {} });
// One user message and Claude's whole answer to it, added to the record.
async function turn(record, part, dir, text) {
  const started = Date.now();
  const { events, timedOut } = await claude(dir, text, record.arm, record.session);
  record.leftoversStopped += clean(started);
  const calls = new Set(), requests = new Set();
  let failed = events.length ? "" : "no answer", final = "";
  for (const e of events) {
    if (e.type === "system" && e.subtype === "init") record.session = e.session_id;
    if (e.type === "assistant" && e.message) {
      requests.add(e.message.id);
      for (const c of Array.isArray(e.message.content) ? e.message.content : []) if (c.type === "tool_use" && !calls.has(c.id)) {
        calls.add(c.id);
        const name = (e.parent_tool_use_id ? "sub:" : "") + c.name;
        part.tools[name] = (part.tools[name] || 0) + 1;
        if (/^(Task|Agent)$/.test(c.name)) part.subagents += 1;
        if (c.name === "Bash") record.bash.push(String((c.input && c.input.command) || "").slice(0, 140));
      }
    }
    if (e.type === "result") {
      record.session = e.session_id || record.session;
      part.cost += e.total_cost_usd || 0;
      part.tokensOut += (e.usage && e.usage.output_tokens) || 0;
      final = String(e.result || "");
      if (e.is_error) failed = final || e.subtype || "error";
    }
  }
  const wrong = wrongArm(record.arm, loaded(events));
  if (wrong) throw new Error(wrong);
  if (!timedOut && (failed || !final)) throw new Error((failed || "no final answer").slice(0, 200));
  part.userMessages += 1; part.requests += requests.size; part.toolCalls += calls.size;
  part.minutes = +(part.minutes + (Date.now() - started) / 60000).toFixed(1);
  record.finals.push(final.slice(0, 3000));
  return { timedOut, final };
}
const save = (name, record) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(record, null, 2));
const say = (part) => `${part.toolCalls} calls, ${part.requests} requests, ${part.userMessages} user messages, $${part.cost.toFixed(2)}, ${part.minutes} min`;
async function oneRun(id, prompt, arm) {
  const dir = folder(id, prompt, arm);
  const record = { id, prompt, arm, model: MODEL, kit: arm === "kit" ? KIT : undefined, folder: path.basename(dir), started: new Date().toISOString(), session: null, leftoversStopped: 0, build: fresh(), change: null, bash: [], finals: [] };
  console.log(`${id}: started ${new Date().toLocaleTimeString()}`);
  let text = PROMPTS[prompt];
  for (let reply = 0; reply <= MAX_REPLIES; reply++) {
    const { timedOut } = await turn(record, record.build, dir, text);
    record.timedOut = timedOut; record.built = hasCode(dir);
    if (timedOut || record.built) break;
    text = REPLY;
  }
  console.log(`${id}: ${say(record.build)}${record.built ? "" : ", NOTHING BUILT"}${record.timedOut ? ", TIME LIMIT" : ""}`);
  if (prompt === "yoga" && record.built && !record.timedOut) {
    fs.cpSync(dir, path.join(ROOT, "before-change", id), { recursive: true, force: true, filter: (from) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(from.slice(dir.length)) });
    record.change = fresh();
    // The change may be planned first: up to 3 go-aheads, until the word waitlist is in the code.
    text = CHANGE;
    for (let reply = 0; reply <= 3; reply++) {
      const { timedOut } = await turn(record, record.change, dir, text);
      record.changeTimedOut = timedOut; record.changeInCode = mentions(dir, /wait[\s_-]?list/i);
      if (timedOut || record.changeInCode) break;
      text = REPLY;
    }
    console.log(`${id} change: ${say(record.change)}${record.changeInCode ? "" : ", NOT IN THE CODE"}`);
  }
  save(`${id}.json`, record);
}
function mentions(dir, word, depth = 0) {
  const skip = new Set([".agents", ".claude", ".uca", ".uca-workspace", "scripts", "node_modules", ".git", ".worktrees", "worktrees", ".superpowers", "docs"]);
  return fs.readdirSync(dir, { withFileTypes: true }).some((e) => !skip.has(e.name) && (e.isDirectory() ? depth < 4 && mentions(path.join(dir, e.name), word, depth + 1) : /\.(html|js|cjs|mjs|ts|tsx|jsx|py)$/.test(e.name) && word.test(fs.readFileSync(path.join(dir, e.name), "utf8"))));
}
async function fixes() {
  const file = path.join(ROOT, "fixes.json");
  if (!fs.existsSync(file)) return console.log("No fixes.json here yet.");
  for (const { id, round, text } of JSON.parse(fs.readFileSync(file, "utf8"))) {
    const name = `${id}.fix${round}.json`;
    if (fs.existsSync(path.join(OUT, name))) { console.log(`${name}: already done`); continue; }
    const run = JSON.parse(fs.readFileSync(path.join(OUT, `${id}.json`), "utf8"));
    const record = { id, round, arm: run.arm, session: run.session, leftoversStopped: 0, fix: fresh(), bash: [], finals: [] };
    const { timedOut } = await turn(record, record.fix, path.join(ROOT, run.folder), text);
    record.timedOut = timedOut;
    save(name, record);
    console.log(`${id} fix ${round}: ${say(record.fix)}`);
  }
  console.log("FIXES DONE. Tell Claude.");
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
  const since = Date.now() - 1000;
  if (WIN) {
    // An app whose starter has ended, as a build leaves it behind.
    spawnSync(process.execPath, ["-e", "require('child_process').spawn(process.execPath,['-e','setTimeout(()=>{},120000)'],{detached:true,stdio:'ignore'}).unref()"]);
    const stopped = clean(since);
    console.log(`leftover cleanup: ${stopped === 1 ? "OK" : `NOT OK (${stopped} stopped)`}`);
    if (stopped !== 1) bad.push("cleanup");
  }
  for (const arm of ARMS) {
    const dir = folder(`check-${arm}`, "money", arm);
    const { events } = await claude(dir, "Reply with the word ok.", arm, null);
    const got = loaded(events), wrong = wrongArm(arm, got);
    console.log(`${arm}: ${wrong ? "NOT OK, " + wrong : "OK"} (Claude Code ${got.version}, ${got.model}, ${got.skills.length} skills)`);
    save(`check-${arm}.json`, { arm, wrong, ...got });
    if (wrong) bad.push(arm);
  }
  fs.writeFileSync(path.join(OUT, "check.txt"), bad.length ? `NOT OK ${bad.join(" ")}` : "OK");
  console.log(bad.length ? "CHECK NOT OK: stop here and tell Claude." : "CHECK OK.");
  return !bad.length;
}
async function main() {
  if (sh("claude --version").status !== 0) return console.log("Claude Code not found: install it and sign in first.");
  const extra = above();
  if (extra.length) return console.log(`These would load in every arm, so the result would not be clean. Rename them first, and rename them back after the benchmark:\n  ${extra.join("\n  ")}`);
  if (!fs.existsSync(path.join(PLUGIN, ".claude-plugin", "plugin.json"))) { const got = sh(`git clone -q --depth 1 -b ${SUPER.tag} https://github.com/obra/superpowers superpowers`, ROOT); if (got.status !== 0) return console.log("Could not get superpowers: " + got.stderr.slice(-300)); }
  if (sh("git rev-parse HEAD", PLUGIN).stdout.trim() !== SUPER.commit) return console.log("superpowers is not at the pinned version.");
  if (await busy(3000)) return console.log("Something is running on port 3000. Close it, or restart the computer, then run this again.");
  if (MODE === "check") return check();
  if (!fs.existsSync(path.join(OUT, "check.txt")) || fs.readFileSync(path.join(OUT, "check.txt"), "utf8") !== "OK") return console.log("Run first: node bench.cjs check");
  if (MODE === "fix") return fixes();
  // Each round holds every prompt and arm once, and the arms change places, so a slow hour does not fall on one arm.
  const order = [];
  for (let n = 1; n <= RUNS; n++) for (const [at, prompt] of Object.keys(PROMPTS).entries()) for (let i = 0; i < ARMS.length; i++) { const arm = ARMS[(i + n - 1 + at) % ARMS.length]; order.push([`${MODEL}-${prompt}-${arm}-${n}`, prompt, arm]); }
  const open = () => order.filter(([id]) => !fs.existsSync(path.join(OUT, `${id}.json`)));
  let failures = 0;
  for (const [id, prompt, arm] of order) while (!fs.existsSync(path.join(OUT, `${id}.json`))) {
    try { await oneRun(id, prompt, arm); } catch (error) {
      failures += 1;
      fs.appendFileSync(path.join(OUT, "failures.txt"), `${new Date().toISOString()} ${id}: ${error.message}\n`);
      if (failures >= MAX_FAILURES) return console.log(`${id}: ${error.message}\nStopped after ${failures} failed tries. Run it again later, or tell Claude.`);
      console.log(`${id}: ${error.message}\n  Not counted. Next try in 20 minutes (a usage limit clears by itself).`);
      await wait(WAIT_MS);
    }
  }
  console.log(open().length ? `${open().length} left: run it again.` : `ALL DONE (${MODEL}). Tell Claude.`);
  if (!open().length) fs.writeFileSync(path.join(OUT, `${MODEL}-all-done.txt`), "done\n");
}
if (require.main === module) main(); else module.exports = { leftovers, wrongArm, hasCode, mentions };
