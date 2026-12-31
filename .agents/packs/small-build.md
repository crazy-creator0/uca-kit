# Pack: Small build
Every section this task reads, in order; do not open them again, or any other skill, profile or workflow file.

## Small build
For one small app: up to 3 screens, no payments, no outside service; one shared by a few people through a small server counts too. Larger, or any doubt about the size: "Size the plan first" and the full Steps. About a dozen tool calls: two commands do the saving, the look and the checking. Open no kit file and no script, and do not look again at what a command printed.

1. **The plan, in the chat, with no tool call before it** (first read what the user gave you; to match a named product, list the core features you know it has, each in or out):
   - `# <title>`, the goal in one line, who uses it and on which devices the data must be seen.
   - `R1`, `R2`… one line each: every feature and condition the user named, in their words, and how it is checked. A word such as easy or premium gets something to count.
   - The main task in 3 to 6 steps with real input and the result they expect, one input hard (long, another language, the largest size), marked (assumed) unless the user said it.
   - "Slips:" what happens with an empty entry, a day nobody can mean, the same one twice (also in other capitals), a name spelled wrong and noticed later, an entry put in the wrong place, a save that fails, and the earlier ones when the next begins.
   - 3 to 5 extras this kind of product has, each in or out. Content that teaches or explains starts with its outline: the map, beginner order, one running example; half the questions ask why or what if, options shuffled each time.
   - "Stack: <pick> instead of <other>; trade-off: ...; switch when ...". "Files: ...".
   - The user's brand or reference, else "Look: <thing> #hex, <thing> #hex, <thing> #hex" (3 or 4 real things people there touch, wear or stand on, not the obvious symbol) and "Rows: <title>, <when or how much>; ..." from real content. Add "kind board" only for a game or drawing on one canvas, "mood bold" only for a loud subject.
   - "Is this plan OK?" and at most 3 questions, each with options and your recommended answer first. Then stop and wait for "go ahead".
2. **After "go ahead", one command** saves the plan word for word with the answers in it, makes the look, and prints the starting page, the classes and the steps lines:
   `node scripts/uca-plan.cjs - <<'PLAN'`, the plan, `PLAN` (without such a shell: write `.uca/chain/plan.md`, then run it without `-`).
3. **The whole app in one reply:** every file, then `.uca-workspace/steps.txt`, then `node scripts/uca-check.cjs`, all as calls of the same reply.
   - One person on one device: one HTML file beside `look.css` and `localStorage`; loads nothing from the network. More people or devices: `server.js` with Node's own `http` and `node:sqlite` (data in `data/`, port from `PORT`), pages in `public/`, start script `node --env-file-if-exists=.env server.js`. Install nothing the plan does not name.
   - Never drop a feature the user named. Slips: cut spaces off and compare without capitals; refuse with a message beside the field, in the page and on the server; every typed name can be corrected in place, and all that shows it follows; an entry in the wrong group can be moved, a wrong one removed (ask first, or offer undo, and say it is gone); say "saved" only after it was, else "not saved" stays on the screen; the button is off until the answer is there; the next one never throws the earlier ones away.
   - Server: any odd address, body or cookie gets an error and it keeps running; what is personal is only behind a login; the password comes from `.env`, else it is made on the first start and printed once; about 10 wrong ones, also sent at the same moment, lock that address for some minutes. No eval, no raw HTML from what people typed.
   - Screen: keep the look's layout, classes, colors and typefaces, and write only the CSS it lacks. Plain words for loading, empty and error; usable at phone width and by keyboard; what tells the user it worked is on screen (`class="notice"`).
   - Steps: a `# R1` line above each requirement's steps, starting with no data; do and expect what the user does, the hard input and one refused entry included; `device <name> <width>` for the other person's screen; `expect fits` for a big screen. When the start needs a setting or the first page is not `/`, begin with `# start: OWNER_PASSWORD=test-1 node server.js` and `# page: /counter.html`.
4. **Mend once:** the check starts the app in a copy, does the steps, tries what nobody means, attacks it, and names all of it. Mend every FAIL in one reply, with the check as its last call. What still fails stays and is told: never drop a check, no third round, no script or server of your own.
5. **Close in 150 words or less:** the check's closing list, in the user's language, with "works" for nothing it does not call that; how to start it; what you decided and when to switch; one next step. Asked later what works, answer from that list.

A change after "go ahead": its R in `.uca/chain/plan.md`, marked "(changed)", the code, its steps in the same file, and the check, in one reply. Without Node: say so, read the code against each R, and call nothing tested. Never print a secret; ask before deleting anything or adding a package.
