# v0.5.1: a review by the model, and a cost cut (29 Dec 2026)

**Short answer.** Both lost. Neither kind of review went into the kit, and the cost cut saved no calls. The faults the tests showed were fixed. All builds and reviews: Claude Haiku helper agents in a cloud sandbox, not a clean copy of a user's session; bars fixed before the runs.

## A review of the finished app: one reviewer, or four personas

24 Haiku reviews (12 saved apps, two arms), 102 listed faults, judged by one Sonnet helper who did not see the arms.

| | One review | Four personas | Bar |
|---|---|---|---|
| Known faults found, of 13 | 11 | 10 | 7; personas need a quarter more than one review |
| Faults listed | 54 | 48 | |
| Judged real and harmful | 16 | 13 | |
| False alarms (untrue, or true but harmless), key faults left out | 36 (3.0 per app) | 33 (2.8 per app) | at most 1.0 per app |
| Of these, plainly untrue or a guess | 15 | 13 | |
| Tokens per review, helper overhead included | 51 thousand | 52 thousand | |

- Missed by both: a8's overlapping fields and p3's owner list in the wrong columns. Also missed by the personas: a2's dead login button (they only said that no later screen was shown).
- Both arms fail the false alarm bar on any reading: counting only the untrue ones it is still above 1 per app.
- Neither ever answered "None", also not for the two clean apps (s3, q3).
- Four personas were not better than one review. The persona idea is dropped.

### Limits
- The judge called every "no confirmation before Cancel class" untrue because the pictures cannot prove it (9 items), and called the two key faults "Book on a cancelled class" and "Book looks like plain text" harmless. The key was fixed first, so both still count as found. Moving the 9 items to "real" leaves both arms far above the bar.
- Found faults were matched to the key by the author of the key, not blind. 12 apps, one run per arm, Haiku only.
- The questions of the one review were written by someone who knew the key, so 11 of 13 is a kind number.
- Several helpers made one tool call outside their instructions; none touched the pictures or the answers.

## The cost cut

Four Haiku builds with kit v0.5.0 beside four with the cost fixes (a4f1f1f). The bar was first set on model requests, which the sandbox does not show; it was changed to tool calls after the first four builds and before the second four.

**The bar is missed: no saving.** Bar: at least 20% fewer calls, that is 21.2 or fewer.

| Calls | booking 1 | booking 2 | expenses 1 | expenses 2 | mean |
|---|---|---|---|---|---|
| v0.5.0 | 27 | 32 | 25 | 22 | 26.5 |
| with the fixes | 40 | 22 | 20 | 25 | 26.75 |

Blind score (one Sonnet tester per app kind, names shuffled):

| | booking 1 (of 12) | booking 2 (of 12) | expenses 1 (of 7) | expenses 2 (of 7) | full passes | look, mean |
|---|---|---|---|---|---|---|
| v0.5.0 | 12 | 11 | 7 | 7 | 3 of 4 | 3.25 |
| with the fixes | 8 | 12 | 7 | 7 | 3 of 4 | 3.13 |

Look per app: v0.5.0 4, 3, 2.5, 3.5; with the fixes 2, 3, 3.5, 4 (booking one mark; expenses the mean of laptop and phone). So neither the calls nor the look got better; the number of full passes is the same.

What did change: the plan check passed at the first try in 3 of 4 builds (before 0 of 4), and no build failed the ".env" start check (before 2 of 2 booking builds).

The booking build with 8 of 12 and 40 calls wrote checks of its own and never ran the kit's check with --finish; it has no README and no login on the owner page.

### What stays (the plan's rule: only fixes that remove a fault)

- The stack line the plan check accepts, the start command that reads .env, the restart of the failed-round count when the user adds a requirement, the script error and the app's own output first in a failed page check, the sight check (white on white, Invalid Date, fields on each other).
- Taken out again: the printed round command, "all edits in one reply", the chain check after every passed round.

### Faults found by this test and fixed

- The attack list passed an owner page that shows every name and email with no login at all. Two causes: it only tested apps that have a login, and it missed typed contact details when the selector holds a space. Now a finding in that build, and none in the other four server apps.
- "Not hosted on the internet" in a plan was read as an outside service (refused three times in one build).

Four builds per side is a small sample: single builds differ by 10 calls and more.
