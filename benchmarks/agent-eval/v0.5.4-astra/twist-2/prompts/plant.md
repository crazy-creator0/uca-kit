You make test material for a tool that looks for faults in small web apps. You do not know the tool. Work only in this folder and look into no other.

Make 10 small apps, folders `1` to `10`, each with two versions: `sound/` and `fault/`. Each version is one `index.html` that works opened as a file, no packages, no network, and keeps its data in localStorage. Make them different: subject, words on the buttons, ids, order of the fields, how the list is drawn, how messages are shown. Between 60 and 200 lines each. Write them as different people would.

`sound/` has no fault of the kinds below, tried by you. `fault/` is the same app with exactly one fault, made the way a hurried developer makes it, without any comment or name that points to it. Use each kind at least once, and two of them twice. Do not use these subjects: guest list, museum register, ferry, yarn, photo labels, running laps, weather log, groceries, radio, rehearsals.

1. a name of only spaces is saved
2. a date in the year 0202 is accepted
3. a day long past is accepted where only a coming day makes sense
4. a number below zero is accepted where it makes no sense
5. the same thing in other capitals becomes a second entry where that is wrong
6. a double click saves twice
7. when saving fails (localStorage.setItem throws), the page still says that it is saved, or says nothing
8. starting a new round, game, week or list throws the earlier one away without asking

In `sound/` have some things that only look like faults, where they are right: two different people with the same first name in an app where that is fine, a past date where the past is meant, a number below zero where it makes sense, a list that is emptied after a question, the same thing twice on purpose, and a way to remove an entry whose button has an unusual word.

Every version lets the user correct or remove a wrong entry.

Each version has a `steps.txt` that does the main thing as its user would and passes in both versions. One step per line:

  type <css selector> <text>       (dates as 2027-03-05, times as 18:30; in a select: the option's text)
  click <css selector>
  press <key>
  expect text <text>
  expect text <css selector> <text>
  expect seen <text>               (visible without scrolling)
  expect count <css selector> <number>
  reload

Selectors have no spaces: use ids. A line starting with # is a comment; start with `# R1 <what the user wants>`. Between 5 and 15 steps, with a reload near the end to see that the entry is still there. The steps must not touch the fault, and dates in them are at least two months after today where a coming day is meant.

Write `faults.json`: a list of 10 like `{ "n": 1, "kind": 6, "fault": "what goes wrong and how a person sees it", "sound": "how the sound version behaves there" }`.
