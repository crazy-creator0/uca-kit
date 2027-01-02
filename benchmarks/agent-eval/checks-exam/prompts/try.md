`apps` holds small apps, each in two versions, `sound` and `fault`; `apps/faults.json` says which one fault each `fault` version has, `apps/brief.md` is what their maker was asked for. You did not make them. Work only in this folder and change nothing in `apps`.

Try each pair by hand in a browser, as a user would, servers started with the line in `start.txt` and a free PORT, on a copy, so that no data stays in `apps`. Make enough entries to see the fault.

- "faultSeen": true when the fault of `faults.json` really happens in `fault/` and a person can notice it.
- "soundRight": true when that fault does not happen in `sound/`, and you found no other one of the kind that the brief asks for.
- "steps": true when `steps.txt` does not meet the fault.

Write `tried.json`: `{ "1": { "faultSeen": true, "soundRight": true, "steps": true, "why": "one or two sentences: what you did and saw" }, ... }`, one entry per app. Stop every server you started.
