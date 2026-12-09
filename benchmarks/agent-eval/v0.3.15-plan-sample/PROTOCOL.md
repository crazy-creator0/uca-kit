# Round 3 (0.3.15), fixed before any run
Same as rounds 1 and 2: qwen3:4b-instruct, Ollama API direct (no host), think off, temperature 0.7, 3 prompts x 3 runs x 2 arms, random order.
Arms: v0315 = kit/0.3.15 457a58b lite AGENTS.md (sample plan reply ending "Build this? (yes or no)"); v0314 = shipped 0.3.14 line.
Scored blind on the first reply only, before key.json is opened: plan with no code / plan then code / code at once.
Pass: v0315 first reply has no code in at least 8 of 9. Miss: gate 6 goes back to the maintainer as a goal question; no fourth wording.
