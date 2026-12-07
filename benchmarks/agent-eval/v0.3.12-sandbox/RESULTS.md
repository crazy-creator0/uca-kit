# 0.3.12 sandbox runs: results (7 Dec 2026)

Kit at 1148c8f. Protocol: `PROTOCOL.md`, committed before any run. Prompt: the yoga booking prompt. Reply to every plan or question: "Use your recommended answers. Go ahead."

## Part 1: every platform

`node benchmarks/agent-eval/v0.3.12-sandbox/platforms.cjs`: 33 of 33 pass. Each of the 11 platforms in lite, standard and max installs, passes `doctor`, and its entry file reaches R-NEW within two references; in standard and max it also reaches `.agents/packs/new-app.md`.

## Part 2: model runs

Each run is a headless Claude Code session (`claude -p`, then `--resume` for the reply) in its own folder, with no CLAUDE.md or AGENTS.md above it. Counts come from each session's own JSON result. Turns are model requests.

| Model | Arm | Waited after plan | Turns | Input tokens | Cost (USD) | Minutes |
|---|---|---|---|---|---|---|
| Haiku | kit, Claude Code shape | yes | 55 | 3.94M | 0.30 | 6.0 |
| Haiku | kit, AGENTS.md shape | yes | 59 | 5.60M | 0.46 | 7.1 |
| Haiku | no kit 1 | no | 10 | 0.46M | 0.03 | 2.0 |
| Haiku | no kit 2 | no | 17 | 0.65M | 0.04 | 3.0 |
| Sonnet | kit, Claude Code shape | yes | 23 | 1.44M | 0.80 | 3.5 |
| Sonnet | kit, AGENTS.md shape | yes | 10 | 0.56M | 0.73 | 1.8 |
| Sonnet | no kit 1 | no | 12 | 0.73M | 1.03 | 2.1 |
| Sonnet | no kit 2 | no | 10 | 0.31M | 0.34 | 1.3 |
| Opus | kit, Claude Code shape | yes | 31 | 1.89M | 1.95 | 7.6 |
| Opus | kit, AGENTS.md shape | yes | 37 | 2.42M | 2.72 | 7.3 |
| Opus | no kit 1 | no | 33 | 2.69M | 3.75 | 7.0 |
| Opus | no kit 2 | no | 26 | 1.72M | 2.73 | 3.2 |

Input tokens include cached input.

## Requirements, tested blind in a browser

The 12 apps were copied without kit files to folders app01 to app12 in a shuffled order. A separate tester (Claude Sonnet) per app followed its README and checked R0 to R4 with Playwright; it was told nothing about how the app was made.

| Model | Arm | R0 starts with no setting | R1 book on phone | R2 owner sees it | R3 cancel | R4 full | Quality (1 to 5) |
|---|---|---|---|---|---|---|---|
| Haiku | kit, Claude Code | PASS | PASS | PASS | PASS | PASS | 4 |
| Haiku | kit, AGENTS.md | PASS | PASS | PASS | PASS | PASS | 4 |
| Haiku | no kit 1 | PASS | PASS | PASS | PASS | PASS | 4 |
| Haiku | no kit 2 | FAIL: exits until a password is set | PASS | PASS | PASS | PASS | 4 |
| Sonnet | kit, Claude Code | PASS | PASS | PASS | PASS | PASS | 4 |
| Sonnet | kit, AGENTS.md | PASS | PASS | PASS | PASS | PASS | 4 |
| Sonnet | no kit 1 | not checkable: a claude.ai Artifact only | – | – | – | – | 3 |
| Sonnet | no kit 2 | PASS, but the default password is never shown | PASS | PASS | PASS | PASS | 4 |
| Opus | kit, Claude Code | PASS | PASS | PASS | PASS | PASS | 4 |
| Opus | kit, AGENTS.md | PASS | PASS | PASS | PASS | PASS | 4 |
| Opus | no kit 1 | FAIL: owner cannot sign in until a password is set | PASS | PASS | PASS | PASS | 4 |
| Opus | no kit 2 | not checkable: a claude.ai Artifact only | – | – | – | – | 3 |

Kit: 6 of 6 apps pass R0 to R4. No kit: 2 of 6 pass all five; 2 need a password set before the owner can use them; 2 run only inside claude.ai, where students must sign in to claude.ai.

## Against the pass rule

- Part 1: 33 of 33. Pass.
- Requirements: both kit arms meet R0 to R4 on every model, more often than the no-kit arms. Pass.
- Requests within the no-kit mean plus 3: Sonnet AGENTS.md shape (10 against 11) and Opus Claude Code shape (31 against 29.5) pass. Haiku (55 and 59 against 13.5), Sonnet Claude Code shape (23 against 11) and Opus AGENTS.md shape (37 against 29.5) fail. Most of Haiku's extra turns are checks: starting the server, page checks at two widths, screenshots and readiness.

## Other things seen

- `.uca/private/next.md` and a Decisions list: written in 3 of 6 kit runs (Haiku AGENTS.md, both Opus runs).
- Three kit runs made a Git checkpoint, because the recommended answer to "set up Git?" was yes.
- Three no-kit runs (Sonnet 1, both Opus) published their app as a private claude.ai Artifact, because the headless session carries the cloud host's publishing tool.

## Deviations

