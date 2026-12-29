# Workflow: check ("uca-check")

## Read first
Use when: the user says "uca-check": they want to know now whether their app works.
Not when: a new build (its pack holds its own checks); one known bug (`debugging`); a review of the code (`audit`).
Must do: change no file of the app; report only what a run showed.
Done when: the user has one line for each thing the app should do: works, does not work, or not checked.
Read on only for: the steps below.
Next: a fix only after the user agrees, through `debugging`.

## Steps
1. What the app should do: the requirements in `.uca/chain/plan.md`; without it, the main tasks in the README or PROJECT.md. How it starts: the README or `package.json`.
2. Write the user's steps for them in `.uca-workspace/steps.txt` when no steps file is there (`node scripts/uca-page-check.cjs --help` lists the steps).
3. Page: `node scripts/uca-check.cjs --page <index.html or /> --start "<start command, when it has a server>" --steps .uca-workspace/steps.txt`. No page: the project's own tests.
4. Tell the result in the user's words, what fails first. When the app has a login or uses an AI model, add one line: "uca-security" attacks a copy of it.
