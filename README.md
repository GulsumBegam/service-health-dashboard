# Service Health

## 1. TITLE AND PURPOSE

This is a morning service-health page for an operations lead with ten minutes, built from 30 days of usage data for 8 services. It first shows whether any service is getting worse.

## 2. HOW TO RUN

- Requirements: Node 20 or newer; there are no dependencies to install.
- Run `npm start`, then open http://localhost:3000.
- Run `npm test` to run the tests. In Windows PowerShell, use `npm.cmd test` if script execution policy blocks `npm`.
- Layout: `lib/` (shared cleaning, metrics, and data loading), `api/` (three Vercel-style functions), `server.js` (local server), `public/` (page), `tests/`.

## 3. WHAT THE PAGE SHOWS

The banner lists services that meet the getting-worse rule. The error-rate card compares the last 7 days with the previous 7; the cost card does the same. The p95 card shows the worst p95 day for all services, or the selected service's median p95 for the current 7-day window with its worst day in the detail. The latency card does not show a previous-window comparison.

The services table is sorted by error-rate change, largest increase first, with unavailable changes last. The service filter selects a service or all services. The daily chart shows error rate for the selected service; in the all-services view it chooses a flagged service, or the service with the largest change if none is flagged. Data notes describe cleaned rows and missing service-days.

The windows are anchored on the latest date in the data: that date and the previous 6 calendar days, compared with the 7 calendar days before them.

## 4. DATA PROBLEMS I FOUND AND WHAT I DID

- **Inconsistent service name:** `service-usage.json` contains both `Payments-API` and `payments-api`. Names are lowercased. When normalized names collide with different values, the already-lowercase row is retained.
- **Exact duplicate:** `payments-api` has two identical rows on 2026-10-12 (92,895 requests, 280 errors, p95 167 ms, cost $92.04). One is dropped and a note is shown.
- **2026-10-19 collision:** the canonical `payments-api` row has 95,398 requests and p95 183 ms; the `Payments-API` row has 588,035 requests and p95 46 ms. The second row resembles nearby `web-gateway` data: web-gateway has 346,739 requests / 43 ms on Oct 18 and 583,390 / 45 ms on Oct 20, and no row on Oct 19. It looks like web-gateway data, but that is an inference, not proof. The row is excluded rather than reassigned or merged, with a visible note. Reassigning it to web-gateway was the alternative; it was not chosen because the source does not prove that service identity.
- **Missing web-gateway row:** there is no `web-gateway` row on 2026-10-19. The page shows a gap; it is never filled with zero.
- **Null p95:** `media-resize` on 2026-10-05 and `auth-api` on 2026-10-15 have null `p95_ms`. Those values are excluded from latency statistics.
- **Negative cost:** `search` has cost -$130.28 on 2026-10-09. It is excluded from totals and counted as an excluded day. The sign is not flipped because assuming a sign error would be a guess.

I found no other data issue in `service-usage.json` beyond these cases.

## 5. WHY THESE NUMBERS

Error rate is total errors divided by total requests. This is request-weighted, so busy days count more; averaging daily rates would give low-volume and high-volume days equal weight. For latency, the all-services summary shows the worst p95 row in the period. Service summaries use a median of that service's valid p95 rows, so the median does not mix services. Cost totals sum valid costs; negative costs are excluded.

A service is "getting worse" when its last-7-day error rate is at least 1.5 times its previous-7-day rate **and** at least 0.5 percentage points higher. The ratio catches large relative jumps; the absolute floor stops tiny rates from triggering on small noisy changes. The 1.5x and 0.5 pp thresholds are my judgement, not values derived from incident history. Changes under 0.05 percentage points are displayed as flat.

The API reports search at 0.84% error rate in the previous 7 days and 2.70% in the last 7 days. Its median p95 rose from 264 ms to 1,102 ms. Search is the only service flagged by the rule.

## 6. HOW I CHECKED MY WORK

`npm test` currently passes 31 tests. The tests cover cleaning and notes, order independence, request-weighted error rate, window boundaries and the worsening flag, null p95 and missing-day gaps, API handlers and the unknown-service 404, chart scales, formatting, and the local static path-traversal request.

The project manual browser checks covered the service filter, the Oct 19 gap, the banner, a 375 px viewport, and keyboard focus. It was not tested on a physical phone, other browsers, or a screen reader.

## 7. NOT DONE / LIMITS

There is no per-row schema validation. Rows that are not objects are skipped with a note; malformed field values are not reported individually. The thresholds are not tuned against incident history. There is no date-range filter or search. Vercel configuration is present, but this repository contains no evidence that it has been deployed or verified on Vercel.

## 8. ONE THING I WOULD CHANGE

Add per-row schema validation so malformed rows produce an actionable error instead of being silently skipped or reaching the metrics. The file already has five kinds of data problems (counting the service-name collision and casing issue as one); without validation, a sixth kind could go unnoticed.

## 9. HOW I USED CODEX

I used Codex in stages: first an audit and plan with no code, then cleaning and metrics with tests, then the API, then the page, then a review pass. [CHANGED/THREW AWAY: ...]
