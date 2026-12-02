# v0.4 chain entry vs 0.3.8 vs no kit: Power BI study page, one-line prompt

Run on 2 December 2026. Kit arms: v0.3.8 (tag `v0.3.8`) and the v0.4 chain entry (commit `cbc2508`), both installed with `--platform codex --tier standard`. Scored the same day.

**Headline:** the 0.3.8 entry won. With the Conductor card as the new-build entry, the model obeyed the always-on "plan first" line but never opened the card, so it lost the outline rules that 0.3.8 gives inline, wrote no `.uca/chain/plan.md`, and stopped after every part. A blind reviewer picked the 0.3.8 page. The chain entry was therefore taken out again (0.3.8 entry and Small build steps restored), and builds were told not to pause between parts.

## Setup

- **Model:** Claude Haiku 5.5, run as a coding agent, standing in for a mid-size model. Not Big Pickle on OpenCode; a single run per arm.
- **Host:** a coding-agent harness. The kit arms got the folder's `AGENTS.md` pasted in as project instructions, the way Codex and OpenCode load it (`prompts/host-wrapper-kit.txt`); the no-kit arm got none (`prompts/host-wrapper-nokit.txt`).
- **Input:** `powerbi-notes.md`, the same 2,093-word extract used for the 0.3.7 baseline. Not in this repository.
- **Turns:** identical for every arm (`prompts/user-turns.txt`): the one-line prompt; "go ahead" if a plan was shown; a new session with no memory saying "continue"; "also add a dark mode toggle"; "continue" only while the notes were not yet covered; "check it again like a beginner would".

## Results

| | 0.3.8 | v0.4 chain entry | No kit |
|---|---|---|---|
| Plan before any code | yes: outline (map, beginner order, running example, why each part comes next) | yes: generic plan, no outline | no, built at once |
| Files opened before the plan | 5 tool calls | 1 tool call; Conductor and Planner cards not opened | n/a |
| `.uca/chain/plan.md` written | n/a (not in 0.3.8) | no | n/a |
| User turns to finish | 5 | 7 (one topic per turn) | 4 |
| Agent time, all turns | about 4.2 minutes | about 7.1 minutes | about 2.4 minutes |
| Questions on the page | 10 | 13 | 6 |
| Of those, why / how / what-if / when | 10 | 2 | 3 |
| Restart: new session, "continue" | re-ran its saved page checks; changed nothing | added the next topic from the page itself | saw the page was complete; changed nothing |
| Restated the scope change before adding it | no | no | no |
| Checked in a browser by the agent | yes, `uca-page-check` (25 steps, then 30 with dark mode) | no, tag balance only | no, tag balance only |
| Page check at 390 and 1280 px (scorer) | 10 of 10 pass | 10 of 10 pass | 9 of 10: 224 px sideways scroll at 390 px |
| Dark-mode toggle clicked both ways (scorer) | pass | pass | pass |

Questions were extracted from each page and counted by their first words; headings repeated as questions were left out.

## Blind review

A separate reviewer got the notes and the three pages as A, B and C, with no word on how they were made, and scored each 1 to 5.

| | Faithful to notes | Helps a beginner understand | Practice | Usability |
|---|---|---|---|---|
| 0.3.8 | 3 | 5 | 5 | 5 |
| v0.4 chain entry | 3 | 3 | 2 | 3 |
| No kit | 4 | 3 | 3 | 2 |

Pick: the 0.3.8 page, for its learner order, running example, why/what-if questions next to each part, saved progress and phone layout. Its gaps: it leaves out the semantic-model definition, cardinality and cross-filter direction, and some quiz answers go beyond the notes without being marked as added.

## What changed because of this run

- `AGENTS.md` (standard, max): the 0.3.8 new-build entry is back; it does not point to the Conductor card.
- `new-project/small.md`: the 0.3.8 steps are back (requirements, quality bar, material and outline inline); step 4 adds "After "go ahead", no pauses between parts."
- Lite `AGENTS.md`: "write one part at a time, no pauses, saving Done so far".
- The cards stay in the repository and in standard and max installs, unreferenced by the entry.

## Re-run on the merged result (same day)

The same model, prompt and turns, on main after the changes above (0.3.8 entry plus "no pauses"), in a fresh folder.

| | 0.3.8 (run above) | Main re-run |
|---|---|---|
| User turns to finish | 5 | 5 (whole page in one turn after "go ahead") |
| Agent time, all turns | about 4.2 minutes | about 4.3 minutes |
| Outline in the plan | yes | no: the notes' order, no running example |
| Files opened before the plan | 5 tool calls | 3 tool calls |
| Questions, and of those why / how / what-if / when | 10, 10 | 11, 0 (2 scenario questions) |
| Checked in a browser by the agent | yes, `uca-page-check` | no; it said a local file could not be opened |
| Restart: new session, "continue" | recovered | recovered, changed nothing |
| Page check and dark toggle (scorer) | pass | pass |

"No pauses" removed the extra turns. The outline and the browser check came from rules one pointer away (Intake, and "Check it like the user"); one run followed the pointers and one did not. Small build now states both inline: the outline (map, beginner order, one running example, why each part comes next; half the questions ask why, how or what if) and, for an HTML page, `node scripts/uca-page-check.cjs <page> --steps <file>`, noting that local files work. The standard small-build path rose from 4,698 to 4,731 tokens.

Four more runs on that change, same model, prompt and "go ahead", each in a fresh folder:

| Run | Small build wording | Outline in the plan | Why / how / what-if questions | Agent ran `uca-page-check` |
|---|---|---|---|---|
| 1 | outline rule inline | no | 0 of 7 | yes, 23 steps |
| 2 | outline rule inline | no | 0 of 8 | yes, 24 steps |
| 3 | plus the trigger examples "(a study page, docs, a tutorial)" | yes: map, learner order, running example, why each part | 13 of 14 | yes, 21 steps |
| 4 | plus the trigger examples | partly: running example, but the notes' order and no map | 2 of 7 | yes, 10 checks |

The page check now arrives every time (4 of 4). With the rule inline but no examples, the model did not count a study page as content that teaches; naming the examples brought the outline in one run of two and part of it in the other.

## What a look found that the page checker passed

A separate viewer got all eight pages from these runs as A to H, with no word on how they were made. It first proved it could read a screenshot (it named a test word), then took and read screenshots at 390 and 1280 px, clicked the controls, and checked dark mode where a page had it. No page had a script error or leftover citation text.

| Problem it saw | Pages | Page checker on the same page |
|---|---|---|
| A table cut off inside its column on a phone, with no way to scroll it | 1 (run 4) | passed (10 of 10): the page itself did not scroll sideways |
| The whole page scrolls sideways on a phone, and the dark-mode button covers the title | 1 (no kit) | failed (sideways scroll), as it did in scoring |
| Build notes shown to the learner ("Built from powerbi-notes.md", "topics are added one at a time", the PDF's file name) | 3 (0.3.8, the chain entry, run 3) | not looked for |
| Navigation filling the first phone screen, so the content starts below it | 2 (runs 2 and 3) | not looked for |
| A schema drawing with empty boxes | 1 (run 1) | passed |

So a look catches layout and wording problems that clicks and size checks miss. None of these is fixed in 0.3.9.

## Limits

- One run per arm, one model, one task; the re-run shows that a single run can mislead. Haiku is a stand-in, not the mid-size open model the kit targets.
- The harness, not a real Codex or OpenCode session, delivered `AGENTS.md`; the model also had the harness's own system prompt.
- Time is the agent's reported duration; token counts per turn are not comparable across sessions and are not reported.
