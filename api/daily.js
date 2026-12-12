const { send, withData } = require('../lib/api-data');
const { buildDaily, summarize } = require('../lib/metrics');

module.exports = withData((req, res, data) => {
  const queryService = req.query?.service
    || new URL(req.url, 'http://localhost').searchParams.get('service');
  const days = buildDaily(data.rows);
  if (!queryService) return send(res, 200, { days, notes: data.notes });

  const service = String(queryService).trim().toLowerCase();
  const serviceDates = data.rows.filter((row) => row.service === service).map((row) => row.date).sort();
  const firstDate = serviceDates[0];
  const lastDate = serviceDates.at(-1);
  const serviceDays = firstDate && lastDate
    ? days.filter((day) => day.date >= firstDate && day.date <= lastDate)
      .map((day) => {
        const usage = day.services[service];
        return { date: day.date, usage, errorRate: usage ? summarize([usage], day.date, day.date).errorRate : null };
      })
    : [];
  return send(res, 200, { service, days: serviceDays, notes: data.notes });
});
