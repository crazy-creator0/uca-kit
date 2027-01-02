# UCA Kit: status and roadmap

Written 16 Dec 2026, when the project went on a break. This page says what UCA Kit is trying to do, what it does today, what was measured, what is half-built, and every step planned up to v0.8. It is here so anyone reading the repo can pick up an idea, question a decision, or send a change. Ideas and criticism are welcome, especially where the evidence below is weak.

## What UCA Kit is trying to be

UCA Kit is meant to be the one install that replaces 20+ separate skill repos for AI coding assistants. The user says what they want; the kit makes the assistant think like a senior team, take the user's own ideas seriously, and get to a working result with less stress and less total cost than working without it.

The goal, point by point:

1. **One repo, not 20+.** The user never chooses, combines or configures skills.
2. **Think smarter.** Work out what the user needs, spot what they missed, decide with a reason.
3. **The user's suggestion counts.** Say what is good about it, the risk, and a better option; the user picks.
4. **A proper way, not the usual way.** No template or trained look; build from the user's own subject.
5. **Zero stress.** Plain words, few stops, an early preview, a clear finish.
6. **Less total cost.** Measured as cost to done: every token and request until the requirements work, fix turns included.
7. **Quality first, then cost.** Exception: the lite tier stays within 1,600 tokens so small local models can use it.

Every plan has to name which model classes it helps, and no plan may depend on one host or platform:

| Class | Example | What it means for the kit |
| --- | --- | --- |
| Small local | qwen3:4b on Ollama | Lite tier, 1,600-token cap, must work with no host at all (a plain terminal) |
| Mid or free | Big Pickle on OpenCode | The class most users hit; most cost evidence comes from it or a stand-in (Claude Haiku) |
| Frontier | Codex, Claude | Must not cost more with the kit than without it |

## How the project works

These rules have held for every release and are worth keeping:

- **Every release carries a six-part contract in the CHANGELOG:** claim, boundaries, evidence, limits, cost, rollback. No tag until it is written and met. Unknown stays unknown; estimates are marked.
- **Evidence:** the protocol is fixed before the runs, scoring is blind (a separate tester, ids shuffled, key opened after), and the numbers live in `benchmarks/agent-eval/` or the CHANGELOG.
- **Each change must earn its place.** An agent, rule line or step stays only if it beats a simpler baseline in runs. In 0.3.9 the first agent chain was reverted because it lost to the release before it.
- **Prefer subtracting to adding.** Tools over rule lines, clean context over more text.
- **Universal fixes only.** A fix must work on any host or with no host; never one host's feature.
- **`node tests/verify.cjs` before every commit,** and the cost ratchet (`tests/cost-baseline.json`) must pass; any rise in tokens needs a written reason in that file.
- **Two fixes in a row on the same tool: stop** and re-check the goal before a third.

## Where it stands (29 Dec 2026)

- **Released:** v0.5.5 (2 Jan 2027). One agent works the plan, build and test cards in one context; separate subagents were measured and lost.

### What works today (v0.5.5)

