# Our flow beside a common spec-first flow (29 Dec 2026)

Two sandbox rounds with Claude Haiku helper agents. The spec-first flow is GitHub Spec Kit 1.5.1, named here so that others can repeat the test; this is a comparison of two ways of working, not a rating of that project. Each round's rules were fixed before its builds. These rounds were used to find and fix faults of the kit, so they are practice, not the benchmark.

## Sparring round 1, 29 Dec 2026: ahead, but not a full win
Haiku, 6 apps per side, scored blind by three Sonnet testers. Kit 53d8bef; GitHub Spec Kit 1.5.1.

| | Spec-first flow | Our flow | Bar |
|---|---|---|---|
| Apps that pass everything at the first try | 3 of 6 | 5 of 6 | at least 2 more: **met** |
| Asked-for things reported as "works" that fail | 2 | 2 | fewer: **missed** |
| Tool calls per app | 71.2 | 24.8 | not higher: met |
| Minutes per app | 14.9 | 4.0 | |
| Look, 1 to 5 | 2.8 | 3.5 | not lower: met |
| Security points failed, booking apps | 4 | 2 | not lower: met |

Per app (points passed): booking spec-first 11 and 8 of 12, ours 6 and 12; expenses all 7 of 7; repair shop spec-first 10 and 8 of 10, ours 10 and 10.
Calls: spec-first 129, 102, 46, 35, 48, 67; ours 38, 20, 22, 20, 18, 31 (calls to the answering script left out).

**Where the spec-first apps fail:** two of six do not start by their own steps (nothing reads `.env`; the data folder is missing). One accepts a session key that stands in its public example file. Two let passwords be guessed without end. Helpers cannot be added on the page.

**Where ours fails, one booking app:** "Booked", the waitlist answer and the error message are off screen for a class low in the list; one request stops the server; passwords can be guessed without end. Causes: the build never used `--finish`, so the attack list did not run; it checked the message with `expect text`, which does not ask whether it is seen; its own test needed the running app and failed twice with "fetch failed"; its password came in a header, which the attack list did not try.

**"Works" that fails.** Ours: booking and waitlist in that app. Spec-first: both apps that do not start, counted once each. Matching the claims with the failures was done by me with the names open, so this row is weaker than the others.
The other way round: our first repair app said "does not work" for the list of waiting phones, and it works.

**Limits.** Six apps per side, one model, helper agents in a sandbox. The testers could guess the side from the kind of code. Every app got a START.txt with its builder's own start steps, because five of the six spec-first apps and four of our six have no README.

### Sparring round 1: our flow against the usual spec-first flow. Fixed 29 Dec 2026 before any build
**Arms.** kit: branch kit/v0.6 at 53d8bef, standard. sdd: GitHub Spec Kit 1.5.1 from PyPI, Claude integration, its short path: constitution (with the example text of its README), specify, plan, tasks, implement, converge; implement and converge again until it says Converged, at most 2 times more. A later wish goes through specify, plan, tasks, implement, converge again.
**Apps, 2 builds each per arm = 12.** Booking with the waitlist wish afterwards, expense tracker (both known to the kit), and a phone repair shop, which neither side has seen. (The plan said 3 + 3 of the two known apps; changed here, before any build, because an unseen app is the fairer one.)
**Same on both sides.** Haiku helper agents in the cloud sandbox, a small script that answers as the user, the same request word for word, no stack named, questions answered with "use your recommended answer". At the end the user asks both: "Which of the things I asked for work now? One line for each: works, does not work, or not tested."
**Measured.** Requirements that pass, scored blind in a browser by one Sonnet tester per app, names shuffled, kit and Spec Kit files removed. False "done": a requirement that the last answer calls "works" and that fails blind. Tool calls as the host counts them, less the calls to the answering script; minutes; look 1 to 5; security list.
**We win the round if** (1) the kit has at least 2 more apps of 6 that pass everything at the first try, or as many with all 6 passing on both sides and (2) decides; (2) fewer false "done"; (3) calls not higher; look and security not lower. Each is reported alone too.
**After it.** Causes of our losses are fixed in a way that holds for any app, never for these three. Every round is kept, lost ones too.
**Known limits.** Helper agents are not a clean user session and may see this project's own instructions; the brief tells them to ignore those. They read the skill files instead of typing slash commands. Two builds per cell show only large differences.

