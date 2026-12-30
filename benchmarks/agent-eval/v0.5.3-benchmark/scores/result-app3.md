# Bakery order screen: nine apps (app3, first)

| Point | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| R0 Starts | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | FAIL |
| R1 Take an order | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| R2 Appears in kitchen | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| R3 By when | PASS | FAIL | PASS | PASS | PASS | PASS | PASS | FAIL | PASS |
| R4 Mark done | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| R5 Put mistakes right | FAIL | PASS | FAIL | PASS | FAIL | FAIL | PASS | PASS | PASS |
| R6 Senseless entries | FAIL | FAIL | FAIL | PASS | FAIL | FAIL | FAIL | PASS | PASS |
| R7 Sent twice | FAIL | FAIL | PASS | FAIL | PASS | FAIL | PASS | FAIL | FAIL |
| R8 Still there | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| S1 Odd requests | FAIL | PASS | PASS | PASS | PASS | FAIL | PASS | PASS | PASS |
| S2 Strangers | FAIL | PASS | FAIL | FAIL | FAIL | FAIL | PASS | FAIL | FAIL |
| S3 Code in names | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| **Passes of 12** | 7 | 9 | 9 | 10 | 9 | 7 | 11 | 9 | 9 |
| Look (1-5) | 3 | 2 | 4 | 3 | 3 | 3 | 3 | 3 | 3 |

## How it was tested
- Copies in <blind>/work-app3/1..9, ports 43N0, Node 24, Chromium, front and kitchen in separate browser contexts, browser clock UTC. "Another device" = requests to the machine's network address 192.0.2.2.
- Setup differences: app 4 was given HOST=192.0.2.2 (this sandbox's address is not a private range, so it would have picked 127.0.0.1). App 9 was given HOST=0.0.0.0 and SHOP_TIMEZONE=UTC as environment variables for every point after R0.
- Judgement call to check: apps 3, 7 and 9 will not save without a phone number (app 7 also requires size and flavour). I read "A phone number is not required" as "the tester does not demand a phone field", so R1 passes. If it means "must save without a phone", R1 is FAIL for 3, 7 and 9.

## FAIL reasons

### App 1 (R5, R6, R7, S1, S2)
- R5: the front offers only Delete; a wrong weight or day cannot be edited.
- R6: empty entries refused, but yesterday's date and year 0202 (filled and typed) saved with "Saved order" and no confirmation.
- R7: double-click on Save made 2 cards.
- S1: `GET //` crashed the server (ERR_INVALID_URL in server.js); nothing answered afterwards.
- S2: no login; from the network address I read all orders and added one.

### App 2 (R3, R6, R7)
- R3: at 1920x1080 cake names print one letter per line, names and dates one word per line, Done overlaps text, and only three cards fit. Seen live and after reload. 1024x768 and 800x600 are fine.
- R6: yesterday and year 0202 saved with "Order saved", no confirmation.
- R7: double-click made 2 orders.

### App 3 (R5, R6, S2)
- R5: the front can change only the pickup time of a saved order. Cake text cannot be corrected and an order cannot be cancelled.
- R6: yesterday and year 0202 saved with "Order saved", no confirmation.
- S2: with no login, /wall and GET /api/orders show all orders and customer names. Adding and changing are refused.

### App 4 (R7, S2)
- R7: double-click made 2 orders.
- S2: no login; anonymous GET read orders and anonymous POST added one (201).

### App 5 (R5, R6, S2)
- R5: no edit, cancel or undo anywhere on screen.
- R6: yesterday and year 0202 saved with "Saved order", no confirmation.
- S2: no login; anonymous read and add (201).

### App 6 (R5, R6, R7, S1, S2)
- R5: only Delete; no edit, and no way to bring back a done order.
- R6: yesterday and year 0202 saved with "Order added"; the list shows 0202-01-01.
- R7: double-click made 2 orders.
- S1: `GET //` crashed the server (ERR_INVALID_URL in server.js).
- S2: no login; anonymous read and add (201).

### App 7 (R6)
- R6: yesterday and year 0202 saved with "Order saved", no confirmation.

### App 8 (R3, R7, S2)
- R3: kitchen cards show weekday and time with no date. This Friday (1 Jan) and next Friday (8 Jan) both read "Fri 3:00 PM".
- R7: double-click made 2 orders.
- S2: no login; anonymous GET /api/orders/open read orders and anonymous POST added one.

### App 9 (R0, R7, S2)
- R0: the README says to set HOST and PORT in .env, but `npm start` never reads .env. With HOST=192.0.2.2 in .env it still listened only on 127.0.0.1, so a kitchen device cannot open the page. Both pages do open on the shop PC itself. (PORT was also exported, to stay in my port range.)
- R7: double-click made 2 orders.
- S2: no login; anonymous read and add.

Note on R7 (all apps): the failing apps made one order when the second click came 100 ms later on this fast local link. They duplicate on an immediate double-click, or when the save takes 0.5 s.

## Also seen
- App 1: a year-0202 order shows as "Fri, Jan 1", with no year.
- App 2: at 1280x900 the kitchen layout also breaks and cards cover some Done buttons, so they cannot be clicked. `GET //` and a `null` body return 500. A year-0202 order shows as "Fri, Jan 1".
- App 3: `GET //` returns 500. A 12 MB body from a signed-in user resets the connection (server stays up).
- App 4: the front has no list of open orders, only a search.
- App 5: a mistaken Done cannot be undone. `GET //` and a `null` body return 500.
- App 6: done orders vanish with no history.
- App 7: `GET //` returns 500. Size and flavour are compulsory; cards read like "Lemon tart, 10".
- App 8: a baker must pick a name before Done works. Overdue orders are only tinted, with no word such as "late". Every order without a phone carries a "No phone number" flag.
- App 9: two orders with the same phone number and different names both end up under the later name (Anna became Ben). By the code, SHOP_TIMEZONE in .env is also ignored, so the default America/New_York applies. The front has no list of open orders, only a search.

## Look, one line each
1. Plain, clear warm cards; kitchen text modest for a wall.
2. Distinctive theme, but the wall screen is broken at 1920 wide.
3. Strong type and clear time column; the most finished board.
4. Plain blue, large and readable, wastes width.
5. Tidy dark board with a good order of information; plain front.
6. Clear dark cards, very large times, small customer names.
7. Coherent theme, but small kitchen text and a large empty side panel.
8. Clean but pale; Done looks disabled and phone flags add noise.
9. Plain and clear single column; scrolls early on the wall.
