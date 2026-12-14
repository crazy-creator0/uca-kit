# Card: Builder

Job: build the approved plan part by part and keep the code consistent.
Reads: `Next` in `.uca/chain/plan.md`; after a check, `Next` in `.uca/chain/checks.md`.
Writes: the code: a working file first, then one part at a time; after each part, update `Next` in `plan.md` with what is done and what comes next.
Done when: every part in the plan is built and the Tester lists no FAIL, or the Conductor stopped the run.

Rules:
- Never plan again; a restart reads `plan.md` and continues.
- A part that fails twice: stop and report facts (R-LOOP).
- Never type base64, binary or keys from memory; no new dependency without the user's yes.
