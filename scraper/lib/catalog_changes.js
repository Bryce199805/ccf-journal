const { isDeepStrictEqual } = require('node:util');
const { normalizeISSN } = require('./identity');
const { getLatestCASPartition } = require('./catalog_policy');

// Compare only the public catalog. A stable total can hide a loss of
// reviewed metrics on one journal and a gain on another.
function coverageOf(row) {
  const cas = row.latestCAS || getLatestCASPartition(row);
  const pairs = Array.isArray(cas?.smallCategories) ? cas.smallCategories.filter(pair =>
    typeof pair?.category === 'string' && pair.category.trim() && /^[1-4]区$/.test(pair.zone)) : [];
  const hasIF = String(row.impactFactor ?? '').trim() !== '' && Number.isFinite(Number(row.impactFactor));
  return {
    impactFactors: Number(hasIF),
    reviewedIF: Number(hasIF && !!row.impactFactorReview),
    previousIF: Number(row.impactFactorReview?.previous != null),
    jcrZones: Number(/^[1-4]区$/.test(row.wosZone)),
    casZones: Number(/^[1-4]区$/.test(cas?.bigZone)),
    casSubjects: Number(pairs.length > 0),
    casPairs: pairs.length,
    electronicISSNs: Number(!!row.eissn),
    sourcedAbbreviations: Number(['ccf', 'official', 'community'].includes(row.journalAbbrSource)),
  };
}

function coverage(rows) {
  const totals = coverageOf({});
  for (const row of rows) {
    for (const [key, n] of Object.entries(coverageOf(row))) totals[key] += n;
  }
  return totals;
}

function reference(row) {
  return { journalid: row.journalid, issn: row.issn, eissn: row.eissn,
    abbr: row.journalAbbr, title: row.ccfFull || row.name };
}

function serials(row) {
  return [row.issn, row.eissn].map(normalizeISSN).filter(Boolean);
}

function uniqueSerials(rows) {
  const index = new Map();
  for (const row of rows) {
    for (const id of new Set(serials(row))) index.set(id, index.has(id) ? null : row);
  }
  return index;
}

function catalogChanges(before, after) {
  const summary = {
    previous: before?.sha256 ?? null, sha256: after.sha256,
    previousCoverage: before ? coverage(before.payload.journals) : null,
    coverage: coverage(after.payload.journals),
    added: 0, removed: 0, changed: 0, losses: {},
  };
  const report = { summary, added: [], removed: [], changed: [] };
  if (!before || before.sha256 === after.sha256) return report;

  // Never pair different LetPub IDs just because their titles or abbreviations
  // match. Unique serials also work for catalog-only records gaining details.
  const remaining = new Set(before.payload.journals);
  const byID = new Map(before.payload.journals.filter(row => row.journalid).map(row => [row.journalid, row]));
  const bySerial = uniqueSerials(remaining);
  const incomingSerials = uniqueSerials(after.payload.journals);
  const incomingIDs = new Set(after.payload.journals.map(row => row.journalid).filter(Boolean));
  for (const row of after.payload.journals) {
    let old = byID.get(row.journalid);
    if (!old) {
      const candidates = new Set(serials(row).filter(id => incomingSerials.get(id)).map(id => bySerial.get(id)).filter(Boolean));
      const [candidate] = candidates;
      if (candidates.size === 1 && (!candidate.journalid || (!row.journalid && !incomingIDs.has(candidate.journalid)))) {
        old = candidate;
      }
    }
    if (!remaining.delete(old)) {
      report.added.push(reference(row));
      continue;
    }
    const fields = [...new Set([...Object.keys(old), ...Object.keys(row)])]
      .filter(key => !isDeepStrictEqual(old[key], row[key])).sort();
    if (!fields.length) continue;
    const current = coverageOf(row), lost = [];
    for (const [key, n] of Object.entries(coverageOf(old))) {
      if (n <= current[key]) continue;
      lost.push(key);
      summary.losses[key] = (summary.losses[key] || 0) + n - current[key];
    }
    report.changed.push({ ...reference(row), fields, lost,
      ...(fields.includes('journalAbbr') && { previousAbbr: old.journalAbbr }),
      ...(fields.includes('impactFactor') && { oldImpactFactor: old.impactFactor ?? null, impactFactor: row.impactFactor ?? null }) });
  }
  report.removed = [...remaining].map(reference);
  for (const key of ['added', 'removed', 'changed']) summary[key] = report[key].length;
  return report;
}

module.exports = { catalogChanges };
