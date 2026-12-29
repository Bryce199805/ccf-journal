const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { buildBundle, writeBundle } = require('./bundle_catalog');

const data = {
  journalCatalogComplete: true, journalCatalog: { pdfAudit: { uniqueJournalTitles: 1 } },
  journals: [
    { isCCF: true, journalid: '1', journalAbbr: 'Q', metricsAudit: { internal: true }, cookie: 'excluded',
      impactFactorReview: { edition: 2026, previous: 1.2, notes: 'excluded' } },
    { isCCF: false, journalid: '2', name: 'A & B', lastScrapeError: 'excluded' },
  ],
  conferences: [{ full: 'Conference', internal: 'excluded' }],
  rejectedNonCCF: ['3'],
};

test('single-file bundle contains only catalog fields, counts and a verifiable payload', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccf-release-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'catalog.json');
  writeBundle(file, buildBundle(data));
  const text = fs.readFileSync(file, 'utf8');
  const { payload, counts, sha256 } = JSON.parse(text);
  assert.equal(sha256, createHash('sha256').update(JSON.stringify(payload)).digest('hex'));
  assert.deepEqual(counts, { journals: 2, ccf: 1, nonCCF: 1, conferences: 1, retirements: 1 });
  assert.deepEqual(payload.rejectedNonCCF, ['3']);
  assert.deepEqual(payload.journals[0].impactFactorReview, { edition: 2026, previous: 1.2 });
  assert.doesNotMatch(text, /excluded|metricsAudit/);
  assert.deepEqual(fs.readdirSync(dir), ['catalog.json']);
});

test('rejects incomplete catalogs, duplicate identities or contradictory retirements', () => {
  for (const patch of [
    { journalCatalogComplete: false }, { journalCatalog: {} }, { journals: [] },
    { journals: [data.journals[0], data.journals[0]] },
    { rejectedNonCCF: ['2'] }, { rejectedNonCCF: [''] }, { rejectedNonCCF: ['3', '3'] },
  ]) assert.throws(() => buildBundle({ ...data, ...patch }));
  assert.deepEqual(buildBundle({ ...data, rejectedNonCCF: undefined }).payload.rejectedNonCCF, []);
});
