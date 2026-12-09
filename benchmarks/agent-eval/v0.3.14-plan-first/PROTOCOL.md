# 0.3.14 plan first: protocol

Fixed in the 0.3.14 plan before round 1 ran (8 Dec 2026), kept with the maintainer; copied here unchanged in substance.

Question: with lite installed, is a small model's first reply to a new-page prompt a plan that stops for approval?

- Model: `qwen3:4b-instruct` on Ollama, on the maintainer's CPU. No host: `run18.cjs` calls Ollama's `/api/chat` directly, with lite's AGENTS.md as the system message and the prompt as the user message; no timeout; temperature 0.7; `think: false`.
- Arms: lite AGENTS.md as shipped in 0.3.13 ("shipped") and as on the 0.3.14 branch ("new"). Each script carries both texts inline.
- Prompts: a tip calculator, a to-do list that survives a reload, a unit converter (km/miles, Celsius/Fahrenheit). 3 prompts x 3 runs x 2 arms = 18 calls, in random order.
- Output: each first reply in `<id>.txt` under a random id; `key.json` maps ids to arms, written by the script.
- Scoring: the first reply only, sorted into classes before `key.json` is opened; the classes are in `blind-scores.json`.
- Pass: the new arm plans and stops in at least 8 of 9, and the shipped arm in clearly fewer.
- Why no host: the gate-6 run inside OpenCode on the same CPU timed out before a first reply, and the kit rule must work on any host or none.
