# Design eval results: animated logo + intro (10 Dec 2026)

Protocol: PROTOCOL.md (fixed 9 Dec). Kit arm: kit/m0-audit 295cfb5 (brand-piece pack). No-kit arm: same runner, same day. Claude Code headless from plain cmd on the maintainer's Windows PC. Builds kept with the maintainer.

## Deviations
- The v0.3.15 baseline stopped at 6 of 12 runs; the first 5 were read unblinded (2 kit, 3 no kit) and showed the kit losing (49 and 32 tool calls against 4 to 7, an app-style page with placeholders, the same leaf, flower and hills in every build). They led to the brand-piece pack and are not part of the blind score.
- The no-kit arm was rerun next to the new kit arm with the same runner, so each pair shares one runner version.
- The runner first missed the new plan's "Which concept?" question (Sonnet kit runs stopped at the plan); fixed in 24a608a and the two runs redone.
- Per pair the scorer gave a short verdict and some scores rather than every criterion; preferences below are read from those words.

## Blind result (one scorer, the maintainer)
| Pair | Model | Prompt | Kit side | Preferred | Scorer's words |
|---|---|---|---|---|---|
| 1 | Haiku | 3D | A | no kit | A fine, does not convey the idea; B awesome, 7 |
| 2 | Haiku | plain | A | no kit | A fine, a hint in the colour; B nice, 7 |
| 3 | Haiku | plain | B | kit | A fine but ordinary; B nice |
| 4 | Haiku | 3D | B | no kit | A nice background; B "not even the thing" |
| 5 | Sonnet | 3D | B | no kit | A something nice, 9; B nice, looks good |
| 6 | Sonnet | plain | B | unclear | A good; B something different |

Kit preferred in 1 of 4 Haiku pairs (bar: 2) and 0 or 1 of 2 Sonnet pairs (bar: 1). **Looks: not met.**

## Automatic measures (all 12 builds)
All pass: logo SVG with a viewBox and no raster, no console errors, nothing wider than a 390 px screen, no animation running with reduced motion on. Kit builds: 0 design-check findings; no-kit: 0 to 1. Every kit build ends on a finished frame with no placeholders or extra sections. All 4 Haiku kit builds picked the same concept ("bloom", the kurinji flower).

## Cost to done (the runner's own numbers)
| | Kit tool calls | No-kit tool calls | Kit $ | No-kit $ |
|---|---|---|---|---|
| Haiku p1 runs 1, 2 | 21, 19 | 5, 4 | 0.04, 0.04 | 0.02, 0.02 |
| Haiku p2 runs 1, 2 | 28, 26 | 18, 31 | 0.05, 0.05 | 0.03, 0.05 |
| Sonnet p1, p2 | 12, 12 | 7, 13 | 0.30, 0.41 | 0.36, 0.62 |
Haiku kit: within 3x no kit on p2 only. Sonnet kit: cheaper than no kit on both prompts. Old kit (v0.3.15, unblinded): 49 and 32 calls, up to $0.13.

## Reading
The brand-piece pack fixed the process (cost, finish, no placeholders) but not the look: the kit's builds are a small mark on a plain ground, while the preferred no-kit builds fill the screen with a scene ("nice background"). The "facts, then 3 concepts" step did not escape the obvious image when the shop is named after it, and in this test the operator always takes concept 1, so the user's pick, the step's main point, was not measured.

## Limits
One subject, one scorer, one or two runs per cell, one model family.
