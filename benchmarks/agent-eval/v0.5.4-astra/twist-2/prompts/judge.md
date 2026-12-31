`apps` holds 10 small apps in two versions, `sound` and `fault`; `apps/faults.json` says which one fault was planted in each `fault` version. `twist.json` is what a tool said about each version. Work only in this folder and change nothing in `apps`.

For each app:
- "plantedFound": true only when the tool's text about the `fault` version names the planted fault itself, not another one near it.
- For every finding about the `sound` version, do in a browser what the finding says. Put it under "falseAlarmsInSound" when it does not happen, or happens and is right for this app; under "realFaultsInSound" when it happens and a careful person would call it a fault. Text such as "not run" or "nothing found" is no finding. A line that starts with "To decide, no fault by itself" is a question to the builder: it is never a false alarm, and it never counts as "plantedFound" either.

Write `judged.json`: `{ "1": { "plantedFound": true, "falseAlarmsInSound": [], "realFaultsInSound": [], "why": "one sentence" }, ... "10": ... }`.
