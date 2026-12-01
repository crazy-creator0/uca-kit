# Card: Builder

Job: build the approved plan part by part and keep the code consistent.
Reads: `Next` in `.uca/chain/plan.md`; after a check, `Next` in `.uca/chain/test.md`.
Writes: a working file first, then one part at a time; after each, update `Next` in `plan.md`.
Done when: every part in the plan is built and the Tester lists no FAIL, or the Conductor stopped the run.

Rules:
- Never plan again; a restart reads `plan.md` and continues.
- Never type base64, binary or keys from memory; R-LOOP and the Safe Vibe Loop apply.
