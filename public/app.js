const $ = (selector) => document.querySelector(selector);
const svgNS = 'http://www.w3.org/2000/svg';
const {
  formatErrorRate,
  classifyRateChange,
  formatCost,
  classifyCostChange,
  formatLatency,
  formatDate,
  nicePercentScale,
  formatPercentTick
} = window.ServiceFormat;

let allSummary;
let selectedService = 'all';
let renderVersion = 0;

function node(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function svgNode(tag, attributes, content) {
  const element = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes || {})) element.setAttribute(name, value);
  if (content !== undefined) element.textContent = content;
  return element;
}

function state(name) {
  for (const id of ['loading', 'failure', 'empty', 'dashboard']) $(`#${id}`).hidden = id !== name;
}

function showError(message) {
  $('#error-message').textContent = message;
  state('failure');
}

async function getJson(url) {
  const response = await fetch(url);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Unable to load service data.');
  return body;
}

function setHash(service) {
  const hash = service === 'all' ? '#all' : `#${encodeURIComponent(service)}`;
  if (location.hash !== hash) location.hash = hash;
}

function selectionFromHash(services) {
  let value = decodeURIComponent(location.hash.slice(1) || 'all').trim().toLowerCase();
  if (value !== 'all' && !services.includes(value)) value = 'all';
  return value;
}

function changeIndicator(change) {
  const wrapper = node('span', `change ${change.state}`);
  wrapper.append(node('span', 'change-arrow', change.marker), node('span', '', change.text));
  return wrapper;
}

function appendCard(label, value, detail, extra) {
  const card = node('article', 'card');
  card.append(node('p', 'card-label', label), node('p', 'card-value', value));
  if (detail) card.append(detail);
  if (extra) card.append(extra);
  $('#cards').append(card);
}

function renderAlert(services) {
  const flagged = services.filter((service) => service.gettingWorse);
  const banner = $('#alert');
  banner.replaceChildren();
  banner.hidden = flagged.length === 0;
  if (!flagged.length) return;
  const lead = node('strong', '', 'Getting worse: ');
  banner.append(lead);
  flagged.forEach((service, index) => {
    if (index) banner.append(document.createTextNode(' · '));
    banner.append(document.createTextNode(`${service.service}: ${formatErrorRate(service.last7DaysErrorRate)} vs ${formatErrorRate(service.previous7DaysErrorRate)}`));
  });
}

function renderCards(summary, isAll) {
  const current = summary.last7Days;
  const previous = summary.previous7Days;
  const errorChange = summary.errorRateChange;
  const cards = $('#cards');
  cards.replaceChildren();

  const errorDetail = node('p', 'card-detail');
  errorDetail.append(changeIndicator(classifyRateChange(errorChange)));
  errorDetail.append(document.createTextNode(' vs previous 7 days'));
  appendCard('Error rate · last 7 days', formatErrorRate(current.errorRate), errorDetail);

  const latencyDetail = node('p', 'card-detail');
  if (isAll) {
    const worst = summary.worstP95Day;
    latencyDetail.textContent = worst
      ? `Worst day · ${worst.service} · ${formatDate(worst.date)}`
      : 'No latency data';
    appendCard('p95 latency · worst day', worst ? formatLatency(worst.p95_ms) : 'n/a', latencyDetail);
  } else {
    const worst = summary.worstP95;
    latencyDetail.textContent = worst
      ? `Worst day · ${formatLatency(worst.p95_ms)} · ${formatDate(worst.date)}`
      : 'No latency data';
    appendCard('p95 latency · median', formatLatency(summary.medianP95Ms), latencyDetail);
  }

  const costDetail = node('p', 'card-detail');
  costDetail.append(changeIndicator(classifyCostChange(current.totalCostUsd, previous.totalCostUsd)));
  costDetail.append(document.createTextNode(' vs previous 7 days'));
  const excluded = current.excludedCostDays > 0
    ? node('small', 'excluded', `${current.excludedCostDays} days excluded`)
    : null;
  appendCard('Total cost · last 7 days', formatCost(current.totalCostUsd), costDetail, excluded);
}

function sortedServices(services) {
  return [...services].sort((a, b) => {
    const left = a.errorRateChange;
    const right = b.errorRateChange;
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    return (right || 0) - (left || 0) || a.service.localeCompare(b.service);
  });
}

