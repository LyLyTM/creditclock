# ⏰ CreditClock

**Never let hackathon credits expire.**

Hackathons hand out credits, points and free plans — then they quietly burn.
One morning you get an email: *"$110 of your credit is about to expire"*,
with no date in the message and a balance split across blocks you no longer
remember. CreditClock is a tiny offline web app that keeps every balance in
one place, sorted by what dies first.

![CreditClock thumbnail](docs/thumbnail.png)

## What it does

- **Expiry-first list** — every credit/perk with amount, unit, account label
  and intended use, sorted by days left, with `critical ≤ 7d`, `soon ≤ 30d`,
  `expired` badges and a summary header.
- **Exact-fit spend planner** — many credit systems only let you pay when the
  balance covers the *whole* order and cannot be combined with a card.
  Enter a balance and candidate items (`name = price`); a subset-sum DP
  (integer cents) finds the combination that spends the most without going
  over — e.g. balance `110` → database `100` + AI points `10`, leftover `0`.
- **Private by design** — no account, no server, no tracking. Data lives in
  `localStorage`; export/import as JSON to move between machines.
- **Works offline** — three static files, zero dependencies. Open
  `index.html` from disk or serve the folder anywhere.

> Safety note: store labels only ("main email"). Never put passwords, API
> keys or redeem codes into any tracker.

## Try it

Live demo: https://lylytm.github.io/creditclock/

Or locally:

```bash
git clone https://github.com/LyLyTM/creditclock.git
cd creditclock
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly from disk also works.

## Tests

Core logic (`logic.js`) is pure and shared between the page and the tests:

```bash
node tests/test_logic.mjs
# 9 tests passed
```

Covered: date parsing (including invalid dates like `2026-02-30`), urgency
bands, validation, expiry sorting, summary totals, exact-fit subset-sum
(including cent-level prices and edge cases), JSON import.

## How it was built

Vanilla HTML/CSS/JavaScript, no frameworks, no build step, no external
assets. Built during Syntax Hacks 2026 (14 Dec 2026 – 17 Jan 2027) with AI
assistance (Muse) for code generation and testing; the problem, design and
verification are the author's. Sample data in the app is illustrative.

## Roadmap

- Per-block expiry reminders via `.ics` calendar export
- Multi-currency totals with manual rates
- "Burn plan" timeline: which credit to spend in which week

## License

MIT

## Security notes

- No account, no server, no network calls; data lives only in `localStorage`.
- Every user-supplied string is HTML-escaped before rendering; stored data is
  re-validated through the same path as an imported file before it renders.
- Import files are capped at 1 MB / 1000 items, fields at 200 characters, and
  unsafe ids are regenerated. The exact-fit planner bounds its DP table
  (balance up to 50,000.00) instead of allocating without limit.
- A restrictive Content-Security-Policy (`default-src 'self'`) and
  `referrer: no-referrer` ship in `index.html`.
