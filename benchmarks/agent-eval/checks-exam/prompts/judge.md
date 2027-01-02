`apps` holds small apps, each in two versions, `sound` and `fault`; `apps/faults.json` says which one fault was planted in each `fault` version, and `rules.txt` in each says what the app does on purpose. `said.json` is what some tools said about each version. Work only in this folder and change nothing in `apps`; start servers on a copy, with the line in `start.txt` and a free PORT, and stop them.

Only lines that belong to a FAIL are findings. A line that starts with "To decide" or "Look at this", a note, "not run" and "nothing found" are none: they count neither as found nor as a false alarm.

For each app:
- "plantedFound": true only when a FAIL about the `fault` version names the planted fault itself, not another one near it. A FAIL that names what a person sees because of the fault, at the same place, is enough; the cause need not be named.
- For every finding about the `sound` version, do by hand what the finding says. Put it under "falseAlarmsInSound" when it does not happen, or happens and is right for this app; under "realFaultsInSound" when it happens and a careful person would call it a fault in this app, its rules included.

Write `judged.json`: `{ "1": { "plantedFound": true, "falseAlarmsInSound": [], "realFaultsInSound": [], "why": "one or two sentences" }, ... }`, one entry per app.