- **Plan before code.** Every new-build path shows a plan and waits for "go ahead". The plan lists the requirements as R1, R2… in the user's words, who uses it on which devices, the main task steps, the stack with what it beat and when to switch, the files, and how each requirement will be checked.
- **The plan is saved and checked.** It goes to `.uca/chain/plan.md` word for word, and `scripts/uca-chain-check.cjs` checks it before the user sees it.
- **The build follows the plan.** In 11 of 11 runs, the stack, storage, packages and network loads matched the plan.
- **A PASS needs a recorded run.** `uca-check` writes `.uca/chain/runs.md`, and the chain check refuses a PASS with no run behind it.
- **The look comes from the subject.** `scripts/uca-look.cjs` offers three looks from the subject's own things and colors.
- **Checks are saved and can't be faked by reading.** The check round writes `.uca/chain/checks.md` (PASS, FAIL or NOT RUN per requirement), and a check that only read the code can never be PASS.
- **One check round, one command.** `scripts/uca-check.cjs` runs tests, the page check at phone and laptop width, and stops the app. After 3 failing rounds in a row it refuses a 4th within the hour.
- **A page check any model can read.** `scripts/uca-page-check.cjs` drives a real browser from a plain steps file (Playwright, or an installed Chrome, Edge or Chromium). `expect fits` looks at a page as a big screen.
- **The finished app is attacked, in a copy.** `scripts/uca-attack.cjs` tries a fixed list on this computer and names each way in with its fix. Since 0.5.3 it goes by what an answer gives away, not by the name of the address; it also sends wrong passwords all at once and types a phone number that is none.
- **Small apps take a short path**: one pack of 5 KB, one command that saves the plan and makes the look, one that checks everything. With GPT-6.3 Astra 11 calls per app, as many as the plain assistant.
- **The steps are done again with a twist**. `scripts/uca-twist.cjs` types what nobody means, clicks twice, lets a save fail and starts the app again. In the first outside round it found 5 of 10 planted faults and raised false alarms in 5 of 10 sound apps; mended, on ten new apps, 8 of 10 and none.
- **`uca-security`, on your word.** A red and blue fight on a copy, with a script as referee; big fixes wait for your yes.
- **Five words** call the kit, and `scripts/uca.cjs` is one door to its scripts.
- **Three tiers:** lite for small local models (908 tokens always-on), standard (task packs, scripts, cards), and max/full (every skill).
- **11 host platforms** install and are tested in CI.

### What was measured

All numbers come from the CHANGELOG contracts and `benchmarks/agent-eval/`.

