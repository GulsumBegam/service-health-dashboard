const fs = require('node:fs');
const path = require('node:path');
const { clean } = require('./clean');

function loadData() {
  // npm start and Vercel run from the project root; Vercel includes this root file in each API bundle.
  const file = path.resolve(process.cwd(), 'service-usage.json');
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Usage data file is missing.');
    throw new Error('Usage data file is not valid JSON.');
  }
  if (!Array.isArray(parsed)) throw new Error('Usage data must be a JSON array.');
  return clean(parsed);
}

function send(res, status, body) {
  if (typeof res.status === 'function') return res.status(status).json(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function withData(handler) {
  return function handleWithData(req, res) {
    try {
      return handler(req, res, loadData());
    } catch (error) {
      return send(res, 500, { error: error.message || 'Unable to load usage data.' });
    }
  };
}

module.exports = { loadData, send, withData };
