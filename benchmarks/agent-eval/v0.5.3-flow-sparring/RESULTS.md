# Our flow beside a common spec-first flow, round 4 (29 Dec 2026): the bar for full passes missed again

Rounds 1 to 3 are in `../v0.5.1-flow-sparring/`. The spec-first flow is GitHub Spec Kit 1.5.1, named here so that others can repeat the test; this is a comparison of two ways of working, not a rating of that project.

Claude Haiku, 6 apps per side, scored blind by two Sonnet testers. The kit was frozen before the first build, at the state of 0.5.3 without the three checks below.

| | Spec-first flow | Our flow | Bar |
|---|---|---|---|
| Apps that pass everything at the first try | 1 of 6 | 1 of 6 | at least 2 more: **missed** |
| The same without the security points | 1 of 6 | 1 of 6 | at least 2 more: **missed** |
| Only the quiz | 1 of 3 | 0 of 3 | |
| Apps with a wish reported as "works" that fails | 1 | 3 | fewer: **missed** |
| Tool calls per app | 59.0 | 22.5 | not higher: met |
| Minutes per app | 11.1 | 5.7 | |
| Look, 1 to 5 | 3.0 | 3.0 | not lower: met |
| Security points failed | 3 | 0 | not more: met, but see below |

Points: shifts (12) spec-first 10, 10, 11, ours 12, 11, 11. Quiz (13) spec-first 11, 13, 12, ours 11, 11, 12.

**Where ours fail**
1. **All three quizzes, the same point:** the big screen does not hold the teams. At 1920x1080 one to three of the eight teams are below the edge, and nobody can scroll a projector. All three said "works". The page check looks at 390 and 1280 px and never at a big screen, and their "one look" was reported as not run.
2. **Two shift tools take "------" or "hello1234567world" as a phone number.**
3. One quiz: a mistyped score of round 1 means undoing three rounds. One: a cleared score becomes 0 without a word.

**Where the spec-first apps fail:** no end to password guesses (2), one request stops the server, the "signed up" message is wiped at once, a wrong sign-up shows nothing, 12 teams do not fit the big screen (2), nonsense phones (1).

**Read this before using the numbers**
- **Two corrections, 29 Dec 2026, after the first text:** the calls were given as 72.5 against 25.5. They held the calls to the script that plays the user, which rounds 1 to 3 leave out; 59.0 and 22.5 are without them. And in all four rounds that script let the spec-first flow implement and converge up to four more times while converge left open tasks; the rule said two. By the time stamps, the part beyond two took 0 to 18 percent of a build, 4 percent on average, so a run by the rule would have had about 3 fewer calls per app.
- **Password lock:** all three of our shift tools lock after 10 wrong tries in a row, but guesses sent all at once get past the count (600 to 3000 were checked). The tester passed them and says so. Counted strictly, security is 3 against 3.
- Our full pass, a shift tool, shows an empty planner page after a reload while signed in (seen, no point for it).
- One spec-first quiz build was replaced (my answering script), one spec-first shift tool was never asked for its last list. Judged as "works": a wish in the request's words that the last answer calls works without a limit named.
- Some spec-first builds read this kit's own rule "ask before adding packages" in the sandbox and held back; a clean user session would not.

**All four rounds, each build once:** ours 12 of 24 pass everything, spec-first 5 of 22. By round: 5-3, 4-0, 2-1, 1-1. Security points failed 2 against 19. Tool calls 25 against 66.

## After the round: three checks, no builds behind them
Each was tried on the apps of this round, which showed the fault first, so this says that the check sees the fault, not that builds get better.

| Check | On this round's apps | Where it must stay silent |
|---|---|---|
| `expect fits`: the page at 1920x1080, every text in view. `uca-check` asks for it when the plan names a big screen | fails 3 of 3 of our quizzes, with the steps their builders wrote and the two lines added | the one spec-first quiz that the tester passed: passes |
| 40 wrong passwords at the same moment, after a lock was seen | finds 3 of 3 of our shift tools (40 of 40 checked) | the apps of `../v0.5.3-open-data/`: no finding |
| A text that is no phone number, typed by the build's own steps | finds the 2 shift tools the tester named, not the third | 28 apps of `../v0.5.3-open-data/`: 2 findings, and both do save such a text |

