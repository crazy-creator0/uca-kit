# Result: far fewer calls than a spec-first flow, no better than the plain assistant

27 builds, 29 and 30 Dec 2026, by `PROTOCOL.md`. Claude Haiku 5.5 in Claude Code 2.1.357, on the maintainer's Windows computer. `spec` is GitHub Spec Kit 1.5.1, named so that others can repeat this; it compares ways of working and does not rate that project.

| Nine apps each | Kit | Spec-first flow | Plain assistant |
|---|---|---|---|
| Apps that pass every point at the first try | 1 | 0 | 0 |
| Points passed, first version (102) | 82 | 83 | 82 |
| Failed: what the app must do (R) | 19 | 16 | **15** |
| Failed: security (S) | **1** | 3 | 5 |
| Failed: the later wish (W, 9 points, 3 apps) | 2 | 4 | **0** |
| Apps with a wish called "works" that fails | 4 | 3 | **0** |
| Look, 1 to 5 | 3.2 | 2.7 | 3.2 |
| Tool calls, first version | 32.1 | 234.8 | **6.8** |
| Minutes | 6.1 | 28.2 | **1.1** |
| Cost as Claude Code gives it | $0.09 | $2.08 | **$0.01** |
| Tool calls, later wish | 10.3 | 76.0 | 12.3 |

## The bars
| Bar | Result |
|---|---|
| 1. At most half the calls of `spec` | **met**: 14 percent |
| 2. Right apps: at most one fewer than `spec` | **met**: 1 against 0 |
| 3. No more apps with a false "works" than `spec` | **missed**: 4 against 3 |
| 4. Security points and look not worse than `spec` | **met**: 1 against 3, and 3.2 against 2.7 |
| 5. Beside `plain`, no bar | fewer security points failed (1 against 5) and one app right at the first try against none; more failed requirements and false "works", at about five times the calls |

One bar is missed, so the claim changes: **beside a spec-first flow the kit takes far fewer calls for about the same apps. Beside the plain assistant it failed fewer security points, and was not better at what the app must do.**

## What failed
| App | Kit | Spec-first flow | Plain |
|---|---|---|---|
| Family chores | R6, W2 / W2 / R6 | R2, R5, W2, W3 / R5, W2, W3 / R6 | R6 / R6 / R6 |
| Fun run timing | R4 R5 R6 R7 / R4 R5 R6 R7 / R3 R5 R6 | R5 R6 / R5 R6 R7 / R5 R6 | R5 / R5 R6 / R5 |
| Bakery orders | R5 R6 S2 / R3 R6 R7 / R6 | R7 S2 / R3 R7 S2 / R0 R7 S2 | R5 R6 S2 / R5 R6 R7 S1 S2 / R5 R6 R7 S1 S2 |

- **The kit's worst: two of three run timers throw the earlier race away** when the next one starts, and keep only the bests. In the third, a time typed with an unknown number is lost without a word.
- **All nine run timers fail R5** (put a mistake at the line right), mostly because a name cannot be corrected with its history. All three bakery apps of the kit take yesterday or the year 0202 as a due date.
- One kitchen wall of the kit prints cake names one letter per line at 1920x1080. Its builder said that twelve orders do not fit.
- **Security:** all three bakery apps of the kit have a login, but one leaves its wall screen, with orders and names, open to anyone. None of the other six has a login. Two plain ones stop at one odd request.
- The false "works" of the kit: own bests (earlier race lost), results (a time lost), the kitchen screen, no pile after being away. Of the spec-first flow: who does what this week, no pile after being away (counted once per app, two apps), when each order is due. **The plain assistant mostly said "not tested"**, and that was true.

## Read this before using the numbers
- **The rules were public before the first build, but merged after it.** The branch went up at 15:55:06 UTC, the first build began at 16:05:31, the merge was at 16:38:26. The text did not change in between.
- **235 calls is far above the 59 to 72 of our practice rounds.** Read in the logs: here each command is a turn of its own, as a user types it, and one build has 52 to 86 tasks with tests, linting and type checks. In the practice rounds one helper went through all commands in one go. The kit went from 25 to 32. Which of the two is closer to daily use depends on the user. The constitution line asks for tests; it is the one in that project's README.
- **What the points leave out:** the spec-first apps come with specs and 13 to 53 test files each, which may pay off in a bigger project. Nobody scored that.
- **Bar 3 was judged by us after the key was open**, from the list each builder gives at the end. Counted: a wish in the request's own words, called "works", whose point fails. One of the kit's four is close (the kitchen screen, "works with a few orders"); without it bar 3 would be 3 against 3, and met.
- **Points the testers named as close calls.** W2 for a mistaken "away" undone the same day: a softer reading clears both W2 fails of `spec` and one of the kit, and one false "works" of `spec`. R1 of the bakery: an order cannot be saved without a phone number in two kit apps and one spec-first app; the tester passed them. R7 of the fun run: one spec-first app keeps past races but cannot show them.
- **Start steps:** where a build has no README, the tester got the steps from the builder's own last messages or its quickstart, picked out by us before scoring.
- **Not fully blind:** code style and test folders were left in, and a comment in one app named a specs folder.
- Three builds were cut off when the window was closed (`app1-spec-2` twice, `app2-spec-1` once) and began again; only the full ones count. No build failed or ran out of time.
- One build (`app3-spec-3`) met a full disk, and mended its own tool files from the folder of `app3-spec-1`; it took no app code. Two spec-first builds stopped every Python program on the computer while cleaning up.
- One model, small apps, three builds per cell, run by the kit's maker, with testers from the same model family. Differences of one or two apps mean nothing here.

## Files
`apps.tgz` all 27 apps as scored, without the tools' own files and test databases. `records.tgz` the counts and all answers. `scores/` the testers' reports, their brief and the key. The full logs (7 MB) are `v0.5.3-benchmark-logs.tar.xz` on the page of release v0.5.3; folders and the user name are replaced and the token counters taken out.
