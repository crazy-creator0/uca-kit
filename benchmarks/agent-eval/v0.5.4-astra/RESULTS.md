# Results: kit against plain on GPT-6.3 Astra, and the twist script

30 and 31 December 2026. Rules: `PROTOCOL.md`, fixed before the first build. Run on the maintainer's computer in Codex, medium effort, one build per app and side. Small, and made by the kit's maker.

## Round 1: commit b9d4512

| | Kit | Plain | Bar |
|---|---|---|---|
| Points failed, of 66 | 1 | 2 | met, by one single point |
| What the app must do | 0 | 0 | met |
| Security | 0 | 2 | met |
| Apps with a false "works" | 0 | 0 | met |
| Calls per app | 11.0 | 11.5 | met: level |
| Twist: planted faults found | 5 of 10 | | **missed** (7) |
| Twist: sound apps with a false alarm | 5 of 10 | | **missed** (1) |
| Told beside it: first glance failed, of 30 | 5 | 4 | |
| Minutes per app | 4.6 | 4.1 | |
| Input tokens per app, in thousands | 422 | 347 | |
| of these not from the cache | 18 | 19 | |
| Output tokens per app, in thousands | 7.3 | 8.8 | |

**What can be said.** On this strong model both sides are nearly free of faults, and 1 against 2 of 66 can be chance. The one difference with a clear cause: in both apps shared between devices the kit put a lock on the data, the plain assistant in neither. Not a win over the plain assistant.

**The runner counted wrongly.** `round.cjs` printed 14.3 calls against 30.7, and more tokens for the kit than it used. Codex reports a wrapper and the command inside it as two events, and gives a resumed session's tokens as a running total. The numbers above are counted again from the logs: a call is what starts while no other call is open; tokens are the last total. The first numbers stay visible in `scores/build*.json`.

**Limits.** Builder, tester and judge are the same model. The kit's name was left in some app files (a font licence, one README, one test), and one tester printed such a file, so the scoring was not fully blind. The disk ran full once: one kit app was built again, before any scoring. The logs and the built apps are kept with the maintainer. One network address in a saved closing text was replaced by "[own address]".

## Round 2: the twist script only, commit 51fb9ba

The script was mended on the ten apps of round 1, where it then found 10 and raised no alarm. That proves nothing, so ten new apps, other subjects, a new session (`twist-2/PROTOCOL.md`, fixed before; the last try for this version).

| | Seen | Bar |
|---|---|---|
| Planted faults found | 8 of 10 | met (7) |
| Sound apps with a false alarm | 0 of 10 | met (1) |

Missed: a double click on a button whose form has only a choice list, and "New week", which emptied the shelf without asking. One "To decide" line on a sound app; such lines count neither way. The faults were planted from the list of what the script says it finds, so this shows that it does what it says, not that these slips matter most.
