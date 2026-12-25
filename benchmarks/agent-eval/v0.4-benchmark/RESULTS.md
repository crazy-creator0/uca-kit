# v0.4 benchmark: kit, no kit, superpowers (23 to 25 Dec 2026)

**Short answer.** With Haiku, the kit did not get to a working app for less. It needed about twice the tool calls of plain Claude Code, and first passes were equal. The rules were fixed before the runs (`PROTOCOL.md`). Kit: 4c22677. Superpowers: v7.1.0.

| Mean per build, after fix turns | Kit | No kit | Superpowers |
| --- | --- | --- | --- |
| Booking app: tool calls | 76.7 | 39.3 | 94.7 |
| Booking app: USD, whole session | 0.40 | 0.06 | 0.45 |
| Booking app: minutes | 19.6 | 3.6 | 7.3 |
| Expense tracker: tool calls | 38.7 | 12.0 | 10.0 |
| Expense tracker: USD | at most 0.14 | 0.02 | 0.02 |
| Expense tracker: minutes | 5.8 | 1.8 | 1.3 |
| **Both prompts: tool calls** | **57.7** | **25.7** | **52.3** |
| Model requests, both prompts | 43.0 | 16.5 | 31.2 |
| User messages, both prompts | 3.0 | 2.0 | 2.5 |
| Every requirement passes, first try | 3 of 6 | 3 of 6 | 3 of 6 |
| Every requirement passes, after at most 1 fix turn | 6 of 6 | 6 of 6 | 6 of 6 |
| Quality, first try (1 to 5): booking / expense | 2.7 / 3.3 | 4.0 / 1.7 | 3.0 / 1.3 |

## The three bars

1. **Cost: missed.** The bar was no kit + 3 calls. The kit is 32 calls over, with every app done in every arm.
2. **First passes: met, as a tie.** 3 of 6 in each arm. See the scoring correction below.
3. **The line "write files that belong together in one reply" stays.** Kit quality 3.0 against 2.8 for no kit. On the booking app alone the kit scored lower (2.7 against 4.0).

## What failed first, and why

- **Kit, booking app, 3 of 3:** the student books on a phone and the "Booked" message is off screen. The kit's own page check called this a pass, because it only asked whether the text was on the page. Fixed after the benchmark: `expect seen <text>` fails when the text is outside the window. On one of these three apps it fails before the fix turn and passes after it.
- **No kit and superpowers, booking app, 6 of 6:** the owner page could not be used until the person set a password first.
- **Expense tracker:** all nine apps pass. The kit built web pages each time; the other two arms built command-line tools each time, which explains part of the cost gap and the quality gap.

## Every build

Tool calls: build + change + fix turn.

| Build | Kit | No kit | Superpowers |
| --- | --- | --- | --- |
| booking 1 | 47 + 33 + 9 | 17 + 14 + 6 | 44 + 9 + 6 |
| booking 2 | 39 + 27 + 6 | 11 + 18 + 11 | 65 + 31 + 21 |
| booking 3 | 40 + 22 + 7 | 13 + 22 + 6 | 62 + 28 + 18 |
| expense 1 | 33 | 14 | 6 |
| expense 2 | 35 | 7 | 16 |
| expense 3 | 48 | 15 | 8 |

## Scoring correction, in the kit's favour

The tester of the expense apps marked two kit apps as failing R0, because they ask for a password the app prints on its first start. The protocol allows that ("nothing typed first"), and the tester of the booking apps was told so; the expense tester was not. They are counted as passes here. This was corrected after the names were known. Without it, the kit's first-try result is 1 of 6.

## Kit problems found on the way

- `--ui /` made the design check read the whole drive on Windows and crash. Fixed.
- Git Bash on Windows rewrote `--page /owner` into a folder path. Fixed.
- A steps file over 60 steps was refused, and the check round only said "exit 2", so two fix turns ended without a browser check. The limit is now 150 and the reason is printed. Fixed.

The benchmarked commit has none of these fixes, and their effect on cost has not been measured.

## Limits

- One model (Haiku), 3 runs per cell: only large differences mean anything. The planned Sonnet and Big Pickle runs were not done.
- The maker of the kit ran the test. Scoring was blind with shuffled names, but a page's style can hint at its arm.
- The re-check after the fix turns had a different tester than the first round, so its quality scores are not compared. One no-kit confirmation is partly cut off at the bottom of the phone screen; its message can be read, so it counts as a pass.
- Fix turns ran two days after the builds, so they started without a warm cache; that raises their USD in every arm, most for long sessions. USD is Claude Code's own estimate.
- The script added up the USD of every turn, but the numbers show that Claude Code gives the running total of a resumed session (in 9 of 9 booking builds each turn's figure is higher than the one before, however small the turn). So the booking row uses the last figure of each session. The kit's expense builds had two turns and only their sum was kept, so that figure is too high by the first turn. Tool calls and requests were counted one by one and are not affected.
- One superpowers booking build is a second try; the first was cut off and does not count.
