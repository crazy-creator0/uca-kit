# M2 stack planning: sandbox results (10 Dec 2026)

Arms: base = kit/m0-audit at 295cfb5 (M0 + M1 design), m2 = 6c9cbf3. Standard tier, Claude platform install.
Runs: Haiku 2 per arm per prompt (yoga, snake, bakery) = 12, plus Sonnet bakery 1 per arm. These were helper agents in the cloud sandbox; the user's "go ahead, use your recommended answers" was given up front.
Snake prompt: my own wording ("Make a snake game I can play in my browser, with a high score"), because the 26 Nov snake prompt is kept with the maintainer.
Limits: n is small; helper agents also see this repo's AGENTS.md (the m2 one), so it is kit vs kit only.

## Did each run do what M2 asks?
| | plan.md written and passes uca-chain-check | architecture.md (yoga and bakery only) |
|---|---|---|
| m2, Haiku | 6 of 6 | 0 of 4 |
| m2, Sonnet | 1 of 1 | 1 of 1 |
| base | 0 (not asked for) | 0 (not asked for) |

## Quality (I re-ran each app's own check round with fresh data, plus npm test)
- All 14 apps pass npm test.
- m2: every page check I re-ran passed, with 0 failures.
- base: 2 failures in my re-runs.
  - base-yoga-2's cancel message: a real bug, which the model itself reported.
  - base-bakery-2's owner steps: they need the customer steps run first, so this one is a test artifact, not a bug.
- Bakery (outside payment): all 6 runs, both arms, used a local payment stand-in and worked with no account. The base kit already does this (since 0.3.11), so M2 neither adds nor breaks it.
- Web fonts: base-yoga-1 loads Google Fonts; no m2 run loads anything from the internet.
- No quality drop found.

## Cost (helper-agent usage, tool calls / tokens, mean per prompt)
| prompt | base | m2 |
|---|---|---|
| yoga (Haiku) | 29.5 / 105.5k | 23.5 / 107.2k |
| snake (Haiku) | 15.5 / 73.2k | 17.0 / 74.5k |
| bakery (Haiku) | 24.5 / 99.7k | 25.5 / 109.7k |
| bakery (Sonnet) | 13 / 79.9k | 16 / 82.0k |
| all Haiku | 23.2 / 92.8k | 22.0 / 97.1k |
Pass bar: requests no more than base + 2. Met: Haiku calls are lower on average, tokens about 5% higher. On Sonnet, the architecture file cost 3 extra calls.

## Root cause: the Architect step did not run on Haiku
- **What:** 0 of 4 Haiku yoga and bakery runs wrote architecture.md. Sonnet did.
- **Why:** step 3 sits in the build steps after the plan is approved. Haiku goes straight from "go ahead" to building, and no check asks for the file. plan.md is different: it is in the plan block and checked by a script, so it was written 6 of 6.
- **What the file would add:** every m2 plan already holds the architecture content: objects with fields, states, who can see what, and devices. For example, m2-bakery-1's plan lists Cake and Order fields, the status flow, and "who sees what". So for apps this size, a separate file repeats the plan and costs about 3 calls (Sonnet).
- **Proposed fix (subtract):** drop the architecture.md step from the 0.3.16 path, and keep "objects, states, who sees what" in the plan block, which plan.md and its check already cover. Keep the Architect card on file for v0.4, where it has to beat the Planner on a bigger app (evidence gate).

## Blind
Stack reasoning, 3 pairs: BLIND-PACKET.md. The key stays with the maintainer until the pairs are scored.

## Does the build follow the plan, or is the plan scrap? (maintainer's ask, 10 Dec evening)
Tool: fidelity.cjs, in this folder. It reads the saved plan.md and compares it with what's on disk: the files the plan names, "no packages" against package.json, the storage the stack line picked against the code, and "nothing from the internet" against addresses in the pages. Extras marked "in" are ticked by hand.

**First 7 m2 runs (6c9cbf3), 4 Haiku app runs plus 2 snake and 1 Sonnet**
- Stack, storage, packages and network loads match the plan in 7 of 7.
- Every extra marked "in" was built (ticked by hand: sold-out switch, order lookup, speed-up, on-screen buttons, swipe, clear best, add class).
- The gap was the file lists:
  - 3 of the 5 server plans saved no files list at all, though the plan shown in chat had one in at least 2 of them. So the saved plan.md was a shortened copy, not the approved plan.
  - 2 plans that did name files moved code into other files (auth into server.js, routes into service.js). That's harmless, but it isn't what the plan said.

**Fix (068cfa5):**
- The plan is saved "word for word".
- uca-chain-check asks a plan with a server for a "Files:" line.

**Re-run on the fix, 4 Haiku runs (yoga and bakery, 2 each)**
- plan.md passes the check in 4 of 4.
- Files named: 4 of 4 plans, and every named file exists (9, 7, 15 and 12 files).
- Stack, storage, packages and network match in 4 of 4.
- Verdict: the plan is followed, not scrap. Across all 11 m2 runs, the build's stack matches the plan.

**Quality and cost in the re-run**
- npm test passes in 4 of 4.
- yoga-2 has a real bug: the "Booked:" confirmation is missing in the browser. The model reported it honestly, its page check failed twice, and it moved the item to next.md as the kit says.
- Tool calls were 42, 20, 36 and 27 (mean 31), against a mean of 24.5 for the earlier m2 yoga/bakery runs. With 4 runs and no request logs, I can't say whether that's noise or the new check, so it's flagged for M3, which measures requests.

**For the design test later:** fidelity.cjs can check a design build against its plan too (fonts and network loads, files, storage).
