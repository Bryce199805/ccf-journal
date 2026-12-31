const test = require('node:test');
const assert = require('node:assert/strict');
const { applyMetricReview, makeMetricReview } = require('./metric_evidence');
const { detailUrl } = require('./partition_evidence');
const { snapshotDigest } = require('./snapshot_digest');

const row = {
  name: 'Journal One', journalid: '17', issn: '1000-9000', eissn: '1860-4749', isCCF: true,
  wosStatus: 'available', impactFactor: '1.300', lastScrapedAt: '2026-09-12T00:00:00Z',
  officialUrl: 'https://journal.example/', jif: [{ subject: 'Software', quartile: 'Q3' }],
};
const snapshot = snapshotDigest([row]);
const record = {
  page: { name: 'JOURNAL ONE', journalid: '17', issn: row.issn, eissn: row.eissn,
    letpubUrl: detailUrl('17'), impactFactor: '1.800', fetchedAt: '2026-10-01T00:00:00Z',
    isCCF: false, officialUrl: 'https://example.org/', jif: [], realtimeIF: '2.5' },
  annual: { title: row.name, serial: row.eissn, impactFactor: '1.8', previous: '1.3', edition: 2026,
    sourceUrl: 'https://example.org/table.pdf#page=2' },
  checkedAt: '2026-10-02T00:00:00Z',
};

function review(item = record, old = row) {
  return applyMetricReview([old], makeMetricReview(snapshot, [item]), snapshot)[0];
}

test('review changes only the annual impact factor, not protected metrics or scrape dates', () => {
  const current = review();
  assert.deepEqual(current, { ...row, impactFactor: '1.800', impactFactorReview: {
    sourceUrl: record.annual.sourceUrl, edition: 2026, checkedAt: record.checkedAt, previous: 1.3,
  } });
  assert.equal(row.impactFactor, '1.300');
  assert.throws(() => review(record, { ...row, metricsAudit: {} }), /Unverified/);
  assert.throws(() => review(record, { ...row, detailAccessMode: 'authenticated' }), /Unverified/);
  const same = review(record, { ...row, metricsAudit: {}, impactFactor: '1.8' });
  assert.equal(same.impactFactor, '1.8');
  assert.equal(same.impactFactorReview.previous, undefined);
});

test('rejects competing identities, unsupported values, stale evidence and unverified editions', () => {
  for (const page of [{ journalid: '23' }, { name: 'Other' }, { issn: '1558-254X' }, { issn: '', eissn: '' },
    { letpubUrl: detailUrl('18') }, { fetchedAt: '2025-12-01' }, { fetchedAt: '2026-12-01' },
    { impactFactor: '0' }, { impactFactor: '1.8a' }, { impactFactor: '1.7' }]) {
    assert.throws(() => review({ ...record, page: { ...record.page, ...page } }));
  }
  for (const annual of [{ title: 'Other' }, { serial: '1558-254X' }, { sourceUrl: 'javascript:void 0' },
    { edition: 2027 }, { impactFactor: '1.6' }, { impactFactor: 'NaN' }]) {
    assert.throws(() => review({ ...record, annual: { ...record.annual, ...annual } }), /Unverified/);
  }
  assert.throws(() => review({ ...record, checkedAt: 'bad' }), /Unverified/);
  assert.throws(() => review(record, { ...row, wosStatus: 'not_indexed' }), /Unverified/);
});

test('an online serial in the primary slot requires a verified print correction for the exact journal', () => {
  const item = { ...record, page: { ...record.page, issn: row.eissn, eissn: '' } };
  const rule = { kind: 'verified_print_issn', journalid: row.journalid, title: row.name,
    eissn: row.eissn, changes: { issn: { before: row.eissn, after: row.issn } } };
  const apply = (rules, value = item) =>
    applyMetricReview([row], makeMetricReview(snapshot, [value]), snapshot, rules)[0];
  assert.equal(apply([rule]).impactFactorReview.edition, 2026);
  assert.equal(apply([rule], { ...item, page: { ...item.page, eissn: row.eissn } }).issn, row.issn);
  assert.throws(() => apply([]), /Unverified/);
  for (const change of [{ title: 'Other' }, { journalid: '18' }, { eissn: '1879-2693' },
    { changes: { issn: { before: row.eissn, after: '0016-0032' } } }]) {
    assert.throws(() => apply([{ ...rule, ...change }]), /Unverified/);
  }
  assert.throws(() => apply([rule], { ...item, page: { ...item.page, eissn: row.issn } }), /Unverified/);
});

