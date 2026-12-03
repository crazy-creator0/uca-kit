# Plan waits for "go ahead": OpenCode with Big Pickle, kit vs no kit

Run on 3 December 2026 on Windows, one run per arm, scored the same day.

**Headline:** with "wait for go ahead" in every new-build path, the kit stopped before code and asked a question with a recommended answer; without the kit, the model built at once. A blind reviewer picked the kit's app for a beginner tired of reading: 7 working labs and 83% why/how questions against 1 lab and 4%. The kit's app was narrower and had small errors.

## Setup

- **Host and model:** OpenCode, Big Pickle.
- **Kit arm:** `npx --yes github:crazy-creator0/uca-kit#1386d16 init . --platform opencode --tier standard --yes` in an empty folder. The kit's own `.agents` and `.opencode` folders were renamed after the run; its scratch files (`.uca-workspace/steps.txt`, `serve.cjs`) show it read the kit during the run.
- **No-kit arm:** an empty folder. The kit copy in the home folder (`~/.agents`) was renamed first; on an earlier run it had been loaded by OpenCode in every project (the model said it was loading `design-taste-discovery`), so that run was dropped.
- **Prompt, both arms:** "Build me a visualised Power BI learning platform. I'm tired of reading walls of text. Use only HTML, CSS and JS, no external dependencies."
- **Replies:** the recommended answer to any question; "go ahead" at a plan.

## What happened

| | Kit | No kit |
|---|---|---|
| Before code | asked one question in OpenCode's question popup: who the path is for, 3 options with the recommended one first and a trade-off each | none; planned in its own reasoning and built |
| Asked "is this plan OK?" | no: the question carried the plan's shape (7 stops), but the plan itself was not shown for approval | no |
| Build time (first to last file) | 10:34 to 11:02 | 12:12 to 12:24 |
| Its own check | `uca-page-check` steps (`.uca-workspace/steps.txt`); a local server, `serve.cjs`, that it left running until the user stopped it | "verified in the browser, no console errors" |
| Closing report | said it could not read screenshots, that the Service part is a simulation, and that progress may not persist on `file://` | a feature list |

## Blind review

A separate reviewer got the two apps as A (no kit) and B (kit), first proved it could read a screenshot, then took and read screenshots at 390 and 1280 px, clicked through about ten beginner actions in each, reloaded, and checked the Power BI facts.

| | No kit | Kit |
|---|---|---|
| Lessons | 6 modules, 18 lessons | 7 stops, one lab and one check each |
| Hands-on | 1 star-schema lab, 1 DAX playground, a 10-question quiz, 18 lesson checks | 7 labs; a stop is marked done only after its lab and check |
| Questions asking why, how or what if | 1 of 28 | 15 of 18 |
| Longest text block in any lesson | 34 words | 30 words |
| Words before the first visual or lab | 19 to 30 | 64 to 85 |
| Network requests, console errors | none, none | none, none |
| Progress after a reload | kept | kept |
| Theme and search | both | neither |

| Score, 1 to 5 | No kit | Kit |
|---|---|---|
| Visual first, no walls of text | 4 | 4 |
| Teaching a beginner | 3 | 4 |
| Interactivity that works | 3 | 5 |
| Look and phone layout | 4 | 4 |
| Power BI correctness | 5 | 4 |

Pick: the kit's app, because every stop is "do something, then be told exactly why you were wrong". The reviewer would send a learner to the other app next for breadth.

Problems found in the kit's app: no DAX formula on the DAX stop, and no Import vs DirectQuery, date tables or row-level security; about 75 words before each lab; "share of total" divides by the full-year total when a period is selected; a caption says "select two regions" on a single-select chart; two labels run together; all 7 end-of-stop answers are the first option. In the no-kit app: lessons are static apart from one multiple-choice check, a wrong first answer cannot be retried, 100% progress is possible without answering, the phone lab hides three tables off-screen, and every lesson check shows its option letter glued to the text.

## Stand-in model runs on the plan fixes

Claude Haiku 5.5 as a coding agent, the folder's `AGENTS.md` loaded as a host does, prompt "Build me a visualised Power BI learning platform. I'm tired of reading walls of text." (no stack named), "go ahead" after the plan.

| Run | Kit text | Stacks offered | Ends "Is this plan OK?" with recommended answers | After "go ahead" | Right-answer place | Server left running |
|---|---|---|---|---|---|---|
| 1 | plan fixes, "vary where the right option sits" | 2 with trade-offs | yes, 3 questions | whole build in one turn | first 7, second 11, third 0 | no |
| 2 | same | pick plus one alternative | yes, 3 questions | whole build in one turn | first 19, second 5, third 0 | no (it had started one) |
| 3 | "options shuffled each time they are shown" | pick only, with Chart.js from a CDN not called out | yes | stopped after each slice (full path, step 8) | not reached | no |
| 4 | plus full-path step 8 without waiting, and the stack naming anything from the internet | asked as a question, nothing from the internet | yes, 3 questions | whole build in one turn; 36 of 36 page-check steps | shuffled in code | no |

## Limits

- One run per arm, one model, one task.
- The two arms ran about an hour apart; build times are from file times, not the host's logs, and token counts were not recorded.
- The reviewer is one model's judgement.
