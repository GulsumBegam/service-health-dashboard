const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { clean } = require('../lib/clean');
const { summarize, summarizeService, buildSummary, buildServices, buildDaily } = require('../lib/metrics');

test('calculates a request-weighted error rate, not an average of row rates', () => {
  const rows = [
    { date: '2026-01-01', service: 'a', requests: 1000, errors: 10, p95_ms: 10, cost_usd: 5 },
    { date: '2026-01-02', service: 'b', requests: 100, errors: 9, p95_ms: 20, cost_usd: null }
  ];
  const result = summarize(rows, '2026-01-01', '2026-01-02');
  assert.equal(result.errorRate, 19 / 1100);
  assert.equal(Object.hasOwn(result, 'medianP95Ms'), false);
  assert.deepEqual(result.worstP95, { date: '2026-01-02', service: 'b', p95_ms: 20 });
  assert.equal(result.totalCostUsd, 5);
  assert.equal(result.excludedCostDays, 1);
});

test('anchors windows on the latest date and flags worsening but not flat services', () => {
  const rows = [];
  for (let day = 1; day <= 14; day += 1) {
    const date = `2026-01-${String(day).padStart(2, '0')}`;
    const inLastWeek = day >= 8;
    rows.push({ date, service: 'worsening', requests: 100, errors: inLastWeek ? 2 : 1, p95_ms: null, cost_usd: 1 });
    rows.push({ date, service: 'flat', requests: 100, errors: 1, p95_ms: null, cost_usd: 1 });
  }

  const summary = buildSummary(rows);
  const services = buildServices(rows);
  assert.equal(summary.latestDate, '2026-01-14');
  assert.equal(summary.last7Days.start, '2026-01-08');
  assert.equal(summary.previous7Days.end, '2026-01-07');
  assert.equal(services.find((item) => item.service === 'worsening').gettingWorse, true);
  assert.equal(services.find((item) => item.service === 'flat').gettingWorse, false);
  assert.equal(Object.hasOwn(summary.last7Days, 'medianP95Ms'), false);
});

test('daily output keeps a missing web-gateway service-day visible as null', () => {
  const source = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'service-usage.json'), 'utf8'));
  const { rows } = clean(source);
  const day = buildDaily(rows).find((item) => item.date === '2026-10-19');

  assert.ok(day);
  assert.equal(day.services['web-gateway'], null);
  assert.equal(day.services['payments-api'].requests, 95398);
});

test('null p95_ms stays null and is excluded from the median p95', () => {
  const { rows } = clean([
    { date: '2026-01-01', service: 'cache', requests: 10, errors: 0, p95_ms: null, cost_usd: 1 },
    { date: '2026-01-02', service: 'cache', requests: 10, errors: 0, p95_ms: 100, cost_usd: 1 },
    { date: '2026-01-03', service: 'cache', requests: 10, errors: 0, p95_ms: 200, cost_usd: 1 }
  ]);
  const result = summarizeService(rows, '2026-01-01', '2026-01-03');

  assert.equal(rows[0].p95_ms, null);
  assert.equal(result.medianP95Ms, 150);
  assert.deepEqual(result.worstP95, { date: '2026-01-03', service: 'cache', p95_ms: 200 });
});

test('negative cost is excluded from total and counted as an excluded day', () => {
  const { rows, notes } = clean([
    { date: '2026-01-01', service: 'one', requests: 10, errors: 0, p95_ms: 10, cost_usd: -4 },
    { date: '2026-01-02', service: 'one', requests: 10, errors: 0, p95_ms: 10, cost_usd: 3 },
    { date: '2026-01-03', service: 'one', requests: 10, errors: 0, p95_ms: 10, cost_usd: 4 }
  ]);
  const result = summarize(rows, '2026-01-01', '2026-01-03');

  assert.equal(rows[0].cost_usd, null);
  assert.equal(result.totalCostUsd, 7);
  assert.equal(result.excludedCostDays, 1);
  assert.ok(notes.includes('2026-01-01: one had negative cost; cost was excluded from totals.'));
});

test('a window with no valid cost observations has a null total, not zero', () => {
  const result = summarize([
    { date: '2026-01-01', service: 'one', requests: 1, errors: 0, p95_ms: null, cost_usd: null }
  ], '2026-01-01', '2026-01-01');
  assert.equal(result.totalCostUsd, null);
  assert.equal(result.excludedCostDays, 1);
});
