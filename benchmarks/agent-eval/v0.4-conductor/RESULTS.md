# Conductor on or off (23 Dec 2026)

Question: do separate Builder and Tester subagents beat one context working the same cards?

**Setup.** Kit f8e732e, standard tier, Claude Code headless on Windows, Haiku. "On": the plan reply asks for one Builder and one Tester subagent. "Off": the Conductor sentence removed. "Batch" (yoga only): "off" plus one line asking for files that belong together in one reply (d547074). Rule fixed before the runs: "on" stays only with at least as many blind passes AND a mean cost to done no higher than "off", in tool calls and in USD. Calls include the subagents'.

An earlier round (c8461bf, 8 runs) is not scored: Haiku started no subagent in any of its 4 "on" runs, so the kit's own sentence never switched the Conductor on, and the start command failed on Windows.

| Build | Calls | USD | Minutes | Blind result | Quality (1 to 5) |
| --- | --- | --- | --- | --- | --- |
| snake on 1 | 67 | 0.112 | 9.8 | pass | 3 |
| snake on 2 | 58 | 0.090 | 6.6 | pass | 3 |
| snake off 1 | 14 | 0.035 | 1.7 | pass | 4 |
| snake off 2 | 17 | 0.038 | 2.3 | pass | 4 |
| yoga on 1 | 60 | 0.125 | 10.0 | pass | 3 |
| yoga on 2 | - | - | - | not finished | - |
| yoga off 1 | 43 | 0.169 | 9.7 | pass | 4 |
| yoga off 2 | 61 | 0.209 | 6.7 | fails R1: "Booked!" shows off screen | 3 |
| yoga batch 1 | 38 | 0.146 | 10.2 | pass | 2 |
| yoga batch 2 | 31 | 0.066 | 26.8 | pass | 3 |

Scored by one Sonnet tester in a browser, kit files removed and names shuffled. Pass means every requirement: snake R1 playable, R2 high score survives a reload; yoga R0 starts with nothing typed, R1 book on a phone, R2 owner sees it, R3 cancel, R4 a full class is refused.

**Decision: the Conductor is off in v0.4.** Decided with 9 of 10 runs, because the last one cannot change it: the 3 finished "on" runs used 185 calls and all 4 "off" runs 135, so "on" could only win on calls if the fix turn for yoga off 2 took over 50 calls more than the whole missing build. The fix turn was not run.

**What it does not say.**
- On the larger app the one finished "on" build cost less money (0.125 against 0.169 and 0.209), since each subagent carries a shorter context. One run proves nothing; worth a test on a bigger project.
- Batch used fewer calls (34.5 against 52) and less money (0.106 against 0.189) with 2 of 2 blind passes, but its two apps scored lower on quality (2 and 3 against 4 and 3). Two runs per arm are a first look, not a result.
- One model, one host, one tester. The computer's home folder also held a copy of the kit, which all arms could load. One batch run was restarted after a cut-off; its numbers are of the second try only.
- Correction, 25 Dec: the USD figures add up the turns of one session, but Claude Code appears to report a running total, so they are too high for every build with more than one turn. The decision rests on calls, which are counted one by one.
