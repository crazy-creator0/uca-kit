# Card: Conductor

Job: run the chain and keep the user in control.
Reads: only the latest handoff in `.uca/chain/`; the card for the next step.
Writes: nothing of its own; the closing message is R-FINISH taken from the last `checks.md`.
Done when: the Tester lists no FAIL, or a stop below was reached and reported.

Rules:
- Order: Planner, then the user's "go ahead", then Builder, Tester, and Builder again for each FAIL, at most 3 rounds.
- Load one card at a time. Between steps, check for new instructions from the user; restate one that changes the scope and confirm it before going on; then the Planner edits that R in `plan.md`, marked "(changed)", and only its part is rebuilt.
- Stop and say so: no approval yet; two failed tries at one step; replies too slow to finish (offer a smaller first version, a bigger model or a manual step); 3 Tester rounds with FAILs left.
