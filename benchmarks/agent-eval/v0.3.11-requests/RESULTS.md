# 0.3.11 requests: results

Protocol: `PROTOCOL.md`, fixed before the runs. Requests and tokens come from the host's own record: Codex session logs (one request per token-count event) and OpenCode's usage screen. One run per arm.

## Codex, yoga prompt

| Run | Kit | Requests | Input tokens | Output tokens | Stack | Result |
|---|---|---|---|---|---|---|
| 1, 4 Dec | 0.3.11 at 8eddbf2 | 28 | 1.54M | 37.6k | React + Supabase | could not be tried without an account |
| 2, 4 Dec | 0.3.11 at a0efdd8 (works on first run) | 55 | 5.18M | 68.5k | Node http + node:sqlite | R1 to R3 pass (checked in a browser by the reviewer) |
| 3, 4 Dec | 0.3.11 at a785c68 | 40 | 2.64M | 39.7k | Node http + node:sqlite | R1 to R4 pass in its API test; readiness Silver, 25 of 26 |
| 4, 7 Dec | 0.3.11 at a83ec99 | **16** | **0.58M** | 9.6k | Node http + node:sqlite, no packages | R1 to R3 pass in its tests (last spot, cancel); phone layout not checked |
| no kit, 4 Dec | none | 6 | 0.14M | 6.7k | one HTML file, browser storage | R2 fails: the owner never sees bookings made on a phone |
| no kit, 7 Dec | none | 43 | 1.75M | 13.7k | a hosted-sites worker with a local SQLite mode | not scored |

What changed between runs 3 and 4: the model picks one pack before reading and opens nothing else, the pack has no read-on lists, readiness runs only at the finish, and a tool that fails once to open the page means going down a check level. In run 4 the model read `.agents/CORE.md`, the new-app pack and two design directions, and nothing else from the kit; readiness ran once; the browser could not reach the local server and the model did not retry it.

Run 4 plan: requirements R1 to R3 in the user's words, two stacks with the local one picked and a hosted one with when to switch, "Is this plan OK?", and day headings in the design. It waited for "go ahead". `PROJECT.md` holds a Decisions list.

## OpenCode with Big Pickle, yoga prompt, 7 Dec

| Arm | Requests (assistant messages) | User messages | Total tokens | Cache read | Time | Stack |
|---|---|---|---|---|---|---|
| Kit at a83ec99 | **26** | 2 (prompt, "go ahead") | **35,752** | 32,768 | 7 min | Express + SQLite (`data/studio.db`), student page and owner page |
| No kit | 62 | 1 | 81,429 | 79,744 | 23 min | Express with a JSON data file, two-week schedule, cancel and restore, self-refreshing desk |

From OpenCode's session screen. The kit waited for "go ahead"; the no-kit run built at once. The no-kit app has more owner features (restore a class, copy emails, students cancel their own booking); no blind pick was made.

## Against the pass rule

- Fewer requests than 0.3.10: no 0.3.10 arm ran on Codex this release (see Deviations); run 4 uses fewer than every earlier 0.3.11 run.
- Within 3 requests of no kit: Codex run 4 (16) uses fewer than the 7 Dec no-kit run (43), and the 4 Dec no-kit run used 6 but failed R2; OpenCode kit 26 against no kit 62.
- The why questions in a new session were not asked.

## Deviations

- Runs 1 to 3 are on earlier commits of the same branch; they are kept to show the trend, not as the B arm.
- No 0.3.10 arm on Codex, no snake prompt, and no blind pick: the maintainer's quota went to reruns of the B arm.
- Two 4 Dec no-kit sessions loaded a kit copy from the home folder (`~/.agents`); they are not counted.

## Weak spots seen

- Run 4's app does not start until a staff password is set in the shell; the README says how, but it is not "works on first run".
- Run 4 stopped at readiness 20 of 22 (below Silver) and named the two items (an app-level `.gitignore`, a declared test command) instead of fixing them.
- Run 4 wrote no `.uca/private/next.md`.
