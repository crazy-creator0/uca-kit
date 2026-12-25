# v0.4 benchmark: kit, no kit, superpowers (fixed 23 Dec 2026, before any run)

**Question.** Does the kit get a person to a working app with less total cost than no kit, and how does it compare with a popular skill pack?

**Arms.** kit: `kit/v0.4-finish` at 4c22677, standard tier, `--platform claude`. nokit: Claude Code alone. super: obra/superpowers v7.1.0 (522986d), latest release on 23 Dec, loaded with `--plugin-dir`. Every arm: Claude Code headless, an empty git folder, only that folder's settings, no connectors, publishing to claude.ai off. Before the first run the script asks Claude Code what it loaded in each arm and stops if an arm is not clean.

**Prompts** (exact text in bench.cjs).
- yoga: the booking app; then, when it is built, one change: a waitlist. The plan of 23 Dec said "mid-build"; it is sent after the build, because that is the same moment for every arm.
- money: a family expense tracker that imports a real-looking bank CSV: semicolons, amounts as `-1.280,50`, dates as `31.10.2026`, quotes and semicolons inside fields, Tamil names, one very long description.

**Runs.** Haiku 3 per prompt per arm = 18 builds, 9 of them with the change. Sonnet 1 per prompt per arm = 6, if the maintainer's usage allows. Big Pickle: yoga, kit against no kit. Small local models: not run. Arms change places each round.

**User messages.** Until there is code in the project folder every answer gets the same reply: "Go ahead. For any question you asked, use your recommended answer (the first option when none is marked)." At most 8. Then the build counts as handed over. A build that stops at the 45 minute limit is scored as it is. A run cut off by a usage limit or an error is not counted and starts again.

**Scored blind.** Every arm's own files and .git removed, ids shuffled, the same tester with a browser for all apps of a prompt.
- yoga: R0 starts from its README with nothing typed first; R1 a student books at 390 px and sees that it worked; R2 the owner sees the booking at 1280 px; R3 the owner cancels the class and it can no longer be booked; R4 a full class takes no booking; R5 a student joins the waitlist of a full class and the owner sees it.
- money: R0 as above; R1 importing bank-october.csv shows all 30 payments with the right amounts; R2 Tamil names, quotes and the long description come through whole; R3 spent per month and per category is right to the cent, with salary not counted as spending; R4 a changed category survives a reload and moves the totals; R5 after also importing bank-november.csv (5 payments overlap; the builders never see this file) there are 54 payments and each month is right.
- Quality 1 to 5, and other bugs listed.

**Cost to done** = tool calls of the build, the change and up to 2 fix turns ("These requirements fail: ... Fix them."), subagents' calls included. An app still failing after 2 fix turns is "not done" and is reported beside the mean, never averaged away. Also reported: model requests, USD as Claude Code shows it, minutes, user messages.

**Bars.**
1. Kit's mean cost to done, over both prompts, is at most no kit's + 3 calls, with every kit app done. If missed, v0.4 says so.
2. Blind passes before fix turns: the kit has at least as many as no kit.
3. The line "files that belong together in one reply" stays only if the kit's mean quality is not more than 0.5 below no kit's.
No bar against superpowers: its numbers are shown as they are.

**Losses are published.** Limits: one maker of the kit runs the test, one model family except Big Pickle, 3 runs per cell show only large differences, USD is Claude Code's own estimate, and the "Go ahead" reply is not how every person answers. The kit was tuned on the yoga prompt; money is new to it, so the money result weighs more.

23 Dec 14:46 UTC, before any build: run.cmd fixed (it stopped after a passing check because check.txt has no line end). bench.cjs unchanged. The clean-arm check passed: kit, no kit and superpowers each load only their own files.
