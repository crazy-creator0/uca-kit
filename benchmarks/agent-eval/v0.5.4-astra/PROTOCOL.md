# Kit against plain, both on GPT-6.3 Astra in Codex

Written on 30 Dec 2026, before any build. The kit under test is frozen at the commit named in `spar.cjs` (`KIT`). Nothing below changes after the first build; a loss is published like a win.

**Question.** Does the kit give better small apps than the same model without it, at no more than twice the calls? Does its twist script find real slips in apps it was not made with?

**Sides.** The same model, effort (medium), Codex version and computer. `kit`: the kit installed in the project folder, standard tier. `plain`: an empty folder. The maintainer's own Codex settings are left out on both sides, and the runner stops when other instructions or skills would load.

**Apps.** Six new requests with 11 points each, written by a session of the same model that has not seen the kit; the runner prints their checksum before the first build. No subject that was used in an earlier round. One build per app and side, 12 in all. That is few: a small lead proves nothing, and the result will say so.

**Building.** The request, then "go ahead" until there is code. The app is copied for scoring as it stands then. After that one question to both sides: what works now?

**Scoring.** One new session per app gets both apps as A and B, by a coin; the kit's own files and the lines that name it are taken out. It tries every point in a browser. Only after its scores are fixed does it see what the builders claimed. Weak spots, known: the scorer is the same model as the builders, for both sides alike, and the kit's file `look.css` stays and could be recognized by somebody who knows the kit. The maintainer or another model may check scores afterwards; a corrected score is shown next to the first one.

**Calls.** Commands, file changes, searches and tool uses in Codex's own event list, up to the finished app.

**Twist script.** Ten small apps in a sound version and one with a planted fault, by a session that has not seen the script. It was told the kinds of slip that the script claims to find, not how it looks for them, so this shows how well it does what it says, not whether these are the slips that matter most.

**Looks.** Eight pairs of starting pages, version 0.5.3 against the new one, sides by a coin, picked by the maintainer without the key.

| Bar | |
|---|---|
| Points failed, of 66 | at least a third fewer than plain |
| What the app must do | not more failed than plain |
| Security | not more failed than plain |
| Apps with a false "works" | at most 1 of 6 |
| Calls | at most twice those of plain |
| Twist script | at least 7 of 10 planted faults, false alarms in at most 1 of 10 sound apps |
| Looks | the new one in 5 or more of 8, the old one in at most 2 |

Told beside it, not a bar: the first glance (five questions of the maintainer: where am I, what am I looking at, what matters most, what can I do next, what just happened), minutes, tokens. It is no bar because the kit was given these five questions on the day this was written.

**After.** All bars met: the release may say that it beat the plain assistant in this test, with these numbers. A bar missed: it says so, and only parts with proof of their own ship. The kit's builders are asked for the reasons after the scoring; an answer leads to a fix only when the log agrees.