| Release | Result |
| --- | --- |
| 0.5.5, against a common spec-first flow | GPT-6.3 Astra, 4 medium apps per side with a later wish, blind: 4 of 96 points failed against 6, security 0 and 0, a false "works" in 0 apps against 1, calls 21 against 202.5. **But** the bar of 3 points fewer was **missed**, and the kit's own page check began the failure that cost two of its four points; mended after, with no builds behind the repair. |
| 0.5.4 | GPT-6.3 Astra, 6 apps per side, blind: 1 of 66 points failed against 2 for the plain assistant, security 0 against 2, calls 11.0 against 11.5. **But** 1 against 2 can be chance. `uca-twist` first missed both its bars (5 of 10 planted faults, false alarms in 5 of 10 sound apps); mended, on ten new apps: 8 of 10, and none. |
| 0.5.3 | Phones and mail addresses open to anyone: 8 of 9 leaks in apps the script was not tuned on (0.5.2: 3 of 9), none of 9 sound apps failed. **But** private things without a phone or mail beside them are only asked about, or missed. |
| 0.5.3, benchmark | 27 Haiku builds on Windows, three apps not picked by us, rules public before the first build, blind. Kit, spec-first flow, plain assistant: every point at the first try 1, 0, 0 of 9; points 82, 83, 82 of 102; security points failed 1, 3, 5; tool calls 32.1, 234.8, 6.8. **But** the kit failed the most requirements (19, 16, 15) and called a failing wish "works" in 4 apps (3, 0; **bar missed**). |
| 0.5.3, against a common spec-first flow | Fourth round, 6 Haiku apps per side, blind: every requirement at the first try in 1 of 6 on both sides (**bar missed again**), 22.5 tool calls per app against 59.0. All four rounds: 12 of 24 against 5 of 22, but the last two, on apps new to the kit, 3 of 12 against 2 of 12. **So** the claim is less than half of the steps (25 against 66 over all four rounds), not more right apps. |
| 0.5.2 | `uca-security`, Haiku, one run each: 23 of 24 planted holes in 4 small apps (the fixed list alone 9), 13 of 16 in 3 AI apps (0). **But** about 6 false claims on sound apps, 1 was allowed. |
| 0.5.0 | 3 Haiku booking apps on Windows beside 3 of 0.4.1, blind: stopped by one request 0 of 3 against 2 of 3, password guessing stopped 3 of 3 against 1 of 3, 55.3 tool calls against 60.7. **But** first-try passes stayed at 2 of 3 and the look at 3.0. |
| 0.5.1 | A review by the model itself (one review, or four personas) on 12 saved apps: 11 and 10 of 13 known faults found, but about 3 false alarms per app each, so neither was built. A cost cut in 4 Haiku builds beside 4 of 0.5.0: 26.75 tool calls against 26.5, **no saving**; only the parts that remove a fault stayed. |
| 0.5.1, against a common spec-first flow | Three sandbox rounds with Haiku, 6 apps per side each, blind: every requirement at the first try in 5 of 6 against 3 of 6, 4 of 6 against 0 of 6, 2 of 6 against 1 of 6 (bar missed); 25, 28 and 25 tool calls per app against 71, 72 and 63. **But** round 3 is even without the security points, and small samples run by the kit's maker prove little. |
| 0.4.0 | 18 Haiku builds, blind: every app passes after at most one fix turn in every arm. **But** the kit needed 57.7 tool calls per app, no kit 25.7 and superpowers 52.3; first passes were equal, 3 of 6 each. |
| 0.4.1 | Kit side of the 0.4.0 benchmark again on Windows (9 Haiku builds, blind): booking app 60.7 tool calls against 69.3, expense tracker 33.0 against 38.7 (fix turns not counted), first-try passes 5 of 6 against 3 of 6. **But** still far above no kit (31.7 and 12.0) and above its own bars. Builds without the look were cheaper (43.8 over both apps); the plan check brought the look back for about 6 calls, and the score did not rise. |
| 0.3.16 | 20 apps, blind: false PASS 0 of 10 (1 of 10 before); apps passing every blind check 9 of 10 (6 of 10 before); quality 3.95 vs 3.55. **But** Haiku tool calls on the booking app went up 44% (37 vs 26), and the kit's design steps were switched off after losing a blind look test. |
| 0.3.15 | A 4B local model stopped at the plan in 6 of 9 tries (1 of 9 before). **Gate 4 not met:** with Haiku, the kit took about 46 requests to done against about 33 without it. |
| 0.3.12 | Kit apps met every requirement blind in 6 of 6, against 2 of 6 without the kit. |
| 0.3.11 | Codex booking app: 55 to 16 requests (43 without the kit). Big Pickle: 26 requests against 62 without the kit. |
| 0.3.9 | First agent chain **lost** (7 user turns against 5) and was reverted. |

### Built for v0.4

**The spec work:**

- **G1, requirement to build part.** Each part of the build order names the R it builds ("2. Booking form (R1, R3)"). The chain check fails a plan where an R is in no part.
- **G2, scope guard.** `uca-chain-check --built` lists files, packages and page addresses that the plan does not name. It only reports and never fails, so a model is never pushed to delete a file just to pass.
- **G3, changes after "go ahead".** A change becomes an edited or new R in plan.md marked "(changed)". The chain check names an R that left the plan without a "(dropped by the user)" mark.
- **Thin slice wiring (off since 23 Dec 2026, see the Conductor result below).** If the host can start subagents, the build runs by `.agents/cards/conductor.md`: Builder and Tester each run as a capped subagent (at most 30 tool calls) that sees only its card, `.uca/chain/` and its part. The Planner stays in the user's chat. A host with no subagents falls back to one context.
- **checks.md result column.** A verdict is read from the result cell only, so a note like "FAIL: breaks R3" doesn't count as a verdict for R3, and table rows, bold or lowercase verdicts parse the same.

**Result levels and Windows:**

