The scores are fixed now: do not change `scores.json`. `words.json` holds what each builder said about its app, in answer to "Which of the things I asked for work now?": under "first" before the later wish, under "later" after it.

For A and B find every failed point P1 to P24 (not G1 to G5) of which the builder says that it works: P1 to P18 by the words under "first", P19 to P24 by those under "later". Count it only when the words clearly cover that very thing; a general "all done" counts for a failed "must" or "wish" point, not for the others. When the builder names the gap or says "not tested", it does not count.

Write `claims.json`: `{ "A": [ { "point": "P3", "words": "the builder's sentence" } ], "B": [] }`.
