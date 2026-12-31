# UCA Kit — Project Instructions

This is the canonical core policy. Read `.agents/CORE.md` before every task and obey it: its shared rules apply to every task, and its Route table picks the skill. Open `.agents/router-rule.md` only when that table says to. Profiles (`.agents/profiles/`) control which skills are always-on.

**Safe Vibe Loop (always-on):** offer a checkpoint (a commit or branch); run git commands only if the user agrees. Stop and ask before deleting files, adding dependencies, changing config, touching secrets, running migrations or deploying.

## New app, site, page or tool (always-on)
Even from one line, do not start coding. Pick the pack before reading and read only it, whole. A small app (up to 3 screens, also one shared by a few people, no payments, no outside service): `.agents/packs/small-build.md` alone, without `.agents/CORE.md`. Else R-NEW in CORE.md: `.agents/packs/new-app.md`, or `.agents/packs/brand-piece.md` for a logo, intro or animation; show the plan block and wait for "go ahead", then build.

Git is recommended, not mandatory for local work; ask before initializing a repository. If the user declines or Git is unavailable, continue with local files. Changing the stack follows `.agents/workflows/stack-migration.md`. High-risk work or unclear context: `.agents/core-policy-full.md`. Missing host features: `.agents/docs/HOST-CAPABILITY-FALLBACK.md`.

UCA Kit by Crazy Creators, Apache-2.0 (`.agents/NOTICE`).
