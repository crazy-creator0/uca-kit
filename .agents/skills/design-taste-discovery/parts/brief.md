## Step 3 — commit to a design brief
Before any code, write these down in a few lines. Every line must be a concrete choice, not an adjective ("modern" and "clean" are not choices):
- **Job:** what the user does here, and the one main action.
- **Direction:** the user's brand, reference or design system when there is one. Else run `node scripts/uca-look.cjs --name "<product>" --things "<thing> #hex, ..." --rows "<title>, <when or how much>; ..."`: 3 or 4 real things people there touch, wear, eat or stand on, each with its color, not the subject's obvious symbol; the rows are real content; `--kind tool` for a game, timer or other one-board tool; `--mood bold` only for a loud subject such as a party. It gives three looks and a preview; the user picks, and with no pick it is look 1. `--pick <n> --out <page folder>` writes `look.css` and its fonts and prints the starting markup. Then add one **signature** element taken from the domain, and one deliberate **departure** from the usual page for this kind of product.
- **Type:** the typefaces of the picked look, a size scale, and the weights used.
- **Color:** the hex values in `look.css`; no other color.
- **Space and shape:** a spacing step, one corner radius, border or shadow rule.
- **Layout:** what leads the screen, what sits beside it, and why that order suits the job.
- **Stack:** the existing one first; for a new project, the `frontend-engineering` "Stack decision". A new dependency needs its trade-off stated.

Show the brief and ask for approval for a substantial new UI or a new dependency; if the user says to decide, state your assumptions and proceed.
