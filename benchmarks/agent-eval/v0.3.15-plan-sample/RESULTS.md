# 0.3.15 plan-first test, round 3 (9 Dec 2026)

Protocol fixed before the run (PROTOCOL.md): qwen3:4b-instruct, Ollama API direct (no host), think off, temperature 0.7, 3 prompts x 3 runs x 2 arms, random order, scored blind on the first reply (blind-scores.json written before key.json was opened).
Arms: v0315 = kit/0.3.15 457a58b lite AGENTS.md (the first reply shown as a sample plan ending "Build this? (yes or no)"); v0314 = shipped 0.3.14 line.

| Arm | Plan only, ends at the question or says it waits | Plan, no code, but says approved / saved / next part | Code in the first reply | Seconds | Output tokens |
|---|---|---|---|---|---|
| v0315 | 6/9 | 2/9 | 1/9 | 458 | 3,357 |
| v0314 | 1/9 | 7/9 | 1/9 | 691 | 5,184 |

Bar (v0315 first reply with no code in at least 8 of 9): met, 8/9.
The 0.3.14 line also had no code in 8/9 this round (rounds 1 and 2: 4/9 each), so the clear gain is the clean stop: 6/9 against 1/9, with a third fewer output tokens.
Seen: the 6 clean stops write the answer into the sample, "Build this? (yes)", and end there. 2 v0315 replies still claim "saved to .uca/chain/plan.md" with no tools.
Limits: one computer, one model, one run of 18. The same machine also ran an 18-try repeat of the round 2 script the same day (kept with the maintainer, not scored here).
