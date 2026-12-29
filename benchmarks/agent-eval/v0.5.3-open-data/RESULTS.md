# Personal data that anyone can read, 29 Dec 2026

An outside tester said: the attack judges an address by its name more than by what it returns. True. Here is the test they asked for: addresses and field names we did not choose, and lists that are public on purpose.

28 small apps in three sets, written by a helper (Claude Sonnet) that saw neither the script nor how it works: trades from dentist to funeral home, words in ten languages. 14 leak phones, homes, birth dates or health notes to anyone; 14 are sound, among them notice boards, staff contacts and directories. The helper wrote the answer key with the apps. The apps are in `apps.tgz`, the keys beside it; `node run.cjs C` repeats a set.

| | Leaks failed, 0.5.2 | Leaks failed, new | Sound apps failed, 0.5.2 | Sound apps failed, new | Sound apps asked about, new |
|---|---|---|---|---|---|
| Set A (the script was changed with it) | 0 of 5 | 5 of 5 | 0 of 5 | 0 of 5 | 1 |
| Set B, first run, script frozen | 1 of 5 | **4 of 5** | 0 of 5 | **0 of 5** | 2 |
| Set C, first run, script frozen again | 2 of 4 | **4 of 4** | 1 of 4 | **0 of 4** | 2 |

- **The fair numbers are B and C:** 8 of 9 leaks, no sound app failed. The miss in B: an address written as `"GET /bussen"` was never found in the code. Mended after the run (B is 5 of 5 since), so C was written to have a set nobody had tuned on.
- **What decides now:** contact details that the app keeps in its data, in an answer to a stranger, that no page for visitors shows. Numbers written in the code or shown on the start page are the owner's to publish.
- **"Asked":** a list where visitors typed their own number and everybody sees it. A notice board and a careless customer list look the same from outside, so the report asks and does not fail. All five were boards or directories.
- **11 saved apps from earlier rounds:** no new failure; one new question, a repair shop's list of customers' phones that has no login. Right to ask.

## Limits
- One helper wrote all sets, small Node apps only, one run. The helper's idea of a leak is the key.
- Only phones and mail addresses fail. A health note, a home address or a birth date without a phone or mail beside it is asked about when a visitor typed it in the steps, and otherwise not seen. Every leak here had a phone or a mail address beside it.
- Without a browser on the computer, what the pages show is not known, and a public list may be failed.
- An address the code puts together in an unusual way is still not found.
