## Stack decision (new project or no existing stack)
Pick the stack that fits who uses it and where the data must be seen, then the simplest version of it; say why, what it costs, and what would make you switch.
- **Accounts, shared data, other users or more than one device:** a backend and database (`backend-api`, `database-engineering`); never data kept only in one browser. Works on first run: a hosted service (database, sign-in, payments) gets a local stand-in that really saves, used until its keys are in `.env`, so the main task works with no account; adding the keys switches it with no code change.
- **One person on one device, one file or a single page:** one HTML file, plain CSS with variables, vanilla JS, data in `localStorage`; no build step and nothing loaded from a network address that breaks offline.
- **Small interactive tool for one person, a few screens, no server:** Vite with vanilla JS (or Preact when there is real component reuse).
- **Several views sharing state, or a team will grow it:** Vite with React and a typed router; add state tools only when props and context stop being enough.
- **Mostly content, SEO, or many static pages:** Astro, or Next when it also needs server logic.
Also choose, each with a reason: styling (CSS variables first, a utility framework only if the project already uses one), icons (inline SVG), fonts (named files or a named provider), charts (hand-drawn SVG until real data volume needs a library), and how it is checked. Put the result in the plan block. If a project already exists, keep its stack.
