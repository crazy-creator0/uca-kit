# 0.3.15 gate 4: Claude Haiku requests, kit against no kit

Bar (v0.4 gate 4): kit requests at most the no-kit mean plus 3, R0 to R4 met, no check dropped.
Method: `gate4.cjs` (this folder), run on the maintainer's Windows PC with Claude Code's headless mode (`claude -p --model haiku`), the yoga prompt from `../v0.3.12-sandbox/PROTOCOL.md`, the kit installed with `--platform claude --tier standard`, "go ahead" with recommended answers sent by the script, no fix turns. Run folders kept with the maintainer; local paths removed from the JSON.

## Round 1 (kit/0.3.15 at 97067d4)

| Run | Turns | Tool calls | Bash | Write | Edit | User messages | Cost (USD) | Minutes |
|---|---|---|---|---|---|---|---|---|
| no kit 1 | 22 | 21 | 6 | 12 | 3 | 1 | 0.03 | 2.7 |
| no kit 2 | 19 | 18 | 4 (+1 PowerShell) | 11 | 2 | 1 | 0.04 | 3.0 |
| kit 1 | 44 | 42 | 22 (+3 PowerShell) | 11 | 2 | 2 | 0.12 | 6.8 |
| kit 2 | 28 | 26 | 11 | 11 | 2 | 2 | 0.06 | 4.7 |

Kit mean 34 tool calls against a bar of 22.5: fail. Writes are the same in both arms; the gap is Bash.
Where the kit's extra calls went: kit 1's page check failed "expect text Booked:" on a working page, because an expect line read the page once, before the booking reply arrived; after two rounds the model re-checked with its own Edge script (about 8 calls). Kit 2 read `--help` of both scripts, fixed its steps file twice, and ran readiness on its own. The kit arms waited for "go ahead" (one more user message), as designed.

Changes made after round 1: expect lines look again for up to 3 s; the new-app pack lists the steps-file lines instead of pointing to `--help`; uca-check's two-round stop also says not to re-check with a script of your own.
