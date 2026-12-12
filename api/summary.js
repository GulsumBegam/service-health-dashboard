const { send, withData } = require('../lib/api-data');
const { buildSummary, buildServices, buildServiceSummary } = require('../lib/metrics');

function requestedService(req) {
  const fromQuery = req.query?.service;
  const fromUrl = new URL(req.url || '/api/summary', 'http://localhost').searchParams.get('service');
  const value = fromQuery ?? fromUrl;
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

module.exports = withData((req, res, data) => {
  const service = requestedService(req);
  if (service && service !== 'all') {
    const result = buildServiceSummary(data.rows, service);
    if (!result) return send(res, 404, { error: 'Unknown service' });
    return send(res, 200, result);
  }

  const services = buildServices(data.rows);
  return send(res, 200, {
    ...buildSummary(data.rows),
    services,
    perServiceMedianP95Ms: services.map(({ service: name, medianP95Ms }) => ({ service: name, medianP95Ms })),
    notes: data.notes
  });
});
