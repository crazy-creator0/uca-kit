# Kit vs spec-first, medium apps, on Astra

1. Codex signed in (`codex login status`), nothing else on port 3000, 3 GB free on this drive at least (10 is better).
2. If the check names a folder that is in the way (`.agents` in your user folder, for example), rename it for the time of the run.
3. Double-click `run.cmd`. It checks first, then does everything by itself: requests, 8 builds with a later wish each, scoring, table, reasons. A usage limit is waited out. Closing the window is fine: a new double-click goes on, only the build that was cut off starts again.
4. The result is `results\RESULT.md`.

Every build runs Codex **with full access and without questions**, like the last rounds. Each works in its own folder under `work\`, but nothing locks it in there. Do not start other node or python programs in a terminal meanwhile: leftovers of the builds are stopped after each message.

To hand it to an open Astra session, paste:

> Read PROTOCOL.md and READ-ME-FIRST.md in this folder. Run `node spar.cjs check`. If the last line starts with CHECK OK, run `node spar.cjs` and wait until `results/all-done.txt` exists; if it stops earlier, run it again, finished parts are skipped. Do not change the kit, the protocol, the prompts or a score, and do no build or scoring yourself: the runner starts a new session for each. Then read `results/RESULT.md`, `results/reasons.json` and the logs, and write `results/ASTRA-REVIEW.md`: for each missed bar and each failed point of the kit, what in the log led to it and the one change to the kit that would prevent it in any app; what the spec-first side did better and what of it is worth taking over; and which scores you think are wrong, and why.
