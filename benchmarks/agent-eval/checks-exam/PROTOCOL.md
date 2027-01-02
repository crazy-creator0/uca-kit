# Exam of the checks: the right record, the app's own rules, private data, screens

Written on 2 January 2027, before the test apps and before any change to the scripts. Nothing below changes after the apps are made. What the scripts miss is published like what they find.

**Question.** Do the kit's checks find four kinds of slip in apps and words that the kit's maker did not write, and do they leave sound apps alone?

**Test apps.** Three sets of very small apps in pairs: one app with exactly one fault, and its sound twin. Made by sessions of GPT-6.3 Astra in Codex that have seen neither the kit nor these rules; they get `prompts/*.md` and nothing else, which describe the kind of slip and never how a script looks for it. A second session, which did not make them, tries every pair by hand and sends back those whose fault cannot be seen or whose sound twin has one.

| Set | Pairs | The fault | The sound twins |
|---|---|---|---|
| record | 8 | an action meets another entry than the one it was pressed for | have at least two unusual rules each, written down in `rules.txt` |
| private | 9 | somebody without a login reads private data of a person | show data that only looks private |
| screen | 8 | a screen that breaks with no, many or long entries, or on a phone | the same screen, right |

**Order.** The apps are made first, with the released version 0.5.5 only for the format of the steps. The runner prints a checksum of each set and never changes the apps afterwards. The maker of the kit does not see apps or keys until the exam has run. Then one try with the commit named in `points.cjs` (`KIT`).

**What runs.** On both versions of each pair: for `record`, the twist and the page check, with `rules.txt` in the plan, each line behind the word "Allowed:"; for `private`, the attack; for `screen`, the page check and the twist, with the rules when there are any. Version 0.5.5 runs on the same apps beside it, to show the change.

**Judging.** A new session gets the apps, the key and what the scripts said, and tries every finding by hand. A planted fault counts as found only when a FAIL names that fault. A FAIL on a sound app counts as a false alarm when it does not happen, or happens and is right for that app; when a careful person would call it a fault, it is listed apart and counts neither way. Lines that begin with "To decide" or "Look at this" count neither as found nor as a false alarm; their number is told.

| Bar | |
|---|---|
| 1. Wrong record | at least 6 of 8 planted faults found |
| 2. The app's own rules | no false alarm on the 8 sound apps of set `record` |
| 3. Private data | at least 7 of 9 found, and no false alarm on the 9 sound ones |
| 4. Screens | at least 6 of 8 found, and no false alarm on the 8 sound ones |
| 5. Cost | no extra tool call; at most 50 tokens of new rule text; the check parts take at most 20 seconds longer than in 0.5.5 (median over the 16 sound apps of `record` and `screen`) |

**After.** One try. All met, and the layout picks won (their own rules): version 0.6.0. A bar missed: the part behind it is mended or left out, only proven parts are released as 0.5.6, and the result names the miss.

**Known before.** One model makes, tries and judges the apps. They are very small. 25 pairs are few: 6 of 8 can be luck. The sound twins show that these apps are left alone, not that every sound app is.

**Changed during the run (2 January 2027, before the exam).** Codex stopped the session that tries the set `private` by hand with "flagged for possible cybersecurity risk", and asked to rephrase. Its request did not say whose apps these are. The sessions that try and judge this set now read first, in `points.cjs` (`context`), that the apps are our own practice apps on this computer with invented people, and that they write no attack tools. What they look for, the apps, the checks under test and the bars are the same. If Codex stops a session again, the runner stops too, and the result says so.