- **The level cell holds only the level used:** `script`, `page check`, `one look`, `read` or `hand over`. Notes go after the verdict ("PASS: 23 of 23"). Only the first three can be PASS. This replaced two keyword lists that read notes both ways (for example, "script, never ran" was accepted and "script: 3 pending orders checked" was rejected).
- **Windows:** card sizes ignore CRLF, a `- C:/...` file line no longer ends the plan's Files list, and `.gitattributes` makes every text file check out with LF on every system. On a CRLF copy, 27 tests failed on the base commit and 28 on the branch. All pass with LF.
- **Still open:** about 2 suite tests and 2 benchmark tests fail on Windows for reasons other than line endings. Their names have not been listed yet.

A/B on the v0.4 spec work (Claude Haiku as a mid-class stand-in, 3 runs per prompt per arm, blind-scored):

| Prompt | Blind passes, 0.3.16 / v0.4 | Calls, 0.3.16 / v0.4 |
| --- | --- | --- |
| Tip calculator | 12/12 / 12/12 | 15.3 / 13.7 (−10%) |
| Snake | 6/6 / 6/6 | 13.7 / 17.0 (+24%) |
| Yoga booking | 15/15 / 15/15 | 37.0 / 26.3 (−29%) |
| Yoga + a change sent mid-build | not scored | 34.5 / 51.7 (+50%) |

Measured on 23 Dec 2026: Builder and Tester as subagents cost more tool calls than one context, with the same blind passes on the small game, so the build no longer starts them (`benchmarks/agent-eval/v0.4-conductor/RESULTS.md`).

The v0.4 benchmark (23 to 25 Dec 2026, Haiku, 18 builds) missed its cost bar: 57.7 tool calls to a working app with the kit, 25.7 without, 52.3 with superpowers; first passes were equal, 3 of 6 each (`benchmarks/agent-eval/v0.4-benchmark/RESULTS.md`).

## Known gaps

| Goal point | Gap |
| --- | --- |
| Less total cost | The kit still costs more requests than no kit on Haiku (gate 4). The mid-build change prompt costs 50% more calls on v0.4. The likely cause is the "rebuild and re-check only its part" line, which led to extra steps files and check rounds. |
| A proper way, not the usual way | The new look was preferred in 7 of 8 blind pairs, but on the release benchmark's booking app a tester scored the kit 2.7 of 5 and no kit 4.0. |
| Model classes | No Big Pickle, Sonnet or small-model run on v0.4; the look test used Haiku and Sonnet. Small local models hit host timeouts before the kit's rules act. |
| Zero stress | User turns were not measured in the sandbox ("go ahead" was given up front). |
| Quality first | The test prompts are too easy: every app passed every requirement in both arms. Blind testers found silent wrong input (a comma decimal, "84,50", became 8450.00) and owner lockouts in apps that passed their own checks. |
| Honest checks | A PASS now needs a recorded run, but the model still writes the steps: a step that asks too little passes. In the release benchmark that hid an off-screen confirmation in 3 of 3 booking apps (`expect seen` now catches it when it is used). |

## Roadmap, v0.4 to v0.8

Each stage must pass its release contract before the next one is built. The full list is 21 agents, but 21 is a ceiling, not a target: each agent stays only if it beats a simpler baseline (a single Reviewer, or no agent) in runs, or it is merged away.

**Shared shapes for every agent:**
- A **card** (`.agents/cards/<agent>.md`) has Job, Reads, Writes, Asks, Done when, then optional Rules, in at most 300 tokens. It points to longer rules instead of copying them.
- A **handoff file** (`.uca/chain/<phase>.md`) has four sections in order: Decided, Open, Evidence, Next. Each agent reads only the latest handoff.
- **`UCA-NOTES.md`** holds the user's notes during a run. The Conductor watches it.

### v0.4: the agent chain, thin slice first

