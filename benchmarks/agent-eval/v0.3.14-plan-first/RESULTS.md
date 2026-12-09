# 0.3.14 plan first: results

Protocol: `PROTOCOL.md`. Round 1 used the new line from commit 02517c7; round 2 from 36ad3ab (the quoted "go ahead" removed). Same script, model and computer.

| Round | Arm | Plan, no code | Plan, then code | Code at once | Seconds (sum) | Output tokens (sum) |
|---|---|---|---|---|---|---|
| 1 | new | 4 | 3 | 2 | 1,020 | 6,948 |
| 1 | shipped | 1 | 0 | 8 | 1,778 | 12,247 |
| 2 | new | 4 | 4 | 1 | 2,242 | 8,370 |
| 2 | shipped | 0 | 0 | 9 | 1,978 | 12,286 |

Both rounds: a plan before any code in 15 of 18 with the new line, 1 of 18 without; a first reply with no code in 8 of 18, 1 of 18 without.

Pass bar (8 of 9 plan and stop): not met in either round.

Seen in the replies:
- Round 1: in 3 of the 5 misses the model wrote "go ahead" itself and went on to build; all 4 passes also ended with the words "go ahead". The line then quoted "go ahead"; round 2 removed it, and no reply wrote it.
- Round 2: of the 4 no-code replies, 2 say they wait for approval and 2 end with "next: write index.html" without code.
- Nearly every new-arm reply says the plan is saved to `.uca/chain/plan.md`; in this test the model has no tools, so it cannot have saved anything.
- One round-2 new-arm call took 1,035 seconds; the cause was not checked.

Gate-6 background (8 Dec, kept with the maintainer): in OpenCode on the same CPU, `qwen3:4b` with lite 0.3.13 built a correct tip calculator (checked in a browser at 10, 15 and 20 percent) in 34 minutes but showed no plan, no wait and no Changed/Checks report. Later OpenCode sessions timed out before a first reply ("Timed out waiting for response headers") or failed to compact. Called directly, `qwen3:4b` (thinking on despite `think: false`) and `qwen3:4b-instruct` both planned and stopped with the new line in one run each (519 and 70 seconds); `qwen3:4b-instruct` with the shipped file wrote the whole page.
