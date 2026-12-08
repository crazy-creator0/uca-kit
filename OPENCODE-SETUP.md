# OpenCode Setup Notes

> Written for the full kit. In the lite and standard tiers some skills, `.agents/docs/AGENT-SKILL-MAP.md` and usage files named here are not installed; skip any path that does not exist and use only the skills in `.agents/`.

## Which tier for which model

| Model | Tier | Why |
|---|---|---|
| Small local model (about 8k tokens of context) | `lite` | Shortest text on every request; four condensed skills |
| Mid or free-tier model | `standard` | Every skill, opened one at a time |
| Large model | `standard` | The same; `max` only when you want subagents |
| Any model, when you want the agent to start subagents | `max` | Standard plus the subagent rule; each subagent is a whole extra run of requests |

`init` prints what each tier puts on every request for your tool. `--model small|mid|large` suggests a tier (`--auto-tier` applies it), and an explicit `--tier` always wins.

**Small local models on a CPU (known limit).** Pick an instruct model that does not think first, such as `qwen3:4b-instruct`: called directly with lite's AGENTS.md, it showed the plan and stopped in 70 seconds, where `qwen3:4b` took 519 seconds for the same plan, mostly thinking (one computer, one run each, 8 Dec 2026). Inside OpenCode on the same CPU, OpenCode's own instructions are long: the first reply can take longer than OpenCode's wait for the first response ("Timed out waiting for response headers"), and a long session can fail to compact. OpenCode documents `headerTimeout` in the provider's `settings`; we have not confirmed that raising it helps. The kit cannot shorten OpenCode's own text, so this stays a limit.

## Discovery
- Root AGENTS.md provides repository instructions.
- .agents/skills/<name>/SKILL.md is a supported project-local skill location. Skills load on demand; they are not all executed for every message.
- `.opencode/agents/<name>.md` defines custom subagents. Available focused roles include `@planner`, `@designer`, `@service-strategist`, `@reviewer`, and `@verifier`. The primary agent should route to a specialist when its domain is explicitly part of the user request; do not invoke all specialists for every task. Actual activation depends on the active OpenCode host/model and its available task tools.

## UCA Kit role and skill routing

Read `.agents/docs/AGENT-SKILL-MAP.md` only when routing is ambiguous or cross-functional; read `.agents/docs/HOST-CAPABILITY-FALLBACK.md` only when a native skill, agent, hook or usage API is absent or uncertain. For a combined visual design + business/service-offering plan, the primary agent should use `@designer` and `@service-strategist`, then synthesize one plan. If the request is about a backend/API service instead, choose `backend-api` and the relevant Python/database skills; involve the designer only when UI work is also requested. Always tell the user which skills are selected, read those actual skill files, and avoid loading every skill by default.

## Local usage meter and subagent budget guard

The usage plugin is an extra: the kit works fully without it, and `init --no-extras` leaves it out. When installed, the OpenCode profile installs `.opencode/plugins/uca-usage.js` and `scripts/uca-usage.cjs`. The plugin is designed to record finalized message token metadata locally, count calls made through supported task/subagent hooks, consult the configured local budget before those optional calls, and show local threshold/budget-block toast warnings. It stores aggregate counters only; it does not store prompts, outputs, message IDs, code, or credentials and has no UCA Kit telemetry endpoint.

**OpenCode versions.** The plugin is built for OpenCode 1.18.29 or newer (its `server()` entry) and OpenCode 2.x (its `setup()` entry), from OpenCode's docs; neither is confirmed in a real run yet, which the start line below checks; check yours with `opencode --version`. OpenCode's docs list `.js` and `.ts` plugins, which is why the file is `.js`. Kits before 0.3.7 installed `uca-usage.mjs`, which did not start in a real OpenCode run on Windows: run `update --prune` to remove it. On 2.x, tool calls follow the documented hooks and each request's tokens come from the `session.step.ended` event (its `tokens` and `cost` fields; OpenCode's API page lists the event, and the fields match what 2.x runs send). The step log also names each event type it sees; if a 2.x run counts no requests, the summary lists those names. Report them, rather than trusting the token numbers.

Configure caps and a conservative per-call reservation (these are examples; choose values for your model/plan):