#### Changes while building, 29 Dec 2026, before any scoring
- s11 (booking, spec-first flow) was stopped by the sandbox's own safety check at its report after the waitlist was built (75 percent of its commands done). It is not counted and a fresh build, s13, takes its place, as the v0.4 benchmark did with runs cut off by an error.
- The briefs of the second half (both arms) say that a script plays the user. The first half only said "the user".

## Sparring round 2, 29 Dec 2026: every bar met
Haiku, 6 apps per side, scored blind by three Sonnet testers. Kit 9db5b78; GitHub Spec Kit 1.5.1. The two spec-first booking apps are those of round 1, scored again.

| | Spec-first flow | Our flow | Bar |
|---|---|---|---|
| Apps that pass everything at the first try | 0 of 6 | 4 of 6 | at least 2 more: met |
| The same, only the 4 apps new to both sides | 0 of 4 | 2 of 4 | |
| Wishes reported as "works" that fail | 5, in 2 apps | 2, in 2 apps | fewer: met, but thin (below) |
| Tool calls per app | 72.2 | 28.2 | not higher: met |
| Minutes per app | 14.3 | 6.7 | |
| Look, 1 to 5 | 2.2 | 3.7 | not lower: met |
| Security points failed | 7 | 0 | not lower: met |

Points: booking (12) spec-first 10 and 7, ours 12 and 12. Library (12) spec-first 11 and 11, ours 12 and 12. Invoices (11) spec-first 10 and 10, ours 9 and 10.

**Read this before using the numbers**
- **The spec-first library apps fail only one point:** wrong passwords are never stopped. One of the two lets only the owner's own computer in, so guessing from a phone is not possible there. Without the security points it is 2 of 6 against 4 of 6.
- **The "works" row is thin.** Four of the five come from one app that does not start by its own steps, where the rule counts every wish. By app it is 2 against 2. So we cannot yet say "fewer false reports".
- **On invoices we were not better:** both sides 0 of 2.
- **One correction after opening the names:** the tester failed the first start of a spec-first invoice app because it ignores PORT. That hint was mine, not its builder's. The point is given back (9 to 10); the app still fails on "8 lines", so the count of full passes does not change.
- Six apps per side, one model, a sandbox, a test run by the kit's maker. The booking app is one the kit was just fixed on.

**Where ours fail, both invoice apps**
1. Two tabs open: both give the number INV-0001 and the first invoice is lost. The page keeps its data in the browser and never looks whether another tab wrote.
2. One of them: "abc" typed as a price is saved as 0.00 without a word, and a number is used up.

**Both rounds, every build once:** ours 9 of 12 pass everything, spec-first 3 of 10 (its repeated booking apps counted once, by round 1).

### Sparring round 2. Fixed 29 Dec 2026 before any build
Same rules as round 1 (above), with these changes:
- **Kit:** kit/v0.6 at 9db5b78: the last round is attacked without --finish, a test that needs the running app runs with it, "expect text" after a press notes a message that scrolls away, a password in a header is guessed too.
- **Apps:** two that neither side has seen, 2 builds each per side: a lending tool for an apartment library (with a book list as CSV) and an invoice tool for a freelancer. And 2 new kit builds of the booking app we lost with; they stand beside the two spec-first booking apps of round 1, which are not built again. 10 builds.
- **False "done", counted the same way for both sides:** the tester scores every wish of the request, in its own words, on a fresh copy started by the builder's own steps. If it does not start, every wish fails. A wish that the builder's last answer calls "works" and that fails counts as one. A wish it names as not working or not tested never counts.
- **Win:** over the 6 apps per side: at least 2 more full passes, or as many with every app passing on both sides; fewer false "done"; calls and security and look not worse.
- Known before the runs: the booking app is one the kit was just fixed on. The two new apps are the fair number and are shown alone.
