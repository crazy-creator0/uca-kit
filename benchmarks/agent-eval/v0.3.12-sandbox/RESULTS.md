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
