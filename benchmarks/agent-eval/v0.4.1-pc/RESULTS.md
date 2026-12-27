# v0.4.1: the kit side of the v0.4 benchmark again (26 Dec 2026)

**Short answer.** Tool calls to a working app fell from 57.7 to 43.8, and every requirement passed at the first try in 6 of 6 apps (3 of 6 with 0.4.0). Both bars were still missed: 40 calls, and a mean quality of 3.0. The kit still needs more calls than plain Claude Code (25.7 on 23 Dec). These builds had mostly skipped the kit's look; with it back, the booking app takes 60.7 calls instead of 54.7 and passed in 2 of 3 builds (last table).

Same runner, prompts, replies, change message and time limits as `../v0.4-benchmark/`, on the maintainer's Windows PC: Claude Code 2.1.357, Claude Haiku (claude-haiku-5-5), kit only, commit 7caf4d8, 3 builds per prompt. The bars were fixed before the runs.

| Mean per build | Kit 0.4.1 | Kit 0.4.0 (23 Dec) | No kit (23 Dec) |
| --- | --- | --- | --- |
| Booking app with the change: tool calls | 54.7 | 76.7 | 39.3 |
| Expense tracker: tool calls | 33.0 | 38.7 | 12.0 |
| **Both prompts: tool calls to a working app** | **43.8** | **57.7** | **25.7** |
| The same without fix turns | 43.8 | 54.0 | 21.8 |
| Model requests, both prompts | 28.8 | 43.0 | 16.5 |
| Minutes: booking / expense | 5.4 / 5.2 | 19.6 / 5.8 | 3.6 / 1.8 |
| Every requirement passes, first try | 6 of 6 | 3 of 6 | 3 of 6 |
| Quality, first try: booking / expense | 2.3 / 3.3 | 2.7 / 3.3 | 4.0 / 1.7 |
| Quality, both | 2.8 | 3.0 | 2.8 |

## Every build

| Build | Calls | Quality |
| --- | --- | --- |
| booking 1 | 28 + 24 | 2 |
| booking 2 | 40 + 24 | 3 |
| booking 3 | 31 + 17 | 2 |
| expense 1 | 30 | 4 |
| expense 2 | 47 | 3 |
| expense 3 | 22 | 3 |

No fix turn was needed. No check round hung on Windows, and no app was left running by one.

## Why the booking apps look plain

`uca-look` ran in 2 of 6 builds and in none of the three booking apps; on 23 Dec it ran in all three. This version moved the look to after "go ahead", and in a real session that answer comes in a later message: four builds had forgotten it by then, and made a cream page with green buttons, as the model does without the kit. The sandbox test gave the answer in advance, so it did not show this.

Changed after these runs: a plan for a new page has to name its look, or `uca-chain-check` stops it, and the check prints the command to run after "go ahead". Five of these six plans do not name one.

Sandbox check on 27 Dec: 6 Haiku helper builds of the booking app without the change, 3 per version, where "go ahead" comes only after the plan was shown. With the plan check all 3 made the look, without it 2 of 3. Tool calls 27, 28, 31 against 24, 26, 25. So the fault is rarer there than on Windows, 3 builds do not prove the fix, and the look costs a few calls. Quality was not scored. Screenshots showed two more faults: a form marked `hidden` stayed on screen in one app, because of the kit's `look.css` (fixed), and one app of the older version listed its classes without their names, a mistake in the app that its steps did not look for.

## The booking app again, with the look (27 Dec)

Same PC, runner, prompt and change, commit c44c253, 3 builds. The bars were fixed before the runs.

| | With the plan check | Without it (26 Dec) | Bar |
| --- | --- | --- | --- |
| Builds that made the look | 3 of 3 | 0 of 3 | 3 of 3, met |
| Tool calls | 60.7 (49 + 21, 28 + 32, 26 + 26) | 54.7 | 60, missed |
| Every requirement passes, first try | 2 of 3 | 3 of 3 | 3 of 3, missed |
| Quality, first try | 3.0 (3, 2, 4) | 2.3 | 3.0, met |

The quality gain is not real: two of the 26 Dec apps were scored again beside these and got 3 and 3 (2 and 3 the day before), and an app without the kit got 4 as before. This tester had the prompt's own words. So the look came back, for about 6 more calls, and the score stayed where it was.

Booking 2 failed. Its README starts the app with a settings file that has to be made first, and with 8 classes on the page the confirmation lands above the screen; its own steps only used a short list. The fix turn it needs was not run, so 60.7 is not a full cost to a working app.

Fixed afterwards in the kit's `look.css`, tested by script only: a button with the class `quiet` had grey text on the button color ("Cancel class" could not be read), and links stayed blue on green.

With the expense tracker of 26 Dec, the kit stands at 46.8 calls over both prompts, fix turns not counted (0.4.0: 54.0, no kit: 21.8).

## How it was scored

Two Sonnet testers with a browser, one per prompt. The six apps were shuffled with six kept from 23 Dec (three kit, three no kit, in their final state, after any fix turn), kit files and names removed. The kept apps got 4 (kit booking 3), 4 and 4 (no kit booking 1 and 3), 4 and 3 (kit expense 1 and 3) and 2 (no kit expense 2).

## Limits

- Three days lie between the two runs. The runs without the kit were not repeated, so a change in the model or in Claude Code would show here as a difference of the kit.
- One model, 3 builds per prompt, run by the kit's maker: only large differences mean anything.
- My brief to the booking tester said that the owner adds classes. The prompt does not say so, and booking 3 lost points for it. The score was not changed after the names were known.
- One kept expense app without the kit failed a requirement here that it passed on 23 Dec (the full text of a long description), so two testers can differ on one item.
- Bugs the tester found that no check caught: the same person can book a class twice in all three booking apps; one shows and books a class with a past date; one has no way to add a class. In the expense apps, a category name that is not in the list fails with a message off screen (1 of 3), and an expense set to "Income" still counts as spent (1 of 3).
