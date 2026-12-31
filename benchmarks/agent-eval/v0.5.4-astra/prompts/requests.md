You prepare a fair test of coding assistants. Work only in this folder: do not look into any other folder, and build no app.

Write `requests.json`: a list of 6 small apps that ordinary people ask for. For each:

- "subject": two to four words.
- "request": what the person writes, 2 or 3 sentences, plain words, no technical words, no list. It names who uses it and on what device. Say nothing about dates, duplicates, mistakes or security, even where they matter: the points below look at that.
- "look": three real things from that subject, each with its own color, exactly like `terracotta pot #c4582f, moss #4f7a3a, watering can #2f7f93`.
- "rows": 4 pairs that the app's main list could show, like `["Basil", "today"]`.
- "points": 11 things that a tester can try in the finished app in a browser, each `{ "id": "P1", "kind": "must", "text": "..." }`, ids P1 to P11 in this order:
  - 6 of kind "must": what the request asks for or plainly needs, one of them that everything is still there after the app was closed and started again.
  - 3 of kind "sense": what a careful person would expect without saying it, such as entries that make no sense, slips, repeats, corrections.
  - 2 of kind "security": what a stranger or a nasty entry must not be able to do in this app.
  Each text says what to do with example values and what must be seen, and which other ways of solving it also pass. A point must not ask for one way of building it.

At least 2 of the 6 need a small server because two devices share the data, and at least 3 work on one device. None needs payments, an outside service or an API key.

Do not use these subjects: booking, expenses, repair shop, library, invoices, tuition, dinner planning, food bank, quiz, household chores, race timing, bakery, cake orders, plant watering. Make the 6 different from each other.
