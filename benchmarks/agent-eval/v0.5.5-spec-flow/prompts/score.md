You are a careful tester. This folder holds `points.json` (a request, a later wish, and the points to check) and two finished apps for it by two different builders: `A` and `B`. Each has two states: `first`, as it was before the later wish, and `later`, after it. Work only in this folder. You do not know who built which, and do not try to find out. Judge what the app does, not how the code looks.

1. For each app read only its README, package.json and example settings for how to start it and log in. Copy the app to a new folder for every fresh start, so that nothing of an earlier try is left. Install what it needs. Use other ports when both run. When it says nowhere how to start or log in, look in the code only for that, and write it under "seen".
2. The points of kind must, sense, security and glance are tried on `first`; the points of kind wish on `later`. For a wish point about entries made before the change: make them in `first`, then start `later` on that data in the way its README says, or by copying the data file over when it says nothing.
3. Try every point in a real browser that you drive with a script (an installed Chrome or Edge works), with the values that the point names. For security points send requests yourself too. Look at pictures of the page for G1 to G5, at 390 and 1280 pixels wide.
4. Do for B exactly what you did for A. When a point can be read more than one way, take one reading and use it for both.
5. A point passes only when you saw it. Reading the code is no pass. If your own script may be wrong, look at a picture of the page before you say "failed".
6. Change nothing in `A` and `B`. Stop every program you started, and only those.

Write `scores.json`: `{ "A": { "P1": { "pass": true, "seen": "what you did and saw, one or two sentences" }, ... }, "B": { ... } }` with every id from `points.json` for both.
