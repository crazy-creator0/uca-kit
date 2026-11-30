# 0.3.7 baseline: Power BI study page, by model class

Run by the maintainer on 30 November 2026, on v0.3.7 (`npx --yes github:crazy-creator0/uca-kit#v0.3.7`). Scored the same day. This is the baseline 0.3.8 is measured against; it is not a release gate for 0.3.7, which was tagged before these runs.

**Headline:** on a frontier model the kit's pages met more of the prompt (more of the material covered, one requirement the no-kit page failed), but the maintainer judged all four frontier pages shallow: nearly every quiz question was recall, although one prompt asked for understanding. On a small local model on CPU, the kit arm produced a one-topic skeleton after more than 7 hours, and the model did not write the file itself. The look was not changed by the kit's default-look step.

## Task and arms

- **Task:** turn the maintainer's Power BI study material into an offline learning page (topics, explanations, examples, quiz with reveal, progress saved, search, works on a phone, glass look with 3D edges). Two prompts, both in `prompts/`: `normal.txt` (short, beginner wording) and `detailed.txt` (a long specification, including "Use ONLY information available in powerbi-notes.md" and "Questions should test understanding, not just memorization").
- **Input:** `powerbi-notes.md`, the first part of the material (2,093 words, from "What is Power BI?" to the data-model best practices), extracted as text from the maintainer's 171-page PDF. The material is not in this repository.
- **Arms:** kit (v0.3.7, installed in the folder) and no kit (the folder holds only the input), same prompt and model.

| Class | Model and host | Kit tier | Prompts run |
|---|---|---|---|
| Frontier | Codex | standard | normal and detailed, both arms |
| Small local | qwen3:4b with a 32,768-token context, in Ollama, on OpenCode 2.3.2; CPU only, 16 GB RAM, about 1.8 tokens per second | lite | detailed, kit arm only |
| Mid | not run | | |

## How the pages were scored

Every page was opened from `file://` in headless Chrome and used with real clicks and typing: reveal and hide an answer, mark a topic done and reload, search a word and a nonsense word, reset, and a 390-pixel-wide window for sideways scrolling. Coverage is a sample of terms from the input, each confirmed present in the input first, searched in the page source (so a page that shows one topic at a time is not penalised). Quiz questions were extracted from each page and counted as recall ("What", "Where", "Which") or understanding (why, how, or a situation). The kit's design check (`scripts/uca-design-check.cjs`) ran on every page. The maintainer looked at all pages and gave the overall verdict.

## Results: frontier (Codex)

**Detailed prompt** (deviation: both arms read the 171-page PDF; see Deviations)

| | Kit | No kit |
|---|---|---|
| Topics | 20 | 12 |
| Input terms in the page (sample of 35) | 34 | 20 |
| Unclear notes shown as a question (required) | yes | no |
| Reveal and hide answer; mark done saved after reload; search with highlight and a no-results message; reset asks first; reduced motion respected | all pass | all pass |
| Sideways scroll at 390 px; console errors | none; none | none; none |
| Quiz questions; asking why, how or about a situation | 37; 3 | 27; 1 |
| Design check, possible template tells | 0 | 5 |

**Normal prompt** (input as planned)

| Requirement (the prompt's own list) | Kit | No kit |
|---|---|---|
| 1. Only the notes; unclear parts as a question | pass | pass |
| 2. Topics with an explanation and an example | pass (8) | pass (8) |
| 3. Menu showing the current topic | pass | pass |
| 4. 2 or 3 quiz questions, answers revealed by a click | pass (3 per topic) | pass (2 per topic) |
| 5. Progress saved after reopening | pass | pass |
| 6. Search across topics | pass | pass |
| 7. Phone and laptop, opens by double-click, offline | pass | **fail**: 746 px of sideways scroll at 390 px, text cut off |
| Input terms in the page source (sample of 24) | 22 | 21 |
| Quiz questions; asking why, how or about a situation | 18; 1 | 17; 1 |

**Maintainer's verdict, all four pages:** "both is worst, every thing is very just 2 mark question". The checks above confirm the features exist; they do not make the pages good for learning. On the detailed prompt both pages also opened with the same headline, word for word ("Build your Power BI confidence, one topic at a time."), and a near-identical layout, so the kit's 0.3.7 default-look step did not change the look; the design-check difference is the kit's own tool, which the kit arm ran, and is not counted as a look win.

## Results: small local (qwen3:4b, CPU)

Kit arm, detailed prompt.

- A reply to "hi" took 7 min 51 s. The run went on for more than 7 hours.
- The model printed code in the chat instead of writing a file. Asked once to save it with its file tool, it started planning again. The maintainer saved the first code it printed as `qwen.html`.
- That page: 6 topics listed, 1 written (about 120 words); one quiz question with four options and nothing to click; a mark-done function never connected to a button; a progress label reading "0/6%"; no search; no unclear-note question. No console errors, no sideways scroll, a dark frosted panel.
- The no-kit arm was not run, so whether the kit helped or hurt on this model is unknown.

## Cost

Not recorded. The Codex token totals, times and fix messages per run were not kept, and the qwen run was stopped by hand after more than 7 hours. "Cost to done" for this baseline is unknown; 0.3.8's rerun records it from each host's own numbers.

## Deviations

1. **Detailed, Codex:** `powerbi-notes.md` was not in either folder; both arms read the 171-page PDF instead. Fair between the two arms, not comparable with the normal-prompt or qwen runs.
2. **qwen, detailed:** a `resources` folder inside the run folder still held the PDF and a full text copy of the material (about 30,000 tokens, close to the model's whole context). Whether the model opened it is unknown.
3. **qwen:** the page was saved by the maintainer from the chat, not written by the model; one fix message was sent.
4. One run per arm and prompt, one model per class. Thin evidence; differences of a point or two are read as noise.

## What 0.3.8 does about it

- Requirements first, then quality by a criterion on three samples (merged before this file): aimed at the recall-only quizzes and the unwired controls.
- Material the user provides is read first, its gaps named, and enrichment offered once (merged): aimed at thin notes and at the two-files mix-up in deviation 2.
- Next: lite for slow models (plan once then build, a working file early, every control wired, a message when the model is too slow for the task), aimed at the qwen run.
- The rerun uses the same prompts and input, with cost recorded and the qwen no-kit arm if it can run overnight.

Numbers per page are in `results.json`.
