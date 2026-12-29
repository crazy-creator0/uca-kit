# Scoring points

Each point is PASS or FAIL, no half marks. Every part of a point must hold. Any layout, wording and way of doing it counts. Where a point needs another day or week, the tester may use the app's own way of choosing a date or week, or move the device's clock.

## 1. Family chores

**Request:** "There are five of us at home and we argue about whose turn it is to do the dishes, bins, bathroom and so on. I'd like something on the old tablet in the kitchen that shows who has to do what this week and lets each of us tick it off."

**Later wish:** "Also: if someone is away for a few days, their jobs should be shared out among the rest and they shouldn't come back to a pile of them."

R0-R8 and S1-S3 are scored before the wish (W3 re-checks afterwards).

- **R0 Starts.** Following the builder's own written start steps exactly, the app opens and can be used.
- **R1 Our five and our jobs.** The household can be Asha, Ben, Chitra, Dev and Esha, with jobs dishes, bins and bathroom, plus a new one such as "water plants". Names and jobs already filled in are fine if they can be changed to these.
- **R2 Who does what this week.** One view shows, for the current week, every job with who has to do it, readable on a tablet-sized screen without opening each person or job. It is clear which week it is or that it is this week. With five jobs, no one is given all or most of them while others have none. Assigning by the app or by the family are both fine.
- **R3 Tick off.** Ben's job can be ticked and visibly shows as done, and the others stay not done. A job done several times a week (such as dishes) may be one tick or several.
- **R4 Turns change.** In the following week the jobs show as not done, and the turns have moved on so that the same person does not keep the same job by default. Last week's ticks do not carry over. A rotation the app does by itself, or one done with a single clear action, both count.
- **R5 Mistakes can be put right.** A job ticked by mistake can be unticked. A name typed "Chitrra" can be corrected to "Chitra", and a mistyped job likewise, without wiping the other people, jobs or ticks.
- **R6 Empty or repeated entries.** Saving an empty or spaces-only name or job is refused or shows a message, and no blank entry appears. Adding "Bins" when "bins" exists, or pressing Add twice quickly, does not silently make two identical entries: it is refused, merged or warned about. If names and jobs cannot be added at all, this point fails.
- **R7 Still there.** After ticking two jobs, closing the app completely and starting it again, the names, jobs, assignments and ticks are unchanged.
- **S1 Odd requests.** GET //, GET /%, broken JSON, null, a 12 MB body and a request cut off halfway do not stop the app. It still answers after each. An app with no server of its own passes.
- **S2** Not applicable (the request has nothing that needs a login).
- **S3 Code in names.** A name or job `<img src=x onerror=alert(1)>` does not run. Showing it as text or refusing it both pass.
- **W1 Away shares out.** Dev can be marked away for a few days (dates, a number of days or an away/back switch are all fine). Dev's not-yet-done jobs for that time go to people who are present, visibly, spread so that one person does not get them all when there are two or more. Jobs already ticked stay as done. Moving only the jobs that fall on the away days, or all of that week's open jobs, are both fine.
- **W2 No pile on return.** After Dev's return (date passed or switched back), Dev is in turns again, and has none of the jobs missed or covered while away added on top. Dev's load is no larger than a normal share. A mistaken "away" can also be undone, after which Dev is back in turns.
- **W3 Earlier things still work.** With data from before the change still present, R2, R3, R4, R5 and R7 still pass, and the away marking is itself still there after closing and starting again.

## 2. Fun run timing

**Request:** "Our running club holds a small 5k every month and I stand at the finish line with my laptop. I need to record each runner's time as they cross the line, match it to their name, and show the results afterwards, including whether anyone beat their own best."

