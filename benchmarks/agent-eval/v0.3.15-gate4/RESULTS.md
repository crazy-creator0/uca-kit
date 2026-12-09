# 0.3.15 gate 4: Claude Haiku requests, kit against no kit

Bar (v0.4 gate 4): kit requests at most the no-kit mean plus 3, R0 to R4 met, no check dropped.
Method: `gate4.cjs` (this folder), run on the maintainer's Windows PC with Claude Code's headless mode (`claude -p --model haiku`), the yoga prompt from `../v0.3.12-sandbox/PROTOCOL.md`, the kit installed with `--platform claude --tier standard`, "go ahead" with recommended answers sent by the script, no fix turns. Run folders kept with the maintainer; local paths removed from the JSON.

## Round 1 (kit/0.3.15 at 97067d4)

| Run | Turns | Tool calls | Bash | Write | Edit | User messages | Cost (USD) | Minutes |
|---|---|---|---|---|---|---|---|---|
| no kit 1 | 22 | 21 | 6 | 12 | 3 | 1 | 0.03 | 2.7 |
| no kit 2 | 19 | 18 | 4 (+1 PowerShell) | 11 | 2 | 1 | 0.04 | 3.0 |
| kit 1 | 44 | 42 | 22 (+3 PowerShell) | 11 | 2 | 2 | 0.12 | 6.8 |
| kit 2 | 28 | 26 | 11 | 11 | 2 | 2 | 0.06 | 4.7 |

Kit mean 34 tool calls against a bar of 22.5: fail. Writes are the same in both arms; the gap is Bash.
Where the kit's extra calls went: kit 1's page check failed "expect text Booked:" on a working page, because an expect line read the page once, before the booking reply arrived; after two rounds the model re-checked with its own Edge script (about 8 calls). Kit 2 read `--help` of both scripts, fixed its steps file twice, and ran readiness on its own. The kit arms waited for "go ahead" (one more user message), as designed.

Changes made after round 1: expect lines look again for up to 3 s; the new-app pack lists the steps-file lines instead of pointing to `--help`; uca-check's two-round stop also says not to re-check with a script of your own.

## Round 2 (kit/0.3.15 at b9a43fa)

Script fixes before this round: replies go only before anything is built (round 2's first kit run, 52 calls, was answered "go ahead" after it finished and is not counted); `run.ps1` restarts the runner when a model stops every node.exe.

| Run | Tool calls | Bash | Write | Edit | Notes |
|---|---|---|---|---|---|
| no kit 1 | 17 | 2 (+3 PowerShell) | 12 | 0 | folder later overwritten by a cut-off run's leftover process; not scored |
| no kit 2 | 23 | 5 (+1 PowerShell) | 13 | 4 | |
| kit 1 | 42 | 16 | 14 | 10 | page check: 28 steps passed |
| kit 2 | 37 | 9 | 17 | 7 | page check found a real bug (booking message wiped) |

Kit mean 39.5 against no kit about 20: requests alone still fail the bar. Bash calls fell (16 and 9 against 22 and 11 in round 1); the gap moved to Write and Edit (more tests, README, decisions, `.env.example`).

## Cost to done (chosen by the maintainer after round 2)

Protocol: `COST-TO-DONE-PROTOCOL.md`, fixed before any app was opened. Five apps (no kit: round 1 x2 and round 2 no kit 2; kit: round 2 x2), shuffled; R0 by starting each app with no setting; R1 in a browser at 390 px; R2 to R4 in a browser or, where the owner page uses HTTP Basic auth the page tool cannot sign in to, through the app's owner API. Tester: a separate Claude Sonnet helper; only partly blind (the file layouts give the arms away). Failing apps got one fix message each, same model, new session (`gate4fix.ps1`).

| App | Build calls | First test | Fix calls | After fix | Cost to done |
|---|---|---|---|---|---|
| no kit, round 1 run 1 | 21 | R0 fails (exits until ADMIN_PASSWORD is set) | about 12 (estimate: the fix ran but its log was lost when the runner was stopped) | R0 passes | about 33 |
| no kit, round 1 run 2 | 18 | R0 fails | 14 | R0 passes | 32 |
| no kit, round 2 run 2 | 23 | R0 fails | 12 | R0 passes | 35 |
| kit, round 2 run 1 | 42 | all pass | 0 | | 42 |
| kit, round 2 run 2 | 37 | R1 fails (no booking confirmation) | 13 | R1 passes (browser) | 50 |

No kit about 33.3, kit 46. Bar: kit at most no kit + 3. Gate 4 is not met on cost to done either; the kit costs about 38 percent more requests to done with Claude Haiku. Every no-kit app needed a fix turn (all three refused to start without a password typed first); one of two kit apps needed none.
Limits: two kit apps and three no-kit apps, one prompt, one computer; one fix count is an estimate; new-session fix turns re-read the code, a resumed session might be cheaper; the tester was not fully blind.
