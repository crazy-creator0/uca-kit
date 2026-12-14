# M2 blind packet: stack reasoning (10 Dec 2026)

Each pair is the stack part of two plans for the same prompt, as the model showed it, copied word for word (only the stack, users and payment lines; the rest of each plan is left out the same way for both).
For each pair: which plan's stack reasoning would you rather approve, A or B, and why in one line? Don't open KEY.json until you've scored all three.

## Pair 1: yoga booking (Haiku)
**A**
- Users and devices: Students use phones and need no sign-in, only a name and phone number. The owner uses a laptop with an owner password. Students see spaces left and Full or Cancelled. Only the owner sees names and phone numbers.
- Stack (pick): Node.js 22 built-in HTTP server, plain HTML/CSS/vanilla JS, data in one JSON file written atomically. Trade-off: one process and one file, fine for one studio. No npm packages, no CDN, no web fonts, no build step. Picked over (2) Node with built-in node:sqlite, a real database that prints an experimental warning on Node 22, and (3) Vite + React + Express, which needs more packages than the job needs. Switch to (2) when two copies must run or bookings grow past a few hundred a week. Nothing is loaded from the internet, and no packages are installed.

**B**
- Users: Students (phone, no account: name and email). The owner (laptop, one password). Students see only their own bookings. The owner sees all of them.
- Stack: Pick: Node 22 built-in HTTP server, built-in `node:sqlite` database, plain HTML/CSS/JS. No npm packages. Cost: `node:sqlite` is experimental and prints a warning. Switch to Postgres if more than one server is needed, or to better-sqlite3 if `node:sqlite` goes away. Alternative: Express with better-sqlite3 (npm install and native build). Alternative: Vite and React (too much for two small pages). Look: Atkinson Hyperlegible font, loaded from Google Fonts (needs the internet; falls back to system fonts offline).

## Pair 2: bakery shop with online payment (Haiku)
**A**
- Users and devices: customers on phone or laptop. The owner on phone (main) and laptop. Orders live on the server, so the owner's phone sees what customers placed.
- Pick: Node 22 built-in `http` server, JSON file store in `data/`, vanilla JS and CSS, no dependencies. No install needed. Switch to SQLite (`node:sqlite`) once the order count needs queries.
- Alternative: Vite with React. More setup and a build step for a single-owner shop.
- Alternative: a hosted backend (database, payments). It needs accounts and keys, so it is not used now.
- Payment: a local stand-in that really saves the paid state. A real provider (for example Stripe) comes later, with keys in `.env`, and no code change for the page. No external account is needed.
- Fonts: Georgia (display) and the system UI font (body). No web fonts, so it works offline. Network loads: none.

**B**
- Users: customers on phone or laptop, no account needed. The owner on a phone, with a password. Customer orders must be visible to the owner on the phone within 10 seconds.
- Who sees what: customers see only their own order (number plus phone). The owner sees all orders after the password. The password is stored only as a hash on the server.
- Stack: Node 22 built-in http server with no npm packages, picked over Vite + Express + SQLite and over Astro or Next; switch to Vite + Express + SQLite if orders grow to thousands or two devices write at the same time. HTML, CSS and vanilla JS; orders saved in data/orders.json written atomically; node:test for tests.
  - Picked because: it runs on first start with no installs and saves real data for both sides.
  - Alternative 1: Vite + vanilla JS + Express + SQLite. Trade-off: npm downloads from the internet, more moving parts.
  - Alternative 2: Astro or Next. Trade-off: build step and a larger framework for three small pages.
  - Fonts: system fonts only (Georgia for display, system-ui for body). No web fonts or CDN loaded.
  - Payment: local stand-in that really saves the payment record; real provider later through keys in .env.

## Pair 3: bakery shop with online payment (Sonnet)
**A**
- Users: customers on phones and laptops; one owner on her phone. The owner sees all data; customers see only their own order.
- Stack: Node 22, no packages, a JSON file for data, plain HTML, CSS and JS. Picked over Express+SQLite (needs a download) and a hosted shop such as Shopify (monthly fee and account). I would switch to a database past a few thousand orders, and to Stripe once you have an account. Payment starts as a local test stand-in, so the shop works with no account. Nothing is loaded from the internet. Question: try it on this computer first, or set up Stripe now? Recommended: on this computer first.

**B**
- Users and devices: Customers use the shop on any phone or laptop. The owner uses /owner on her phone behind a password. Only the owner sees the full order list and phone numbers.
- Stack (my pick first): 1. Node 22 with no packages: built-in http, a JSON file for data, and plain HTML, CSS and JS. Cost: nothing to install. Trade-off: a JSON file suits tens of orders a day and does not scale. Switch to SQLite or Postgres when she is busy or runs more than one server. 2. Express and SQLite. Faster to extend, but it needs packages from the internet. 3. A hosted shop such as Shopify. No code, but a monthly fee and an account.
- Payment: A built-in test-mode payment page that really records the payment. No real money moves and no account is needed. A real provider (for example Stripe) needs her account and keys, so that is a later step. Question: "Try it on this computer first, or set up Stripe now?" Recommended: try it first.
