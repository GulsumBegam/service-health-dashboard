(function register(root, factory) {
  const format = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = format;
  if (root) root.ServiceFormat = format;
})(typeof globalThis === 'undefined' ? this : globalThis, () => {
  // Small daily noise should not look like a trend.
  const FLAT_CHANGE_PP = 0.05;
  const COST_FLAT_PCT = 1;

  function valid(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function formatErrorRate(value) {
    return valid(value) ? `${(value * 100).toFixed(2)}%` : 'n/a';
  }

  function formatPercentagePoints(value) {
    if (!valid(value)) return 'n/a';
    const points = Number((value * 100).toFixed(2));
    return `${points > 0 ? '+' : ''}${points.toFixed(2)} pp`;
  }

  function nicePercentScale(maxRate) {
    const maximumPercent = valid(maxRate) && maxRate > 0 ? maxRate * 100 : 0;
    if (maximumPercent === 0) {
      return { maxPercent: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
    }

    // Pick a 1, 2, 2.5, or 5 step that leaves four or five readable intervals.
    const rawStep = maximumPercent / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const fraction = rawStep / magnitude;
    const stepUnit = [1, 2, 2.5, 5, 10].find((unit) => unit >= fraction);
    const step = stepUnit * magnitude;
    const intervalCount = Math.ceil(maximumPercent / step - 1e-12);
    const maxPercent = intervalCount * step;
    const ticks = Array.from({ length: intervalCount + 1 }, (_, index) => Number((index * step).toPrecision(12)));
    return { maxPercent: Number(maxPercent.toPrecision(12)), ticks };
  }

  function formatPercentTick(value) {
    return valid(value) ? `${Number(value.toFixed(4))}%` : 'n/a';
  }

  function classifyRateChange(value) {
    if (!valid(value)) return { state: 'na', marker: '–', text: 'n/a' };
    const points = value * 100;
    if (Math.abs(points) < FLAT_CHANGE_PP) return { state: 'flat', marker: '–', text: 'flat' };
    return {
      state: value > 0 ? 'worse' : 'better',
      marker: value > 0 ? '▲' : '▼',
      text: formatPercentagePoints(value)
    };
  }

  function formatCost(value) {
    if (!valid(value)) return 'n/a';
    return new Intl.NumberFormat('en-US', {
      style: 'currency', currency: 'USD', maximumFractionDigits: 0
    }).format(value);
  }

  function classifyCostChange(current, previous) {
    if (!valid(current) || !valid(previous)) return { state: 'na', marker: '–', text: 'n/a' };
    const change = current - previous;
    const changePct = previous === 0 ? (change === 0 ? 0 : Infinity) : Math.abs(change / previous) * 100;
    if (change === 0 || changePct <= COST_FLAT_PCT) return { state: 'flat', marker: '–', text: 'flat' };
    return {
      state: change > 0 ? 'worse' : 'better',
      marker: change > 0 ? '▲' : '▼',
      text: `${change > 0 ? '+' : '−'}${formatCost(Math.abs(change))}`
    };
  }

  function formatLatency(value) {
    return valid(value) ? `${Math.round(value).toLocaleString('en-US')} ms` : 'n/a';
  }

  function formatDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'n/a';
    const date = new Date(`${value}T00:00:00Z`);
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date);
  }

  return {
    FLAT_CHANGE_PP,
    COST_FLAT_PCT,
    formatErrorRate,
    formatPercentagePoints,
    nicePercentScale,
    formatPercentTick,
    classifyRateChange,
    formatCost,
    classifyCostChange,
    formatLatency,
    formatDate
  };
});
