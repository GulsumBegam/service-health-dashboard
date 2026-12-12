const test = require('node:test');
const assert = require('node:assert/strict');
const { clean } = require('../lib/clean');

test('normalizes service names, drops duplicate date/service rows, and fixes negative costs', () => {
  const row = { date: '2026-01-01', service: ' Auth-API ', region: 'x', requests: 10, errors: 1, p95_ms: null, cost_usd: -2 };
  const input = [
    row,
    { ...row },
    { date: '2026-01-03', service: 'search', region: 'y', requests: 5, errors: 0, p95_ms: 8, cost_usd: 1 }
  ];
  const result = clean(input);

  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].service, 'auth-api');
  assert.equal(result.rows[0].cost_usd, null);
  assert.equal(result.rows[0].p95_ms, null);
  assert.deepEqual(result.rows.map((row) => row.date), ['2026-01-01', '2026-01-03']);
  assert.ok(result.notes.length >= 3);
  assert.ok(result.notes.some((note) => /normalized/.test(note)));
  assert.ok(result.notes.some((note) => /duplicate/.test(note)));
  assert.ok(result.notes.some((note) => /negative cost/i.test(note)));
});

test('keeps the canonical service row when normalized names collide with different values', () => {
  const result = clean([
    { date: '2026-10-19', service: 'payments-api', requests: 95398, errors: 445, p95_ms: 183, cost_usd: 96.98 },
    { date: '2026-10-19', service: 'Payments-API', requests: 588035, errors: 737, p95_ms: 46, cost_usd: 147.03 }
  ]);

  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].service, 'payments-api');
  assert.equal(result.rows[0].requests, 95398);
  assert.equal(result.rows[0].p95_ms, 183);
  assert.equal(result.rows[0].cost_usd, 96.98);
  assert.deepEqual(result.notes, [
    '2026-10-19: 2 rows normalize to payments-api. Kept the lowercase payments-api row (95,398 requests, p95 183 ms). Excluded the Payments-API row (588,035 requests, p95 46 ms): the lowercase canonical name was preferred. It was excluded, not reassigned.'
  ]);
});

test('clean output and notes are identical across input orderings', () => {
  const rows = [
    { date: '2026-10-19', service: 'payments-api', requests: 95398, errors: 445, p95_ms: 183, cost_usd: 96.98 },
    { date: '2026-10-19', service: 'Payments-API', requests: 588035, errors: 737, p95_ms: 46, cost_usd: 147.03 },
    { date: '2026-10-12', service: 'payments-api', requests: 92895, errors: 280, p95_ms: 167, cost_usd: 92.04 },
    { date: '2026-10-12', service: 'payments-api', requests: 92895, errors: 280, p95_ms: 167, cost_usd: 92.04 },
    { date: '2026-10-01', service: ' Auth-API ', requests: 10, errors: 1, p95_ms: null, cost_usd: -2 }
  ];
  const expected = clean(rows);
  const shuffles = [
    [4, 3, 2, 1, 0],
    [1, 4, 0, 2, 3],
    [2, 0, 3, 4, 1],
    [3, 1, 4, 0, 2],
    [0, 2, 1, 3, 4]
  ];

  for (const order of shuffles) {
    assert.deepEqual(clean(order.map((index) => rows[index])), expected);
  }
});

test('drops the exact payments-api duplicate on 2026-10-12 with a note', () => {
  const row = { date: '2026-10-12', service: 'payments-api', requests: 92895, errors: 280, p95_ms: 167, cost_usd: 92.04 };
  const result = clean([row, { ...row }]);

  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].requests, 92895);
  assert.ok(result.notes.some((note) => note.includes('duplicate')
    && note.includes('payments-api')
    && note.includes('2026-10-12')));
});

test('clean does not mutate its input', () => {
  const input = [
    { date: '2026-10-19', service: 'Payments-API', requests: 588035, errors: 737, p95_ms: 46, cost_usd: -147.03 }
  ];
  const original = structuredClone(input);

  clean(input);

  assert.deepEqual(input, original);
});

test('duplicate note has a clear, stable message', () => {
  const row = { date: '2026-10-12', service: 'payments-api', requests: 92895, errors: 280, p95_ms: 167, cost_usd: 92.04 };
  assert.deepEqual(clean([row, { ...row }]).notes, [
    '2026-10-12: duplicate payments-api row was dropped.'
  ]);
});

test('negative-cost note states that the cost is excluded', () => {
  const row = { date: '2026-10-09', service: 'search', requests: 1, errors: 0, p95_ms: 1, cost_usd: -130.28 };
  assert.deepEqual(clean([row]).notes, [
    '2026-10-09: search had negative cost; cost was excluded from totals.'
  ]);
});

test('null-p95 note names the service and date and explains the exclusion', () => {
  const row = { date: '2026-10-05', service: 'media-resize', requests: 1, errors: 0, p95_ms: null, cost_usd: 1 };
  assert.deepEqual(clean([row]).notes, [
    '2026-10-05: media-resize has null p95_ms; it is excluded from latency statistics.'
  ]);
});

test('gap note says a missing service-day is a gap, not zero', () => {
  const rows = [
    { date: '2026-10-18', service: 'web-gateway', requests: 1, errors: 0, p95_ms: 1, cost_usd: 1 },
    { date: '2026-10-20', service: 'web-gateway', requests: 1, errors: 0, p95_ms: 1, cost_usd: 1 }
  ];
  assert.deepEqual(clean(rows).notes, [
    '2026-10-19: web-gateway has no usage row; shown as a gap, not zero.'
  ]);
});

test('normalization note aggregates retained rows by service', () => {
  const rows = [
    { date: '2026-10-01', service: ' Auth-API ', requests: 1, errors: 0, p95_ms: 1, cost_usd: 1 },
    { date: '2026-10-02', service: 'AUTH-API', requests: 1, errors: 0, p95_ms: 1, cost_usd: 1 }
  ];
  assert.deepEqual(clean(rows).notes, [
    'Service names were normalized to auth-api on 2026-10-01, 2026-10-02 (2 retained rows).'
  ]);
});
