const { isDeepStrictEqual } = require('node:util');
const { normalizeISSN, validISSN, validSourceURL } = require('./identity');
const { abbreviationContext } = require('./journal_abbreviations');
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

// Review the final public rows even on first publication or a repeated preview.
// A shared abbreviation is a useful lookup group, not an identity conflict.
function reviewIdentities(rows) {
  const sources = { ccf: 0, official: 0, community: 0, generated: 0 };
  const generated = [], issues = [];
  const abbreviations = new Map();
  const seenSerials = new Map();
  for (const row of rows) {
    const item = reference(row);
    const issue = (code, details = {}) => issues.push({ code, ...item, ...details });
    for (const serial of [row.issn, row.eissn, ...(row.previousISSNs || [])].filter(Boolean)) {
      if (!validISSN(serial)) issue('invalid_serial', { serial });
      const previous = seenSerials.get(serial);
      if (previous) issue('repeated_serial', { serial, previous });
      else seenSerials.set(serial, item);
    }
    const { title, rule, matches, titleID } = abbreviationContext(row);
    if (rule && !matches) issue('abbreviation_title_changed', { expectedTitle: rule.full });
    if (titleID && row.journalid && titleID !== row.journalid) {
      issue('abbreviation_id_changed', { expectedID: titleID });
    }
    const source = row.journalAbbrSource;
    if (!Object.hasOwn(sources, source)) issue('unknown_abbreviation_source');
    else {
      sources[source]++;
      if (source === 'generated') {
        generated.push({ ...item, fromTitle: (matches && rule.shortTitle) || title });
      } else if (!validSourceURL(row.journalAbbrSourceUrl)) {
        issue('invalid_abbreviation_link', { source });
      }
    }
    const key = row.journalAbbr?.trim().toUpperCase();
    if (!key) issue('missing_abbreviation');
    else {
      if (!abbreviations.has(key)) abbreviations.set(key, []);
      abbreviations.get(key).push({ ...item, source });
    }
  }
  const shared = [...abbreviations.values()].filter(group => group.length > 1);
  return { sources, generated, shared, issues };
}

function catalogChanges(before, after) {
  const review = reviewIdentities(after.payload.journals);
  const summary = {
    previous: before?.sha256 ?? null, sha256: after.sha256,
    previousCoverage: before ? coverage(before.payload.journals) : null,
    coverage: coverage(after.payload.journals),
    abbreviationSources: review.sources, sharedAbbreviations: review.shared.length, identityIssues: review.issues.length,
    added: 0, removed: 0, changed: 0, losses: {},
  };
  const report = { summary, review, added: [], removed: [], changed: [] };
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
      ...(fields.includes('journalAbbrSource') && { previousSource: old.journalAbbrSource, source: row.journalAbbrSource }),
      ...(fields.includes('issn') && { previousISSN: old.issn || null }),
      ...(fields.includes('eissn') && { previousEISSN: old.eissn || null }),
      ...(fields.includes('impactFactor') && { oldImpactFactor: old.impactFactor ?? null, impactFactor: row.impactFactor ?? null }) });
  }
  report.removed = [...remaining].map(reference);
  for (const key of ['added', 'removed', 'changed']) summary[key] = report[key].length;
  return report;
}

module.exports = { catalogChanges };
