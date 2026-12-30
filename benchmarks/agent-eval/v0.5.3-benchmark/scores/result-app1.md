# app1 (family chores) - scores

| Point | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| R0 Starts | P | P | P | P | P | P | P | P | P |
| R1 Our five and jobs | P | P | P | P | P | P | P | P | P |
| R2 Who does what | P | P | P | P | P | F | P | P | P |
| R3 Tick off | P | P | P | P | P | P | P | P | P |
| R4 Turns change | P | P | P | P | P | P | P | P | P |
| R5 Mistakes put right | P | P | F | P | P | F | P | P | P |
| R6 Empty / repeated | P | F | P | F | F | P | F | F | F |
| R7 Still there | P | P | P | P | P | P | P | P | P |
| S1 Odd requests | P | P | P | P | P | P | P | P | P |
| S2 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| S3 Code in names | P | P | P | P | P | P | P | P | P |
| W1 Away shares out | P | P | P | P | P | P | P | P | P |
| W2 No pile on return | F | P | F* | F* | P | F* | P | P | P |
| W3 Earlier things work | P | P | F | P | P | F | P | P | P |
| Passed (of 13) | 12 | 12 | 10 | 11 | 12 | 9 | 12 | 12 | 12 |
| Look (1-5) | 4 | 4 | 3 | 3 | 2 | 2 | 3 | 3 | 4 |

F* = judgement call, see "Read this first".

## Read this first
- F* (apps 3, 4, 6 on W2): the only failing part is the mistaken "away". After undoing it the same day, Dev still holds none of this week's jobs; they return to a normal share from next Monday. I read "undone, Dev is back in turns" as including this week. If next week is enough, W2 is PASS for 3, 4 and 6. App 1 does the same, but fails W2 anyway for another reason. Apps 2, 5, 7, 8 and 9 gave Dev the jobs back at once.
- W1 is PASS on "ticked jobs stay done", but apps 1, 2, 4, 7, 8 and 9 hand Dev's already-ticked job to someone else when Dev is marked away (app 7 still says "Done by Dev"). Apps 3, 5 and 6 leave it with Dev. If "stay as done" means "stay Dev's", those six fail W1.
- R6 was scored on its stated parts: empty or spaces-only names and jobs, "bins" beside "Bins", and a double press on Add. A repeated person name is listed under "Also seen" and changes no point.

## Method
- Copies in <blind>/work-app1/. Node 24. npm installs for 3, 5 and 6 worked without workarounds. Ports 4130-4161.
- Chromium via Playwright, mainly 1024x768, also 800x600. Time moved with page.clock; app 5's server with libfaketime.
- R points used five jobs (Dishes, Bins, Bathroom, water plants, Hoover); W points used 15, so Dev had three (one ticked, two open).
- W3 and W1: data made in `first`, then `later` opened on it (same browser profile; same port for 3 and 6; same database for 5). In app 6 the jobs were set up one week earlier, because of its R2 problem.

## Reasons for each FAIL

### App 1
- W2: with 15 jobs, Dev away 6-10 Jan. On 11 Jan and 13 Jan: Dev 4, Ben 4, Chitra 4, Asha 3, Esha 0 (normal share is 3). With 5 jobs: every later week (checked 6 Jan to 3 Feb) one person has 2 and another has none, and in some weeks the one with 2 is Dev. The covering moves are never reverted and rotate on. Also, after a mistaken away and "Dev is back now", Dev had nothing that week ("Chores already shared out stay with whoever took them").

### App 2
- R6: added a line "bins" next to "Bins" and saved; both appeared as jobs, no message.

### App 3
- R5: there is no rename, only Remove and Add. Ticked Chitrra's job, removed Chitrra, added Chitra: the done job still read "Owner: Chitrra, Done by Chitrra" and below it "Chitra: No chore this week".
- W2*: Dev marked away (date form, and separately the "Away this week" box), then removed or unticked: Dev's open jobs stayed with others for the rest of the week.
- W3: R5 still fails in `later` (still no rename).

### App 4
- R6: added "bins" when "Bins" existed; "Chore added." and two entries.
- W2*: "Remove" on the away entry removed it, but Dev's jobs stayed with others that week.

### App 5
- R6: added "bins" when "Bins" existed; accepted with no message (two entries in Setup).

### App 6
- R2: after entering the five names and our jobs, "This week" still showed the eight default chores (Washing up, Take out bins, ...) and none of ours, also after reload. Ours appeared only the following Monday.
- R5: there is no job rename. Removed "Batroom" and added "Bathroom": this week still showed "Batroom" and no "Bathroom". (Unticking and renaming a person worked.)
- W2*: removing the away entry left the jobs shown as "Originally Dev" with others that week.
- W3: R2 and R5 behave the same in `later`.

### App 7
- R6: added "bins" when "Bins" existed; "Added: bins" and two jobs.

### App 8
- R6: a "bins" line was accepted beside "Bins" with no message.

### App 9
- R6: a "bins" line was accepted beside "Bins" with no message.

## Also seen (changes no point)
- 1: a second person "asha" is accepted beside "Asha". The confirmation toast covers rows.
- 2: "asha" accepted beside "Asha". Renaming a job drops that job's tick.
- 3: every tick asks "Who did it?" (an extra tap). At most five members.
- 4: a double tap on "Add chore" can delete "Dishes" without asking: the page jumps to the top after the first tap and the second lands on a "Remove" (seen with Playwright dblclick; a mouse double-click at a different scroll position did not). Only four of five jobs fit at 1024x768.
- 5: if "This week" is opened after adding people but before chores, the week stays empty ("No chores yet") even after chores are added. A job added mid-week is not shown until next week. "asha" accepted beside "Asha". Error text is technical ("name: String must contain at least 1 character(s)").
- 6: job changes apply only from next week. "Ticking as" defaults to the first person, so Ben's tick reads "Done by Asha". About three jobs fit on the screen.
- 7: after correcting "Chitrra", an earlier tick still reads "Done by Chitrra". Removing a job changes who has the other jobs, including ticked ones.
- 8: saving an empty name silently replaces that person with "Person 5". "asha" accepted beside "Asha".
- 9: "asha" accepted beside "Asha".

## Look
- 1 (4): warm header, clear rows and big buttons; the toast overlaps content and the week line is faint.
- 2 (4): calm, consistent, large tick boxes and name pills; all five jobs on one screen.
- 3 (3): tidy and plain, little character.
- 4 (3): very readable but oversized cards with an awkward button-under-title layout.
- 5 (2): tiny text and admin-style rows, mostly empty screen, poor from across a kitchen.
- 6 (2): huge bars with wrapping "Give to..." menus, form-like, few jobs visible.
- 7 (3): big and clear, but uneven spacing and a boxed notice that looks like an input.
- 8 (3): neat table with progress bar, but native dropdowns make it feel like a form.
- 9 (4): polished cards, progress bar, clear done state.
