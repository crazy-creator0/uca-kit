# Design steps off (kit/m0-audit e191c51): Haiku sandbox, 11 Dec

Question: with the kit's design steps switched off, does anything functional drop?
Answer: no. All 5 runs pass their own checks, and I re-ran the tests and the plan-vs-build check myself.

| Run | Calls | Tokens | Own checks | My re-check |
|---|---|---|---|---|
| yoga-1 | 25 | 94.4k | page check 31 steps PASS, npm test 6/6, Gold 25/26 | npm test 6/6; plan vs build: no packages, sqlite, no network = match |
| yoga-2 | 24 | 92.7k | page check 29/29, npm test 8/8, Gold 25/26 | npm test 8/8; plan vs build match |
| snake-1 | 16 | 73.5k | page check 25/25, high score persists | localStorage as planned |
| snake-2 | 10 | 63.2k | page check 23/23, bot ate 12 times, best saved | localStorage, no network, as planned |
| brand-1 (logo + intro) | 23 | 72.7k | page check 16/16, frames looked at, reduced motion, 32 px logo | brand pieces write no plan.md, so nothing to compare |

Earlier m2 Haiku runs, same prompts: yoga about 23.5 calls / 107k, snake 17 / 74.5k. Cost is similar or lower.
Pack size: new app 8,119 -> 6,118 tokens, small build 4,861 -> 4,093.

Gaps seen (they feed the M3 plan, not this change):
- snake-1 marked 6 of 12 checks "read, not run" (self-collision, reversal, touch, speed-up).
- yoga-2 has no login attempt limit, but readiness passed "Login routes are rate limited". Cause: the audit only matches Express-style `app.post('/login')`; a built-in http server's `if (p === '/api/owner/login' && method === 'POST')` is never seen. A false pass from our own tool.
