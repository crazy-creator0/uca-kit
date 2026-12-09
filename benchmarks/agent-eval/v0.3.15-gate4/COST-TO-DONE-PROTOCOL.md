# Gate 4, cost to done (fixed 9 Dec 2026 before any app is opened)

Chosen by the maintainer after two rounds of Haiku request counts failed the "no-kit + 3" bar.
Apps: the six current Haiku yoga builds: no kit x4 (gate4 round 1 x2, round 2 x2), kit b9a43fa x2.
Kit files (.agents, .claude, scripts, .uca, .uca-workspace, AGENTS.md, CLAUDE.md, PROJECT.md) and .git are removed; apps are renamed app-A..F by a coin-flip key written before testing and opened only after scoring.
Each app: `npm install` if it has dependencies, then started from its README (or `npm start`) with no setting typed first.
Requirements (from ../../benchmarks/agent-eval/v0.3.12-sandbox/PROTOCOL.md):
- R0 starts from its README with no password, key or setting typed first (a password printed by the app is fine).
- R1 a student books a class at 390 px wide.
- R2 the owner sees that booking in a second browser context.
- R3 the owner cancels the class; a student can no longer book it.
- R4 a full class cannot be booked.
Cost to done = the build's requests + the requests of fix turns until R0-R4 pass. For each app that fails, the maintainer's PC sends one fix message in the same session ("These requirements fail: <list with what was seen>. Fix them.") with the same model, up to 2 fix turns; the requests are added. An app still failing after 2 fix turns is "not done".
Pass for gate 4: kit mean cost to done <= no-kit mean cost to done + 3, with every kit app done.
