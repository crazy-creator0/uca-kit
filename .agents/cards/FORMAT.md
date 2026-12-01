# Cards and handoffs

A card is one agent's role, loaded one at a time: Job, Reads, Writes, Asks (if any), Done when, then optional Rules and More. A card stays near 250 tokens and points to longer rules instead of copying them.

A handoff is the file an agent leaves for the next one: `.uca/chain/<step>.md` with four sections, in this order:
- `## Decided`: what is settled, in the user's words where they gave them.
- `## Open`: questions still open, each with options and a recommended one.
- `## Evidence`: where each decision or verdict came from (file and line, a check that ran, the user's message).
- `## Next`: what the next agent does first.

Each agent reads only the latest handoff, never the whole history. A model taking over reads the latest handoff and continues; like HANDOFF.md, it re-runs checks before trusting a claim. When installed, `node scripts/uca-chain-check.cjs` checks cards and handoffs.
