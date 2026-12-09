# Pack: New app
Every section this task reads, in order; do not open them again, or any other skill, profile or workflow file. Read only the design direction you pick: `node scripts/uca-read.cjs design-taste-discovery/directions --section "<name>"`.

# Workflow: New Project

## Read first
Use when: a new app, site, page or tool, even from a one-line request.
Not when: a feature in a project that already has code (`feature-development`).
Must do: for a small request (one file or one screen, one person using it) read "Small build" now and follow it; otherwise read "Size the plan first" now; show the plan block before any code; build slice by slice with real data from the domain; check the main task like the user; never drop a feature the user named.
Done when: the finish for the build's size is done, every plan item is marked Done or Left with a reason, and the closing message is truthful.
Stop here if: the user only wants the plan; then "Small build" or "Size the plan first" is enough.


## Size the plan first
A small request (one file, one screen, one person using it, for example "create a cafe management file") gets a short plan, not an interview: write the plan block below briefly, state your assumptions, ask at most one question and only if a wrong guess would be costly, then wait for "go ahead". A small request follows "Small build"; a larger or riskier request gets the full steps. Either way, no code before the plan is approved.

**Project brief first** (an empty folder, or no clear direction): draft four short lines yourself, each marked assumed: title, description (one sentence), goal (what "done" means for the user), and the main task below. The user edits what is wrong; "go ahead" accepts them. Keep them in PROJECT.md under "Project brief" when the project will go on past this session; for a small one-off build the brief in the plan is enough. In an empty folder, skip R-PROJECT's discovery script (there is no code to read yet): a kept PROJECT.md starts with the brief, and run discovery once the first slice exists.