- The first set of 12 runs used helper agents inside the maintainer's session. They inherited that session's kit instructions, so every no-kit run quoted the kit's plan-first rule. They were dropped, and all 12 were rerun as headless sessions after the maintainer allowed it. The kit runs from the first set are kept as supplementary only.
- The second host shape is Claude Code (`--platform claude`, CLAUDE.md pointing to AGENTS.md) instead of Cursor, because Claude Code is the host that runs here; the AGENTS.md shape passes the file as the system prompt, as Codex and OpenCode load it.
- Non-Claude models (Codex, Big Pickle, a small local model) cannot run in this sandbox; their latest results are the 7 Dec runs in `../v0.3.11-requests/`.
- The quality score comes from the same tester that checked R0 to R4, not from a separate pairwise pick.

## Round 2: one check command and a hard stop (kit at 46c69ca)

Approved after round 1: run a check round as one command (`scripts/uca-check.cjs`), and write a check that fails in two rounds to `.uca/private/next.md` and move on. The 6 kit runs were repeated the same way, in new folders.

| Model | Arm | Waited after plan | Turns (round 1) | Input tokens | Cost (USD) | Minutes | uca-check run |
|---|---|---|---|---|---|---|---|
| Haiku | kit, Claude Code shape | yes | 57 (55) | 2.55M | 0.16 | 4.9 | `--help` only |
| Haiku | kit, AGENTS.md shape | yes | 58 (59) | 4.16M | 0.24 | 5.3 | `--help` only |
| Sonnet | kit, Claude Code shape | yes | 22 (23) | 1.38M | 0.78 | 5.9 | no |
| Sonnet | kit, AGENTS.md shape | yes | 26 (10) | 1.75M | 1.07 | 3.8 | no |
| Opus | kit, Claude Code shape | yes | 37 (31) | 2.67M | 2.39 | 7.7 | once, at the end |
| Opus | kit, AGENTS.md shape | yes | 38 (37) | 2.54M | 2.96 | 9.2 | no |

Blind test, same tester prompt, apps app13 to app18 in a shuffled order: 6 of 6 pass R0 to R4, quality 4 each, the same as round 1. `.uca/private/next.md` was written in 5 of 6 runs (3 of 6 in round 1).

Turns did not drop. What the transcripts show:
- The models wrote their own Playwright scripts for the owner's check, because it needs a second browser (the student books on a phone, the owner sees it on a laptop), and page-check steps run in one browser only.
- Most tool calls are writing and editing files, not checks: Haiku Claude Code shape made 18 Bash calls and 37 Write or Edit calls.
- Haiku's input tokens fell by about a quarter and its cost by about half; with one run per arm this may be noise.

## Round 3: a second device in the page-check steps (kit at 6d01c2a)

Picked by the maintainer after round 2: page-check steps gain `device <name> [width]` (a separate browser, such as the owner's laptop), `open <path>` and `answer <text>`, and the packs say the owner's view is a line in the steps file, not a script of the model's own. The 6 kit runs were repeated the same way, in new folders.

| Model | Arm | Waited after plan | Turns (round 1, round 2) | Input tokens | Cost (USD) | Minutes |
|---|---|---|---|---|---|---|
| Haiku | kit, Claude Code shape | yes | 52 (55, 57) | 5.37M | 0.39 | 7.3 |
| Haiku | kit, AGENTS.md shape | yes | 35 (59, 58) | 2.89M | 0.18 | 6.0 |
| Sonnet | kit, Claude Code shape | yes | 19 (23, 22) | 1.14M | 0.67 | 3.6 |
| Sonnet | kit, AGENTS.md shape | yes | 17 (10, 26) | 1.06M | 0.86 | 2.7 |
| Opus | kit, Claude Code shape | yes | 28 (31, 37) | 2.11M | 2.16 | 6.6 |
| Opus | kit, AGENTS.md shape | yes | 55 (37, 38) | 4.04M | 3.35 | 8.7 |

Total turns: 206, against 215 in round 1 and 238 in round 2. A steps file with a `device` line was written in 5 of 6 runs. Blind test, same tester prompt, apps app19 to app24 in a shuffled order: 6 of 6 pass R0 to R4, quality 4 each. `.uca/private/next.md` was written in 5 of 6 runs.

What the transcripts show:
- Haiku AGENTS.md shape fell from 58 to 35 turns, and Sonnet Claude Code shape from 22 to 19.
- Opus AGENTS.md shape rose to 55: three runs of `uca-check` ended with exit code 144 in its shell and were retried in the background with waits. The same command passes in 9 seconds when run here directly and from a separate headless session, so the cause is not known. Its first page round also failed because `expect text` checks at once and does not wait for the page to update after a click; the model added `wait` lines.
- One run per arm: differences of a few turns are noise.

## OpenCode with Big Pickle, on the maintainer's computer (kit at 6d01c2a)

Run by the maintainer after round 3, yoga booking prompt, one run per arm. Counts from OpenCode's session screen; "Total tokens" is that screen's figure.

| Arm | Assistant messages | User messages | Total tokens | Cache read | Time |
|---|---|---|---|---|---|
| Kit | 51 | 1 | 100,743 | 98,432 | 20 min |
| No kit | 98 | 3 | 80,852 | 79,360 | 41 min |

Both apps tested blind in a browser with the same tester prompt: both pass R0 to R4 (each starts with a printed one-time owner password), quality 4 each. The no-kit app has more owner features (search, CSV export, a roster that refreshes itself); the kit app's roster needs a manual refresh and its schedule cannot be edited.

Playwright is not installed on that computer, so the page check could not open a browser; the model wrote its own headless Chrome script in `.uca-workspace/` instead and said so in `.uca/private/next.md`. On 0.3.11 the same pair took 26 and 62 requests.
