## Steps
Where a step names one section of a skill, read that section only: `node scripts/uca-read.cjs <skill> --section "<heading>"`. Run the kit's scripts as written; never open their source.

1. Clarify users, problem, constraints, data sensitivity and hosting; the main task in the plan block is the acceptance criteria. If the product has a screen, do `design-taste-discovery` Step 1 here (real objects and states, daily jobs in their own words, believable sample data).
2. Inspect repository and existing conventions before choosing a stack.
3. Separate confirmed requirements from assumptions.
4. Choose the simplest suitable stack for the confirmed requirements and existing conventions; do not assume a language or framework in advance. For a screen, follow "Stack decision" in `frontend-engineering`, and write the look as a brief with `design-taste-discovery` Step 3 before building.
5. Sketch the request/data flow and a minimal schema.
6. Identify security boundaries and test strategy.
7. Create a prioritized backlog; define a small MVP.
8. Implement the first vertical slice end-to-end, with realistic data from the domain, then the next slices in the build order without waiting between them (stop only for an R-LOOP stop or a choice only the user can make). For a screen, review it with `design-taste-discovery` Step 7; the design check (`node scripts/uca-design-check.cjs`) runs in the step 9 round.
9. Add tests and verify the slice in one round, one command when installed: `node scripts/uca-check.cjs` with `--start`, `--page`, `--steps` and `--ui` runs the tests, the page check at phone and laptop width and the design check, then stops the app (`--help` lists the rest). Another device (the owner's laptop) is a line in the steps file (`device owner 1280`, `open /owner`), not your own script; a password the app needs goes in the start command. Note every failure, fix them all, then run the round once more; a check that fails in two rounds goes to `.uca/private/next.md` (uca-check writes it): move on, report it under Still unknown, and never drop a check. Readiness runs at the finish (Senior finish item 10), not here.
10. Medium or large build: setup and the safety steps the user must follow go in the README; write PROJECT.md from the plan (no discover script for a project built this session), with `## Decisions`: one line per big choice: picked, instead of, why, trade-off, when to switch, in plain words. The next milestone, backlog and known weak spots go in `.uca/private/next.md`, beside a `.gitignore` holding `*`, never in the README or PROJECT.md.
11. Check whether the project is already under Git. If not, explain the benefits of Git and ask whether the user wants to initialize it; if they decline, continue locally without blocking project work.
