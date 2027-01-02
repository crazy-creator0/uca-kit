# Workflow: security ("uca-security")

## Read first
Use when: "uca-security": the user wants the app they built attacked and its holes closed.
Not when: a normal build (its finish runs `scripts/uca-attack.cjs` by itself); a read-only review (`audit`); a live site, or an app that is not the user's.
Must do: attack only the copy that the script makes; count only what `judge` counts; change the real app only with `land`; ask the user before a big fix.
Done when: `judge` says "Clean", the fix is landed or declined, and the user has a short result that names what is still open or was not tried.
Stop here if: the user only asked what it does.
Read on only for: the whole file; each part when its turn comes.
Next: after "land", the project's own tests on the real app, through `testing-and-code-review`.

## Parts
- Red, finding the ways in: `.agents/workflows/security/red.md`
- Red, when the app uses an AI model: `.agents/workflows/security/red-ai.md`

## Limits (always)
- Only this project, on this computer, in the copy. No other address, no live site, no real data of people, no real AI model.
- Never open `.env`, never print a secret value: name the file and line.
- Never say "secure" or "unhackable". Nothing found means nothing of this list got in.

## Steps
1. **Begin.** `node scripts/uca-security.cjs begin --start "<PORT=... start command>" --page / --steps <steps file>`: the script attacks first. The steps file is the normal use, as for `uca-page-check`. A larger app that had a fight before: add `--changed`, and only what is new gets attacked. "Not run": say why and stop.
2. **Red turn.** Read `red.md`, and `red-ai.md` when the app uses an AI model. Write the proofs, run `judge`, repair or drop what is "not counted".
3. **Blue turn.** Work only in `.uca-workspace/security/blue`, from the code and `result.json`. Close each OPEN at its cause, with the smallest change that also closes the same hole at other addresses. Keep every feature, every format and every old account. In an AI app a sentence in the prompt closes nothing: check on the server whose data it is, let the user confirm what changes something, keep secrets out of the prompt, show answers as text, set limits. Never edit a proof to pass it. `judge`, at most 4 times.
4. **The grumpy tester**, when `judge` says BIG FIX. He does not believe that nothing broke. Compare the app with blue's copy line by line and ask who loses something: old accounts, saved data, the last free place, the largest and smallest value, the owner's work, a format or button that is gone. Each complaint is a proof file `tester-<name>.cjs` with `what` and `use`, and `before` for old accounts and data. `judge`: BROKE means he is right, and blue mends it. Only what the hole itself was made of may stay. With the max profile, on a host that can start agents, he is a fresh agent that gets this step and the script's first lines; otherwise a turn of its own.
5. **Ask, then land.** A big fix: one short question to the user: what it closes, what changes for the people who use the app, a smaller way if there is one. Then `land --agreed "<their words>"`; a small fix lands without. `undo` puts the old files back.
6. **Tell the user, short:** what was found, what is closed, what is still open and what was not tried. No points, no fight. One line: the record is in `.uca-workspace/security/`. Clear that folder only when the user agrees.

After 4 judges without "Clean": stop, leave the app as it is, and name each open hole with its risk.
