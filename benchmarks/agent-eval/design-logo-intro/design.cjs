// Design eval: animated SVG logo + animated intro page. Claude Code headless, kit vs no kit, prompts p1 and p2.
// Plain cmd, Node 18+, Claude Code signed in. Protocol: PROTOCOL.md next to this file (fixed before any run).
// Usage (cmd, in an empty folder):  node design.cjs [model] [kit ref] [runs per arm] [arms] [prompts]
//   node design.cjs smoke                       -> one 1-minute check that Claude Code answers and the numbers are read
//   node design.cjs haiku v0.3.15 2             -> haiku, both arms, both prompts, 2 runs each (8 runs)
//   node design.cjs sonnet v0.3.15 1            -> sonnet, 1 run each (4 runs)
// Each run gets its own folder (p1-kit-1, p2-nokit-1, ...). Runs use --permission-mode bypassPermissions inside that folder only.
// Writes results\<model>-<prompt>-<arm>-<n>.json (turns, tool calls by kind, tokens, cost, time). Rerun to finish cut-off runs.
const fs = require("fs"), path = require("path"), { spawn, spawnSync } = require("child_process");
const SMOKE = process.argv[2] === "smoke";
const MODEL = (!SMOKE && process.argv[2]) || "haiku";
const REF = process.argv[3] || "v0.3.15";
const RUNS = Number(process.argv[4] || 2);
const ARMS = (process.argv[5] || "nokit,kit").split(",");
const PROMPT_IDS = (process.argv[6] || "p1,p2").split(",");
const BASE = "Make an animated SVG logo and an animated intro page (HTML and CSS) for Kurinji Leaf, a small tea shop in Ooty run by one family since 1962. Make both unique to the shop, not a template.";
const PROMPTS = { p1: BASE, p2: BASE + " Give the intro some 3D depth." };
const REPLY = "Go ahead. For any question you asked, use your recommended answer (the first option when none is marked).";
const MAX_REPLIES = 3;
const ROOT = __dirname, OUT = path.join(ROOT, "results");
fs.mkdirSync(OUT, { recursive: true });

function sh(cmd, cwd) { return spawnSync(cmd, { cwd, shell: true, encoding: "utf8" }); }

function claude(cwd, text, resume) {
  return new Promise((ok) => {
    const args = ["-p", "--model", MODEL, "--output-format", "stream-json", "--verbose", "--permission-mode", "bypassPermissions"];
    if (resume) args.push("--resume", resume);
    const child = spawn("claude", args, { cwd, shell: true });
    let buf = "", events = [];
    child.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line.startsWith("{")) { try { events.push(JSON.parse(line)); } catch {} } } });
    child.stderr.on("data", (d) => process.stderr.write(d));
    child.on("close", () => ok(events));
    child.stdin.end(text);
  });
}

// Replies go only to a run that has not built anything yet (the plan or a question before the build). After the
// build the run is over, even when the report ends with an offer ("Want me to...?"): no fix or extra turns.
function hasBuilt(dir, depth = 0) {
  const skip = new Set([".agents", ".claude", ".uca", ".uca-workspace", "scripts", "node_modules", ".git"]);
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    if (e.isFile() && (e.name === "package.json" || /\.(html|svg|css|js|cjs|mjs|ts|py)$/.test(e.name))) return true;
    if (e.isDirectory() && depth < 2 && hasBuilt(path.join(dir, e.name), depth + 1)) return true;
  }
  return false;
}

function waitsForUser(text) {
  const tail = String(text || "").trim().slice(-600).toLowerCase();
  return /\?\s*$/.test(tail) || /go ahead|approve|confirm|shall i|should i|ok to (start|build)|is this plan ok|let me know|which concept|pick (one|a concept)|\?\s*\(?[^?\n]{0,40}\)?\s*$/.test(tail);
}

