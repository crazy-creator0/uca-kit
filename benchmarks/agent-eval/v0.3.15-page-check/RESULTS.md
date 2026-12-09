# 0.3.15 page check: Haiku sandbox run (9 Dec 2026)

One run per arm, Claude Haiku as a coding agent in its own empty folder, kit installed with `--platform generic --tier standard`.
Prompt: the yoga booking prompt from `../v0.3.12-sandbox/PROTOCOL.md`; replies given in advance (recommended answer, "go ahead"), no fix turns.
Arms: kit/0.3.15 at 457a58b, and v0.3.14 (92bdfea). Chrome installed, Playwright not installed.

| | 0.3.15 | 0.3.14 |
|---|---|---|
| Tool calls | 25 | 37 |
| Tokens | 109k | 112k |
| Minutes | 3.8 | 4.2 |
| Steps file in `.uca-workspace/` and page check run | yes | yes |
| Page check stopped after two failing rounds (`.uca/private/next.md`) | yes | yes |

What this shows: Haiku ran the page check in both arms, so this run cannot show whether the new pack words change that. The drop in tool calls is one sample.
Found: in both arms a step that tests a refusal (a duplicate booking: 409; an empty name: 400) failed "no console errors", because the browser logs a refused request as an error. 0.3.15 makes a refused request (4xx other than 404) a note; a missing file (404) and server errors still fail (fixture test in `tests/page-check.test.cjs`).
Limits: headless `claude -p` was not signed in this day, so both runs were Claude Code helper agents that could also see this repository's own instructions; the same for both arms. Not blind; requirements R0 to R4 were not scored.
