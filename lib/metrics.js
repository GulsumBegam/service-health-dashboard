function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function summarize(rows, start, end) {
  const selected = rows.filter((row) => row.date >= start && row.date <= end);
  const requests = selected.reduce((sum, row) => sum + row.requests, 0);
  const errors = selected.reduce((sum, row) => sum + row.errors, 0);
  const latencies = selected.filter((row) => row.p95_ms !== null && Number.isFinite(row.p95_ms));
  const costs = selected.filter((row) => row.cost_usd !== null && Number.isFinite(row.cost_usd));
  const worst = latencies.reduce((result, row) => !result || row.p95_ms > result.p95_ms ? row : result, null);
  const excludedCostDays = new Set(selected.filter((row) => row.cost_usd === null || !Number.isFinite(row.cost_usd)).map((row) => row.date)).size;

  return {
    start,
    end,
    requests,
    errors,
    errorRate: requests ? errors / requests : null,
    worstP95: worst ? { date: worst.date, service: worst.service, p95_ms: worst.p95_ms } : null,
    totalCostUsd: costs.length ? costs.reduce((sum, row) => sum + row.cost_usd, 0) : null,
    excludedCostDays
  };
}

function summarizeService(rows, start, end) {
  const result = summarize(rows, start, end);
  const values = rows
    .filter((row) => row.date >= start && row.date <= end && Number.isFinite(row.p95_ms))
    .map((row) => row.p95_ms);
  return { ...result, medianP95Ms: median(values) };
}

// Compare the latest seven calendar days with the seven days immediately before them.
const WINDOW_DAYS = 7;
// A rate must rise by at least 1.5 times to count as a material relative increase.
const GETTING_WORSE_RATIO = 1.5;
// The increase must also be at least 0.5 percentage points (0.005 as a fraction).
const GETTING_WORSE_MIN_INCREASE = 0.005;

function isGettingWorse(current, previous) {
  return current !== null && previous !== null
    && current >= previous * GETTING_WORSE_RATIO
    && current - previous >= GETTING_WORSE_MIN_INCREASE;
}

function addDays(date, amount) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + amount);
  return result.toISOString().slice(0, 10);
}

function buildSummary(rows) {
  const latestDate = rows.reduce((latest, row) => row.date > latest ? row.date : latest, '');
  if (!latestDate) return { latestDate: null, last7Days: null, previous7Days: null, errorRateChange: null };

  const last7Days = summarize(rows, addDays(latestDate, -(WINDOW_DAYS - 1)), latestDate);
  const previous7Days = summarize(rows, addDays(latestDate, -(WINDOW_DAYS * 2 - 1)), addDays(latestDate, -WINDOW_DAYS));
  return {
    latestDate,
    last7Days,
    previous7Days,
    worstP95Day: last7Days.worstP95,
    errorRateChange: last7Days.errorRate === null || previous7Days.errorRate === null
      ? null
      : last7Days.errorRate - previous7Days.errorRate
  };
}

function buildServices(rows) {
  const latestDate = rows.reduce((latest, row) => row.date > latest ? row.date : latest, '');
  if (!latestDate) return [];
  const currentStart = addDays(latestDate, -(WINDOW_DAYS - 1));
  const previousStart = addDays(latestDate, -(WINDOW_DAYS * 2 - 1));
  const previousEnd = addDays(latestDate, -WINDOW_DAYS);

  return [...new Set(rows.map((row) => row.service))].sort().map((service) => {
    const serviceRows = rows.filter((row) => row.service === service);
    const current = summarizeService(serviceRows, currentStart, latestDate);
    const previous = summarizeService(serviceRows, previousStart, previousEnd);
    const change = current.errorRate === null || previous.errorRate === null
      ? null
      : current.errorRate - previous.errorRate;
    return {
      service,
      last7DaysErrorRate: current.errorRate,
      previous7DaysErrorRate: previous.errorRate,
      errorRateChange: change,
      medianP95Ms: current.medianP95Ms,
      gettingWorse: isGettingWorse(current.errorRate, previous.errorRate)
    };
  });
}

function buildServiceSummary(rows, service) {
  const selected = rows.filter((row) => row.service === service);
  if (!selected.length) return null;
  const latestDate = rows.reduce((latest, row) => row.date > latest ? row.date : latest, '');
  const last7Days = summarizeService(selected, addDays(latestDate, -(WINDOW_DAYS - 1)), latestDate);
  const previous7Days = summarizeService(selected, addDays(latestDate, -(WINDOW_DAYS * 2 - 1)), addDays(latestDate, -WINDOW_DAYS));
  const errorRateChange = last7Days.errorRate === null || previous7Days.errorRate === null
    ? null
    : last7Days.errorRate - previous7Days.errorRate;
  return {
    service,
    latestDate,
    last7Days,
    previous7Days,
    errorRateChange,
    gettingWorse: isGettingWorse(last7Days.errorRate, previous7Days.errorRate),
    medianP95Ms: last7Days.medianP95Ms,
    worstP95: last7Days.worstP95,
    totalCostUsd: last7Days.totalCostUsd,
    excludedCostDays: last7Days.excludedCostDays
  };
}

function buildDaily(rows) {
  const services = [...new Set(rows.map((row) => row.service))].sort();
  return [...new Set(rows.map((row) => row.date))].sort().map((date) => {
    const dailyRows = rows.filter((row) => row.date === date);
    const byService = new Map(dailyRows.map((row) => [row.service, row]));
    return {
      date,
      ...summarize(dailyRows, date, date),
      // A null entry marks an absent service-day record; it is never a zero.
      services: Object.fromEntries(services.map((service) => [service, byService.get(service) || null]))
    };
  });
}

module.exports = { median, summarize, summarizeService, buildSummary, buildServices, buildServiceSummary, buildDaily };
