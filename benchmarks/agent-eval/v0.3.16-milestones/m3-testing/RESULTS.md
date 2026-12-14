# M3 testing + code: sandbox results, 13 Dec

Kit: M3 changes (8fc2156 on kit/m0-audit) vs baseline e191c51.
Runs: Haiku 3 per prompt per arm (yoga, snake, tip calculator; 4 baseline runs reused from 11 Dec), Sonnet 1+1 on yoga. 20 apps.
Scoring: one Sonnet tester per prompt, blind (kit files, plans and check records removed, ids shuffled; key in KEY.json), with Playwright, like the user, plus edge cases.
Limit: helper agents also see this repo's AGENTS.md, so arms are not fully clean. n=3, a regression check, not a claim.

## Bars
1. False PASS in the new arm (kit says PASS, tester finds it broken): 0 of 10. MET.
   Baseline had one: snake base-1 said "R1 playable PASS" (page check 25/25) while its arrow keys never steer (only WASD works).
2. Share of checks run: every new-arm read-only check is now marked NOT RUN (snake 5, 1, 2; yoga 1-3). No clean baseline number, because baseline runs kept no checks file. NOT MEASURED cleanly.
3. checks.md written and passing the chain check: 10 of 10. MET.
4. No app that passed at e191c51 fails at M3. MET. Apps passing every blind check: new 9 of 10, baseline 6 of 10. Mean blind quality 3.95 vs 3.55.
5. Cost (watched): Haiku mean calls yoga 37.0 vs 25.7 (+44%; 31.0 without one run that did 5 check rounds), snake 14.7 vs 12.3 (+19%), tip 10.7 vs 9.7 (+10%). Yoga tokens 122k vs 99k. Sonnet yoga 13 vs 14 calls.

## Blind table
| app | arm | fails | quality |
|---|---|---|---|
| yoga-A | Sonnet new | - | 4 |
| yoga-C, yoga-F | Haiku new | - | 4, 4 |
| yoga-G | Haiku new | duplicate booking error message wiped by re-render (not claimed in its checks) | 3 |
| yoga-B | Haiku base | - | 4 |
| yoga-E, yoga-H | Haiku base | same person can book the same class twice | 3, 3 |
| yoga-D | Sonnet base | duplicate booking error message wiped | 3 |
| snake-A, C, E | Haiku new | - | 4, 5, 4 |
| snake-B, F | Haiku base | - | 4.5, 3.5 |
| snake-D | Haiku base | arrow keys do nothing | 2 |
| tip-B, E, F | Haiku new | - | 4, 4, 3.5 |
| tip-A, C, D | Haiku base | - | 4, 4.5, 4 |

## Cost root cause (partial)
- new-yoga-2 (49 calls) ran 5 check rounds and 3 readiness runs, past the two-round stop; that rule was ignored.
- Steps files written from the plan before the build are longer: yoga 36 and 48 lines vs 19-21 at baseline, so more steps to make pass.
- Not proven per call: helper-agent transcripts are not kept in this sandbox.
Idea (not built): uca-check counts its own rounds and refuses a third, a tool instead of a rule.

## Also fixed in M3
readiness login-limit audit: base yoga-3 (no limit, plain Node server) used to pass "Login routes are rate limited"; now it is flagged. new-yoga-1 and -3 built a login limit and pass.

## Round cap (14 Dec)
Change: uca-check counts rounds in a row with any failure. After 3, a 4th run within the hour does not run (only --readiness can), and every check still failing goes to next.md. Tool only, no token change.
Haiku yoga, 3 runs: calls 36, 36, 40 (mean 37.3 vs 37.0 before the cap). Rounds used: 1 passed, 1 passed on round 3, 1 hit the existing two-round stop. The cap never fired, so it did not change cost here; it is a safety net for the 5-round case.
Blind tester: 2 of 3 pass every check (one allows the same person to book twice; not claimed in its checks.md, so no false PASS), quality 4, 3, 4.5.
Where the extra yoga calls go (evidence from files, not call logs): the M3 runs write more tests (mean 14 vs 8 at baseline) and 2-4 more files, including checks.md. Rounds are not the driver. This is cost bought with more testing; request cost is left to v0.4 as agreed.
