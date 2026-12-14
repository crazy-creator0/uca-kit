# 0.3.16 milestone evidence

0.3.16 ships four milestones built on one branch. Each folder holds its own sandbox result, written when the milestone was built.

| Folder | Milestone | Commits |
|---|---|---|
| m0-audit | Repo audit: cut repeated and unused instruction lines | a453027, 1dfc8ae |
| m2-stack-planning | plan.md saved and checked; build follows the plan (`fidelity.cjs`) | 6c9cbf3, 7b65e89, 068cfa5 |
| design-off | Design steps off in new builds | e191c51 |
| m3-testing | checks.md, read-only checks never PASS, steps file from the plan; round cap | 8fc2156, 3e0d626 |

The page-check frames and the brand-piece pack (0433774, 295cfb5) are covered by `tests/page-check.test.cjs` and `tests/pack.test.cjs`; their design eval did not meet its looks bar, so design work is paused.

Shared limits: models ran as helper agents in a cloud sandbox (Claude Haiku, a few Sonnet runs), with the user's "go ahead" given up front. Helper agents also see this repo's own AGENTS.md, so the older arm is not fully clean. n is 2 to 3 per arm: these are regression checks, not claims against no kit.
