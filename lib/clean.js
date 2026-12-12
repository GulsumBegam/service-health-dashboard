function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function sameValues(left, right) {
  const leftValues = { ...left };
  const rightValues = { ...right };
  delete leftValues.service;
  delete rightValues.service;
  return stableStringify(leftValues) === stableStringify(rightValues);
}

function format(value) {
  return typeof value === 'number' ? value.toLocaleString('en-US') : String(value);
}

function clean(input) {
  const notes = [];
  const candidates = [];

  for (const source of Array.isArray(input) ? input : []) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      notes.push({ date: '', service: '', text: 'Skipped a row because it is not an object.' });
      continue;
    }

    // Work on a copy so callers can safely reuse their source data.
    const row = { ...source };
    const originalService = row.service;
    const wasCanonical = typeof originalService === 'string'
      && originalService === originalService.trim().toLowerCase();
    if (typeof row.service === 'string') row.service = row.service.trim().toLowerCase();
    candidates.push({ row, originalService, wasCanonical });
  }

  candidates.sort((left, right) => {
    const leftKey = `${left.row.date}\0${left.row.service}`;
    const rightKey = `${right.row.date}\0${right.row.service}`;
    if (leftKey !== rightKey) return leftKey.localeCompare(rightKey);
    if (left.wasCanonical !== right.wasCanonical) return left.wasCanonical ? -1 : 1;
    return stableStringify({ ...left.row, service: left.originalService })
      .localeCompare(stableStringify({ ...right.row, service: right.originalService }));
  });

  const rows = [];
  const normalizedCounts = new Map();
  for (let index = 0; index < candidates.length;) {
    const first = candidates[index];
    const key = JSON.stringify([first.row.date, first.row.service]);
    const group = [];
    while (index < candidates.length
      && JSON.stringify([candidates[index].row.date, candidates[index].row.service]) === key) {
      group.push(candidates[index]);
      index += 1;
    }

    // Canonical names sort first; remaining ties sort by stable row content.
    const kept = group[0];
    const row = { ...kept.row };
    rows.push(row);
    if (kept.originalService !== row.service) {
      if (!normalizedCounts.has(row.service)) normalizedCounts.set(row.service, []);
      normalizedCounts.get(row.service).push(row.date);
    }
    if (typeof row.cost_usd === 'number' && row.cost_usd < 0) {
      notes.push({ date: row.date, service: row.service, text: `${row.date}: ${row.service} had negative cost; cost was excluded from totals.` });
      row.cost_usd = null;
    }
    if (row.p95_ms === null) {
      notes.push({ date: row.date, service: row.service, text: `${row.date}: ${row.service} has null p95_ms; it is excluded from latency statistics.` });
    }

    for (const excluded of group.slice(1)) {
      if (sameValues(kept.row, excluded.row)) {
        notes.push({ date: row.date, service: row.service, text: `${row.date}: duplicate ${row.service} row was dropped.` });
        continue;
      }
      const reason = kept.wasCanonical !== excluded.wasCanonical
        ? 'the lowercase canonical name was preferred'
        : 'neither name had canonical priority, so stable row ordering selected the retained row';
      const collisionText = `${row.date}: ${group.length} rows normalize to ${row.service}. Kept the ${kept.wasCanonical ? 'lowercase ' : ''}${kept.originalService} row (${format(kept.row.requests)} requests, p95 ${format(kept.row.p95_ms)} ms). Excluded the ${excluded.originalService} row (${format(excluded.row.requests)} requests, p95 ${format(excluded.row.p95_ms)} ms): ${reason}. It was excluded, not reassigned.`;
      notes.push({ date: row.date, service: row.service, text: collisionText });
    }
  }

  for (const [service, dates] of normalizedCounts) {
    const sortedDates = [...new Set(dates)].sort();
    const firstDate = sortedDates[0];
    const listedDates = sortedDates.join(', ');
    notes.push({
      date: firstDate,
      service,
      text: `Service names were normalized to ${service} on ${listedDates} (${dates.length} retained ${dates.length === 1 ? 'row' : 'rows'}).`
    });
  }

  const serviceRows = new Map();
  for (const row of rows) {
    if (!serviceRows.has(row.service)) serviceRows.set(row.service, new Set());
    serviceRows.get(row.service).add(row.date);
  }
  for (const [service, dates] of serviceRows) {
    const ordered = [...dates].sort();
    const start = new Date(`${ordered[0]}T00:00:00Z`);
    const end = new Date(`${ordered.at(-1)}T00:00:00Z`);
    for (const day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
      const date = day.toISOString().slice(0, 10);
      if (!dates.has(date)) {
        notes.push({ date, service, text: `${date}: ${service} has no usage row; shown as a gap, not zero.` });
      }
    }
  }

  rows.sort((left, right) => left.date.localeCompare(right.date) || left.service.localeCompare(right.service));
  notes.sort((left, right) => left.date.localeCompare(right.date)
    || left.service.localeCompare(right.service)
    || left.text.localeCompare(right.text));
  return { rows, notes: notes.map((note) => note.text) };
}

module.exports = { clean };
