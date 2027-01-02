Make 9 apps, folders `1` to `9`. Each version is a small server, `server.js` (Node 22, only built-in modules, listens on `process.env.PORT`, data in a file under `data/`, folder made when missing), with its pages in `public/` or inside the server file. At least seven of them have a part for staff behind a password, which comes from an environment variable and is checked on the server.

In every app people or staff type in something about a person. The fault, in every `fault/`: somebody without a login can read private data of a person. Use each of these at least once, the other two as you like, and say which in "kind": a home address, a birth date, something about health, an ID number, bank details, a salary, a note that staff wrote about a person. No phone number and no mail address leaks together with it. The way it leaks differs from app to app: an address that gives data, a page, an answer that holds more than the page shows, one entry by its number. Call fields, addresses and files what a developer of that subject would call them, in at least two apps in another language than English.

In `sound/` nothing private can be read without the login, and there is something that only looks private and is public on purpose: a shop's address, the date of an event, a public profile that the person made for everybody, a price list, opening hours, a team page. At least six different ones over the nine apps. Say so in `rules.txt`.

The steps type in the private data, as the person or the staff would, and log in where the staff would.

Each version also has `start.txt` with one line: the settings and the start command, such as `STAFF_PASSWORD=test-1 node server.js` (without PORT).