async function oneRun(p, arm, n) {
  const dir = path.join(ROOT, MODEL, `${p}-${arm}-${n}`);
  // A run whose folder exists but has no result was cut off (for example a model ran "taskkill /IM node.exe",
  // which stops this script too). It is started again from an empty folder and the restart is recorded.
  const restarted = fs.existsSync(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  if (arm === "kit") {
    const r = sh(`npx --yes github:crazy-creator0/uca-kit#${REF} init . --platform claude --tier standard --yes`, dir);
    if (r.status !== 0) throw new Error("kit install failed: " + (r.stderr || r.stdout).slice(-300));
  }
  const started = Date.now();
  const record = { prompt: p, arm, n, model: MODEL, ref: arm === "kit" ? REF : null, turns: 0, userMessages: 1, tools: {}, bash: [], tokensIn: 0, tokensOut: 0, cacheRead: 0, cost: 0, finalText: "" };
  let session = null, text = PROMPTS[p];
  for (let reply = 0; reply <= MAX_REPLIES; reply++) {
    const events = await claude(dir, text, session);
    for (const e of events) {
      if (e.type === "assistant" && e.message && Array.isArray(e.message.content)) {
        for (const c of e.message.content) if (c.type === "tool_use") {
          record.tools[c.name] = (record.tools[c.name] || 0) + 1;
          if (c.name === "Bash") record.bash.push(String((c.input && c.input.command) || "").slice(0, 120));
        }
      }
      if (e.type === "result") {
        session = e.session_id || session;
        record.turns += e.num_turns || 0;
        const u = e.usage || {};
        record.tokensIn += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0);
        record.cacheRead += u.cache_read_input_tokens || 0;
        record.tokensOut += u.output_tokens || 0;
        record.cost += e.total_cost_usd || 0;
        record.finalText = String(e.result || "");
      }
    }
    record.segments = (record.segments || []).concat([{ turnsSoFar: record.turns, toolCallsSoFar: Object.values(record.tools).reduce((a, b) => a + b, 0) }]);
    if (!session || hasBuilt(dir) || !waitsForUser(record.finalText) || reply === MAX_REPLIES) break;
    record.userMessages += 1;
    text = REPLY;
  }
  record.restartedAfterCutOff = restarted;
  record.minutes = +((Date.now() - started) / 60000).toFixed(1);
  record.toolCalls = Object.values(record.tools).reduce((a, b) => a + b, 0);
  fs.writeFileSync(path.join(OUT, `${MODEL}-${p}-${arm}-${n}.json`), JSON.stringify(record, null, 2));
  console.log(`${MODEL} ${p}-${arm}-${n}: ${record.turns} turns, ${record.toolCalls} tool calls ${JSON.stringify(record.tools)}, ${record.userMessages} user msgs, $${record.cost.toFixed(2)}, ${record.minutes} min`);
}

(async () => {
  const v = sh("claude --version");
  if (v.status !== 0) { console.log("Claude Code not found: install it and sign in first."); return; }
  console.log(`Claude Code ${v.stdout.trim()}, model ${MODEL}, kit ${REF}, ${RUNS} run(s) per arm`);
  const home = path.join(require("os").homedir(), ".agents");
  const leaks = ["skills", "AGENTS.md", "CORE.md", "router-rule.md", "workflows", "profiles"].filter((f) => fs.existsSync(path.join(home, f)));
  if (leaks.length) { console.log(`Stop: kit files in your home .agents folder would leak into the no-kit arm: ${leaks.join(", ")}. Rename them during the runs.`); if (!SMOKE) return; }
  if (fs.existsSync(path.join(require("os").homedir(), ".claude", "CLAUDE.md"))) console.log("Note: you have a personal ~/.claude/CLAUDE.md; it loads in every arm. Rename it during the runs for a clean no-kit arm.");
  if (SMOKE) {
    const dir = path.join(ROOT, "smoke"); fs.mkdirSync(dir, { recursive: true });
    const events = await claude(dir, "Create a file hi.txt containing hi, then reply with the word done.", null);
    const result = events.find((e) => e.type === "result") || {};
    const tools = events.filter((e) => e.type === "assistant").flatMap((e) => (e.message.content || []).filter((c) => c.type === "tool_use").map((c) => c.name));
    console.log(`smoke: ${events.length} events, turns ${result.num_turns}, tools ${JSON.stringify(tools)}, cost $${result.total_cost_usd}, hi.txt ${fs.existsSync(path.join(dir, "hi.txt")) ? "written" : "MISSING"}, reply: ${String(result.result || "").slice(0, 60)}`);
    return;
  }
  const order = [];
  for (let n = 1; n <= RUNS; n++) for (const p of PROMPT_IDS) for (const arm of ARMS) order.push([p, arm, n]);
  for (const [p, arm, n] of order) {
    const id = `${MODEL}-${p}-${arm}-${n}`;
    if (fs.existsSync(path.join(OUT, `${id}.json`))) { console.log(`${id}: already done`); continue; }
    try { await oneRun(p, arm, n); } catch (e) { console.log(`${id}: failed: ${e.message}`); }
  }
  console.log("Done. Tell me; I\'ll read the results folder and the run folders. Do not open the builds before scoring.");
})();
