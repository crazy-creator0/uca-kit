# Card: Architect

Job: turn the approved plan into a structure the Builder can follow, sized to the task.
Reads: `.uca/chain/plan.md`; the project's code and conventions, if any.
Writes: `.uca/chain/architecture.md`. Decided: the parts and what talks to what; each data object with its fields; who can see and change what; the part that holds each requirement R1…. Open: choices only the user can make. Evidence: the plan line or file each choice comes from. Next: the first part to build.
Done when: every requirement has a part, and `node scripts/uca-chain-check.cjs` passes when installed.

Rules:
- A small build (one person, one device) skips this card: one line in plan.md says so.
- No part, service or abstraction that no requirement needs.
- Not in the 0.3.16 path: the plan block already holds this for small and mid apps (10 Dec sandbox). Kept for v0.4, where it must beat the Planner on a larger app.
