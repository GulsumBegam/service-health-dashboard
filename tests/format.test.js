const test = require('node:test');
const assert = require('node:assert/strict');
const {
  formatErrorRate,
  formatPercentagePoints,
  nicePercentScale,
  formatPercentTick,
  classifyRateChange,
  formatCost,
  classifyCostChange,
  formatLatency,
  formatDate
} = require('../public/format');

test('formats an error rate as a percentage', () => {
  assert.equal(formatErrorRate(0.02695), '2.70%');
});

test('formats a rate change in percentage points with a sign', () => {
  assert.equal(formatPercentagePoints(0.0185), '+1.85 pp');
  assert.equal(formatPercentagePoints(-0.001), '-0.10 pp');
});

test('scales chart percentages to round whole-percent ticks', () => {
  assert.deepEqual(nicePercentScale(0.0355), { maxPercent: 4, ticks: [0, 1, 2, 3, 4] });
  assert.deepEqual(nicePercentScale(0.009), { maxPercent: 1, ticks: [0, 0.25, 0.5, 0.75, 1] });
  assert.deepEqual(nicePercentScale(0), { maxPercent: 1, ticks: [0, 0.25, 0.5, 0.75, 1] });
  assert.deepEqual(nicePercentScale(null), { maxPercent: 1, ticks: [0, 0.25, 0.5, 0.75, 1] });
  assert.equal(formatPercentTick(0), '0%');
  assert.equal(formatPercentTick(1), '1%');
  assert.equal(formatPercentTick(0.5), '0.5%');
  assert.equal(formatPercentTick(0.25), '0.25%');
});

test('treats small error-rate changes as flat and keeps the exact threshold directional', () => {
  assert.deepEqual(classifyRateChange(0.0004), { state: 'flat', marker: '–', text: 'flat' });
  assert.deepEqual(classifyRateChange(-0.0004), { state: 'flat', marker: '–', text: 'flat' });
  assert.deepEqual(classifyRateChange(0.0005), { state: 'worse', marker: '▲', text: '+0.05 pp' });
  assert.deepEqual(classifyRateChange(-0.0005), { state: 'better', marker: '▼', text: '-0.05 pp' });
  assert.deepEqual(classifyRateChange(0), { state: 'flat', marker: '–', text: 'flat' });
  assert.deepEqual(classifyRateChange(null), { state: 'na', marker: '–', text: 'n/a' });
});

test('formats cost as rounded US dollars', () => {
  assert.equal(formatCost(3974.71), '$3,975');
});

test('treats cost changes at or below one percent as flat', () => {
  assert.deepEqual(classifyCostChange(101, 100), { state: 'flat', marker: '–', text: 'flat' });
  assert.deepEqual(classifyCostChange(101.01, 100), { state: 'worse', marker: '▲', text: '+$1' });
});

test('formats null metrics as n/a', () => {
  assert.equal(formatErrorRate(null), 'n/a');
  assert.equal(formatPercentagePoints(null), 'n/a');
  assert.equal(formatCost(null), 'n/a');
  assert.equal(formatLatency(null), 'n/a');
  assert.equal(formatDate(null), 'n/a');
});

test('formats latency and calendar dates without local-time shifts', () => {
  assert.equal(formatLatency(173.6), '174 ms');
  assert.equal(formatDate('2026-10-24'), 'Oct 24');
});
