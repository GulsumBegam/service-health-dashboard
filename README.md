# Service Health

A morning page for an operations lead with ten minutes. It is built from 30 days of usage data for eight services (`service-usage.json`) and answers one question first: is any service getting worse?

On this data, one is. Search went from a 0.84% error rate to 2.70%, and its median p95 latency went from 264 ms to 1,102 ms. No other service is flagged.

## Run it

Requires Node 26, the version it was developed and tested on (Vercel no longer supports Node 20). There are no dependencies to install.

```
npm start      # then open http://localhost:3000
npm test       # on Windows PowerShell, use npm.cmd if scripts are blocked
```

| Path | What it holds |
|---|---|
| `lib/` | Pure logic: cleaning (`clean.js`), metrics (`metrics.js`), data loading (`api-data.js`) |
| `api/` | Three Vercel-style functions: `services`, `summary`, `daily` |
| `server.js` | Local server for the page and the same API handlers |
| `public/` | The page (plain HTML, CSS and JavaScript, no build step) |
| `tests/` | `node:test` tests |

## What the page shows

- **Banner** naming any service that meets the "getting worse" rule, with its two error rates.
- **Three cards** comparing the last 7 days with the previous 7: error rate, p95 latency (worst day; per-service median once a service is selected) and cost.
- **Services table**, worst change first. Click a row, or use the dropdown, to filter.
- **Daily error-rate chart** for the selected service. On "All services" it shows the flagged service, with a line for the previous 7-day rate. Missing days are gaps, not zeros.
- **Data notes** listing everything the cleaning step changed.

Windows are anchored on the latest date in the data (Oct 30): Oct 24 to 30 versus Oct 17 to 23, never "today".

## Data problems and what I did

| Problem | Decision and reason |
|---|---|
| `Payments-API` vs `payments-api` | Names are lowercased. |
| Exact duplicate: `payments-api` on 2026-10-12 | One copy dropped, with a note. |
| **2026-10-19 collision.** After lowercasing, two `payments-api` rows share that date: 95,398 requests / p95 183 ms (normal for payments-api), and the `Payments-API` row at 588,035 requests / p95 46 ms | The lowercase row is kept and the other excluded, with a note naming both. The excluded row looks like `web-gateway` data (web-gateway had 346,739 requests / 43 ms on Oct 18 and 583,390 / 45 ms on Oct 20, and has no row on Oct 19). That is an inference, not proof, so I did not reassign it. Reassigning would have filled a gap on a guess. Merging would have double-counted. |
| `web-gateway` has no row on 2026-10-19 | Shown as a gap, never filled with zero. |
| Null `p95_ms` (media-resize 2026-10-05, auth-api 2026-10-15) | Excluded from latency statistics. |
| Negative cost on search, 2026-10-09 (-130.28) | Excluded from totals and counted as an excluded day. The sign is not flipped, because assuming a sign error is also a guess. |

The result does not depend on row order (tested by shuffling the input).

## Why these numbers

- **Error rate** is total errors divided by total requests, so busy days count more. Averaging daily rates would give a quiet day the same weight as a busy one.
- **p95 latency**: for all services, the single worst day and which service it belongs to. A median across services would mix 45 ms gateways with 900 ms reports and mean nothing. Medians are per service.
- **Cost**: total over the window, with the number of excluded days shown.
- **"Getting worse"** means the last-7-day error rate is at least 1.5x the previous 7 and at least 0.5 percentage points higher. The ratio catches large relative jumps. The floor stops tiny rates from triggering on noise. Both thresholds are my judgement, not derived from incident history, and are named constants in `lib/metrics.js`.
- **Flat**: error-rate changes under 0.05 percentage points (and cost changes of 1% or less) show as flat, so rounding noise does not look like a trend.

## How I checked my work

- `npm test` passed 31 tests when last run. They cover cleaning and notes, order independence, the 10-19 collision, request-weighted error rate, windows and the flag, null and gap handling, the API handlers (including the unknown-service 404), chart scaling, number formatting and a path-traversal request against the local server.
- I ran the app and checked the page in a browser. Codex's headless Chrome checks covered the service filter, the Oct 19 gap, the banner, a 375 px viewport and keyboard focus.
- Not tested: a physical phone, other browsers, a screen reader.

## Limits

- No per-row schema validation. Rows that are not objects are skipped, and malformed field values are not reported individually.
- Thresholds are untuned. There is no date-range filter or search.
- Developed and tested on Node 26 only. I have not tested other Node versions.
- Vercel: Deployed at https://service-health-dashboard-safeai.vercel.app

## What I would change

Add per-row schema validation. The file already has six kinds of bad data, and a seventh would pass through silently or reach the metric. Validation would turn each one into an explicit, reported decision.

## How I used AI

I built this with Codex in stages: an audit and plan with no code, then cleaning and metrics with tests, the API, the page, and a review pass.

I also used two other AI assistants. ChatGPT helped me understand the logic and the concepts I had doubts about, such as why error rate has to be request-weighted and how the comparison windows work. Claude helped me plan the work, write the prompts and review each result. It cross-checked Codex's data audit against the file and found a wrong claim (Codex said there was no normal `payments-api` row on 10-19, but there is one).

Corrections along the way: the first plan proposed "daily cost change" as a headline number, so I specified 7-day comparisons; the excluded-row note was contradictory; an all-services median mixed different services; and the status pills rendered as stretched ovals.