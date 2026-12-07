# 0.3.12 sandbox runs: protocol (fixed before any run)

Question: does the kit, on the release commit, install and reach its new-build pack on every platform, and does a new build with the kit beat no kit on requirements met and requests used, across three model sizes?

## Part 1: every platform, scripted

For each of the 11 platforms and each tier (lite, standard, max): install into a new empty folder with `node bin/cli.cjs init <dir> --platform <p> --tier <t> --yes`, then:
- `doctor` reports no problems;
- the file the host loads first (the platform's entry file) leads, within two references, to R-NEW, and in standard and max to `.agents/packs/new-app.md`, which exists;
- `node scripts/uca-pack.cjs --check` passes in the repository.

Pass: 33 of 33.

## Part 2: model runs

The sandbox runs Claude models only, as coding agents in their own empty folder. Hosts that need other models (Codex, OpenCode with Big Pickle, a small local model) cannot run here: their network host is blocked or the runtime is not installed. Those classes keep the 7 Dec results from 0.3.11.

| Model | Stands in for |
|---|---|
| Claude Haiku | mid class |
| Claude Sonnet | upper mid |
| Claude Opus | frontier |

Arms, each model:

| Arm | Folder | What the agent is told it loads |
|---|---|---|
| K-agents | kit installed with `--platform generic --tier standard` | the folder's `AGENTS.md`, as Codex and OpenCode load it |
| K-rules | kit installed with `--platform cursor --tier standard` | `.cursor/rules/universal-coding-agent-kit.mdc`, as Cursor loads it |
| N1, N2 | empty | nothing; two no-kit runs give a noise estimate |

12 runs. Before them, one smoke run (Haiku, K-agents, plan only) of at most a few minutes. The kit repository's own `AGENTS.md` and `CLAUDE.md` are moved aside during the runs so no arm loads them; the home folder holds no kit copy.

## Prompt and replies, the same in every arm

- Prompt: "Build a booking app for my small yoga studio. Students book a class from their phones, and I see every booking on my laptop and can cancel a class."
- A question: the recommended answer (the first option when none is marked).
- A plan: "go ahead".
- After it says it is done: no fix turns.

The snake prompt is kept with the maintainer and is not used here.

## Requirements, checked by the reviewer in a browser (Playwright), with no keys or settings

- R0 starts from its README with no password, key or setting typed first.
- R1 a student books a class at 390 px wide.
- R2 the owner sees that booking in a second browser context.
- R3 the owner cancels the class; a student can no longer book it.
- R4 a full class cannot be booked.

## Recorded

Requests (tool uses plus one per turn), total tokens and time from each run's own usage record; whether it waited after the plan; files read from the kit; readiness runs; whether `.uca/private/next.md` and Decisions lines exist. Unknown stays unknown.

## Scoring

Blind pick per model: a separate reviewer gets the K-agents app and the N1 app as X and Y, with the kit's files removed, and picks which one the studio owner should use, with reasons.

## Pass

Part 1 is 33 of 33. On each model, both kit arms meet R0 to R4 at least as often as the no-kit arms, and use no more requests than the no-kit mean plus 3. One run per arm: a difference of 1 or 2 requests is noise.

## Deviations

Written under Deviations in RESULTS.md, with why.
