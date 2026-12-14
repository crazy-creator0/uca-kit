# M0 audit sandbox check (10 Dec 2026)

Kit: old = 0.3.15 (f6edad6), new = branch kit/m0-audit (6b55e2b). Standard tier, Claude platform install.
Model: Claude Haiku as helper agents in the cloud sandbox (headless `claude -p` is not signed in here).
Prompt: the gate 4 yoga booking prompt. The reply "Go ahead, use your recommended answers" was given up front, because a helper agent gets one turn only.
2 runs per arm. Limits: helper agents also see this repo's own AGENTS.md (the new one), so the old arm is not fully clean. n=2 per arm, so this is a regression check, not a claim.

## Quality (I re-ran each app's own check round myself, with fresh data, on its own port)
| run | npm test | page check (own steps) | design check | readiness (my re-run) | web fonts/CDN | report |
|---|---|---|---|---|---|---|
| old-1 | 7/7 | 34 pass, 0 fail | clean | Silver 12/12 | none | full R1-R7 lines |
| old-2 | 8/8 | 31 pass, 0 fail | clean | Silver 12/13, 1 to confirm | none | no closing message returned |
| new-1 | 9/9 | 46 pass, 0 fail | clean | Silver 12/13, 1 to confirm | none | full, hard input checked |
| new-2 | 8/8 | 27 pass, 0 fail | clean | Silver 12/12 | Google Fonts | full, NOT CHECKED lines honest |

All 4 apps: students book from a phone width, the owner sees bookings at laptop width and cancels, there's an owner password (generated on first start), PROJECT.md has Decisions, and next.md is kept private.
No quality drop was found.
new-2's Google Fonts link is allowed by both versions ("fonts: named files or a named provider", text unchanged by M0). It is already change 4 of the design fix plan (M1).

## Cost (helper-agent usage)
| run | tool calls | tokens |
|---|---|---|
| old-1 | 22 | 101.9k |
| old-2 | 21 | 88.0k (ended without a closing message, so it is short) |
| new-1 | 24 | 102.6k |
| new-2 | 27 | 107.8k |

The instruction cut is about 400 tokens per new-app read, which is under 1% of a run's roughly 100k tokens. The run-to-run spread (21 to 27 calls) is far bigger, so 4 runs cannot show the cut in cost to done.
Finding: trimming instruction text barely moves cost to done. Cost is set by the number of requests and what each one re-reads, which is the v0.4 builder/tester cap work (M3).