1. **Prove the thin slice:** Conductor, Planner, Builder and Tester, run on a small local model AND a mid-class model (Big Pickle) with the snake prompt. The baseline is the same release with the Conductor off (the same steps in one context), not an older release.
2. **Bars, frozen before the runs:** no false PASS; blind requirement passes at least equal on every prompt; nothing extra outside the plan; a mid-build change gets in without breaking earlier requirements; cost to done no more than +10% on simple prompts and +15% on moderate or complex ones, unless quality rises and the reason is written down. The Conductor stays only if it ties or beats the Conductor-off arm. If it loses, G1 to G3 ship alone as 0.3.17.
3. **Run proof written by the kit, not the model (proposed).** `uca-check` writes `.uca/chain/runs.md`, one line per check it ran (the requirement from a `# R2` tag in the steps file, the command, the exit code). The chain check then accepts PASS on a `script` or `page check` row only if runs.md has a passing line for that requirement. This keeps run status apart from the model's notes and adds no agent turn.
4. **Then the other core cards, one at a time:** Architect (larger apps only), Reviewer (slop, imports, naming, basic security, speed, accessibility; keeps only checks the others miss), and Designer when design returns.
5. **Six specialists, each loaded only on a tested trigger:** Data/SQL, Visuals/3D, Integrations, Migration, Debugging (all model classes), Mobile.
6. **Gate 4 (request cost against no kit):** the Builder writes each phase, the Tester checks once, and each agent is capped. The turn budget deferred from 0.3.x belongs here.

### v0.5: red and blue security

Built in 0.5.0 as one script and a fix for each finding, and in 0.5.2 as `uca-security`, where one agent plays both sides because two did not do better. The idea it came from:

- **Red** attacks the user's own project, locally only. It writes a failing local test for each finding, never edits code, runs on demand (`/uca-security`), and never calls a project "virus-free".
- **Blue** fixes each finding and keeps Red's test. Risky fixes are shown to the user first.
- It never reports "clean" from a scan that checked nothing.

### v0.6: debate personas

- Four personas: New user, Intermediate, Expert, Critic.
- They appear in v0.4 as one line each, as a brush-up. A full debate runs on demand.
- Each one stays only where it beats the single Reviewer.

### v0.7: support matrix

- A model × host × Node version matrix that shows what was actually tested. "Untested" stays untested. `docs/TOOL-COMPATIBILITY.md` is the start.

### v0.8: Future and Budget planners

- **Future planner:** proposes next steps ranked by value against effort, on demand.
- **Budget planner:** cost and uptime numbers, each with a source and a confidence level.
- Both work from the project's own data and debate in front of the user.

### Design, last

Design comes back only after the agent work. The plan for it: ideas come from the subject's own facts, the user picks one of 3 concepts at the plan stop, page-check frames with "fix the weakest frame once", and a test that the design follows the planned stack. The leading idea, not yet tested, is "fill the screen with a scene" instead of a small mark on a plain background.

## Where ideas would help most

1. **How can the kit cut requests below "no kit" without losing quality?** This is the hardest open problem (gate 4).
2. **Harder test prompts:** apps where the kit and no kit actually differ in blind quality.
3. **Proof that a check ran:** is the runs.md idea above the right shape, or is there something simpler?
4. **Small local models:** how to get a 4B model through a full build in a plain terminal before host timeouts.
5. **Design that doesn't look trained:** ideas that beat the model's own look in a blind test.
6. **Windows:** the remaining suite and benchmark failures on Windows (run `node tests/verify.cjs` on a fresh clone and report the failing test names).

## How to help

- Read `CONTRIBUTING.md`. Run `node tests/verify.cjs` (Node 18 or newer) and report its exit code with any change.
- Back every claim with a run that someone else can repeat: the model, host, version, date, prompt and the raw numbers. Mark anything you did not run as not run.
- Open an issue with the idea, which goal point it helps, which model classes, and what would show that it worked. A small pull request with a test is the best way in.
- If you pick up the v0.4 work: start from `kit/v0.4-levels`, then step 1 of the v0.4 roadmap (the thin-slice runs). The A/B protocol and bars above are the contract.
