// Review a single field against two sources. A public page is never a
// replacement snapshot for a journal that already has metrics.
const { normalizeName, validISSN } = require('./identity');
const { journalFields } = require('./journal_fields');
const { detailUrl } = require('./partition_evidence');
const { snapshotDigest } = require('./snapshot_digest');

function positive(value) {
  return typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) && Number(value) > 0;
}

function publicUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

function sameTitle(row, name) {
  const key = normalizeName(name);
  return key && [row.name, row.ccfFull].some(title => normalizeName(title) === key);
}

// An annual table can omit the subtitle present on a metrics page. Only
// accept a reviewed title for this exact journal and pair of serials.
function matchesAnnualTitle(row, annual, corrections) {
  if (sameTitle(row, annual?.title)) return true;
  if (!annual?.title || annual.serial !== row.eissn || !validISSN(row.issn)) return false;
  return corrections.some(item => item.kind === 'verified_eissn' && item.journalid === row.journalid &&
    item.issn === row.issn && item.changes.eissn.after === row.eissn &&
    item.title === (row.ccfFull || row.name) && item.annualTitle === annual.title);
}

function verifySerial(row, serial, link) {
  if (!validISSN(serial)) return false;
  if ([row.issn, row.eissn].includes(serial)) return !link;
  // Complete a missing eISSN only when a separate serial authority connects
  // both identifiers to this same title. Never replace an existing number.
  return !row.eissn && validISSN(row.issn) && /^https:\/\/openalex\.org\/S\d+$/.test(link?.id) &&
    sameTitle(row, link.display_name) && Array.isArray(link.issn) && link.issn.length === 2 &&
    link.issn.includes(row.issn) && link.issn.includes(serial);
}

function verifyPage(row, page, checkedAt, corrections) {
  if (!page || !/^[1-9]\d*$/.test(row.journalid) || page.journalid !== row.journalid ||
      page.letpubUrl !== detailUrl(row.journalid) || !sameTitle(row, page.name) ||
      !Number.isFinite(Date.parse(page.fetchedAt)) || !Number.isFinite(Date.parse(checkedAt)) ||
      Date.parse(page.fetchedAt) > Date.parse(checkedAt) ||
      Date.parse(page.fetchedAt) < Date.parse(row.lastScrapedAt || row.fetchedAt)) return false;
  if (!page.issn && !page.eissn) return false;
  if (row.previousISSNs && page.issn === row.previousISSNs[0] &&
      (!page.eissn || page.eissn === row.previousISSNs[1])) return true;
  if (page.issn === row.eissn && (!page.eissn || page.eissn === row.eissn)) {
    // Accept a source that put the online serial in the print slot only
    // for an explicitly reviewed correction to this same title and pair.
    if (corrections.some(rule => rule.kind === 'verified_print_issn' && rule.journalid === row.journalid &&
        rule.title === (row.ccfFull || row.name) && rule.eissn === row.eissn &&
        rule.changes.issn.before === page.issn && rule.changes.issn.after === row.issn &&
        validISSN(row.issn) && validISSN(row.eissn))) return true;
  }
  if (page.issn && (row.issn !== page.issn || !validISSN(page.issn))) return false;
  if (!page.eissn || (row.eissn === page.eissn && validISSN(page.eissn))) return true;
  const correction = corrections.find(item => item.kind === 'verified_eissn' && item.journalid === row.journalid);
  const old = correction?.changes.eissn;
  return old && correction.issn === page.issn && row.eissn === old.after && page.eissn === old.before;
}

function validRank(item, index) {
  if (!item?.subject || !index || item.subset !== index || !/^Q[1-4]$/.test(item.quartile) ||
      !/^[1-9]\d*\/[1-9]\d*$/.test(item.rank)) return false;
  const [rank, size] = item.rank.split('/').map(Number);
  return rank <= size;
}

