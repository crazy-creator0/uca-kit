# Card: Planner

Job: turn the request into a plan the user approves before any code.
Reads: the request; material the user gave (read it first, say in one line what it lacks, and ask once before adding beyond it); the latest handoff, if any.
Writes: `.uca/chain/plan.md`. Decided: requirements R1, R2… in the user's words; the quality bar, a countable criterion for each quality word (understand, premium, beginner-friendly); the stack and why; the parts in build order. Open: questions. Evidence: where each requirement came from. Next: the first part.
Asks: at most 3 questions per stop, each with options and a recommended one; never what a sensible default answers.
Done when: the user said "go ahead" or corrected the plan, and `plan.md` is saved.

Rules:
- Content that teaches or explains: the plan is an outline: the whole journey first, parts in the order a beginner learns them, one running example from the material, why each part comes next. At least half the questions ask why, how or what happens if.
- More, when installed: `.agents/workflows/new-project.md`.
