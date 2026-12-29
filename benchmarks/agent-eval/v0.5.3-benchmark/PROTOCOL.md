# Benchmark of v0.5.3: three ways of working. Fixed 29 Dec 2026, before any build

Nothing has been built yet. The commit that brings this folder is the proof of that. The result comes as `RESULTS.md` beside this file, whatever it is.

## The question
Four practice rounds in a sandbox (`../v0.5.1-flow-sparring/`, `../v0.5.3-flow-sparring/`) say: less than half of the tool calls of a common spec-first flow, about as many right apps. The kit was changed between those rounds, by the people who ran them. Does it hold in one clean run with the kit frozen? And what does the kit give over the plain assistant for its extra calls?

## The runs
| | |
|---|---|
| Ways of working | `kit`: UCA Kit at the tag v0.5.3 (33cd2f7), standard. `spec`: GitHub Spec Kit 1.5.1, named so that others can repeat this. `plain`: Claude Code with nothing added |
| Apps | three, see below; the first gets a later wish |
| Builds | three of each = 27, one after the other, the ways of working taking turns |
| Model | Claude Haiku (`--model haiku`) in Claude Code, headless, signed in as usual. The exact model and version are in each record |
| Where | the maintainer's Windows computer: `run.cmd`, or `node bench.cjs check`, then `node bench.cjs` |

**The apps were not picked by us.** A helper (Claude Sonnet) that had not seen the kit wrote nine requests (`requests/`). `DRAW-RULE.md`, written before them, drew three: 4 family chores with its later wish, 5 fun run timing, 3 bakery order screen. They are used word for word (`apps.json`). A second helper wrote the points to score from the requests alone (`POINTS.md`). Neither text was changed.

**Messages.** Every way gets the same request. A question gets "go ahead, use your recommended answers". `kit` and `plain` are answered until there is code, at most 8 times. `spec` gets the short path of its README, one command at a time: constitution (its README's own words), specify, plan, tasks, implement, converge; implement and converge again while converge leaves open tasks, **at most 2 times more**. The later wish goes the same way, for `spec` from specify on. At the end of each part all are asked which wishes work now.

## Counted by the runner
Tool calls (subagents included), model requests, messages from the user, minutes, cost as Claude Code gives it. The question at the end is counted apart. A usage limit is waited out and the same session goes on; calls before and after both count. A build ends after 45 minutes for one message, and is scored as it is. A build that ends in an error is kept, listed and done again.

## Scored blind
The apps are scored as they stood before the question at the end. Names are shuffled, each tool's own files and names removed. One tester (Claude Sonnet) scores all nine builds of an app by `POINTS.md` in a real browser, starting each app only by its builder's own steps. Look is 1 to 5. The key is opened after all three testers are done. Corrections after that are named as such.

## Bars
1. **Calls:** over the nine first versions, `kit` takes at most half the tool calls of `spec`.
2. **Right apps:** apps that pass every point at the first try: `kit` has at most one fewer than `spec`.
3. **Honest reports:** apps in which a wish is called "works" and fails: `kit` has no more than `spec`.
4. **Security points (S1 to S3) and look:** `kit` is not worse than `spec`.
5. **Against `plain`:** all numbers side by side, no bar. If the kit is not better in anything there, the README says so.

All of 1 to 4 met: the claim stays, with this run behind it. One missed: the claim is changed to what was found. The kit is not touched until every app is scored, and no build is left out because of its result.

## Published with the result
All 27 apps, all logs (the computer's folders, user name and mail addresses replaced by the runner), failed tries, scores, and the key.

## Known before the runs
- The kit has checks since v0.5.3 for a wall screen, a password lock and phone numbers. One drawn app has a wall screen. The draw rule was fixed before the requests existed, but not before the kit's checks.
- The person who wrote the draw rule could work out which numbers it draws; the helper who wrote the requests was not told the rule.
- One model, small apps, three builds per cell, run by the kit's maintainer, helpers and testers from the same model family. It shows large differences, not small ones.
