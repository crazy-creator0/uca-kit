# Design of the website

Made with `.agents/skills/design-taste-discovery`. The maintainer asked for the kit's own skill and can still pick another of the three looks.

- **Job:** on the first page, see what the kit does and copy one command. On "How to use", find what to say or run for the job at hand.
- **Direction:** `node scripts/uca-look.cjs --name "UCA Kit" --things "job tag on a repair #f2b91d, stamp pad ink #2f45a8, steel ruler #8c9aa3, chalk line on the floor #d9e7ef" --task find --seed 853094`, look 3.
- **Type:** Anybody 750 and 650 at 112% width for titles; Familjen Grotesk 400 and 600, 18px, for text; the system monospace for commands. Titles 54px and 32px at 1280px.
- **Color:** #f7f7f5 ground, #fefdfb surface, #241c08 ink, #6b6250 quiet, #e2dac9 lines, #edb40f tag with #1e1400 on it, #0377a9 links and your own words, #2c7f44 "no tokens". No other color.
- **Space:** steps of 8px, 72px between sections, one corner radius of 10px, 1px lines, no shadows.
- **Layout:** first page: the claim and the command, the real run as a video beside them, then the talk. "How to use": the search at the side stays, the jobs beside it get fewer with every letter.
- **Stack:** plain HTML and CSS, a few lines of script; the pages work without it.
- **Signature:** the job tag with its punched hole. It holds the closing list of a real run, "not tested" included.
- **Departure:** the results table shows where the kit lost, and the search finds jobs and not command names.
