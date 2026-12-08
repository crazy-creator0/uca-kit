# 0.3.13 browser fallback: results (8 Dec 2026)

Protocol: `PROTOCOL.md`, committed before the runs (kit at 1ee2543).

## Part 1: sandbox

`node --test tests/page-check.test.cjs`: 17 of 17 pass. The game page and the two-device booking site give the same pass and fail lines with Playwright and with it hidden; with Playwright off the module path entirely, the check names "installed Chrome (no Playwright)" and runs the steps. Pass.

## Part 2: smoke run on the maintainer's computer (Windows, no Playwright)

`node scripts/uca-page-check.cjs page.html --steps steps.txt` in a new install from `kit/0.3.13`: first line "browser: installed Chrome (no Playwright)", both steps run, "PASSED: 12 passed, 0 failed, 1 note(s)". Pass.

The first try used PowerShell commands in Command Prompt and wrote no files; the run above used `node -e` to write them.

## Part 3: one build each, OpenCode with Big Pickle, yoga prompt

Counts from OpenCode's session screen.

| Arm | Assistant messages | User messages | Total tokens | Cache read | Time |
|---|---|---|---|---|---|
| Kit 0.3.13 | 28 | 3 | 40,447 | 37,888 | 10 min |
| No kit (rerun 8 Dec) | 82 | 1 | 116,659 | 115,584 | 24 min |
| Kit 0.3.12 (7 Dec) | 51 | 1 | 100,743 | 98,432 | 20 min |
| No kit (7 Dec) | 98 | 3 | 80,852 | 79,360 | 41 min |

The kit build is below 51 assistant messages. Pass on the number.

**But the page check was not run.** The kit folder has no steps file in `.uca-workspace/` and no `.uca/private/next.md`, and the model's own report says it checked "by script and HTTP fetch, not by visual/browser interaction" and lists a browser check under Still unknown. So the fall from 51 to 28 is not evidence for the fallback: with one run per arm it may be run-to-run spread. Why the model skipped the page check is not known; OpenCode's screen gives totals only.

## Requirements, checked in a browser

The kit's files were removed and the two apps copied to app25 and app26. A blind tester could not be run this time, so the checks were run with Playwright by a tester who knew which app was which. Not blind.

| Arm | R0 starts with no setting | R1 book at 390 px | R2 owner sees it, second browser | R3 cancel stops booking | R4 full class refused |
|---|---|---|---|---|---|
| Kit 0.3.13 | PASS (owner password printed once) | PASS | PASS | PASS (button gone, API 409) | PASS ("This class is full") |
| No kit | PASS (default PIN 2468 printed) | PASS | PASS | PASS | PASS (button shows Full, disabled) |

Other things seen: the kit app adds `better-sqlite3` (a native module) and lets the owner add a class; the no-kit app asks for an email, shows several weeks of classes and has more owner tools. At 390 px the no-kit page is 210 px wider than the window, but `overflow-x: clip` hides it and the page does not scroll sideways; the page check's overflow test would still report it.

## Against the pass rule

- Part 1 and Part 2: pass.
- Kit build: R0 to R4 met, 28 assistant messages, below 51: pass on the rule as written. The claim that the fallback caused the drop is not supported, because the page check did not run in that build.