```bash
node scripts/uca-usage.cjs budget --max-total-tokens 20000 --max-agent-calls 4 --max-cost-usd 0.50 --planned-agent-tokens 1500 --planned-agent-cost-usd 0.03
node scripts/uca-usage.cjs show
```

OpenCode may report token usage and a cost value; the plugin keeps token counters as host-reported and cost as estimated rather than treating it as an invoice. The plugin's CI test simulates the event payload and budget block; it does not replace a real test in your installed OpenCode version. After installation, reload OpenCode, run a short test task, then confirm that `node scripts/uca-usage.cjs show` changes as expected. If the host's event/hook shapes differ, disable the plugin and report the mismatch rather than trusting incomplete numbers.

### Step log: what each request cost

Optional. Nothing in the kit, and no comparison with or without it, depends on the step log; OpenCode's own usage numbers are enough.

To see where a run's requests go, turn on the opt-in step log before you start OpenCode, one file per run:

```powershell
# Windows PowerShell
$env:UCA_USAGE_STEPS = "D:\runs\task-1.jsonl"; opencode
```

```bash
# macOS or Linux
UCA_USAGE_STEPS=~/runs/task-1.jsonl opencode
```

Then total it, or compare two runs side by side:

```bash
node scripts/uca-usage.cjs steps ~/runs/task-1.jsonl
node scripts/uca-usage.cjs steps ~/runs/task-1.jsonl ~/runs/task-1-no-kit.jsonl
```

**Check it started.** After the first reply, open the log: its first line must be `{"loaded":"v1"}` or `{"loaded":"v2"}` (with a time). An empty or missing file means OpenCode did not start the plugin, and the run counts nothing; stop and check the version and that the file is `.opencode/plugins/uca-usage.js`.

It prints the requests and how each ended, input summed over all requests, output, peak context, wall time, tool calls by kind (read, write, check, shell, agent) and reads before the first write.

**Comparing with no kit.** To count a run without the kit the same way, start it in an empty folder that holds only the plugin file, which carries no instructions. Without the kit's scripts the plugin writes the step log and nothing else (no ledger, no budget guard):

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force no-kit-run\.opencode\plugins | Out-Null
Copy-Item kit-run\.opencode\plugins\uca-usage.js no-kit-run\.opencode\plugins\
```

```bash
# macOS or Linux
mkdir -p no-kit-run/.opencode/plugins
cp kit-run/.opencode/plugins/uca-usage.js no-kit-run/.opencode/plugins/
```

Then start OpenCode in `no-kit-run` with its own `UCA_USAGE_STEPS` file. OpenCode's own token total shows the context of the last request, not what the run spent. What the log holds is in `.agents/docs/USAGE-PRIVACY.md`; it never holds prompts, replies, file contents or command text.

**Limitations:** this is an OpenCode-specific adapter, not a universal interceptor. Other IDEs remain manual/unmetered until their own supported usage/hook adapters are implemented. The ledger is local by default; hosted model providers still receive the request needed to generate answers. Full privacy from the model provider requires a suitably configured local/self-hosted model. See `.agents/docs/USAGE-PRIVACY.md`.

## Free models
This pack intentionally does not hard-code a model ID. Run opencode models or use /models to see available models through configured providers. Choose one with reliable tool calling and enough context for the repository. Free-tier availability and limits can change.

## Temperature
Planner/reviewer/verifier use temperature 0.1 for focused output. This is not a truth guarantee. Model/provider support varies. If the provider rejects the setting, remove it or use its documented option. Lower temperature does not eliminate hallucinations.

## Suggested loop
1. Ask the primary agent to inspect and plan.
2. Implement one small vertical slice.
3. Ask @reviewer to inspect the actual diff.
4. Ask @verifier to assess tests and unverified claims.
5. Run relevant checks and inspect their outputs.
6. Fix confirmed issues and verify again.

Agent roles and skills improve consistency; they do not guarantee correctness. Repository inspection, tests, independent review, and deployment checks remain necessary.

## UI design checks
For frontend/UI projects, the kit has its own check for generic-template patterns (standard and max tiers). Run it on the UI source folder:

    node scripts/uca-design-check.cjs src/

It catches common template tells; a clean result does not prove the design is good, and it cannot tell whether code was written by AI. Run it only if the project has the relevant UI source directory, and do not report success unless the command was actually run.