test('a reviewed annual title is tied to the publication name, ID and both serials', () => {
  const full = 'Journal One - Applications';
  const local = { ...row, name: full };
  const item = { ...record, page: { ...record.page, name: full, eissn: '' } };
  const rule = { kind: 'verified_eissn', journalid: row.journalid, title: full,
    annualTitle: row.name, issn: row.issn, changes: { eissn: { after: row.eissn } } };
  const apply = (rules, value = item) =>
    applyMetricReview([local], makeMetricReview(snapshot, [value]), snapshot, rules)[0];
  assert.equal(apply([rule]).impactFactorReview.edition, 2026);
  assert.throws(() => apply([]), /Unverified/);
  for (const change of [{ title: 'Other' }, { journalid: '18' }, { annualTitle: 'Journal' },
    { issn: '0016-0032' }, { changes: { eissn: { after: '1879-2693' } } }]) {
    assert.throws(() => apply([{ ...rule, ...change }]), /Unverified/);
  }
  assert.throws(() => apply([rule], { ...item, annual: { ...item.annual, serial: row.issn } }), /Unverified/);
  assert.throws(() => apply([rule], record), /Unverified/);
});

test('review manifest is tied to the input snapshot, ordered records and unique journal IDs', () => {
  const proof = makeMetricReview(snapshot, [record]);
  assert.throws(() => applyMetricReview([row], proof, 'other'), /snapshot/);
  assert.throws(() => applyMetricReview([row], { ...proof, records: [] }, snapshot), /Invalid/);
  assert.throws(() => applyMetricReview([row], makeMetricReview(snapshot, [record, record]), snapshot), /Duplicate/);
  assert.throws(() => applyMetricReview([], proof, snapshot), /unknown/);
});

test('adding an electronic serial requires two matching sources and must not collide', () => {
  const old = { ...row, eissn: '' };
  const item = { ...record, page: { ...record.page, eissn: '' },
    serialLink: { id: 'https://openalex.org/S1', display_name: row.name, issn: [row.issn, row.eissn] } };
  assert.equal(review(item, old).eissn, row.eissn);
  assert.throws(() => review({ ...item, serialLink: null }, old), /Unverified/);
  assert.throws(() => review({ ...item, serialLink: { ...item.serialLink, display_name: 'Other' } }, old), /Unverified/);
  assert.throws(() => review(item, row), /Unverified/);
  assert.throws(() => applyMetricReview([old, { issn: row.eissn }], makeMetricReview(snapshot, [item]), snapshot), /Duplicate/);
});

test('first snapshot for an isolated namesake requires two serials and separately corroborated JIF rows', () => {
  const empty = { ...row, impactFactor: null, lastScrapedAt: null, wosStatus: 'source_missing', jif: [] };
  const item = { ...record, page: { ...record.page, sciType: 'SCIE' }, ranking: {
    rows: [{ subject: 'Hardware', subset: 'SCIE', quartile: 'Q4', rank: '46/60' },
      { subject: 'Software', subset: 'SCIE', quartile: 'Q3', rank: '81/128' }],
    sources: ['https://one.example/', 'https://two.example/'],
  } };
  const initial = review(item, empty);
  assert.equal(initial.isCCF, true);
  assert.equal(initial.officialUrl, row.officialUrl);
  assert.equal(initial.lastScrapedAt, record.page.fetchedAt);
  assert.equal(initial.wosZone, '3区');
  assert.equal(initial.wosStatus, 'available');
  assert.deepEqual(initial.jif, item.ranking.rows);
  assert.throws(() => review(item), /initial/);
  assert.throws(() => review({ ...item, page: { ...item.page, eissn: '' } }, empty), /initial/);
  assert.throws(() => review({ ...item, ranking: { ...item.ranking, sources: ['https://one.example/'] } }, empty), /initial/);
  assert.throws(() => review({ ...item, ranking: { ...item.ranking, rows: [item.ranking.rows[0], item.ranking.rows[0]] } }, empty), /initial/);
});