**Plan block (show it before any code):** the request's requirements, numbered R1, R2… in the user's words, every feature and condition they named; the quality bar (how an expert in this field would judge it; a countable criterion for each quality word, such as understand, premium, beginner-friendly); content that teaches or explains starts with an approved outline ("Content that teaches or explains" in Intake); who uses it, and who must see the data on which devices; their main task as they would do it, in 3 to 6 steps in their words, each with a concrete input and the result they expect (one input hard: long, real-tool file, another language or the largest size), confirmed by the user or marked assumed; 3 to 5 small extras a user of this kind of product would expect (for a game: best score, sound on/off, a pause key), each marked in or out; the main objects and states; the stack: 2 or 3 that fit, each with its trade-off and cost, your pick first and what would make you switch, naming anything loaded from the internet (a CDN, web fonts) and the packages it needs, so "go ahead" approves them; the files you will create; the build order; how you will check it. When the pick needs an outside account, one question is "Try it on this computer first, or set up <service> now?". End with "Is this plan OK?" and questions with your recommended answer first (in the tool's question popup if it has one).

**"Like X" or "better than X".** When the request names a product to match or beat, add to the plan block the core features a user of X would expect, with one line on how each behaves in X, each marked "in this build", "later" or "not planned" with a short reason; the user corrects the list, not the code. List only features you know X has or have checked; if you could not check, say so. For "better than X", name each extra and how you know X lacks it. Never write in the README or the app that X lacks a feature unless you checked.

## Steps
Where a step names one section of a skill, read that section only: `node scripts/uca-read.cjs <skill> --section "<heading>"`. Run the kit's scripts as written; never open their source.

1. Clarify users, problem, constraints, data sensitivity and hosting; the main task in the plan block is the acceptance criteria. If the product has a screen, do `design-taste-discovery` Step 1 here (real objects and states, daily jobs in their own words, believable sample data).
2. Inspect repository and existing conventions before choosing a stack.
3. Separate confirmed requirements from assumptions.
4. Choose the simplest suitable stack for the confirmed requirements and existing conventions; do not assume a language or framework in advance. For a screen, follow "Stack decision" in `frontend-engineering`, and write the look as a brief with `design-taste-discovery` Step 3 before building.
5. Sketch the request/data flow and a minimal schema.
6. Identify security boundaries and test strategy.
7. Create a prioritized backlog; define a small MVP.
8. Implement the first vertical slice end-to-end, with realistic data from the domain, then the next slices in the build order without waiting between them (stop only for an R-LOOP stop or a choice only the user can make). For a screen, review it with `design-taste-discovery` Step 7; the design check (`node scripts/uca-design-check.cjs`) runs in the step 9 round.
9. Add tests and verify the slice in one round, one command when installed: `node scripts/uca-check.cjs` with `--start`, `--page`, `--steps` and `--ui` runs the tests, the page check at phone and laptop width and the design check, then stops the app (steps file lines: `click`, `type <selector> <text>`, `press`, `expect text|visible|count`, `device`, `open`, `answer`; each expect waits up to 3 s; do not open `--help`). Another device (the owner's laptop) is a line in the steps file (`device owner 1280`, `open /owner`), not your own script; a password the app needs goes in the start command. Note every failure, fix them all, then run the round once more; a check that fails in two rounds goes to `.uca/private/next.md` (uca-check writes it): move on, report it under Still unknown, and never drop a check. Readiness runs at the finish (Senior finish item 10), not here. A fetch or your own script is not a page check.
10. Medium or large build: setup and the safety steps the user must follow go in the README; write PROJECT.md from the plan (no discover script for a project built this session), with `## Decisions`: one line per big choice: picked, instead of, why, trade-off, when to switch, in plain words. The next milestone, backlog and known weak spots go in `.uca/private/next.md`, beside a `.gitignore` holding `*`, never in the README or PROJECT.md.
11. Check whether the project is already under Git. If not, explain the benefits of Git and ask whether the user wants to initialize it; if they decline, continue locally without blocking project work.

## Senior finish: the scorecard
Scale it to the build. **A small build** (as in "Size the plan first") walks items 4 to 9 below, fixes what they find, and reports with R-FINISH in a few lines: no README, .env.example, readiness run, scorecard or deliverables list unless the user asked for them. **A medium or large build** walks every item and ends with the scorecard. Either way, the closing message starts with the R-FINISH lines (Changed, Checks, Still unknown) and leaves out what the user can see in the files: no recap of the code, the plan or each step. A small build's closing message is 300 words or less; never shorten Still unknown to fit.

Do this once the main task works, before you say it is done. Walk the list, fix what is in scope, and mark each line Done, Not applicable (say why) or Left (say why). Never mark a line Done without having looked at the file or run the command.

1. **Runs from the README.** README says what it is and the exact steps to install and start it. Follow them yourself.
2. **Basics for the stack.** .gitignore covers dependency folders and .env; .env.example lists the settings the code reads; a lockfile or pinned versions; a start or build command.
3. **No secrets in code.** Nothing key-like in source; settings come from the environment.
4. **Real states.** Loading, empty and error states exist for every screen that fetches or lists data, with plain wording and no raw error text shown to users.
5. **Input is checked.** Every form or request body is validated on the server side too, and the message says what to fix.
6. **Works small.** The page is usable at phone width, images have alt text, controls are reachable by keyboard.
7. **Checked like the user.** Each requirement (R1…) first, then each main-task step, checked with "Check it like the user" in `testing-and-code-review`, at the highest level available, one Checks line each; at least one test for a failure; the test command passes.
8. **Safe by default.** No eval or raw HTML from user input, no wide-open CORS, no TLS checks turned off, no debug mode left on.
9. **Does what was asked.** Read the request again, and the "like X" list if there is one. Mark each requirement Done only if its check passed, a quality requirement only by its criterion on three samples, else Left (say why); a feature the user named is never silently dropped. The output matches the expected results in the plan: nothing collapsed, cut off, overflowing or changed that the user did not change.
10. **Reach the target.** Run `node scripts/uca-readiness.cjs .` once when installed (or add `--readiness` to the last `uca-check` round) (otherwise `node scripts/uca-senior-check.cjs .`), and once more after fixes. The target is Silver and at least 80% of the checks that apply; once it is met, stop. Below the target, fix every item it lists that is in scope (a missing .gitignore or test command is), lowest level first, before the second run. If something still keeps the project below the target, say which item and why; the user decides whether to accept the gap. A "to confirm" item needs the user's answer, not a guess.
11. **Next steps kept.** Medium or large build: `.uca/private/next.md` holds the next milestone, backlog and known weak spots, with a `.gitignore` holding `*` beside it.

Then give the user a scorecard of at most 12 lines in plain words: the readiness level and checks passed against the target, what is Done, what is Left and why, what you could not check (for example "not opened in a real browser"), and one next step. Do not call the project production-ready: say what was checked, not how good it is.

# Design Taste Discovery — Ask Before Choosing

## Read first
Use when: a new site, page, redesign, styling, animation, canvas or 3D where looks matter.
Not when: backend or non-visual work; a small fix inside an existing design system.
Must do: learn the domain and real data; at most one taste question; a written brief with real fonts, hex colors and a signature; avoid Step 5 patterns.
Done when: the build follows the brief and was looked at and marked pass or fail with evidence.
Stop here if: the user only asked which direction to take.
Next: `frontend-engineering` to build.

## Step 1 — learn the domain, and what the user already told us
A short request such as "create a cafe management file" is a domain brief: the design must come from the real work. Before any visual choice, write:
- **Who and where:** the people using it, on which device, in which moment (a cashier at the rush hour, an owner closing the day).
- **Real objects and states:** for a cafe, menu items, orders, tables, shifts, stock levels; an order goes open, served, paid.
- **Daily jobs in order, and the words people use for them.** Use those words on screen, not generic ones.
- **Believable sample data** (names, prices, quantities, times). Never "Item 1" or lorem ipsum. If the user named a file or format, deliver that.
Then read any images, screenshots, URLs or existing UI they shared (describe only the cues you can see) and inspect the project's framework, design system and dependencies. Do not ask for what they already said.

## Step 3 — commit to a design brief
Before any code, write these down in a few lines. Every line must be a concrete choice, not an adjective ("modern" and "clean" are not choices):
- **Job:** what the user does here, and the one main action.
- **Default:** the page you would build with no brief, in one line; the lines below change three parts of it with things from the domain.
- **Direction:** list the directions in `.agents/skills/design-taste-discovery/directions.md` with what each fits (in this pack), shortlist two by one concrete fact about this business (invent one if fictional), not the two nearest your default, read only those two (`--section "<name>"`), pick one and say why (or follow the user's reference). Then make it yours: change at least two of its attributes using real objects or words from the domain, add one **signature** element taken from the domain, and one deliberate **departure** from the direction. Never use a direction unchanged.
- **Type:** the actual typefaces (not the framework default), a size scale, and the weights used.
- **Color:** hex values for background, text, one accent, and status colors.
- **Space and shape:** a spacing step, one corner radius, border or shadow rule.
- **Layout:** what leads the screen, what sits beside it, and why that order suits the job.
- **Stack:** the existing one first; for a new project, the `frontend-engineering` "Stack decision". A new dependency needs its trade-off stated.

Show the brief and ask for approval for a substantial new UI or a new dependency; if the user says to decide, state your assumptions and proceed.

## Step 7 — review like a product designer
Check each item in `.agents/skills/design-taste-discovery/review.md`, and mark it pass or fail with the evidence. Then judge what the user produces, not only the screen: do the main task with "Check it like the user" in `testing-and-code-review` and compare the result with what they expect. Do not claim visual inspection when only source code was checked.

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

# Design review

Read from Steps 5 and 7 of `.agents/skills/design-taste-discovery/SKILL.md`, before calling a design done.

## Warning signs and visual system (Step 5)
Treat these as warning signs to evaluate, not a rigid ban. Keep one only when it serves the product and the user's references:
- A hero with a large headline, subhead and two buttons on a page whose job is not marketing.
- A row of three feature cards with an icon, a heading and two lines of text.
- The trained look: numbered labels ("01 / About"), a status or log card beside the hero, three stats, a faint grid background, stock lines ("software that holds up").
- Purple-to-blue gradients, glows, blobs, sparkles or floating shapes with no product purpose.
- Rounded cards inside rounded cards, pill buttons everywhere, a shadow on every surface.
- The framework's default font and one pastel palette regardless of the app.
- Slogans, testimonials, stats and "trusted by" strips that could belong to any product.

Before styling, identify the product's primary job and the information users need most. Give that content and its main action visual priority. For a task manager, the task input and task list should lead; a brand statement and decorative side panel should not.

Prefer a specific visual system over a fashionable template:
- Choose type scale, density, spacing, contrast, borders, and corner radius intentionally for the content and audience.
- Use flat surfaces, restrained color and compact controls when they help scanning; do not flatten everything by default.
- Empty states should explain the next useful action in the app's own terms, not add generic encouragement.
- Do not add a date, score, stats panel, quote, icon, or other decoration unless it helps the user decide or finish a task.
- Test with realistic content: empty, populated, completed, long-text, and error states, plus narrow mobile widths.

## Review checklist (Step 7)
Check each item, and mark it pass or fail with the evidence:
1. **Brief followed:** the type, colors, spacing and layout in the code match the Step 3 brief.
2. **Not a template:** run `node scripts/uca-design-check.cjs <ui folder>` when it exists. Each finding needs a product reason or a change; a clean result is not proof, so also check the Step 5 patterns by eye, and that the brief's Default line was changed in three places.
3. **Three specific choices:** name three decisions that suit this product, not "looks modern".
4. **Hierarchy:** the main action and main content are the most prominent things on screen.
5. **Quality:** alignment, density, responsive behavior, keyboard use, contrast, reduced motion, and empty/error states.
6. **Evidence:** text first: the design check, then a script that prints sizes, positions and overflow at phone and desktop widths. If you can read images, add one look at the main screen for what text cannot judge ("One look" in `testing-and-code-review`), and a second only at phone width; no more. A model that cannot read images uses the tool's browser snapshot for layout and text, marks colour and look "not looked", and hands those to the user. Do not claim visual inspection when only source code was checked.

Fix every failed item with a targeted change. Do not replace one generic template with another, and do not equate “less AI-looking” with “unstyled.”

# Frontend Engineering

## Read first
Use when: screens, components, forms, state, accessibility, browser API calls, front-end speed.
Not when: choosing the look (design-taste-discovery); 3D or shaders (frontend-visuals-and-3d).
Must do: keep the stack; one slice with loading, empty, error and success states; keyboard, labels, contrast; no secrets in the browser.
Done when: key behavior is tested and checked at phone and desktop widths.
Stop here if: a text or style tweak in one component.


## Stack decision (new project or no existing stack)
Pick the stack that fits who uses it and where the data must be seen, then the simplest version of it; say why, what it costs, and what would make you switch.
- **Accounts, shared data, other users or more than one device:** a backend and database (`backend-api`, `database-engineering`); never data kept only in one browser. Works on first run: a hosted service (database, sign-in, payments) gets a local stand-in that really saves, used until its keys are in `.env`, so the main task works with no account; adding the keys switches it with no code change. Starting it needs no setting either: a secret the app needs (an owner password) is made on first start and printed once.
- **One person on one device, one file or a single page:** one HTML file, plain CSS with variables, vanilla JS, data in `localStorage`; no build step and nothing loaded from a network address that breaks offline.
- **Small interactive tool for one person, a few screens, no server:** Vite with vanilla JS (or Preact when there is real component reuse).
- **Several views sharing state, or a team will grow it:** Vite with React and a typed router; add state tools only when props and context stop being enough.
- **Mostly content, SEO, or many static pages:** Astro, or Next when it also needs server logic.
Also choose, each with a reason: styling (CSS variables first, a utility framework only if the project already uses one), icons (inline SVG), fonts (named files or a named provider), charts (hand-drawn SVG until real data volume needs a library), and how it is checked. Put the result in the plan block. If a project already exists, keep its stack.

# Testing and Code Review

## Read first
Use when: writing tests, reviewing a diff, or checking quality before a release.
Not when: a bug needs a cause first (debugging); a one-line fix in a repo with no tests.
Must do: choose tests by risk; find what a change affects with a search, not from memory; report only tests you ran; list security findings first.
Done when: tests ran with their output shown, or the review lists findings by severity with affected and unaffected parts named.
Stop here if: a small diff adds no new logic; use the review checklist alone.
Next: `debugging` if a check fails.

## Check it like the user
Before saying the main task works, check it the way the user will do it. Check the request's requirements (R1…) first, then the plan's steps; take expected results from the user's words, not from how the code happens to work. A quality requirement passes only by its criterion from the plan, read on three samples of the output (three questions, cards or messages); fix and re-read if they fall short. A feature existing is not a pass. Include at least one hard input from the user's world: long text, a file made by the tool they use, another language, the largest size they mentioned. If every input was made by you, say so.

Find out what you can do by doing it, never by assuming: run the test command, or `node -v` and `python3 --version` (`py --version` on Windows). Then use the highest level available, per step; a tool that fails once to open the page or start is not available, so go down a level:
1. **Read** (any model): trace the step through the code: which handler runs, what happens to the input, what decides size, spacing, order and saving. Counts as "read, not run".
2. **Script** (you can run commands): with what is already installed, the project's own test tools first, do what the user does: real clicks and typing for a page, real requests for an API, real arguments for a CLI, real files for a file tool. Print at most about 20 lines: counts, pass or fail, the first failures. Print positions and counts, never the user's private content. Install nothing without asking (name it, its size and licence). For a web page, do the main task in your tool's browser if it has one (its page snapshot is text any model can read); also, when `scripts/uca-page-check.cjs` is installed, write the user's steps from the plan as a steps file in `.uca-workspace/` and run `node scripts/uca-page-check.cjs <page> --steps <file>` instead of writing a test script (`node scripts/uca-check.cjs` runs it with the other checks and starts and stops the app); another device (the owner's laptop) is a line in the steps file too (`device owner 1280`, `open /owner`). Write a script only for what the steps cannot express.
3. **One look** (only if you can read images, only for what a script cannot judge, such as whether a font looks the same): one picture of the app's own page or window, never the whole screen; keep it local and delete it after. First read a picture whose content you know (a page you made showing one word); if you cannot name the word, you cannot look. A picture you did not read is not a check.
4. **Hand over** (always, for whatever is left): 2 or 3 steps the user can try in a minute and what they should see; if they want it researched, a ready prompt with the problem and the tools available, without their content.

Report one Checks line per requirement, then per step, as `item | level | result`, result PASS, FAIL or NOT CHECKED, for example `R2 the snake grows after eating | script | FAIL: length stays 3`.