function renderServices(services) {
  const body = $('#service-rows');
  body.replaceChildren();
  for (const service of sortedServices(services)) {
    const row = node('tr');
    row.tabIndex = 0;
    row.dataset.selectable = 'true';
    row.setAttribute('aria-selected', String(selectedService === service.service));
    const name = node('td', 'service-name', service.service);
    const current = node('td', '', formatErrorRate(service.last7DaysErrorRate));
    const previous = node('td', '', formatErrorRate(service.previous7DaysErrorRate));
    const changeCell = node('td');
    changeCell.append(changeIndicator(classifyRateChange(service.errorRateChange)));
    const latency = node('td', '', formatLatency(service.medianP95Ms));
    const statusCell = node('td');
    statusCell.append(node('span', service.gettingWorse ? 'status bad' : 'status good', service.gettingWorse ? 'Getting worse' : 'OK'));
    row.append(name, current, previous, changeCell, latency, statusCell);
    row.addEventListener('click', () => chooseService(service.service));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        chooseService(service.service);
      }
    });
    body.append(row);
  }
}

function chartEmpty(message) {
  const chart = $('#chart');
  chart.replaceChildren(node('p', 'chart-empty', message));
}

function renderChart(service, days, previousRate, context) {
  const chart = $('#chart');
  chart.replaceChildren();
  $('#chart-heading').textContent = service ? `Daily error rate · ${service}` : 'Daily error rate';
  $('#chart-context').textContent = context || '';
  $('#chart-context').hidden = !context;
  if (!service) return chartEmpty('Pick a service to view its daily error rate.');
  if (!days.length) return chartEmpty(`No daily data is available for ${service}.`);
  const width = 900;
  const height = 280;
  const margin = { top: 28, right: 22, bottom: 42, left: 72 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const rates = days.map((day) => day.errorRate).filter((value) => value !== null && Number.isFinite(value));
  if (!rates.length) return chartEmpty(`No daily error rates are available for ${service}.`);
  const maxRate = Math.max(...rates, Number.isFinite(previousRate) ? previousRate : 0);
  const scale = nicePercentScale(maxRate);
  const axisMax = scale.maxPercent / 100;
  const x = (index) => margin.left + (days.length <= 1 ? plotWidth / 2 : index * plotWidth / (days.length - 1));
  const y = (value) => margin.top + plotHeight - value / axisMax * plotHeight;

  const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-labelledby': 'chart-svg-title chart-svg-desc' });
  svg.append(svgNode('title', { id: 'chart-svg-title' }, `Daily error rate for ${service}`));
  const gapDates = days.filter((day) => day.errorRate === null).map((day) => formatDate(day.date));
  svg.append(svgNode('desc', { id: 'chart-svg-desc' }, gapDates.length
    ? `Error rate by day. Gaps are shown for ${gapDates.join(', ')}; missing data is not zero.`
    : 'Request-weighted daily error rate.'));

  for (const tick of scale.ticks) {
    const value = tick / 100;
    const yy = y(value);
    svg.append(svgNode('line', { x1: margin.left, y1: yy, x2: width - margin.right, y2: yy, class: 'grid-line' }));
    svg.append(svgNode('text', { x: margin.left - 10, y: yy + 4, class: 'axis-label', 'text-anchor': 'end' }, formatPercentTick(tick)));
  }
  svg.append(svgNode('line', { x1: margin.left, y1: margin.top, x2: margin.left, y2: height - margin.bottom, class: 'axis-line' }));
  svg.append(svgNode('line', { x1: margin.left, y1: height - margin.bottom, x2: width - margin.right, y2: height - margin.bottom, class: 'axis-line' }));
  svg.append(svgNode('text', {
    x: 18,
    y: margin.top + plotHeight / 2,
    class: 'axis-title',
    transform: `rotate(-90 18 ${margin.top + plotHeight / 2})`,
    'text-anchor': 'middle'
  }, 'Error rate (%)'));
  if (Number.isFinite(previousRate)) {
    const referenceY = y(previousRate);
    svg.append(svgNode('line', {
      x1: margin.left,
      y1: referenceY,
      x2: width - margin.right,
      y2: referenceY,
      class: 'previous-rate-line'
    }));
    svg.append(svgNode('text', {
      x: width - margin.right - 3,
      y: referenceY - 5,
      class: 'reference-label',
      'text-anchor': 'end'
    }, 'previous 7-day rate'));
  }

  let segment = [];
  const segments = [];
  days.forEach((day, index) => {
    if (day.errorRate === null || !Number.isFinite(day.errorRate)) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else segment.push({ x: x(index), y: y(day.errorRate) });
  });
  if (segment.length) segments.push(segment);
  for (const points of segments) {
    const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
    svg.append(svgNode('path', { d: path, class: 'chart-line' }));
    for (const point of points) svg.append(svgNode('circle', { cx: point.x, cy: point.y, r: 3.5, class: 'chart-dot' }));
  }
  days.forEach((day, index) => {
    if (day.errorRate !== null && Number.isFinite(day.errorRate)) return;
    const xx = x(index);
    const yy = height - margin.bottom;
    const marker = svgNode('g', { class: 'gap-marker', 'aria-label': `Missing data ${formatDate(day.date)}` });
    marker.append(svgNode('line', { x1: xx - 5, y1: yy - 5, x2: xx + 5, y2: yy + 5 }));
    marker.append(svgNode('line', { x1: xx + 5, y1: yy - 5, x2: xx - 5, y2: yy + 5 }));
    marker.append(svgNode('title', {}, `Missing data: ${formatDate(day.date)}`));
    svg.append(marker);
  });
  const labelIndexes = new Set([0, Math.floor((days.length - 1) / 2), days.length - 1]);
  days.forEach((day, index) => {
    if (!labelIndexes.has(index)) return;
    svg.append(svgNode('text', { x: x(index), y: height - 12, class: 'axis-label', 'text-anchor': 'middle' }, formatDate(day.date)));
  });
  chart.append(svg);
}

function renderNotes(notes) {
  const list = $('#notes');
  list.replaceChildren();
  $('#notes-summary').textContent = `${notes.length} data notes`;
  for (const note of notes) list.append(node('li', '', note));
}

async function renderSelection() {
  const version = ++renderVersion;
  const isAll = selectedService === 'all';
  let summary = allSummary;
  let chartService = selectedService;
  let chartContext = '';
  let previousRate = null;
  try {
    if (isAll) {
      const flagged = allSummary.services.filter((item) => item.gettingWorse);
      const candidates = [...(flagged.length ? flagged : allSummary.services)];
      candidates.sort((a, b) => (b.errorRateChange ?? -Infinity) - (a.errorRateChange ?? -Infinity));
      chartService = candidates[0]?.service || '';
      const serviceName = chartService || '';
      chartContext = flagged.length
        ? `Showing ${serviceName}, the service getting worse. Select another service to change it.`
        : serviceName
          ? `Showing ${serviceName}, the service with the largest error-rate change. Select another service to change it.`
          : '';
      previousRate = candidates[0]?.previous7DaysErrorRate ?? null;
    } else {
      summary = await getJson(`/api/summary?service=${encodeURIComponent(selectedService)}`);
      previousRate = summary.previous7Days.errorRate;
    }
    const dailyPromise = chartService
      ? getJson(`/api/daily?service=${encodeURIComponent(chartService)}`)
      : Promise.resolve({ days: [] });
    const daily = await dailyPromise;
    if (version !== renderVersion) return;

    renderCards(summary, isAll);
    renderAlert(allSummary.services);
    renderServices(allSummary.services);
    renderChart(chartService, daily.days, previousRate, chartContext);
    renderNotes(allSummary.notes);
    state('dashboard');
  } catch (error) {
    if (version === renderVersion) showError(error.message);
  }
}

function chooseService(service) {
  selectedService = service;
  $('#service-filter').value = service;
  setHash(service);
  renderSelection();
}

function populateFilter(services) {
  const select = $('#service-filter');
  select.replaceChildren();
  const all = document.createElement('option');
  all.value = 'all';
  all.textContent = 'All services';
  select.append(all);
  for (const service of services) {
    const option = document.createElement('option');
    option.value = service;
    option.textContent = service;
    select.append(option);
  }
}

async function load() {
  state('loading');
  try {
    allSummary = await getJson('/api/summary');
    if (!allSummary.services.length) {
      state('empty');
      return;
    }
    populateFilter(allSummary.services.map((service) => service.service).sort());
    selectedService = selectionFromHash(allSummary.services.map((service) => service.service));
    $('#service-filter').value = selectedService;
    const current = allSummary.last7Days;
    const previous = allSummary.previous7Days;
    $('#period').textContent = `${formatDate(current.start)} to ${formatDate(current.end)} vs ${formatDate(previous.start)} to ${formatDate(previous.end)}`;
    const filter = $('.filter-label');
    let headerMeta = $('.header-meta');
    if (!headerMeta) {
      headerMeta = node('div', 'header-meta');
      filter.replaceWith(headerMeta);
      headerMeta.append(filter);
    }
    let asOf = $('#data-as-of');
    if (!asOf) {
      asOf = node('p', 'as-of');
      asOf.id = 'data-as-of';
      headerMeta.append(asOf);
    }
    asOf.textContent = `Data as of ${formatDate(allSummary.latestDate)}`;
    renderSelection();
  } catch (error) {
    showError(error.message);
  }
}

$('#service-filter').addEventListener('change', (event) => chooseService(event.target.value));
$('#retry').addEventListener('click', load);
window.addEventListener('hashchange', () => {
  if (!allSummary) return;
  const available = allSummary.services.map((service) => service.service);
  const next = selectionFromHash(available);
  if (next !== selectedService) {
    selectedService = next;
    $('#service-filter').value = next;
    renderSelection();
  }
});

load();
