# Pack: Brand piece
Every section this task reads, in order; do not open them again, or any other skill, profile or workflow file.

## Brand piece
For a logo, intro, banner, splash or short animation: something to look at, with nothing to use, save or share. A piece inside a larger app follows that app's pack.

1. **Plan block, before any code:** the goal in the user's words; your idea in one line, from `node scripts/uca-look.cjs --kind scene --name "<name>" --things "<thing> #hex, ..."` (3 or 4 real things from the subject, not the obvious symbol): show its three looks and the preview path, the user picks, no pick is look 1, and `--pick <n> --out <folder>` writes `look.css` and fonts and prints a starting scene to redraw with the real things; the files (SVG, HTML and CSS, no build step); how you will check it. End with "Is this plan OK?" and stop.
2. **Build only what was asked:** no extra sections, story or contact block, and no placeholder for a fact nobody gave. The last frame is the product and must look finished on its own. The scene fills the whole frame at every width, never a small mark on a plain ground. Fonts from the look; download nothing.
3. **Motion:** one idea carried through (it draws, reveals or turns), not every element moving; done in 5 seconds; a skip or the end state reachable by keyboard; with `prefers-reduced-motion`, the finished last frame at once. The logo still reads at 32 px.
4. **See, then fix once:** a steps file in `.uca-workspace/` with `frame 500`, `frame 1500`, `frame 3000`, `frame 5000`, `motion reduce`, `frame 500`; run `node scripts/uca-page-check.cjs <page> --steps <file>`. Look at the frames if you can read images, else say "read, not looked"; name the weakest frame, fix that one thing, run once more. No browser script of your own.
5. **Closing message, 150 words or less:** Changed; Checks, one line each (frames looked or read, reduced motion, the logo at 32 px); Still unknown. No README, readiness run or scorecard.
