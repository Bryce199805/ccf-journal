// Public pages expose the partition tables, but can omit authenticated metrics.
// Only subject/zone pairs from a matching edition may cross this boundary.
const { availableCASPartitions } = require('./catalog_policy');
const { identityKeys } = require('./identity');
const { snapshotDigest } = require('./snapshot_digest');

function detailUrl(id) {
  return 'https://www.letpub.com.cn/index.php?journalid=' + id + '&page=journalapp&view=detail';
}

function matchesIdentity(row, page) {
  const a = identityKeys(row);
  const b = identityKeys(page);
  if (!a.name || a.name !== b.name || !/^\d+$/.test(a.journalid) || a.journalid !== b.journalid) return false;
  const known = [a.issn, a.eissn].filter(Boolean);
  const serials = [b.issn, b.eissn].filter(Boolean);
  return serials.length > 0 && serials.every(value => known.includes(value));
}

function verifiedSubjects(old, page) {
  if (!old || !page || !Array.isArray(page.smallCategories) || !page.smallCategories.length) return null;
  for (const field of ['bigCategory', 'bigZone', 'isTop', 'isReview']) {
    if (old[field] !== page[field]) return null;
  }
  if (!/^[1-4]区$/.test(old.bigZone) || !old.bigCategory) return null;
  const names = (old.smallCategory || '').trim().split(/\s{3,}/);
  if (names.length !== page.smallCategories.length) return null;
  if (old.smallCategories?.length && old.smallCategories.length !== names.length) return null;
  const pairs = [];
  for (const [i, item] of page.smallCategories.entries()) {
    if (!item?.category || names[i] !== item.category || !/^[1-4]区$/.test(item.zone)) return null;
    const known = old.smallCategories?.[i];
    if (known && (known.category !== item.category || (known.zone && known.zone !== item.zone))) return null;
    if (names.length === 1 && old.smallZone && old.smallZone !== item.zone) return null;
    pairs.push({ category: item.category, zone: item.zone });
  }
  return pairs;
}

function verifyPage(row, record) {
  const { detail, id, when } = record;
  if (record.ok !== true || record.status !== 200 || record.access !== 'public' ||
      !detail || id !== row.journalid || detail.letpubUrl !== detailUrl(id) ||
      !matchesIdentity(row, detail)) return { reason: 'identity_or_source' };
  if (!Number.isFinite(Date.parse(when)) || detail.fetchedAt !== when ||
      Date.parse(when) < Date.parse(row.lastScrapedAt || row.fetchedAt)) return { reason: 'stale_page' };
  const partitions = {};
  const skipped = [];
  const current = availableCASPartitions(row);
  const observed = availableCASPartitions(detail);
  for (const [year, old] of Object.entries({ ...current, xinrui: row.xinrui })) {
    if (!old || !/^(?:20\d{2}|xinrui)$/.test(year)) continue;
    const fresh = year === 'xinrui' ? detail.xinrui : observed[year];
    const pairs = verifiedSubjects(old, fresh);
    if (!pairs || (year === 'xinrui' && old.year && fresh.year && old.year !== fresh.year)) {
      skipped.push(year);
      continue;
    }
    partitions[year] = pairs;
  }
  if (!Object.keys(partitions).length) return { reason: 'no_matching_tables', skipped };
  return { skipped, evidence: {
    ...identityKeys(detail), checkedAt: when, sourceUrl: detailUrl(id), partitions,
    ...(partitions.xinrui && /^20\d{2}$/.test(detail.xinrui?.year) ? { xinruiYear: detail.xinrui.year } : {}),
  } };
}

function withPairs(old, pairs) {
  // Do not propagate a single legacy zone to multiple subjects.
  if (!Array.isArray(pairs) || !verifiedSubjects(old, { ...old, smallCategories: pairs })) {
    throw new Error('Partition evidence no longer matches the published subjects');
  }
  return { ...old, smallCategories: pairs.map(({ category, zone }) => ({ category, zone })),
    smallZone: pairs.length === 1 ? pairs[0].zone : '' };
}

function applyEvidence(rows, overlay) {
  if (overlay?.format !== 'ccf-partitions/v1' || overlay.snapshot !== snapshotDigest(rows) ||
      !Array.isArray(overlay.records) || overlay.checksum !== snapshotDigest(overlay.records)) {
    throw new Error('Invalid partition evidence or different published snapshot');
  }
  const records = new Map(overlay.records.map(row => [row.journalid, row]));
  if (records.size !== overlay.records.length) throw new Error('Duplicate partition evidence');
  const result = rows.map(row => {
    const record = records.get(row.journalid);
    if (!record) return row;
    records.delete(row.journalid);
    if (record.sourceUrl !== detailUrl(row.journalid) || !matchesIdentity(row, record) ||
        !Number.isFinite(Date.parse(record.checkedAt)) ||
        Date.parse(record.checkedAt) < Date.parse(row.lastScrapedAt || row.fetchedAt)) {
      throw new Error('Invalid partition evidence for journal ' + row.journalid);
    }
    const merged = { ...row };
    const annual = availableCASPartitions(row);
    const latest = Object.keys(annual).filter(key => /^20\d{2}$/.test(key)).sort().at(-1);
    for (const [year, pairs] of Object.entries(record.partitions)) {
      if (year === 'xinrui') {
        merged.xinrui = withPairs(row.xinrui, pairs);
        if (/^20\d{2}$/.test(record.xinruiYear)) merged.xinrui.year = record.xinruiYear;
      } else if (/^20\d{2}$/.test(year)) {
        merged['cas' + year] = annual[year] = withPairs(annual[year], pairs);
        merged.casPartitions = annual;
        if (year === latest) {
          merged.latestCAS = annual[year];
          merged.latestCASYear = year;
          merged.partitionCheckedAt = record.checkedAt;
        }
      } else throw new Error('Invalid partition year');
    }
    return merged;
  });
  if (records.size > 0) throw new Error('Partition evidence for unknown journal');
  return result;
}

function makeOverlay(rows, records) {
  return { format: 'ccf-partitions/v1', snapshot: snapshotDigest(rows), checksum: snapshotDigest(records), records };
}

module.exports = { applyEvidence, detailUrl, makeOverlay, verifyPage };
