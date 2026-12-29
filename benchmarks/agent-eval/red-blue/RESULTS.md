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
