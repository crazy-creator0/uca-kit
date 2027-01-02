# UCA Kit guide

Everything beyond the [README](../README.md): options, tiers, each check, limits. Nothing here is needed to start.

## What to know first

**What this is.** A set of instructions and small read-only scripts that you install into a project folder. Your AI coding assistant reads them and is asked to plan first, check its work, and say what it did not check.

**What it is not.**
- **Not a guarantee.** A model follows instructions, and a model can ignore them. The scripts are checks you can run yourself.
- **Medium apps, beside a common spec-first flow:** 4 apps per side with GPT-6.3 Astra, each with a later wish (2 Jan 2027): 4 of 96 points failed against 6, 21 tool calls against 202.5, 3 messages from you against 23. So about the same apps for about a tenth of the calls; 4 against 6 is too few to call better: `benchmarks/agent-eval/v0.5.5-spec-flow/RESULTS.md`.
- **With a small model it costs more.** With the stronger GPT-6.3 Astra (6 small apps per side, 31 Dec 2026) it was about level: 1 of 66 points failed against 2, 11.0 tool calls against 11.5, too few to call a win: `benchmarks/agent-eval/v0.5.4-astra/RESULTS.md`. Before that, 27 small apps with Claude Haiku, scored blind: the plain assistant failed 15 requirement points with 6.8 tool calls per app, the kit 19 with 32.1, a common spec-first flow 16 with 234.8. Security points failed: 5, 1 and 3. So for a small app the kit is worth its calls mainly when a login or other people's data is involved: `benchmarks/agent-eval/v0.5.3-benchmark/RESULTS.md`. Earlier, with version 0.4.0 (18 builds, scored blind), the kit needed about twice the tool calls of plain Claude Code to reach a working app (57.7 against 25.7; superpowers 52.3). First passes were equal, 3 of 6 in each arm. Version 0.4.1 brought the kit's booking app from 69.3 to 60.7 calls and its expense tracker from 38.7 to 33.0, fix turns not counted; the runs without the kit (31.7 and 12.0) were not repeated. Version 0.5.0 took 55.3 calls for the booking app. Numbers and limits: `benchmarks/agent-eval/v0.4-benchmark/RESULTS.md` and `benchmarks/agent-eval/v0.4.1-pc/RESULTS.md`; security: `benchmarks/agent-eval/v0.5-security/RESULTS.md`; beside a common spec-first flow (less than half of the calls, no more right apps in the last two rounds): `benchmarks/agent-eval/v0.5.3-flow-sparring/RESULTS.md`. The procedure for running your own is in `benchmarks/senior/README.md`.
- **Not tested on every tool.** `docs/TOOL-COMPATIBILITY.md` marks every host as untested until someone records a versioned test.
- **Not an audit.** The Senior Bar check and the design check read text. They cannot tell whether code is correct or secure.
- **Not affiliated with, endorsed by, or sponsored by** the products it names, such as Claude Code, Cursor, GitHub Copilot, Gemini CLI, OpenAI Codex, OpenCode, Windsurf, Devin and JetBrains. The names say which tools the installed files are meant for. Product names belong to their owners.

**Before you install**
1. Preview first. `--dry-run` lists every file the installer would write and writes nothing:
   ```bash
   npx --yes github:crazy-creator0/uca-kit init . --dry-run
   ```
2. Pin a release if you want a fixed version. Without a tag you get the current `main`. Releases are listed in [CHANGELOG.md](../CHANGELOG.md):
   ```bash
   npx --yes github:crazy-creator0/uca-kit#v0.5.5 init . --platform generic
   ```
3. Know what it does. The installer copies files into the folder you give it, prints each one, and records a hash of each in `.uca/manifest.json`. It makes no network requests and starts no other programs. `npx` downloads the package from GitHub before the installer runs. `uninstall` removes only the files it installed and never one you edited.
4. Know what the scripts do. Two helper scripts call read-only `git` commands to list files. The handoff guard runs only the check command you configure, and the project scanner runs a command only when you name it with `--verify`. Nothing is sent anywhere. The package has no dependencies and no install-time scripts. `tests/package-boundary.test.cjs` checks this while the code runs, not only by reading it.
5. Review the copied files before you commit them. They are plain text.