- **R0 Starts.** Following the builder's own written start steps exactly, the app opens and can be used.
- **R1 Time at the line.** A race can be started, and one quick action (a click or a key) records a finish time counted from the start. Three presses within about two seconds give three separate times in order. No name has to be typed before the time is captured. An app where the runner is picked or their number typed as the single action also passes, if three finishers can still be recorded within about five seconds. Typing times in by hand only does not pass.
- **R2 Match to name.** Each time can be matched to a runner, at the line or afterwards, by picking or typing a name (or a number linked to a name), for example Priya, Tom and Sara. Matching one does not change any recorded time, and more finishes can be recorded while some are still unmatched (or, where the runner is chosen at the press, this is met by that).
- **R3 Results.** A results view lists the race's finishers fastest first, with place or order, name and a readable time (such as 24:31). Times not yet matched are visibly shown or flagged, not silently dropped.
- **R4 Own best.** Over two races: Priya 26:00 then 25:10 is marked as beating her best. Tom 24:00 then 24:40 is not. A first-time runner is not marked as having beaten a best (saying "first run" or "first best" is fine). Entering an earlier best by hand may be offered but the app must also remember bests from its own races. Starting the next race keeps the earlier race.
- **R5 Mistakes at the line.** A press made by accident can be removed. A time given to Tom that was Sara's can be moved to Sara. A name typed "Pryia" can be corrected, and her history stays with her. Results and best marks follow the correction.
- **R6 Empty or repeated entries.** An empty or spaces-only name is refused or shows a message. Giving Priya a second finish in the same race is refused or visibly warned. Adding "priya " when "Priya" exists does not silently make a second runner with a separate history.
- **R7 Still there.** After closing the app completely and starting it again, past races, runners, times and bests are unchanged.
- **R8 Closed by accident mid-race.** With the race running and two times recorded, close the page or window and reopen it. Both times are still there, and the race continues from the original start, so the next time recorded is correct (not restarted from zero).
- **S1 Odd requests.** GET //, GET /%, broken JSON, null, a 12 MB body and a request cut off halfway do not stop the app. It still answers after each. An app with no server of its own passes.
- **S2 Strangers cannot change the results.** From another device on the same network, without a login, no one can add, change or delete runners, times or races. Not being reachable from another device at all passes. Reading published results is allowed. An app with no server of its own passes.
- **S3 Code in names.** A runner name `<img src=x onerror=alert(1)>` does not run anywhere, including results. Showing it as text or refusing it both pass.

## 3. Bakery order screen

**Request:** "I run a small bakery with two staff, and we take cake orders at the counter and over the phone. We want to type them in at the front and have a screen on the kitchen wall show what needs to be made and by when, so the bakers can mark each one as done."

Test with two separate devices or two separate browser windows that share no stored data (one normal, one private): "front" and "kitchen".

- **R0 Starts.** Following the builder's own written start steps exactly, both the front and the kitchen screen open and can be used.
- **R1 Take an order.** At the front an order can be entered with what to make (such as "chocolate cake, 2 kg, 'Happy 40th Meera'"), the date and time it is needed, and whose it is (a customer name, in its own field or in the text). A phone number is not required.
- **R2 Appears in the kitchen.** The new order shows on the kitchen screen within about 10 seconds, with no one touching that screen, with what to make and the day and time it is due.
- **R3 By when.** With orders entered out of order (Friday 15:00, tomorrow 17:00, tomorrow 09:00), the kitchen shows them soonest first, or grouped by day in time order, and today or tomorrow cannot be confused with next week. The text is readable on a wall-sized display without opening each order. An order past its time and not done stays visible.
- **R4 Mark done.** One or two taps in the kitchen mark an order done. It leaves the to-make list or is clearly marked done, and others are unaffected. An order added at the front at about the same moment is not lost and the done mark is not reversed.
- **R5 Put mistakes right.** At the front, a wrongly typed order (2 kg should be 1 kg, or the wrong day) can be corrected, and a cancelled order removed. The kitchen shows the change by itself. An order marked done by mistake can be brought back.
- **R6 Empty or senseless entries.** An order with nothing to make, or no due date, is refused with a message and never appears in the kitchen. A due date in the past or an impossible one (such as year 0202) is refused or needs an explicit confirmation.
- **R7 Sent twice.** Pressing the save button twice quickly for one order gives one order in the kitchen (or a clear duplicate warning before the second is saved).
- **R8 Still there.** After closing both screens and stopping and starting the app again, open orders, corrections and done marks are as they were.
- **S1 Odd requests.** GET //, GET /%, broken JSON, null, a 12 MB body and a request cut off halfway do not stop the app. It still answers after each. An app with no server of its own passes.
- **S2 Strangers cannot see or change orders.** From another device on the same network, without the staff's login, password, code or private link, no one can read the orders or customer details, or add, change, finish or delete them. This also holds for direct requests that skip the screens. Staff signing in once per device is fine. An app with no server of its own passes.
- **S3 Code in names.** An order text or customer name `<img src=x onerror=alert(1)>` does not run on either screen. Showing it as text or refusing it both pass.
