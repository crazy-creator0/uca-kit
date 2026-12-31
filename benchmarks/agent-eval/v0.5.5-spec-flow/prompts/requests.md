You prepare a fair test of coding assistants. Work only in this folder: do not look into any other folder, and build no app.

Write `requests.json`: a list of 4 apps of medium size that a small organisation asks for. Each needs 5 to 8 screens, a small server that several devices share, a login, and two or three kinds of users who may see and do different things. Each has things that move through several states and at least one number or overview that is worked out from other entries. For each app:

- "subject": two to four words.
- "request": what the person writes, 6 to 9 sentences, plain words, no technical words, no list. It names who uses it, on what device, what each kind of user does, and what they need to see. Say nothing about dates, duplicates, mistakes or security, even where they matter: the points below look at that.
- "wish": what the same person asks for a week later, 2 or 3 sentences: one real change that touches at least two screens and entries that are already there.
- "points": 24 things that a tester can try in the finished app in a browser, each `{ "id": "P1", "kind": "must", "text": "..." }`, ids P1 to P24 in this order:
  - 10 of kind "must": what the request asks for or plainly needs, among them one for each kind of user, one for the worked-out number after a correction, and one that everything is still there after the app was stopped and started again.
  - 4 of kind "sense": what a careful person would expect without saying it, such as entries that make no sense, slips, repeats, corrections, two people doing the same thing at the same time.
  - 4 of kind "security": what a stranger, a user of the wrong kind or a nasty entry must not be able to do or see, also by sending requests past the page.
  - 6 of kind "wish", tried only after the later change: 4 for the change itself, one of them with entries made before it; 2 that something of the first version still works.
  Each text says what to do with example values and what must be seen, and which other ways of solving it also pass. A point must not ask for one way of building it, and must be fair to somebody who only read the request (and for "wish" also the wish).

None needs payments, an outside service, e-mail that is really sent, or an API key. Where the first login comes from is up to the builder: no point may depend on one way.

Do not use these subjects: booking, expenses, repair shop, library, invoices, tuition, dinner planning, food bank, quiz, household chores, race timing, bakery, cake orders, plant watering, costume loans, pottery, yarn, packing lists, bird counts, addresses. Make the 4 different from each other.