Found a wrong or overclaimed statement in these docs? Please [open an issue](https://github.com/crazy-creator0/uca-kit/issues/new/choose). Security problems go through [SECURITY.md](../SECURITY.md).

## Quick start

**Requirements:** Node.js 18 or newer and npm. Git is recommended for project history, reviewing diffs, recovering from mistakes, and collaboration—but it is not required to keep working locally. The GitHub-based `npx` installer may require Git to fetch this repository.

If the project is not already a Git repository, UCA Kit should explain the benefits and ask before running `git init`. If you prefer not to use Git, continue with local files; Git initialization and commits are never assumed.

Run the installer from GitHub in the root of your project:

```bash
npx --yes github:crazy-creator0/uca-kit init . --platform generic
```

For an interactive platform selection, omit `--platform`:

```bash
npx --yes github:crazy-creator0/uca-kit init .
```

Preview the files before writing:

```bash
npx --yes github:crazy-creator0/uca-kit init . --platform cursor --dry-run
```

Choose a specific profile when you already know your coding assistant:

```bash
npx --yes github:crazy-creator0/uca-kit init . --platform claude
npx --yes github:crazy-creator0/uca-kit init . --platform copilot
npx --yes github:crazy-creator0/uca-kit init . --platform windsurf
npx --yes github:crazy-creator0/uca-kit init . --platform devin
```

Choose a tier to match your model. The tier controls how much guidance is installed, and the installer prints what each tier puts on every request for your tool:

```bash
npx --yes github:crazy-creator0/uca-kit init . --platform generic --tier lite
npx --yes github:crazy-creator0/uca-kit init . --platform claude --tier standard
npx --yes github:crazy-creator0/uca-kit init . --platform claude --tier max
npx --yes github:crazy-creator0/uca-kit init . --context 8000   # prints a suggestion only
npx --yes github:crazy-creator0/uca-kit init . --auto-tier --context 8000   # applies the suggestion, shows why
npx --yes github:crazy-creator0/uca-kit init . --auto-tier --model small    # the same, for a small local model
```

| Tier | For | Installs |
|---|---|---|
| `lite` | Small local models (about 8k tokens of context), or any model on a slow computer that takes minutes to answer "hi" | A short core and four condensed skills: anti-hallucination, debugging, anti-ai-slop, import-hygiene |
| `standard` (default) | Mid, free-tier and large models | The standard core with its Route table and guardrail lines, every skill (opened one at a time, Read first block first, with `scripts/uca-read.cjs`), the full router for unclear tasks, and workflows |
| `max` (was `full`) | When you want the agent to start subagents | The same files as `standard`, plus the rule for starting subagents in the core. Each subagent is a whole extra run of model requests, so choose it on purpose |

**Small local models.** On a slow computer, pick an instruct model that does not think before it answers (for example `qwen3:4b-instruct` rather than `qwen3:4b`): in one test on a CPU it gave the same plan in 70 seconds instead of 519. Lite's entry file asks for a plan first; with a 4B model it showed a plan before any code in 15 of 18 tries and stopped there in 8 of 18, so check the first reply and say no if it starts building. Some hosts send long instructions of their own on every request, and a small model on a CPU can take longer to read them than the host waits for a first reply.

`max` is the new name for `full`: `--tier full` keeps working and installs the same files, and existing installs need no change. You choose the tier; the agent never changes it. Without `--tier`, a terminal run asks one question, and a non-interactive run uses `standard`. `--context <tokens>` only prints a suggestion (8,000 or fewer: lite; above: standard) and never selects a tier; `full` is never suggested. The choice is saved to `.uca/config.json`. The token sizes quoted here are estimates (characters divided by 4), not tokenizer measurements, and have not yet been benchmarked against real models. If you do not know the number, `--model small`, `--model mid` or `--model large` stands for 8,000, 32,000 or 128,000 tokens (a small local model, a mid or free-tier model, a large one) and follows the same rules; give one of `--model` and `--context`, not both. `--auto-tier` applies the suggestion from `--context` (unknown context means `standard`), prints the machine it saw (read-only, nothing stored or sent) and the reason, never overrides an explicit `--tier`, and keeps the tier of an existing install. Memory and CPU are shown for information only; they cannot tell the model's context size. After every real install the installer checks its own work: planned files present, manifest valid, tier consistent, and your own files that were in the way untouched. It prints `Verification: PASS` or `FAIL` with the exact files, exits 1 on failure, and deletes nothing.

**The skill and extras.** The skill (the rules, skills and workflows) always installs and works on every tool, with or without Node. An extra is something a tool can use but the kit does not need; it is added only where the tool supports it, and `init` prints one line naming it. Today there is one: OpenCode's usage plugin, which counts tokens and tool calls on your computer. `--no-extras` leaves extras out (and `update` keeps them out); `--extras` asks for them where they exist.

Pick a skill profile to narrow which skills the tier installs (default installs all of the tier's skills). Without `--tier`, a profile narrows the standard tier, as a run without `--profile` would (before 0.3.7 it installed the full tier):

```bash
npx --yes github:crazy-creator0/uca-kit init . --profile minimal
npx --yes github:crazy-creator0/uca-kit init . --platform cursor --profile frontend
```

Profiles: `minimal` (guardrails only), `fullstack`, `frontend`, `security-focused`, `all` (default). The skill router (`.agents/router-rule.md`) then loads one task-matching skill (plus at most one companion for cross-domain work), so the always-on context stays small even with the full skill set installed.

The installer preserves existing files by default. When run in an interactive terminal, detected conflicts offer three choices: keep existing files and add only non-conflicting UCA Kit files, override conflicting paths, or cancel without changing the project. Cancellation is checked before copying anything, so there is nothing to roll back. Non-interactive runs keep existing files by default; `--force` explicitly overrides matching paths. Use `--dry-run` to preview changes. After installation, verify that your coding assistant actually loads the relevant instructions and skills; support differs by product and version.

### Checking this repository

`npm run verify` runs every check in one go and prints PASS, FAIL or SKIPPED for each: the test suite, the benchmark harness (needs Node 22.13 or newer, otherwise it is reported as skipped), the Python tests, the npm package contents, the reference router, instruction size per tier, and a real install, edit, update and uninstall through the CLI. It exits 1 if anything fails, and it prints what it does not verify: benchmark runs with real models, compatibility with real IDEs, and the quality of the design skill's output.

### Keeping an install healthy

`init` records a hash of every file it writes in `.uca/manifest.json`. A file you already had is not recorded unless its content is identical to the kit's. These commands only ever touch recorded files:

```bash
npx --yes github:crazy-creator0/uca-kit doctor     # is the install intact?
npx --yes github:crazy-creator0/uca-kit diff       # what would a newer kit change?
npx --yes github:crazy-creator0/uca-kit update     # refresh files you have not edited
npx --yes github:crazy-creator0/uca-kit uninstall --yes
```

Files you edited are kept. `update --force` overwrites them after saving your version under `.uca/backup/`; `update --prune` deletes files the kit no longer ships (only if you have not edited them); `uninstall` needs `--yes` and never removes an edited file. Use `--dry-run` to preview. A project installed before the manifest existed has none yet: run `init` again, which keeps your files and creates it. Commit `.uca/manifest.json` with the rest of the kit so teammates share it.

**In a git repository**, `init` asks once whether to keep the kit's files in the repository (anyone who clones it gets the kit; the default) or hide them with a marked block in `.gitignore` (only your computer has the kit). `--hide-from-git` and `--keep-in-git` answer without asking. Later, `gitignore .` adds the block and `gitignore . --remove` takes it out; `uninstall` removes it too. Only lines between the block's markers are ever changed, git itself is never run, and files you already committed stay in git until you run the `git rm --cached` command it prints. `doctor` also warns when a `.env` file exists and no line in `.gitignore` covers it.

> **npm registry note:** The source and license are in this repository, but a public npm release is not yet confirmed. Verify the package name is available and the packed files are correct before publishing. Until then, use the GitHub-based commands above. After the public release is verified, the intended short command will be `npx create-universal-coding-agent-kit@latest init .`.

### Handoff guard (several models, one task)

When one model keeps failing, a script decides when to pass the task to the next model. The model never decides this and never edits your model list. Add your models, in the order you want them tried, to `.uca/config.json` (the installer only writes `tier`; the rest is yours):

```json
{
  "tier": "standard",
  "models": [{ "name": "small-local", "tier": "lite" }, { "name": "bigger-model", "tier": "max" }],
  "checks": ["npm test"]
}
```

Run your check through the guard instead of running it directly:

```bash
node scripts/uca-guard.cjs run --task fix --goal "make the login test pass" -- npm test
```

The guard hands off when it sees the same error twice, a check that is worse than the previous run, too many files changed since the last passing check (see below), empty or garbled output, or a timeout. It then, in this order: saves the files you changed under `.uca/backup/<time>/`, puts the project back to the last passing state, writes `HANDOFF.md`, and prints `Switch to model N: <name> (tier: <tier>)`. It does not switch models: you or your host do that, and the next model must re-run the checks before trusting `HANDOFF.md`. When the last model on the list fails, it prints `STOP` and exits 4; it never returns to an earlier model, and later runs refuse until a person runs `reset`.

**How much may change** depends on the work, said with `--task`, and counts only while the check fails: `fix` 3 files (also without `--task`), `feature` 8, `refactor` 15. With `feature` and `refactor` the first failure after a pass does not put the work back either, because such work is red for a while on its way. Set your own numbers with `"maxFiles": { "fix": 2, "refactor": 25 }` (or one number for everything) in `.uca/config.json`. Lock files, snapshots and source maps are not counted, and a moved file counts once. After a failed check the limit can only get tighter until a check passes, so a model cannot rename a bug fix that went wrong to a refactor.

Exit codes: 0 passed, 1 failed with no trigger yet, 2 usage or config error, 3 handoff written, 4 STOP. `status` shows the current model; `reset` clears the guard's state (not your config or backups).

What to know before relying on it:
- `HANDOFF.md` is built only from tool output (commands, exit codes, redacted output) and the goal in your words. No model writes any conclusion in it. Redaction is best effort: it masks common key shapes, `Authorization` headers, `password=`-style assignments and `.env`-style `NAME=value` lines, but read the file before you share it.
- The guard keeps its own copy of the project at the last passing check under `.uca/passing/`, so it works without Git. It skips `node_modules`, `.git`, build folders and files over 1 MB, and refuses to track a project over 5,000 files (it says so and does not restore).
- With `fix`, or without `--task`, a pass followed by any failure counts as "worse", so the first regression after a pass triggers a handoff. It is strict on purpose.
- If a `.gitignore` already exists, the guard appends `HANDOFF.md`, `.uca/state.json`, `.uca/guard.lock`, `.uca/backup/` and `.uca/passing/`. It never creates one, and `.uca/manifest.json` and `.uca/config.json` stay committable.
- Files that usually hold secrets (`.env*`, `*.pem`, `*.key`, `id_rsa*`, `.npmrc`, `credentials*`, `secrets*` and similar) are never tracked, copied into `.uca/passing/` or backups, or restored.
- If `checks` is listed in the config, `run -- <command>` accepts only a listed check, so a trivial command cannot be recorded as a pass. Run without a command to run all listed checks.
- A check that exits 0 but prints a failure count above zero is treated as failed.
- Changing `models`, `checks` or `maxFiles` after the guard started is refused until you run `reset`, so a model cannot quietly reorder your list. A lock file stops two runs from overwriting each other's state. Restores never write through a symlinked folder, and output over 200,000 characters is cut before it is redacted or stored.
- `"allowGit": true` lets the guard ask Git one thing, which files it ignores (`git check-ignore`). Those are then not counted, copied or put back, so a local database or a build folder stays as it is. Without it the guard never runs Git.
- **This is a safeguard against honest mistakes, not a security boundary.** A model that deletes `.uca/`, edits `.uca/state.json` or runs `reset` can get around it, and a check that lies (for example `npm test || true`) can fake a pass. The core rules tell models not to, but you should still read `HANDOFF.md` and the diff yourself.
- Windows paths and quoting are handled in code but the guard's own tests run only on Linux CI. A timed-out check is killed, but programs it started through a shell may keep running.
- Tested with scripted checks only. Not yet run with real models; see `EVALUATION.md` and `benchmarks/handoff-test.md`.

## Senior Bar check

```
node scripts/uca-senior-check.cjs [project folder] [--json] [--list] [--min 70]
```

A read-only checklist of what a carefully built project usually has: a README that says how to run it, tests and a test command, `.env` kept out of Git with an `.env.example`, no secret written into the source, a lockfile, a declared runtime, and basic accessibility on HTML pages. Risky patterns (`eval`, `innerHTML`, TLS checks turned off) are listed as hints with file and line, not scored. It never runs your code, never writes, never reads `.env` or key files, and never prints a secret value. A high score does not prove senior-grade quality; a low one is a to-do list. Standard and full tiers install it.

## History: what each piece of work changed

```
node scripts/uca-history.cjs orders.js          what was added, changed and removed there, newest first
node scripts/uca-history.cjs record --title "Owner can cancel an order"
```

After a round in which everything passed, `uca-check` compares the code and the plan with the last entry and adds a new one to `.uca/history.md` (standard and max): requirements that are new, changed or dropped; addresses, tables and columns, pages, settings, packages and exported functions that were added, changed or removed; what is marked `@deprecated`. The script writes it, not the model. Before an edit the agent asks for a file or a word and gets only the lines about it, and a note when files changed since the last entry. The first call only remembers the project as it is. It does not see what a function does inside: then the entry names the file, or what you give with `--title`. Names only are kept, never a value. Commit `.uca/history.md` and `.uca/history.json` if your team should share them.

## The words and the one door

The short version, by what you want to do, is the page [How to use](https://crazy-creator0.github.io/uca-kit/usage/).

The user can say five words, in any chat: `uca-check`, `uca-audit`, `uca-security`, `uca-notes`, `uca-help` (standard and max; lite knows `uca-notes`). They are plain text the rules know, not registered slash commands. In a terminal, `node scripts/uca.cjs <name>` runs the script behind a name (`check`, `page`, `attack`, `security`, `audit`, `plan`, `design`, `look`, `notes`, `discover`, `history`, `read`, `guard`); without a name it lists what is installed. Every script also runs under its own file name, as before.

**uca-security** makes a copy of your app in `.uca-workspace/security/` (kept out of Git), looks for ways in, and counts one only when it really gets in. It closes them in the copy, checks that the app's normal use still works, and changes your app once, at the end. A big fix (login, saved data, many files) waits for your yes, and `node scripts/uca-security.cjs undo` puts the old files back. An app with an AI model is tested against a stand-in that always obeys the attacker, so no key and no cost. With `max`, on a tool that can start agents, a second agent checks big fixes. In our tests on 4 small apps with 24 planted holes the fixed list alone found 9 and this found 23; on 3 AI apps with 16 holes, 0 and 13. It also made about 6 false claims on sound apps, more than we allowed. One model, one run each: `benchmarks/agent-eval/red-blue/RESULTS.md`. Nothing found is not proof that an app is safe.

## Audit and readiness

Say **"uca-audit"** (standard and max tiers) and the agent follows `.agents/workflows/audit.md`: a read-only review of your own project that runs the checks below, confirms or rejects each "needs a human" finding by reading the code, then looks for what a static check cannot see (who may read or change whose data, input edges, cost per request, secrets in logs, concurrency). It looks through four lenses: an attacker, every kind of user (first-time, slow phone, keyboard or screen reader, other languages, the person running the server), a careful spender (what each request costs and the cheapest change that keeps the result), and a breaker who assumes the project is already rated 10/10 and looks for what nine reviewers missed. It must look harder but never invent: each finding points to a file and line it read, and each lens says what it looked at. The report lists severity, file and line, what could happen, the fix and how it was checked. Then it writes a **fix plan** (grouped by cause, ordered, a test and a re-check for each fix, the user's decisions marked) and waits for approval; fixes come one at a time, with the checks run again after each. The audit never edits your files, never sends requests to a live site, never writes working exploits and never prints a secret. Its attacker mindset is written only in that workflow file, and a test keeps it there.

```
node scripts/uca-audit-check.cjs [project folder] [--json]
node scripts/uca-readiness.cjs [project folder] [--json] [--min bronze|silver|gold]
```

The **audit check** reads JavaScript, TypeScript and Python for ten kinds of problem: secrets that fall back to a value in the code, SQL built from strings, write routes without the auth the other routes use, reads with no filter or limit, database queries inside loops, stack traces sent to clients, login routes with no rate limiter, debug mode, wildcard CORS with credentials, and looked-up columns with no index. Each finding has a confidence: "certain" (the line is the problem as written) or "needs a human". Tests, examples and benchmarks are skipped.

```
node scripts/uca-wiring-check.cjs [project folder] [--json]
```

The **wiring check** follows the links between pages and routes without running anything: links, images, scripts and forms that point to a file that does not exist, `#anchors` with no matching id, React Router and Next.js links (including menus kept in objects) to routes the app never defines, pages with no way out (dead ends) or no way in (orphans), and links whose words match nothing on the page they open (a "Pricing" link that opens the About page; these need a person to confirm). Before a redesign, `--save .uca/wiring.json` keeps a map of every link; afterwards, `--compare .uca/wiring.json` lists each link whose words stayed but whose target moved, so a link that now opens the wrong page is caught. Links built at run time are not followed; a top-level catch-all route, which accepts every path, is reported instead of silently passing; lag and loading time are not measured, because that needs the page running in a browser.

```
node scripts/uca-page-check.cjs <page.html | http://localhost:PORT/path> [--steps steps.txt] [--widths 390,1280]
```

The **page check** (standard and full) opens a local page the way its user would and runs a few steps the agent writes from the plan, one per line (`click #pause`, `press Space`, `expect text paused`, `expect focus body`), so the agent does not write a new test script for every build. At each width it also reports page and console errors, horizontal overflow, images without alt, controls without a name, and a note when a clicked button keeps keyboard focus (Space or Enter would press it again). It opens only files and localhost, never a live site. It uses Playwright if it is already installed, otherwise an installed Chrome, Edge or Chromium, and never installs anything; with no browser at all it runs static checks on an HTML file, says the steps were not run, and tells the agent not to write its own browser script.

```
node scripts/uca-attack.cjs --start "PORT=3000 OWNER_PASSWORD=test-1 node server.js" --page / [--steps steps.txt]
```

The **attack check** (standard and full) copies your app and its test data to a temporary folder, starts the copy on this computer and tries a fixed list on it: odd requests that stop the server, private files, people's phones, mail addresses, homes, birth dates, health, ID numbers, bank details, salaries and notes at any address (it goes by the name of the field they were typed into) and owner actions without a login, made-up login cookies, cookie settings, wrong passwords in a row, and code typed into a text field. It names what got through and how to close it. It never touches your project's data or any other address, and it does not run an app whose data lives outside its folder. `uca-check --finish` runs it by itself. Nothing found means nothing on this list got through; it is not proof that an app is safe.

```
node scripts/uca-attack.cjs --start "PORT=3000 node server.js" --changed            what is new since the last clean attack
node scripts/uca-attack.cjs --start "PORT=3000 node server.js" --changed routes/orders.js
node scripts/uca-scope.cjs routes/orders.js                                         only prints what the file can reach
```

**Only what changed** (standard and full), for a larger app: `--changed` attacks the addresses that a change can reach, with the login and the files every time. `uca-security.cjs begin --changed` does the same for the fight of red and blue, so the agent reads and attacks the new part and not the whole app. A changed file counts for the addresses it answers, or for those of the files that use it. In doubt everything is attacked: a login file, the packages, the file that starts the server, a file that nothing visibly uses. So it saves work only where the addresses are split over several files: in Ghost, a large app whose parts meet in a few files, none of 32 files we tried could be narrowed down. The result always says "ONLY WHAT CHANGED", and `uca-check` still attacks everything.

**What the app needs in the copy** goes into `.uca/config.json`, all parts optional:

```json
{ "attack": { "seed": "node scripts/seed.js",
              "settings": { "DATABASE_URL": "postgres://localhost/shop_test" },
              "answers": { "/v1/charges": { "id": "ch_1", "paid": true } } } }
```

`seed` runs once in the copy before the app starts. `settings` are the app's settings there. A setting with an http address, such as `PAY_URL=https://...`, is turned to a stand-in on this computer that answers with `answers`, or `{}`; a service whose address is written in the code is not covered. A database must be on this computer: name a test database, because the attack writes to it and it is not copied.

```
node scripts/uca-check.cjs
```

**One check round** (standard and full): once `.uca-workspace/steps.txt` is there, it needs no options. It finds the app, starts it in a copy without your data, does the steps, attacks the copy, does the steps again with a twist, looks at the first screen, and ends with a closing list that says "works" only for what it saw. When the start needs a setting, the steps file begins with `# start: OWNER_PASSWORD=test-1 node server.js`; another first page is `# page: /counter.html`.

```
node scripts/uca-twist.cjs [--start "node server.js"] --page index.html --steps steps.txt
```

The **twist check** does the steps with what nobody means: spaces as a name, a date in the year 0202 or long past, a number below zero, the same name in other capitals, a double click, a save that fails, the app started again, a "New race" button that throws the last one away. It also makes a few entries, presses a button on one of them and looks whether that one changed and no other (after a search, in another order, with two of the same name), and looks at the list with no entry, a few, forty and a very long name, at phone and laptop width. It takes up to 50 seconds, sees only what the steps reach, and names what it did and saw.

Your app's own rules come first. A line `Allowed: dates from the year 200; the same name twice` in the plan switches those checks off. Without one, a general rule is a failure only when the app contradicts itself (it refuses an empty name and takes one of spaces) or loses data; the rest is listed as "To decide", and the app stays as it is.

```
node scripts/uca-plan.cjs - <<'PLAN' ... PLAN
```

**Plan** saves the plan you approved in the chat, makes its look and prints what the first code needs, in one command.

**Readiness** groups the Senior Bar checks, the audit and the wiring check into three levels: **Bronze** (safe to share), **Silver** (safe to show users), **Gold** (ready for production traffic). A level is reached when none of its checks, or those below it, fail. "Needs a human" findings are listed to confirm, not counted as failures, and checks that do not apply are left out. The percentage is checks passed out of checks that apply: a to-do list, not a measure of how ready a product is. Neither check can see problems reached through helper functions or visible only at run time, so no finding is not proof of safety. `--min` exits 1 below a level, for CI.

The **target** for a project built with the kit is Silver and at least 80% of the checks that apply. Readiness shows whether it is met and, if not, the failing checks to fix first, lowest level first; a high percentage with a failing Bronze check does not count. The new-project workflow ends by reaching it (or saying what keeps the project below it), and the audit's fix plan aims at it. Change it with `--target <percent>` and `--target-level`, and use `--require-target` in CI. It is a goal for the work, not a measure of how good a product is.

## Scope-first workflow

1. **Reconnaissance:** inspect only top-level structure, manifests, entry points, test commands, and Git status.
2. **Clarify only if needed:** continue when the goal is clear; ask one scope question when it is broad or ambiguous.
3. **Discover the flow:** search relevant files and symbols, trace callers/data flow, and read incrementally. Reuse `PROJECT.md` rather than rescanning every task. `node scripts/uca-project-discover.cjs --write PROJECT.md` drafts it from the repository (every line cites a file, nothing is run unless you pass `--verify`, `.env` files are never read, and text you wrote outside its marked blocks is left alone); `node scripts/uca-project-check.cjs` reports when it may be stale. Say **"uca-notes"** to have the agent read the card's Key files (the first 3 on lite) and save short facts under "Key file notes", each quoting the line it came from; the check proves every quote is in its file and flags the notes of files that changed (`.agents/workflows/project-notes.md`). "uca-notes" is a phrase the core rules know, not a registered slash command; whether each tool also offers it as `/uca-notes` is not yet checked.
4. **Test like a strict QA engineer:** define expected behavior, probe relevant edge cases, reproduce suspected bugs, and separate evidence-backed bugs from risks.
5. **Fix and verify:** make the smallest coherent change, add/update regression tests, run focused checks, and report what was and was not verified.

Effort scales with task size. A small fix gets a light pass; a module change gets targeted discovery; a broad audit starts with scope options. Never claim a full-repository audit after inspecting only part of the repository.

### Search and safety policy

- Built-in skills are the default; load only relevant skills.
- Search for external skills **only when the user explicitly asks**. Preview the skill contents, source, pinned version, license, and risks before installation. Never auto-install.
- Use technical web research when current documentation or external evidence is needed for an audit, logic/security review, or version-specific question. Prefer authoritative sources and record dates/versions. Do not search for every task.
- Git checkpoints can provide rollback when available. If the project is not a Git repository, explain that rollback is unavailable and ask before running `git init` or making an initial commit.
- Ask before destructive/high-impact changes such as deleting files, adding dependencies, changing configuration, touching secrets, migrations, or deployment.

## What is included

- **Shared agent instructions** — consistent engineering principles, mentoring, safe editing, and verification guidance.
- **16 portable skills** — universal language engineering, frontend engineering and visual design discovery, backend APIs, databases, security, debugging, import hygiene, testing and review, performance, data work, and more.
- **Skill router and profiles** — `.agents/router-rule.md` loads one primary skill per task, chosen by what the task is about, so no special prompt format is needed, and `.agents/profiles/` provides `minimal`, `fullstack`, `frontend`, and `security-focused` always-on subsets so the context stays small without deleting skills.
- **Reusable workflows** — new project setup, feature development, bug investigation, production deployment, and a guarded existing-stack migration process with comparison, approval, staged execution, and rollback checks.
- **Cross-IDE adapters** — configuration guidance for Cursor, Claude Code, Gemini CLI, GitHub Copilot, OpenCode, Windsurf, Devin, JetBrains tools, and unlisted IDEs using the generic setup.
- **Lightweight CLI** — dependency-free Node.js installer with platform selection, dry-run support, safe path checks, and preserve-existing-files behavior.
- **Skill sync utility** — optional Python script to copy canonical skills into supported native locations.
- **Role-to-skill routing** — a shared map for selecting the relevant specialist roles, canonical skills, optional tools, and verification steps without loading everything.
- **Host capability fallback** — platform-agnostic rules to detect supported features and fall back to direct skill reading or sequential specialist work when an IDE lacks native agents/hooks.
- **Local usage meter and budget guard** — an opt-in local ledger for aggregate usage counters, warning thresholds, and pre-call budget checks; see `.agents/docs/USAGE-PRIVACY.md` for accuracy and privacy limits.
- **Quality checks** — Node.js tests and GitHub Actions checks, including a check that maintainer-only files and test source do not leak into the npm package.

## Supported coding tools

The kit aims for broad compatibility, not identical behavior in every tool. The file paths below are setup guidance, **not proof that a specific tool/version loads them**. See the [tool compatibility matrix](TOOL-COMPATIBILITY.md); combinations without recorded tests are marked untested. Follow the [platform setup guide](../.agents/docs/PLATFORM-SETUP.md), and use the [generic IDE guide](../GENERIC-IDE-SETUP.md) when your assistant is not listed.

| Tool | Getting started |
|---|---|
| OpenAI Codex / Codex CLI | Root `AGENTS.md`; use skills where supported |
| Cursor | Root `AGENTS.md`, `.cursor/rules/`, and native `.cursor/agents/` specialists |
| Claude Code | `CLAUDE.md` and supported skill locations |
| Gemini CLI | `GEMINI.md` and supported skill locations |
| GitHub Copilot | `.github/copilot-instructions.md` and supported skills |
| OpenCode | `AGENTS.md`, skills, specialist subagents, and local usage plugin |
| Windsurf / Cascade | Root instructions and optional `.windsurf/rules/` adapter |
| Devin | Root instructions and optional `.devin/rules/` adapter |
| JetBrains Junie / AI Assistant | Optional platform-specific rule files |
| Other IDEs and coding assistants | Start with `GENERIC-IDE-SETUP.md` |

## Local usage meter and budget guard

After installation, you can track usage counters that your host exposes, or numbers you enter yourself:

```bash
# Configure local caps (example values)
node scripts/uca-usage.cjs budget --max-total-tokens 20000 --max-agent-calls 4 --max-cost-usd 0.50 --planned-agent-tokens 1500 --planned-agent-cost-usd 0.03

# Record aggregate usage; use exact only for host/provider-reported or explicitly measured values
node scripts/uca-usage.cjs record --source exact --input-tokens 1200 --output-tokens 350 --agent-calls 1 --skill-reads 2 --tool-calls 3 --cost-source estimated --cost-usd 0.015

# View summary, guard an optional call, or reset counters
node scripts/uca-usage.cjs show
node scripts/uca-usage.cjs guard --planned-tokens 900 --planned-agent-calls 1
node scripts/uca-usage.cjs reset
```

The ledger is local by default at `~/.uca-kit/usage.json`; set `UCA_USAGE_FILE` to use another path. The utility has no telemetry/network client and stores aggregate counters only—not prompts, source code, credentials, or chat transcripts. The OpenCode profile includes a host plugin for supported completed-message usage metadata and pre-checks for optional task/subagent calls; other IDEs still require a separate integration or manual recording. Budget checks use explicit per-call reservations when token/cost limits are enabled. Without host support, the ledger may undercount usage. Provider-reported cost is not necessarily an invoice amount. See [.agents/docs/USAGE-PRIVACY.md](../.agents/docs/USAGE-PRIVACY.md).

## How it works

1. Install or copy the common rules without overwriting your existing project guidance blindly.
2. Let the agent inspect your real project, stack, test commands, and conventions.
3. Ask it to load only the relevant skills for the task.
4. Work in small, verifiable steps and review the actual diff before accepting changes.
5. Verify behavior in your own IDE and environment; host capabilities vary.
6. For substantial tasks, consult [the agent/skill routing map](../.agents/docs/AGENT-SKILL-MAP.md), suggest relevant skills up front, read only those skill files, and activate specialists only where the host supports them and the task benefits.
7. Follow the compact risk-based policy in `AGENTS.md`; open only the specific workflow and skills required by the task.
8. When the local usage script is installed, use its budget guard before optional specialist calls when the host integration supports it; never skip essential safety checks to save tokens.

## Security and safe use

- Never commit API keys, access tokens, passwords, private datasets, or customer data.
- Review `git status` and staged changes before committing. `.gitignore` does not remove files that are already tracked.
- Inspect third-party skills and packages before installing them.
- Treat suggested commands as project-specific; verify them against your actual configuration.
- The kit does not guarantee that every AI assistant automatically discovers every instruction or skill.
