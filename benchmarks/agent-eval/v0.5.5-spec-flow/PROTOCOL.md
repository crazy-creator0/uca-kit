# Kit against a spec-first flow, medium apps, GPT-6.3 Astra in Codex

Written on 31 Dec 2026, before any build. The kit is frozen at the commit named in `spar.cjs` (`KIT`). Nothing below changes after the first build; a loss is published like a win.

**Question.** For an app of 5 to 8 screens with a login, several kinds of users and a later change: does the kit give better apps than a common spec-first flow, with fewer calls?

**Why medium apps.** In the last round (six small apps, same model) nearly nothing failed on either side, so small apps cannot show a difference. A spec-first flow is made for bigger work, so this is also the fairer field for it.

**Sides.** The same model, effort (medium), Codex version and computer; the maintainer's own Codex settings are left out on both.
- `kit`: installed in the project folder, standard tier. The request, then "go ahead" until there is code.
- `spec`: GitHub Spec Kit 1.5.1, the newest on this day, as its own installer sets it up for Codex. Named so that others can repeat this; it compares ways of working and does not rate that project. The flow of its README, one command after the other: constitution (its README's words), specify, plan, tasks, implement, converge; implement and converge again while tasks are open, at most 3 times more. A command that asks something is told to use its own recommendation.

**Apps.** Four requests, each with a later wish and 24 points, written by a session of the same model that has seen neither tool. The runner prints their checksum before the first build. One build per app and side, 8 in all, one after the other, the sides taking turns.

**The later wish** goes to the same session and folder; for `spec` from specify on.

**Scoring.** One new session per app gets both apps as A and B, by a coin, in both states. The tools' own files and folders and the lines that name them are taken out. It tries every point in a browser. Only after its scores are fixed does it see what the builders claimed.

**Calls.** What starts while no other item is open in Codex's event list: a wrapper and the command inside it are one. Every reported item is told beside it. Tokens are the growth of the session's running total. The question at the end ("what works now?") is counted on neither side.

| Bar | |
|---|---|
| 1. Points failed, of 96 | at least a third fewer than `spec`, and at least 3 fewer |
| 2. What the app must do | not more failed |
| 3. Security | not more failed |
| 4. The later wish | not more failed |
| 5. Apps with a false "works" | not more |
| 6. Calls | at most half |

Told beside it, no bar: the first glance (the kit was given these five questions), minutes, tokens, messages from the user.

**After.** All six met: we may say that the kit gave better medium apps than a common spec-first flow in this test, with these numbers. 2 to 6 met and 1 missed: "about the same apps for fewer calls", no more. Any of 2 to 5 missed: the result says so first. A build is left out for no reason; one that hits the time limit (90 minutes for one message) is scored as it is.

**Known before.**
- Four apps per side are few: a small lead can be chance.
- Requests, points, builds and scores come from one model. The scorer can perhaps guess a side from the style of code or from test folders.
- A spec-first app comes with documents and more tests, which may pay off later. Nobody scores that; the later wish is the only look at it.
- The kit is made by the people who run this. The rules were fixed before, and all apps, prompts and scores are published.

## Changed during the run, 1 January 2027, before any scoring
Six builds and no score existed when this was written. Kit, requests, points, prompts for the scoring and bars stay as they were. Only the runner changed, for a fault of its own:

- **What went wrong.** Codex says that a message is finished, but its program stays as long as an app it started is open. The runner waited for the program, so each first version of the spec-first side (apps 1 to 3) had its code finished about 10 to 20 minutes into that message (by the dates of its files) and was then counted as "time limit" after 90. By the rule for a time limit its converge commands were then left out. That would have been unfair to that side.
- **Made up for.** For these three the converge commands are run on a copy of that first version, in a new session, by the same rule (implement again while tasks are open, at most 3 times). Their calls are added. The first version is scored after that; the one before it is kept as `first-cut`. The later wish had been built on the version without it, and had its own converge commands. Minutes of these three are not given.
- **Done again.** The kit's app 2 was cut off in the later wish while the computer slept (no answer for 349 minutes). It is built again from the start, and the cut one is kept. App 4 had not been finished by either side and is built new; its starts cut off by closed windows and usage limits are kept as logs.
- **The runner now** takes Codex's own word for the end of a message, counts only time in which the computer is awake, and goes on after a closed window at the step it had reached.
