const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');

test('static server denies a request for /../package.json', async (context) => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/../package.json`);
  assert.equal(response.status, 404);
  assert.equal(await response.text(), 'Not found');
});
