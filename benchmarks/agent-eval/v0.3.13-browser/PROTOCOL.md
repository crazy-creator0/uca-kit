# 0.3.13 browser fallback: protocol (fixed before any run)

Question: on a computer with Chrome or Edge and no Playwright, does the page check run the steps, and does a new build then need fewer requests than on 0.3.12?

## Part 1: sandbox (Linux, Chrome and Playwright both installed)

`node --test tests/page-check.test.cjs`: the game page and a two-device booking site (a booking, the owner's view, a prompt answer, a confirm, Playwright's `text=` and `:has-text()` selectors, Tab and Shift+Tab, one planted missing element) run once with Playwright and once with it hidden (`UCA_PAGE_CHECK_NO_PLAYWRIGHT=1`). Pass: the same pass and fail lines in both, apart from the browser's name and the wording of a timeout. Also run once with Playwright not on the module path at all.

## Part 2: smoke run on the maintainer's computer (Windows, no Playwright), about 1 minute

In a new empty folder, after `npx --yes github:crazy-creator0/uca-kit#kit/0.3.13 init . --platform opencode --tier standard --yes`, write a page with one button and a steps file that clicks it, then run `node scripts/uca-page-check.cjs page.html --steps steps.txt`. Pass: the first line names an installed browser ("installed Edge" or "installed Chrome"), the steps run, and the run ends with PASSED.

## Part 3: one build on the maintainer's computer

| Arm | Host and model | Install |
|---|---|---|
| Kit, 0.3.13 | OpenCode, Big Pickle | `#kit/0.3.13` as above (record the commit) |
| No kit | not rerun | the 0.3.12 no-kit figures (98 assistant messages, 80,852 tokens, 41 min) are reused: nothing in the no-kit arm changed. Marked as reused. |

Prompt, replies and requirements: the yoga prompt, replies and R0 to R4 of `../v0.3.12-sandbox/PROTOCOL.md`, unchanged. Counts from OpenCode's session screen (assistant messages, user messages, total tokens, cache read, time). The app is tested blind in a browser with the same tester prompt as 0.3.12.

Also recorded: whether the page check ran in a browser (its first line), and whether the model wrote its own browser script anyway.

## Pass rule

- Part 1 and Part 2 pass.
- The kit build meets R0 to R4, and its assistant messages are below 51 (0.3.12's kit run).
- If either fails, the release does not ship the fallback (rollback in the CHANGELOG).

## Limits

One run per arm, so a few requests either way is noise. Windows is tried on one computer only. Firefox and Safari are not covered.
