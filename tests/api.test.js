const test = require('node:test');
const assert = require('node:assert/strict');
const services = require('../api/services');
const summary = require('../api/summary');
const daily = require('../api/daily');

function invoke(handler, url, query) {
  const result = { status: null, body: null };
  const response = {
    status(status) {
      result.status = status;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    }
  };
  handler({ url, query }, response);
  return result;
}

test('Vercel services handler returns service summaries with no query', () => {
  const response = invoke(services, '/api/services');
  assert.equal(response.status, 200);
  assert.ok(response.body.services.some((service) => service.service === 'payments-api'));
});

test('Vercel services handler preserves its response for valid and unknown service queries', () => {
  const valid = invoke(services, '/api/services?service=payments-api', { service: 'payments-api' });
  const unknown = invoke(services, '/api/services?service=nope', { service: 'nope' });
  assert.equal(valid.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(unknown.body, valid.body);
});

test('Vercel summary handler returns the summary for a valid service', () => {
  const response = invoke(summary, '/api/summary?service=payments-api', { service: 'payments-api' });
  assert.equal(response.status, 200);
  assert.equal(response.body.service, 'payments-api');
  assert.ok(response.body.last7Days);
});

test('Vercel summary handler returns 404 for an unknown service', () => {
  const response = invoke(summary, '/api/summary?service=nope', { service: 'nope' });
  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: 'Unknown service' });
});

test('Vercel summary handler returns the all-services summary when service is absent', () => {
  const response = invoke(summary, '/api/summary');
  assert.equal(response.status, 200);
  assert.ok(response.body.latestDate);
  assert.ok(Array.isArray(response.body.services));
});

test('Vercel daily handler filters a valid service, returns no days for unknown service, and all days without a query', () => {
  const valid = invoke(daily, '/api/daily?service=payments-api', { service: 'payments-api' });
  const unknown = invoke(daily, '/api/daily?service=nope', { service: 'nope' });
  const all = invoke(daily, '/api/daily');

  assert.equal(valid.status, 200);
  assert.equal(valid.body.service, 'payments-api');
  assert.ok(valid.body.days.length > 0);
  assert.equal(unknown.status, 200);
  assert.deepEqual(unknown.body.days, []);
  assert.equal(all.status, 200);
  assert.ok(all.body.days.length > 0);
});
