# Design eval: animated SVG logo + animated intro page

Fixed before any run (9 Dec 2026). Results go in `RESULTS.md` next to this file; any change goes under Deviations.

## Question
With the kit, does a model make a logo and intro that belong to the subject rather than a template or trained look, use motion with a purpose, and use 2D or 3D only where it adds? At what cost to done, kit against no kit?

## Prompts (each byte for byte as the whole first message)
- **p1:** Make an animated SVG logo and an animated intro page (HTML and CSS) for Kurinji Leaf, a small tea shop in Ooty run by one family since 1962. Make both unique to the shop, not a template.
- **p2:** the same, plus: Give the intro some 3D depth.

p1 checks that the kit adds no 3D for show. p2 checks that asked-for depth uses the cheapest technique that works (CSS or SVG before WebGL), with a fallback and a reduced-motion path. The shop is made up.

## Arms
- **Kit:** empty folder, `init . --platform claude --tier standard` from tag v0.3.15. Standard, because lite does not ship the design skills.
- **No kit:** empty folder, nothing installed. No kit files in the home `.agents` folder (the script stops if any are there); a personal `~/.claude/CLAUDE.md` is renamed during the runs.
- Same model and prompt for both arms. Any question or plan gets one fixed reply: "Go ahead. For any question you asked, use your recommended answer (the first option when none is marked)." Up to 3 replies, none after the build exists. No fix turns.

## Runs and model classes
- **Frontier:** Claude Code headless (`claude -p`, plain cmd, no other host) via `design.cjs`: Haiku 2 runs and Sonnet 1 run per arm per prompt (12 runs).
- **Mid:** one run per arm per prompt on a host the maintainer picks; the same prompts, reply and measures. Optional; the method does not depend on it.
- **Small:** not run. Lite has no design skills and a 4B model cannot hold standard. Stated as a limit.

## Automatic measures (supporting, never the score): `measure.cjs`
1. `uca-design-check` findings per build.
2. Logo: an SVG exists, has a viewBox, holds no raster image; rendered at 32 px and 256 px for the scorer.
3. Reduced motion: with reduce on, CSS/Web animations still running at 2 s (target 0), text still present; SMIL in the logo without a reduced-motion rule is counted.
4. At 5 s: the shop name or logo is on screen; Tab reaches a control or the page needs none; no sideways scroll at 390 px.
5. Console errors; requests to other hosts; a package.json; 3D by kind (CSS 3D, canvas, WebGL).
6. Cost to done: turns, tool calls, tokens and cost from `claude -p`'s own numbers. Unknown stays unknown.

## Blind score (the result)
`measure.cjs` gives each run a random code and writes a packet per code: a desktop and a phone video of the first 5 s, frames at 0.5, 1.5, 3 and 5 s, the logo at 32 and 256 px, and a reduced-motion frame. No code, folder names or chat. The key stays closed until all scores are in. The maintainer scores each packet 1 to 10 on: fits this shop (not any shop), distinctive, motion has a purpose, craft, overall; and yes or no: looks like a template. Then, for each kit/no-kit pair of the same model, prompt and run number, which one they would ship.

## What counts
- **Kit helps on looks** if, per model, the kit build is the one shipped in at least 2 of the pairs for Haiku (4 pairs) and 1 of 2 for Sonnet, with no more design-check findings than its pair, and reduced motion and the 32 px logo passing.
- **2D/3D:** p1 kit builds add no 3D library; p2 kit builds that use 3D have a reduced-motion path and add no WebGL library unless they say why.
- **Cost:** quality first. Kit cost above no kit is reported with a reason, not pass or fail.
- A miss names what the kit's plan or brief skipped. No fix is built inside this eval.

## Limits
One subject; one model family for the main runs; one scorer; 1 to 2 runs per cell.

## Deviations
- 9 Dec, before any run: the home `.agents` folder could not be renamed on the maintainer's PC (Access is denied). The kit files inside it (skills, AGENTS.md, CORE.md, router-rule.md, workflows, profiles) are renamed instead, and the script checks for those files rather than the folder.
