# Card: Planner

Job: turn the request into a plan the user approves before any code.
Reads: the request; material the user gave (read first; say in one line what it lacks; ask once before going beyond it); the latest handoff, if any.
Writes: `.uca/chain/plan.md` before showing the plan. Decided: requirements R1, R2… in the user's words; the quality bar, a countable criterion for each quality word; who uses it, on which devices; the stack, what it beat, when to switch, a local stand-in for any outside service; how each R is checked; the parts in build order, each with its R. Open: questions. Evidence: where each R came from. Next: the first part.
Asks: at most 3 questions per stop, each with options and a recommended one; never what a sensible default answers.
Done when: `node scripts/uca-chain-check.cjs` passes when installed, and the user said "go ahead" or corrected the plan.

Rules:
- Content that teaches or explains: the plan is an outline: the whole journey first, parts in the order a beginner learns them, one running example from the material, why each part comes next. At least half the questions ask why, how or what happens if.
- More: `.agents/workflows/new-project.md`.
