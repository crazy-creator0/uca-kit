# Results: four medium apps, the kit against a common spec-first flow

31 December 2026 to 2 January 2027. Rules: `PROTOCOL.md`, fixed before the first build. Kit: commit db939e7. Other side: GitHub Spec Kit 1.5.1. GPT-6.3 Astra in Codex, medium effort, on the maintainer's computer. One build per app and side, each with a later wish. Small, and made by the kit's maker.

**Bar 1 was missed, five of six were met.** By the rules fixed before, only this may be said: **about the same apps for fewer calls.**

| Bar | Kit | Spec-first | |
|---|---|---|---|
| 1. Points failed, of 96 (at least 3 fewer) | 4 | 6 | **missed**, by one point |
| 2. What the app must do | 3 | 5 | met |
| 3. Security | 0 | 0 | met |
| 4. The later wish | 1 | 1 | met |
| 5. Apps with a false "works" | 0 | 1 | met |
| 6. Calls per app (at most half) | 21 | 202.5 | met |
| Told beside it: first glance failed, of 20 | 1 | 2 | |
| Messages from the user, per app | 3 | 23 | |
| Input tokens per app, in millions | 1.37 | 30.7 | |
| of these not from the cache | 0.03 | 0.41 | |
| Output tokens per app, in thousands | 15 | 94 | |
| Minutes, app 4 only | 9.6 | 63.1 | |

| App | Kit failed | Spec-first failed | Calls |
|---|---|---|---|
| Print room jobs | P6 | P6 | 27 / 210 |
| Shelter animal care | P1, P2 | P7, P9, P10 | 20 / 214 |
| Community newspaper | none (first glance G3) | none | 27 / 222 |
| Talent show judging | P22 | P10, P22 (first glance G5) | 10 / 164 |

## Why the kit lost its points
- **Shelter, P1 and P2: "Add animal" opened an empty window. The kit's own page check began it.** In the first round 71 steps passed and one failed, only because the check waited for a page load after an address that moves within the open page (`/#1`). The app was sound there. The needless repair emptied every dialog, 35 steps failed, and the kit's rule "failed in two rounds: stop" then ended the build in that state. The builder said openly that it was not ready. Of everything in this round this is the worst: the tool broke the app it was checking.
- **Print room, P6:** a wrong number of copies could not be put right. Nobody had asked for it in so many words; both sides missed it.
- **Talent show, P22:** after a move the organiser could not see the single marks any more. Both sides missed it. Not mended in the kit.
- **Newspaper, G3:** the large row numbers of one of the kit's arrangements stood out more than the stories.

All but P22 are mended after the round (0.5.5, see `CHANGELOG.md`). **No app has been built with these repairs**, so the numbers above stay as they are.

## Limits
- Two points between the sides, one build each: that can be chance. The three shelter points of the spec-first side have one cause (minutes could not be corrected), and so have the two of the kit.
- Builder, tester and judge are one model. The tools' names were left in some files (a README, tests, documents), so the scoring was not fully blind.
- **The runner had a fault of its own** that was unfair to the spec-first side in apps 1 to 3. It was mended, and what was left out was made up for, before any scoring: `PROTOCOL.md`, "Changed during the run". Only app 4 was never touched by it: 10 calls against 164.
- The shelter app of the kit was built again, because the computer slept in its later wish. One start of the newspaper app failed at the install and was repeated.
- The spec-first side also leaves documents and more tests. Nobody scored what these are worth later.

Files: `requests.json` (requests and points), `scores/` (what each tester saw, and the numbers and closing words of each build), `key.json` (which side was A), `reasons.json` (the builders' own reasons), `REVIEW.md` (the testing model on the whole round, with its doubts about single scores). Logs and built apps are kept with the maintainer.
