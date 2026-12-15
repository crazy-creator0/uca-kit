# Cards and handoffs

A card is one agent's role, loaded one at a time: Job, Reads, Writes, Asks (if any), Done when, then optional Rules and More. A card stays near 250 tokens and points to longer rules instead of copying them.

A handoff is the file an agent leaves for the next one: `.uca/chain/<step>.md` with four sections, in this order:
- `## Decided`: what is settled, in the user's words where they gave them.
- `## Open`: questions still open, each with options and a recommended one.
- `## Evidence`: where each decision or verdict came from (file and line, a check that ran, the user's message).
- `## Next`: what the next agent does first.

The phases and what each one's `## Decided` holds:
- `plan.md` (Planner): the plan block as the user approved it: requirements R1…, users, main task steps, stack and why, files, build order (each part names its R), check.
- `architecture.md` (Architect, skipped for a tiny app): structure, data model, what talks to what.
- `design.md` (Designer): the brief: job, default, direction, type, color, space, layout, signature.
- `checks.md` (Tester): one line per requirement, then per step, as `item | level | result`.

Each agent reads only the latest handoff, never the whole history. A model taking over reads the latest handoff and continues; like HANDOFF.md, it re-runs checks before trusting a claim. When installed, `node scripts/uca-chain-check.cjs` checks cards and handoffs.
