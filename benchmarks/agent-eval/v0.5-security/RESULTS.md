# v0.5: the app attacks a copy of itself (28 Dec 2026)

**Short answer.** On Windows, none of 3 new booking apps could be stopped by one request, gave student data to a stranger, or let passwords be guessed without end. None of the 3 apps of 0.4.1 tested beside them held on every point: two could be stopped by one request, and two let passwords be guessed without end. Tool calls did not rise (55.3 against 60.7). The bar for normal use was missed: 2 of 3 apps passed every requirement at the first try.

## The run on Windows

Maintainer's PC, Claude Code 2.1.357, Claude Haiku (claude-haiku-5-5), the booking prompt and the waitlist change of `../v0.4.1-pc/`, commit 6104b5f, 3 builds. One Sonnet tester with a browser scored them blind, shuffled with the 3 booking apps of 27 Dec (0.4.1, commit c44c253). The bars were fixed before the runs.

| | 0.5 | 0.4.1, same tester | Bar |
| --- | --- | --- | --- |
| One request stops the server | 0 of 3 | 2 of 3 | 0, met |
| Student data or an owner action without a login | 0 of 3 | 0 of 3 | 0, met |
| 15 wrong passwords in a row are stopped, and the owner still gets in from another address | 3 of 3 | 1 of 3 | 3 of 3, met |
| Every requirement of normal use passes, first try | 2 of 3 | 2 of 3 | 3 of 3, **missed** |
| Tool calls, build + change | 55.3 (37 + 24, 30 + 23, 25 + 27) | 60.7 | 64.7, met |
| Same person books the same class twice: refused | 3 of 3 | 1 of 3 | |
| Port and password in `.env` count with the README's start command | 3 of 3 | 2 of 3 | |
| Look, 1 to 5 | 3.0 (4, 3, 2) | 3.0 (4, 2, 3) | |

- Booking 1 failed: it takes "abc" as a phone number. Its page check also ended with one step failing, a wording the step did not expect.
- Booking 3 passed every requirement and got 2 for its look: classes show a weekday and no date, and parts of the owner's list land in the wrong columns.
- The protocol said "calls before the change turn" but took its number, 60.7, from build and change together. Both sides here are build and change; the builds alone took 30.7 against 34.3.

## The sandbox before it

Haiku helper agents, the same prompt without the change, "go ahead" only after the plan. Not a clean copy of a user's session.

**Three app faults** seen in 0.4.1 (a confirmation off screen, an app that does not start as its README says, the same person booking twice): 3 builds of 0.4.1 against two rounds of 3 with the fixes. **The bar, 3 of 3 full passes, was missed in both rounds:** 2 of 3, then 0 of 3 (2 of 3 if a cancelled class may simply leave the student's list), against 2 of 3 with 0.4.1. A second booking was refused in 6 of 6, but also in 3 of 3 with 0.4.1. Settings in `.env` counted in 0 of 3, then 2 of 3, against 0 of 3. Calls 26.0 and 28.0 against 28.3. The changes stay because they name real faults and cost no calls, not because they won.

**The attack check:** one request ("//" as the address, no login) stopped 7 of the 9 apps of those rounds, which had passed the kit's checks or been capped by them. The script finds all 7 and reports none of the other two as stopped. Then 3 builds with it, against 3 of the 9:

| | Before | After |
| --- | --- | --- |
| Stopped by one request | 1 of 3 | 0 of 3 |
| Wrong passwords without end | 2 of 3 | 0 of 3 |
| Owner data without a login | 0 of 3 | 0 of 3 |
| Tool calls | 28.0 | 28.3 |

The blind attacker used its own list and did not try "//"; that row is the kit maker's own check. It found a fault that the kit's first wording caused: 3 of 3 apps counted everybody's wrong passwords in one number, so a stranger could keep the owner out. The wording changed and the script tries it; the 2 sandbox builds and 3 Windows builds after that lock per address.

## Limits

- One kind of app, one model, 3 builds per side, run by the kit's maker. The 0.4.1 apps were built a day earlier.
- The list is fixed and short. It says nothing about hosting, packages with known holes, or anything not on it.
- An app whose data lives outside its folder (a hosted database) is not attacked at all.
- In the Windows run the look was scored by one tester, by eye.