// A corrected namesake starts with only the identity from the official
// catalog. Allow its first public snapshot only with both serials and a
// separately reviewed set of JIF rows. Preserve the publisher's official URL.
function initialMetrics(row, page, ranking) {
  if (row.wosStatus !== 'source_missing' || row.lastScrapedAt || row.fetchedAt || row.impactFactor != null ||
      row.metricsAudit || row.jif?.length || !row.isCCF || !validISSN(row.issn) || !validISSN(row.eissn) ||
      row.issn !== page.issn || row.eissn !== page.eissn ||
      !Array.isArray(ranking?.sources) || !ranking.sources.every(publicUrl) ||
      new Set(ranking.sources.map(url => new URL(url).hostname)).size < 2 ||
      !Array.isArray(ranking.rows) || !ranking.rows.length ||
      !ranking.rows.every(item => validRank(item, page.sciType)) ||
      new Set(ranking.rows.map(item => item.subject)).size !== ranking.rows.length) {
    throw new Error('Invalid initial journal metrics for ' + row.journalid);
  }
  const fields = `letpubUrl fetchedAt publisher country language periodicity researchArea isOA goldOARatio
    submissionUrl realtimeIF selfCitationRate hIndex citeScore sjr snip citeScoreRankings reviewSpeed
    acceptanceRate articleCount sciType letpubScore xinrui casPartitions latestCASYear latestCAS cas2023 cas2025`.split(/\s+/);
  const metrics = Object.fromEntries(fields.filter(key => Object.hasOwn(page, key)).map(key => [key, page[key]]));
  metrics.jif = ranking.rows.map(({ subject, subset, quartile, rank }) => ({ subject, subset, quartile, rank }));
  metrics.lastScrapedAt = page.fetchedAt;
  if (page.latestCAS?.smallCategories?.length) metrics.partitionCheckedAt = page.fetchedAt;
  return { ...metrics, ...journalFields(metrics) };
}

function reviewedJournal(row, record, corrections) {
  const { page, annual, checkedAt, serialLink, ranking } = record;
  if (!verifyPage(row, page, checkedAt, corrections) || !matchesAnnualTitle(row, annual, corrections) ||
      !verifySerial(row, annual.serial, serialLink) || !publicUrl(annual.sourceUrl) ||
      !Number.isInteger(annual.edition) || annual.edition < 2000 || annual.edition > new Date(checkedAt).getUTCFullYear() ||
      !positive(annual.impactFactor) || !positive(page.impactFactor) || Number(page.impactFactor) !== Number(annual.impactFactor) ||
      ((row.metricsAudit || row.detailAccessMode === 'authenticated') && Number(row.impactFactor) !== Number(page.impactFactor)) ||
      (!ranking && row.wosStatus !== 'available')) {
    throw new Error('Unverified impact factor for journal ' + row.journalid);
  }
  const review = { edition: annual.edition, checkedAt, sourceUrl: annual.sourceUrl };
  if (positive(annual.previous) && Number(annual.previous) === Number(row.impactFactor)) {
    review.previous = Number(row.impactFactor);
  }
  return {
    ...row, ...(ranking && initialMetrics(row, page, ranking)),
    ...(serialLink && { eissn: annual.serial }),
    impactFactor: Number(row.impactFactor) === Number(page.impactFactor) ? row.impactFactor : page.impactFactor,
    impactFactorReview: review,
  };
}

function makeMetricReview(snapshot, records) {
  return { format: 'ccf-metrics/v1', snapshot, checksum: snapshotDigest(records), records };
}

function applyMetricReview(rows, overlay, snapshot, corrections = []) {
  if (overlay?.format !== 'ccf-metrics/v1' || overlay.snapshot !== snapshot ||
      !Array.isArray(overlay.records) || overlay.checksum !== snapshotDigest(overlay.records)) {
    throw new Error('Invalid metric review or different published snapshot');
  }
  const records = new Map(overlay.records.map(record => [record.page.journalid, record]));
  if (records.size !== overlay.records.length) throw new Error('Duplicate metric review');
  const serials = new Set(rows.flatMap(row => [row.issn, row.eissn]).filter(Boolean));
  const result = rows.map(row => {
    const record = records.get(row.journalid);
    if (!record) return row;
    records.delete(row.journalid);
    const updated = reviewedJournal(row, record, corrections);
    if (updated.eissn && !row.eissn) {
      if (serials.has(updated.eissn)) throw new Error('Duplicate eISSN in metric review');
      serials.add(updated.eissn);
    }
    return updated;
  });
  if (records.size) throw new Error('Metric review for unknown journal');
  return result;
}

module.exports = { applyMetricReview, makeMetricReview };
