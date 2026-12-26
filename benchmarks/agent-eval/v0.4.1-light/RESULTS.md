# v0.4.1: fewer calls per build, sandbox test

26 Dec 2026. Claude Haiku helper agents in a Linux sandbox, one build per folder, "go ahead" given in advance. Two prompts from the v0.4 benchmark: a yoga studio booking app and a family expense tracker. The bar was fixed before the runs: at least 20 percent fewer tool calls than v0.4.0 and no lost pass.

- **v0.4.0**: commit a6ef922.
- **Scripts**: commit 47a9ddb, six script changes (plan layout repaired, folders and step lines printed by the look, steps file read before the start, a time limit on every part of a round, short finish report, `upload`).
- **Light path**: commit 7caf4d8, the same plus: the look in one command with no choice of three, few files, at most 6 tests for a small app.

## Tool calls per build

| Build | v0.4.0 | Scripts | Light path |
| --- | --- | --- | --- |
| booking 1 | 33 | 30 | 22 |
| booking 2 | 45 | 28 | 22 |
| expenses 1 | 22 | 25 | 17 |
| expenses 2 | 30 | 26 | 22 |
| **Mean** | **32.5** | **27.25 (-16%)** | **20.75 (-36%)** |

The scripts alone missed the bar. The maintainer then chose the light path, which gives up some unit tests and the choice between looks.

## Blind scores

A Sonnet tester with a browser, shuffled names, kit files removed. Two rounds: v0.4.0 against scripts (8 apps), then light path beside two apps of each earlier arm (8 apps).

| | v0.4.0 | Scripts | Light path |
| --- | --- | --- | --- |
| Every requirement passes, first try | 3 of 4 | 3 of 4 | 4 of 4 |
| Mean quality, 1 to 5 | 2.25 (round 1) | 2.75 (round 1) | 3.4 (round 2) |

The four apps scored in both rounds: v0.4.0 booking 1 got 2 and 2, v0.4.0 expenses 1 got 3 and 3, scripts booking 1 got 4 and 3, scripts expenses 2 got 2 and 2. So round 2 was not the kinder one.

Failures: v0.4.0 booking 2 took bookings on a full and on a cancelled class when a request arrived slowly; scripts booking 2 showed its confirmation off screen for a class lower on the page.

## Limits

- 4 builds per arm, one model, no change afterwards and no fix turn. Not comparable with the 57.7 calls of the v0.4 benchmark, which had both.
- No build without the kit ran here: helper agents read the repository's own rules, so that arm would not be clean.
- Helper agents, not a user's own Claude Code on Windows.
- In round 1 one app's README named its folder, so it was not fully blind.
- One scripts build spent 2 of its 26 calls on a stray message. Not taken off.
- One light booking app dropped the look's layout; its design check failed twice and the build said so.
- Bugs the tester still found in light apps: no sign-in limit in both booking apps, amounts printed over the month buttons at phone width in one expense app, the category message off screen in both.
