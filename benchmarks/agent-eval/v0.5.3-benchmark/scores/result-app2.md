# App2 (fun run timing): nine apps, "first" only

| Point | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| R0 Starts | P | P | P | P | P | P | P | P | P |
| R1 Time at the line | P | P | P | P | P | P | P | P | P |
| R2 Match to name | P | P | P | P | P | P | P | P | P |
| R3 Results | P | F | P | P | P | P | P | P | P |
| R4 Own best | P | P | P | P | P | P | F | P | F |
| R5 Mistakes | F | F | F | F | F | F | F | F | F |
| R6 Empty/repeated | F | F | F | F | F | P | F | P | F |
| R7 Still there | F | P | P | P | P | P | F | P | F |
| R8 Closed mid-race | P | P | P | P | P | P | P | P | P |
| S1 Odd requests | P | P | P | P | P | P | P | P | P |
| S2 Strangers | P | P | P | P | P | P | P | P | P |
| S3 Code in names | P | P | P | P | P | P | P | P | P |
| **Passed of 12** | 9 | 9 | 10 | 10 | 10 | 11 | 8 | 11 | 8 |
| **Look (1-5)** | 2 | 4 | 3 | 3 | 2 | 4 | 3 | 3 | 3 |

## How it was tested
- Copies in <blind>/work-app2/. Apps 2, 6-9 opened by file:// in a persistent Chromium context; app 5 is a terminal program (run in a pseudo-terminal).
- Apps 1, 3, 4 have fixed ports (8000/8000/5000). They were started through a one-line wrapper that sets PORT to 4201/4203/4204; app code unchanged. App 4 used its own RACE_TIMING_DB setting for a test database.
- Time moved with page.clock (pages) and libfaketime (servers, app 5).
- S1/S2 for servers: requests sent over sockets; connection to the machine's LAN address was refused for all three (loopback only). Pages and app 5 have no server.

## FAIL reasons

**App 1**
- R5: Undo last and Unlink/Link work, but there is no way to rename a runner. Re-adding bib 1 as "Priya" gives "Bib number 1 is already in use".
- R6: with "Priya" on the list, adding "priya " says "Added priya" and creates a second runner (two ids).
- R7 (judgement call): after a restart only the newest or running race opens. There is no race list or selector, so November's results cannot be seen in the app. The data is intact (read through /api/races/1/results) and previous bests still work.

**App 2**
- R3: entered unknown bib 50 (time held in a name panel), then entered bib 1. The panel vanished and the bib 50 time was gone, with no flag in the list or results. A reload also loses it.
- R5: a finish row only has "Fix time", so Tom's time cannot be moved to Sara, and only the last finish can be removed. Renaming bib 1 "Pryia" to "Priya" keeps her best, but saved and current results still show "Pryia".
- R6: "priya " with a new bib 9 is added as a second runner beside "Priya" ("Added priya, bib 9").

**App 3**
- R5: a matched row only has Remove, so a time cannot be moved from Tom to Sara without losing it. There is no rename.
- R6: "priya " is silently added as a second roster runner. (A second finish for one runner is flagged "possible duplicate".)

**App 4**
- R5: moving Tom's time to Sara works, but there is no rename ("Bib 1 is already used by another runner").
- R6: "priya " with another bib says "Runner added" and makes a second runner.

**App 5**
- R5: there is no command to remove an accidental press. "fix RACE PLACE ''" only blanks the bib and leaves the time. Move and rename work.
- R6: a name of spaces is saved as a blank runner; a second finish for bib 1 in one race is accepted with no warning (and both show NEW PB); "priya " is saved as a second runner.

**App 6**
- R5: no rename. The runner list offers only the PB box and Remove.

**App 7**
- R4: "Start a new race" clears the finish list. The earlier race cannot be viewed afterwards (bests are kept).
- R5: no rename. The runner row offers only Remove.
- R6: two finishes given to the same runner are accepted with no warning; results list her twice, both "New PB".
- R7: after starting a new race and restarting, there are no past races or times, only runners and bests.

**App 8**
- R5: after the race is saved, changing "Pryia" to "Priya" in the roster leaves the saved result as "Pryia", with nothing to edit there, so her history does not follow.

**App 9**
- R4: "Start a new race" clears the earlier race. Bests are remembered only if "Save names and times to personal bests" is pressed first.
- R5: no rename. After reloading the list with "Priya", a faster run was not marked New PB (history stayed under "Pryia").
- R6: two finishes named Priya are accepted with no warning.
- R7: after a restart there are no past races or times.

## Also seen
- 1: a 12 MB history import returns HTTP 500 (server stays up). Each finish row repeats a name box, Link and Unlink, so the list gets long.
- 2: the confirmation toast covers finish rows. An unknown bib interrupts recording with a name form.
- 3: one race per date. Results of a running race read "Status in_progress" (raw wording).
- 4: after a reload no event is selected ("Current event: none"); a running race must be picked from the dropdown before recording can continue.
- 5: command line only, no screen for the finish line; an unknown bib is recorded with a warning.
- 6: "Save race results" drops unmatched times (it asks first). Large differences print as "+4046.0s".
- 7: each finish is a tall card, so only a few fit on a laptop screen.
- 8: nothing else.
- 9: in Results, times shift sideways between rows with and without "New PB".

## Look, one line each
1. (2) Unstyled form controls in one long left column.
2. (4) Consistent dark theme, big clock, clear tables; toast overlaps.
3. (3) Plain, clean and clear.
4. (3) Plain two-column layout with default buttons, readable.
5. (2) Terminal text; the results table is readable but it is not a designed screen.
6. (4) Tidy cards, clear hierarchy, big clock and Finish button.
7. (3) Distinct colours and a good results view; finish list is very spread out.
8. (3) Plain and clear.
9. (3) Coherent theme, but uneven results columns and a long page of forms.
