# Pack: Small build
Every section this task reads, in order; do not open them again, or any other skill, profile or workflow file. Read only the design direction you pick: `node scripts/uca-read.cjs design-taste-discovery/directions --section "<name>"`.

# Workflow: New Project

## Read first
Use when: a new app, site, page or tool, even from a one-line request.
Not when: a feature in a project that already has code (`feature-development`).
Must do: for a small request (one file or one screen, one person using it) read "Small build" now and follow it; otherwise read "Size the plan first" now; show the plan block before any code; build slice by slice with real data from the domain; check the main task like the user; never drop a feature the user named.
Done when: the finish for the build's size is done, every plan item is marked Done or Left with a reason, and the closing message is truthful.
Stop here if: the user only wants the plan; then "Small build" or "Size the plan first" is enough.


## Small build
For a small request only: one file or one screen, one person using it on one device, nothing shared with other users. Customers and an owner, a team, or data seen on another device is not small. Anything larger, or any doubt about the size, follows "Size the plan first" and the full Steps.

1. **A short plan block, before any code:** the request's requirements, numbered R1, R2… in the user's words, every feature and condition they named; the quality bar (how an expert in this field would judge it; a countable criterion for each quality word, such as understand, premium, beginner-friendly); material the user gave you is read first, per "Material the user provides" in `.agents/workflows/new-project/intake.md`, and content that teaches or explains (a study page, docs, a tutorial) starts with an approved outline (map, beginner order, one running example, why each part comes next; the topics a learner of the subject expects, each in or out; half the questions ask why, how or what if, options shuffled each time they are shown); who uses it, and who must see the data on which devices; their main task in 3 to 6 steps in their words, each with a concrete input and the result they expect (one input hard: long, a real-tool file, another language or the largest size), marked assumed unless the user said it; 3 to 5 extras a user of this kind of product would expect (for a game: best score, sound on/off, a pause key), each in or out; the stack: 2 or 3 that fit, one line each on the trade-off, your pick first, with the packages it needs; how you will check it. End with "Is this plan OK?" and at most 3 questions, each with options and your recommended answer first (in the tool's question popup if it has one, else numbered); then stop and wait for "go ahead" or a correction. If the request names a product to match ("like X"), list the core features you know X has, each in or out.
2. **Stack pick for one person on one device** (anything more: "Stack decision" in `frontend-engineering`): one HTML file, CSS variables, vanilla JS, `localStorage`, no build step, nothing from the network.
3. **Look:** follow "Small build" in `design-taste-discovery` before writing the screen (in this pack; that skill's Read first is not needed).
4. **Build** the main task first, with believable data from the domain. Never drop a feature the user named. After "go ahead", no pauses between parts.
5. **Check** each requirement (R1…) first, then each main-task step, with "Check it like the user" in `testing-and-code-review` (in this pack), at the highest level available, one Checks line each, the hard input included; an HTML page: `node scripts/uca-check.cjs --page <page> --steps <file>` (local files work; `--start` for a server). Checks run as one round, one command: note every failure, fix them all, run the round once more; a check that fails in two rounds goes to `.uca/private/next.md` (uca-check writes it): move on, report it under Still unknown, and never drop a check. Stop any server or watcher you started before you report. A requirement with no check is reported "not checked", never Done.
6. **Finish, one pass, fixing what you find:** loading, empty and error states in plain words; input checked, with a message that says what to fix; usable at phone width, images with alt text, every control reachable by keyboard, and focus does not stay on a button that a key would press again; no eval or raw HTML from input; at least one check of a failure; every item the user asked for marked Done or Left with a reason. A Decisions comment atop the main file, one line per big choice (stack, storage, look): picked, instead of, why, trade-off, when to switch, in plain words. Mark nothing Done without opening the file or running it.
7. **Closing message, 300 words or less:** the R-FINISH lines first (Changed, Checks, Still unknown); no recap of the code, the plan or each step; never shorten Still unknown to fit. No README, readiness run or scorecard unless the user asked.

## Small build
For a small build only, as `new-project` defines it. A substantial new UI gets Steps 1 to 8.

1. **Domain:** who uses it, where and when; the real objects and their states; the users' own words for their jobs, used on screen; believable sample data, never "Item 1" or lorem ipsum. Read any reference shared.
2. **Taste:** follow the user's reference or feel; with neither, decide from the domain and say so. Ask one question only if the look is the point.
3. **Brief, in the plan block:** first your default look in one line (what you would build unguided), then change three parts of it with things from the domain. Direction: list them (in this pack), pick by one concrete fact about this business (invent one if fictional), not the one nearest your default without reason; read only that one (`--section "<name>"`), change two attributes using domain words, and add one signature element from the domain, never the direction's own example; type: named typefaces, not the framework default, and a size scale; color: hex for background, text, one accent and status colors; one spacing step and one corner radius; the main action leads.
4. **Avoid the trained look:** numbered labels ("01 / About"), a status or log card beside the hero, a row of three stats, a faint grid background, three feature cards, stock lines ("software that holds up"); also no hero with a headline and two buttons, purple gradients or glows, cards inside cards, decoration without a task.
5. **Review, pass or fail with evidence:** the code matches the brief; `node scripts/uca-design-check.cjs <ui files>` when installed, each finding fixed or given a product reason; contrast. Evidence is text first; one look at the main screen only if you can read images, else "read, not looked". Never claim a look you did not take.

# Design directions — read when writing the brief (Step 3)
## Parts — Each direction is its own file. Pick two by what they fit, then open those two.
## Ledger — Fits: money, invoices, admin, accounting, offices, school records.
## Chalkboard — Fits: cafes, food, bars, menus, specials, classes.
## Ticket rail — Fits: kitchens, counters, queues, dispatch, support desks, point of sale.
## Field notebook — Fits: habits, journals, plans, personal tools, study, small shops.
## Swiss grid — Fits: data, reports, schools, timetables, directories, portfolios.
## Control room — Fits: monitoring, operations, developer tools, logistics, dense data.
## Poster — Fits: events, games, portfolios, campaigns, kids, creative studios.
## Clinic calm — Fits: health, booking, care, schools for small children, accessibility first.
## Workshop catalog — Fits: inventory, parts, tools, shops, warehouses, equipment rental.
## Garden almanac — Fits: plans, recipes, seasons, wellness, farms, calendars, slow tools.

## Check it like the user
Before saying the main task works, check it the way the user will do it. Check the request's requirements (R1…) first, then the plan's steps; take expected results from the user's words, not from how the code happens to work. A quality requirement passes only by its criterion from the plan, read on three samples of the output (three questions, cards or messages); fix and re-read if they fall short. A feature existing is not a pass. Include at least one hard input from the user's world: long text, a file made by the tool they use, another language, the largest size they mentioned. If every input was made by you, say so.

Find out what you can do by doing it, never by assuming: run the test command, or `node -v` and `python3 --version` (`py --version` on Windows). Then use the highest level available, per step; a tool that fails once to open the page or start is not available, so go down a level:
1. **Read** (any model): trace the step through the code: which handler runs, what happens to the input, what decides size, spacing, order and saving. Counts as "read, not run".
2. **Script** (you can run commands): with what is already installed, the project's own test tools first, do what the user does: real clicks and typing for a page, real requests for an API, real arguments for a CLI, real files for a file tool. Print at most about 20 lines: counts, pass or fail, the first failures. Print positions and counts, never the user's private content. Install nothing without asking (name it, its size and licence). For a web page, do the main task in your tool's browser if it has one (its page snapshot is text any model can read); also, when `scripts/uca-page-check.cjs` is installed, write the user's steps from the plan as a steps file in `.uca-workspace/` and run `node scripts/uca-page-check.cjs <page> --steps <file>` instead of writing a test script (`node scripts/uca-check.cjs` runs it with the other checks and starts and stops the app); another device (the owner's laptop) is a line in the steps file too (`device owner 1280`, `open /owner`). Write a script only for what the steps cannot express.
3. **One look** (only if you can read images, only for what a script cannot judge, such as whether a font looks the same): one picture of the app's own page or window, never the whole screen; keep it local and delete it after. First read a picture whose content you know (a page you made showing one word); if you cannot name the word, you cannot look. A picture you did not read is not a check.
4. **Hand over** (always, for whatever is left): 2 or 3 steps the user can try in a minute and what they should see; if they want it researched, a ready prompt with the problem and the tools available, without their content.

Report one Checks line per requirement, then per step, as `item | level | result`, result PASS, FAIL or NOT CHECKED, for example `R2 the snake grows after eating | script | FAIL: length stays 3`.
