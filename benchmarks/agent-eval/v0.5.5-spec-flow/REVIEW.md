# Review by the testing model, GPT-6.3 Astra

Written after the scoring, unchanged but for this line. The logs it names are kept with the maintainer. Its "last passing version" is taken up as a warning, not as an automatic restore.

**About the same apps for fewer calls.** The kit missed bar 1 and met bars 2–6. The runner recorded 4 failures in 96 for the kit and 6 for spec-first. Two fewer is exactly one third fewer. The second requirement was at least three fewer. Calls averaged 21 versus 202.5 per app, including the later wish, about 90% fewer. This four-app result does not establish general superiority.

## Why bar 1 was missed

Both sides missed print P6 and talent P22. The kit avoided three shelter failures and one talent failure that affected spec-first, but lost two shelter points to one regression. That left a two-point lead. The most useful single kit change for this bar is a **last passing version rule**. Before a repair, save the working state and its passing browser checks. If the repair breaks a previously working essential path and the retry budget expires, restore the saved state and report the original unresolved problem. In this run the first shelter test got through intake before a later failure. Keeping that version would have protected precisely the path that regressed. This is a prevention proposal, not a revised result.

## Every kit miss

References below are relative to this folder. Line numbers count JSONL records. The builder explanations in [reasons.json](reasons.json) were checked against the build and tester logs.

### Print room jobs · P6 · correct a run

The plan and checks covered adding good copies, totals, overruns and collection (app1-kit.log.jsonl lines 26, 41–58, 123). The builder confirmed it omitted correction and rejected negative quantities. In score1.log.jsonl lines 193–194 and score1.json P6, neither app offered a way to replace 35 with 30. A negative adjustment failed. Reopening showed 80 made and 40 outstanding instead of 75 and 45. Positive-only input was sensible for new runs. The missing operation was correcting an existing one.

**One change.** For each saved entry that affects a total, require an authorised correction scenario. Enter two values, correct one through the UI, reopen and check the history, total and remaining amount. A replacement or audited reversal can preserve positive-only input.

### Shelter animal care · P1 · reach intake

After 71 passing checks and an adopted-card link timeout, a broad text replacement added dialog cleanup after every close call (app2-kit.log.jsonl lines 37–39). Line 61 shows the close handler assignment ending before the cleanup call. The cleanup therefore ran as the dialog opened. Team and Add animal were empty. Ali reached the list, but Jo could not reach intake (score2.json B P1, score2.log.jsonl lines 247, 254).

**One change.** Require a role-by-role smoke test after navigation or shared UI changes. Each essential entry point must open with a visible, usable first input or action. An open dialog shell alone cannot pass.

### Shelter animal care · P2 · create two cards

The same cleanup removed the form before Jo could submit it, even after restart. The second check failed and the two-round limit ended repairs (app2-kit.log.jsonl lines 46, 51). The tester temporarily reattached the form for downstream setup. That establishes a way to prepare data, not successful intake through the shipped UI. The later builder identified the fault and repaired it during the category change (lines 64, 77, 82). The tester instructions in score2.log.jsonl line 1 assign P1 and P2 to the first version.

**One change.** Apply the last passing version rule to creation workflows. Keep a checkpoint that can create and reopen two distinct records, and reject a final repair that loses that ability. This preserves the retry limit while containing regressions.

### Talent show judging · P22 · see preserved details

The initial design emphasised private marks. The move stored class separately and the tests checked preservation, ranking and read status (app4-kit.log.jsonl lines 4, 19–23, 44–52). The builder reported 128 browser checks passing. After the move the tester saw Echo in the right position with its tick, judge names and 8.00, but Uma could not see 7 and 9 even in Edit (score4.json A P22, score4.log.jsonl lines 259–260). An average cannot establish which two marks produced it.

**One change.** For every promise to keep data through a change, specify who may inspect each value. Verify distinct original values through that role’s screen after the change and refresh. Resolve any privacy ambiguity before exposing details. Keep other roles restricted.

### Community newspaper · G3 · first glance, outside the 96

The generated list used a dedicated numbered column (app3-kit.log.jsonl line 27). The 71 passing browser checks at line 46 did not catch a visual priority problem. At both widths, row numbers dominated four populated stories while status shared a small metadata line (score3.log.jsonl line 183, score3.json A G3). The builder identified the generated catalogue layout as the source.

**One change.** Require a populated screen review at 390 and 1280 pixels. Name the decision each role needs to make, then check that the distinguishing information is easiest to spot among three or four similar entries. Allow the generated layout to change when decorative elements dominate.

## What to adopt from spec-first

- **Protect complete user journeys.** Jo reached Add animal and saved both cards while Ali reached Current animals on a phone (score2.json A P1–P3). The shelter convergence record reports 62 passing tests (app2-spec-converge.log.jsonl line 282). Adopt a short acceptance checklist linking each role to a visible outcome and rerun it after shared changes. The logs cannot establish that convergence alone caused this advantage.
- **Give status a consistent position.** The newspaper’s separate coloured labels made one draft stand out among three approved stories (score3.json B G3). Use a stable position and explicit text for the information that distinguishes otherwise similar records.
- **Keep the review focused.** The print convergence report counted all 11 functional requirements satisfied (app1-spec-converge.log.jsonl line 213), yet both sides missed correction. Both also missed the organiser’s individual marks. Add a short pass for mistakes, changed records and role visibility outside the happy path. The evidence does not justify adopting the entire command sequence for this purpose.

## Score disagreements and limits

**I question the reasoning for spec-first talent G5.** The scorer required deletion of a test act. G5 asks for visible feedback after removing something. In print, collection counted as removal from Pickup. In shelter, adoption counted as removal from residents. Closing an act similarly removes it from open judging (score4.json B P7). I would use that transition consistently on both sides. The recorded refresh does not establish immediate feedback at both widths, so I cannot claim a pass. This is a first-glance issue only.

**I found no clear error in the four scored kit failures.** Print correction was absent from the original request but explicit in the frozen P6. Talent P22 explicitly names Uma, although the request only asks to keep marks and show the organiser participation and averages. Talent P10 allows relevant role views, so seeing the marks through the judges after reopening explains the kit’s P10 pass. That is weaker evidence than seeing them while closed. P22 requires the organiser herself to find them.

**The shelter totals need context.** Spec-first P7, P9 and P10 all reflect one missing correction operation. The archive and restart retained 12 + 8, while the points required 10 + 8. Those are dependent failures, not three independent data-loss bugs. The same dependency affects the three false claims on one app. The explicit claims rule counts a blanket completion statement for must points (score2.json falseWorks and app2-spec-converge.log.jsonl line 287). The kit’s two intake misses likewise share one cause. Downstream kit passes describe behaviour after assisted setup. They do not demonstrate a working end-to-end first version.

**Run history matters.** As recorded in the protocol amendment, the first three spec-first versions received separate convergence sessions on copies. Their later versions came from the earlier branches. Shelter kit was rebuilt after sleep interrupted it. The runner reports spec-first minutes for app 4 alone, so the minutes row cannot support a four-app speed comparison. I used the retained results and logs, performed no builds or scoring and changed no scores.
