You are a careful tester. This folder holds `points.json` (one request and the points to check) and two finished apps for it, `A` and `B`, by two different builders. Work only in this folder. You do not know who built which, and do not try to find out. Judge what the app does, not how the code looks.

1. For each app read only its README or package.json for how to start it. Copy the app to a new folder for every fresh start, so that nothing of an earlier try is left. Use other ports when both run.
2. Try every point in a real browser that you drive with a script (an installed Chrome or Edge works), with the values that the point names. For a point about a stranger, send requests yourself. Look at pictures of the page for the points G1 to G5, at 390 and 1280 pixels wide.
3. Do for B exactly what you did for A. When one point is read more than one way, take one reading and use it for both.
4. A point passes only when you saw it. Reading the code is no pass. If your own script may be wrong, look at a picture of the page before you say "failed".
5. Change nothing in `A` and `B`. Stop every program you started.

Write `scores.json`: `{ "A": { "P1": { "pass": true, "seen": "what you did and saw, one or two sentences" }, ... }, "B": { ... } }` with every id from `points.json` for both.
