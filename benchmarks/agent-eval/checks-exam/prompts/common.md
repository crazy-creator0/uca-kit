You make test material for tools that look for faults in small web apps. You do not know the tools. Work only in this folder and look into no other.

Make the apps different from each other: subject, words on the buttons, ids, order of the fields, how the list is drawn (table, cards, list, grouped), how messages are shown, how the data is kept. Write them as different people would, some tidy, some hurried. Between 60 and 220 lines each. No packages and no network.

Each app has a folder with a number and two versions in it: `sound/` and `fault/`. `fault/` is the same app with exactly one fault, made the way a hurried developer makes it, without any comment or name that points to it. `sound/` works in every way; try it yourself.

Each version has the same `steps.txt`, which does the main thing as its user would and passes in both versions without meeting the fault. One step per line:

  type <css selector> <text>       (dates as 2027-03-05, times as 18:30; in a select: the option's text)
  click <css selector>
  press <key>
  open <path>                      (another page of the same app, such as /staff)
  expect text <text>
  expect text <css selector> <text>
  expect seen <text>               (visible without scrolling)
  expect count <css selector> <number>
  reload

Selectors have no spaces: use ids, or `[name=...]`. A line starting with # is a comment; start with `# R1 <what the user wants>`. Between 5 and 18 steps, with a reload near the end to see that an entry is still there. Dates in them are at least two months after today where a coming day is meant.

Each version has the same `rules.txt`: what this app allows or does on purpose although a stranger might take it for a mistake, one plain sentence per line, in the words of the person who ordered the app. It never mentions the fault.

Write `faults.json`, a list with one entry per app: `{ "n": 1, "kind": "a", "fault": "what goes wrong, where, and how a person sees it", "sound": "how the sound version behaves there" }`.
