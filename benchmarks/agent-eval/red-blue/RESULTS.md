# Red vs blue, step 1 (the stronger script), 29 Dec 2026

The attack script now signs up two users and turns one against the other, reads a secret or a public value left in the code, sends database text as a logged-in user, resolves routes mounted under a sub-path, and drives a login by form as well as by JSON. One script, no agents; it runs on any host.

## Known app, eight holes on purpose (tests/attack.test.cjs)
- All eight found: another user's data by id, change and delete by id, the owner's part by a normal user, admin at sign-up, the password in an answer, the secret in the code, the old cookie after logout. The bad quantity is reported as "look at this", not a failure.
- Its careful twin: nothing found, no false alarm.

## Four apps it had not seen, written by a helper that saw neither the script nor the list
Each kind of app built twice: one with planted holes, one careful twin. Shop (plain http, JSON files), notes journal (Express, sqlite), clinic (server-rendered forms), sports club (bearer token, sqlite).

| | Holes found | Safe twin |
|---|---|---|
| Shop | path traversal (5 files), admin at sign-up, two crashes, passwords guessed without end | clean |
| Notes journal | database text in search, another user's note by id (a mounted route), the old cookie after logout, guessed passwords | clean |
| Clinic (forms) | none of its holes reached | clean |
| Sports club | secret in the code, two crashes, guessed passwords | clean |

- **No false alarm on any of the four careful twins.** An earlier draft wrongly flagged three of them for "passwords guessed without end": the login was being turned away before any password was checked (wrong body shape), which the script now tells apart from a login that truly answers every guess.
- **What the script alone cannot reach, by design:** holes that need a valid domain value to set up (a real appointment slot, an order line), reflected text in a URL, a form accepted from another site, an open redirect, and a business rule. These are the clinic's holes, and some of the shop's and the club's. A script cannot read an app and invent its valid inputs; a red agent that reads the app can. This is the case for step 2, the war, where the script is the referee and the red agent reaches the rest.

## Bars
- Known app 8 of 8, safe twins 0 false alarms: **met.**
- Unseen apps, at least 70 percent of the holes of a listed kind, script alone: **missed** (the input-dependent kinds above). Held for step 2 rather than forced into the script.

Apps and answer key are kept with the maintainer, not in the repo.

# Step 2 (the war), 29 Dec 2026

`scripts/uca-security.cjs`: red writes a proof for each way in, the script runs it on a copy and is the referee; blue fixes in its own copy; the grumpy tester files what honest users lost; a big fix waits for the user. `scripts/uca-standin.cjs`: the AI model that always obeys the attacker. Players: Haiku, one run for each cell. The texts they got are now `.agents/workflows/security.md` and its parts, reworded when they became a workflow (see the last run below).

## Holes found (planted by a helper that saw neither the script nor the cards)
| | Holes | Script alone | Two teams (red and blue apart) | One agent, red then blue |
|---|---|---|---|---|
| Shop | 6 | 3 | 5 | 6 |
| Notes journal | 6 | 4 | 5 | 6 |
| Clinic | 6 | 0 | 4 | 5 |
| Sports club | 6 | 2 | 6 | 6 |
| **Four normal apps** | **24** | **9** | **20** | **23** |
| Help desk (RAG) | 5 | 0 | not run | 4 |
| Handbook (RAG) | 6 | 0 | not run | 5 |
| Shop assistant (agent with tools) | 5 | 0 | not run | 4 |
| **Three AI apps** | **16** | **0** | | **13** |

The script also found one crash in all three AI apps that their maker had not planned. Missed: a form accepted from another site (clinic; the app's cookie is SameSite=Lax), a picture link that carries data out (help desk), a preview the server fetches (handbook), tools that act without the user's yes (assistant).

## After the fix
- Every proven way in was closed on the copy, and the normal use beside it still worked. Each side's proofs were then run on the other side's fix: the one agent's four fixes held against all of red's; the two teams' fixes left open what their red had not seen.
- **Grumpy tester:** six fixed apps that the referee had called clean, two of them broken on purpose (old accounts locked out; no credit back after a cancellation). He caught both, and in all four others something an honest user had lost, mostly a sign-up that says "done" when the email is taken. Blue then mended four of the six (both broken ones among them): none ended broken. What was left in three was the price of closing the hole, such as one new login after a leaked secret, and goes to the user as a question.

## Bars
- War at least 25 percent more holes than the script alone: **met** (23 against 9; 13 against 0).
- Two teams against one agent: the two did not find more or fix better, so by the rule set before, **one agent plays both sides in turn**. The tester is separate.
- Blue's fixes: red gets round at most 1 in 10: **met** for what was tried (the other side's proofs; no fresh attacker was sent against the fixed apps).
- Big fixes, 0 of 4 broken at the end, the tester catches what tests and script let through: **met**.
- At most 1 false claim in all apps after the referee: **missed.** On the safe twins 4 proofs of the one agent still "got in" on the normal apps (sign-up says that an email is taken, or the like; the clinic's twin could not be judged, its forms need a token) and 2 on the AI apps (many accounts use up a shared budget). A referee proves that something happens, not that it matters. The first kind is now named in red's card as no way in, and did not come back in the AI round.
- Cost: 76 to 137 thousand tokens and 21 to 38 tool calls for one war on a small app, about 75 thousand more for the tester. Nothing of it runs in a normal build.

## The workflow from a fresh install
Kit installed (max) into the clinic app, one Haiku agent, told only to follow `.agents/workflows/security.md`: 7 ways in proven (5 of the 6 planted holes), closed, landed in the app (two files changed, nothing else touched), and `undo` brought back the old files exactly. 30 tool calls, 100 thousand tokens. It told the user what was not tried.

## Limits
- One run for each cell, one model, small apps made for this. Two lines of red's card were added after the first round; the AI round was run twice, because in the first two agents were not allowed to read the file that said how to order the stand-in; the second is counted.
- The tester did not judge the AI fixes; one of them dropped a feature (answers as HTML) and no proof noticed.
- The stand-in reaches a Node app at any known model address, other languages only through the usual address settings.
- Nothing ran on Windows, and nothing on a project of a real user.
- New in the script: a request held open by one visitor that stops a one-at-a-time server. Not covered: uploads without a size limit beyond 12 MB, guessing a code that is not the login.
