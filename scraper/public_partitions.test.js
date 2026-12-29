const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { collect, audit } = require('./public_partitions');
const { applyEvidence, detailUrl, makeOverlay, verifyPage } = require('./lib/partition_evidence');
const { snapshotDigest } = require('./lib/snapshot_digest');

const old = {
  bigCategory: '计算机科学', bigZone: '2区', isTop: false, isReview: false,
  smallCategory: '人工智能    软件工程', smallZone: '4区',
};
const pairs = [{ category: '人工智能', zone: '3区' }, { category: '软件工程', zone: '1区' }];
const fresh = { ...old, smallCategories: pairs, smallZone: '' };
const row = {
  journalid: '42', name: 'Journal A', issn: '1234-5678', eissn: '9876-5432',
  lastScrapedAt: '2026-01-01T00:00:00Z', wosZone: '2区', jif: [{ quartile: 'Q2' }], impactFactor: '5',
  latestCASYear: '2025', cas2025: old, casPartitions: { 2025: old }, latestCAS: old, xinrui: old,
};
const when = '2026-02-05T00:00:00Z';
const record = {
  ok: true, id: '42', access: 'public', status: 200, when,
  detail: {
    name: 'JOURNAL A', journalid: '42', issn: '1234-5678', letpubUrl: detailUrl('42'), fetchedAt: when,
    casPartitions: { 2025: fresh }, xinrui: { ...fresh, year: '2026' },
    wosZone: '', jif: [], impactFactor: '9', cookie: 'do not store',
  },
};

test('partition supplement adds only confirmed rows without changing the published snapshot or authenticated fields', () => {
  const before = structuredClone(row);
  const { evidence } = verifyPage(row, record);
  const overlay = makeOverlay([row], [evidence]);
  assert.doesNotMatch(JSON.stringify(overlay), /cookie|impactFactor|wosZone/);
  const [result] = applyEvidence([row], overlay);
  assert.deepEqual(row, before);
  assert.equal(result.partitionCheckedAt, when);
  for (const key of ['wosZone', 'jif', 'impactFactor', 'eissn', 'lastScrapedAt']) assert.deepEqual(result[key], row[key]);
  for (const part of [result.cas2025, result.latestCAS, result.casPartitions[2025], result.xinrui]) {
    assert.deepEqual(part.smallCategories, pairs);
    assert.equal(part.smallZone, '');
  }
  assert.equal(result.xinrui.year, '2026');
});

test('reject unrelated, stale, ambiguous, incomplete or reordered evidence', () => {
  for (const change of [{ name: 'Wrong' }, { issn: '' }, { issn: '2345-6789' }, { journalid: '3' },
    { eissn: '0000-0000' }, { letpubUrl: 'https://other.invalid' }]) {
    assert.equal(verifyPage(row, { ...record, detail: { ...record.detail, ...change } }).reason, 'identity_or_source');
  }
  assert.equal(verifyPage({ ...row, lastScrapedAt: '2026-03-31' }, record).reason, 'stale_page');
  for (const change of [{ isTop: true }, { bigZone: '1区' }, { bigCategory: '工程技术' }, { smallCategories: [] },
    { smallCategories: pairs.slice(1) }, { smallCategories: [...pairs].reverse() },
    { smallCategories: [pairs[0], { ...pairs[1], zone: '' }] }]) {
    const detail = { ...record.detail, casPartitions: { 2025: { ...fresh, ...change } } };
    const { evidence, skipped } = verifyPage(row, { ...record, detail });
    assert.deepEqual(skipped, ['2025']);
    assert.deepEqual(Object.keys(evidence.partitions), ['xinrui']);
    const [result] = applyEvidence([row], makeOverlay([row], [evidence]));
    assert.deepEqual(result.cas2025, old);
    assert.equal(result.partitionCheckedAt, undefined);
  }
});

test('supplements are bound to the exact published input and cannot overwrite a verified pair', () => {
  const { evidence } = verifyPage(row, record);
  const overlay = makeOverlay([row], [evidence]);
  assert.throws(() => applyEvidence([{ ...row, name: 'Other' }], overlay));
  assert.throws(() => applyEvidence([row], makeOverlay([row], [evidence, evidence])));
  const conflict = { ...row, casPartitions: { 2025: { ...fresh, smallCategories: [{ ...pairs[0], zone: '2区' }, pairs[1]] } } };
  assert.throws(() => applyEvidence([conflict], makeOverlay([conflict], [evidence])));
  overlay.records[0].partitions['2025'][0].zone = '4区';
  assert.throws(() => applyEvidence([row], overlay));
});

test('public collector stops on rate limits, never sends credentials, and a partial retry preserves accepted evidence', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccf-partitions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let calls = 0;
  await assert.rejects(collect([row, { ...row, journalid: '43' }], dir, async (url, options) => {
    calls++;
    assert.equal(url, detailUrl('42'));
    assert.equal(options.cookie, '');
    return { ok: false, statusCode: 429, kind: 'rate_limited' };
  }), /collection stopped/);
  assert.equal(calls, 1);
  const prior = makeOverlay([row], [verifyPage(row, record).evidence]);
  assert.deepEqual(audit([row], dir, prior).overlay, prior);
  fs.writeFileSync(path.join(dir, '42.json'), JSON.stringify(record));
  const { overlay, report } = audit([row], dir);
  assert.equal(overlay.snapshot, snapshotDigest([row]));
  assert.equal(report.editions['2025'].subjectsInMultiple, 2);
  assert.equal(report.latestChecked, 1);
});