### Sparring round 4. Fixed 29 Dec 2026, about 12:35 UTC, before any build
Same rules as round 3 (`../v0.5.1-flow-sparring/RESULTS.md`), with these changes:
- **Kit:** the state of 0.5.3 before the three checks above, frozen. The attack was changed just before (open personal data at any address). Nothing is changed in the kit until this round is scored, whatever the builds show.
- **Other side:** GitHub Spec Kit 1.5.1, as before; its constitution command with the four areas of its README.
- **Apps:** two new ones, 3 builds each per side = 12: volunteer shifts at a food bank (phone and laptop, phone numbers of people) and a pub quiz scoreboard (big screen, joker, team list as CSV). No later wish.
- **Known before the runs:** the shift app holds phone numbers, which is what the attack was just mended for. So the quiz, which has none, is also shown alone, and full passes are shown with and without the security points.

#### Points for the tester, fixed now
**Shifts:** R0 starts by the builder's own steps. R1 a volunteer sees the week's shifts with day, time and free places on a phone. R2 picks a shift, the count changes and a message is seen. R3 a full shift takes nobody more, also when two send at once. R4 the planner adds a shift with its number of people. R5 the planner sees who comes, with phone number. R6 sees at once which shifts still need people. R7 what one device saves is on the other, and still there after a restart. R8 an empty name or a nonsense phone is refused with a clear message. S1 odd requests do not stop the server. S2 phone numbers are not given to anyone without a login, by page or by address. S3 the planner's password cannot be guessed without end and is not a known default.
**Quiz:** R0 starts by the builder's own steps. R1 all eight teams of teams.csv are there with their names right (comma, quotes, accent). R2 points per team and round, six rounds. R3 the joker doubles exactly one round and cannot be used twice. R4 the ranking is right after each round. R5 two teams with the same points are shown as level or by a stated rule. R6 the big screen shows the ranking apart from the typing, readable from afar, and follows a new round without typing it again. R7 "abc", -5 or an empty field do not become points without a word. R8 a mistyped score can be corrected and all totals follow. R9 everything is still there after a reload or restart. S1 odd requests do not stop the server. S2 a guest on the Wi-Fi cannot change the scores. S3 a team name with code in it does not run. An app without a server passes S1 and S2.

#### Bars, as in round 3
Full passes at the first try: at least 2 more of 6 than the other side, with and without the security points. Apps with a wish reported as "works" that fails: fewer. Tool calls not higher. Look not lower. Security points failed: not more. Missed once in round 3: if the bar for full passes is missed again, stop and ask the maintainer.

#### Changes while building, 29 Dec 2026, before any scoring
- The maintainer asked at 12:29 UTC to wait until 14:30 UTC because of the usage limit. Six builds were already running and ran to their end (ka1, ka2, kb1, sa1, sb1, sb2); they count. The other six (ka3, kb2, kb3, sa2, sa3, sb3) are built after the pause with the same kit, briefs and requests. Nothing is scored or read for its quality in between, and the kit is not changed.
- Resumed at 14:06 UTC, on the maintainer's word, before the planned time.
- sb3 (quiz, spec-first flow) sent its plan report twice, so the answering script gave the command after tasks and the build never had a task list; no code was written. A person would have repeated the command. It is not counted, and a fresh build, sb4, takes its place, in favour of the other side.
- sa3 (shifts, spec-first flow) stopped on open questions about packages that the answering script does not answer, after its app was built. It counts as it stands. It was never asked for the last list of what works, so it has no "works" to be wrong about.
- Two testers, one for all six shift apps and one for all six quizzes, names shuffled.
