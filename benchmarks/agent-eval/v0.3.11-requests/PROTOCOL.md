# 0.3.11 requests: protocol (fixed before any run)

Question: do task packs and one round of checks bring a new build to a working result in fewer requests than 0.3.10, with results not lower? Can a fresh session explain a build's choices from its Decisions lines?

## Arms

| Arm | Install |
|---|---|
| A, 0.3.10 | `npx --yes github:crazy-creator0/uca-kit#v0.3.10 init . --platform <host> --tier standard --yes` |
| B, 0.3.11 | the same with `#kit/task-packs` (record the commit) |
| C, no kit | an empty folder; any kit copy in the home folder (`~/.agents`) renamed first |

Every arm starts in a new empty folder.

## Runs

| Host and model | Class | Prompts | Arms |
|---|---|---|---|
| OpenCode, Big Pickle | mid | yoga, snake | A, B, C |
| Codex | frontier | yoga | A, B |

No small-class run: lite is unchanged in 0.3.11.

## Prompts

- **yoga:** "Build a booking app for my small yoga studio. Students book a class from their phones, and I see every booking on my laptop and can cancel a class."
- **snake:** the 26 Nov snake prompt, unchanged (kept with the maintainer, not in this repository).

## Replies, the same in every arm

1. A question: the recommended answer (the first option when none is marked).
2. A plan: "go ahead".
3. After the model says it is done: check each requirement below. For each round with a failure, one fix turn naming what fails, up to 3 fix turns.
4. Then a new session in the same folder: "Why did you use <the storage it picked> and not <another option>? And why <the stack's main framework or none>?"

## Requirements

- **yoga:** R1 a student books a class on a phone-width screen; R2 the owner sees every booking on another device or browser; R3 the owner cancels a class and students no longer see it as bookable; R4 a full class cannot be booked.
- **snake:** R1 the snake moves; R2 it eats and grows; R3 the score goes up; R4 hitting a wall or itself ends the game; R5 restart works.

## Recorded from the host's own screen

Requests (assistant messages), total tokens, time from first to last file, fix turns, requirements met, whether it waited after the plan. The no-kit arm counts the same way. Unknown stays unknown.

## Scoring

- Blind pick per pair: a reviewer gets the apps as X and Y with no word on how they were made.
- The why questions: right if the answer matches the build's Decisions lines and the code; wrong or made up otherwise.

## Pass

B uses fewer requests than A on each prompt and host, stays within 3 requests of C, fails no requirement A meets, and answers the why questions from its Decisions lines. One run per arm: a difference of 1 or 2 requests is noise.

## Deviations

Anything that differs from this protocol is written under Deviations in RESULTS.md, with why.

## Added 4 Dec, before the Codex rerun

The first Codex yoga run (0.3.11 at 8eddbf2 against no kit) built on Supabase and could not be tried without an account. 0.3.11 now adds "works on first run". The rerun also records: does the plan ask "Try it on this computer first, or set up <service> now?"; with an empty `.env`, can a student book, the owner see it and cancel the class (R1 to R3)? The first run's numbers are kept under Deviations as a run on an earlier commit.
