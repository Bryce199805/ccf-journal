const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { buildBundle, writeBundle, prepareRelease } = require('./bundle_catalog');
const { catalogChanges } = require('./lib/catalog_changes');

const data = {
  journalCatalogComplete: true, journalCatalog: { pdfAudit: { uniqueJournalTitles: 1 } },
  journals: [
    { isCCF: true, journalid: '1', journalAbbr: 'Q', metricsAudit: { internal: true }, cookie: 'excluded',
      journalAbbrAliases: ['OLD'], searchAliases: ['excluded'],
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
  assert.deepEqual(payload.journals[0].journalAbbrAliases, ['OLD']);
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

test('preview leaves the package and backup alone; identical content retains the original date', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccf-preview-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'releases', 'catalog.json');
  const output = path.join(dir, 'output');
  const initial = buildBundle(data, new Date(0));
  const next = buildBundle({ ...data, journals: [{ ...data.journals[0], journalAbbr: 'NEW' }, data.journals[1]] });
  const preview = prepareRelease(initial, file, output, true);
  assert.equal(preview.previous, null);
  assert.equal(fs.existsSync(file), false);
  prepareRelease(initial, file, output);
  const original = fs.readFileSync(file, 'utf8');
  const result = prepareRelease(next, file, output, true);
  assert.equal(result.changed, 1);
  assert.equal(JSON.parse(fs.readFileSync(result.report)).changed[0].previousAbbr, 'Q');
  assert.doesNotMatch(fs.readFileSync(result.report, 'utf8'), /excluded|cookie|metricsAudit/);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  const { backup, report } = prepareRelease(next, file, output);
  assert.equal(fs.readFileSync(backup, 'utf8'), original);
  const repeated = prepareRelease({ ...next, createdAt: new Date(1000).toISOString() }, file, output);
  assert.equal(repeated.unchanged, true);
  assert.equal(JSON.parse(fs.readFileSync(file)).createdAt, next.createdAt);
  assert.equal(JSON.parse(fs.readFileSync(report)).summary.changed, 1);
  assert.equal(fs.readFileSync(backup, 'utf8'), original);
  for (const broken of ['{', JSON.stringify({ ...next, sha256: initial.sha256 }),
    JSON.stringify({ ...next, counts: { ...next.counts, journals: 0 } })]) {
    fs.writeFileSync(file, broken);
    assert.equal(prepareRelease(next, file, output).invalidPrevious, true);
    assert.equal(fs.readFileSync(backup, 'utf8'), original);
    assert.equal(JSON.parse(fs.readFileSync(file)).sha256, next.sha256);
  }
});

test('coverage changes are compared per journal, including valid zero and multiple paired subjects', () => {
  const value = { impactFactor: '0.000', latestCAS: { bigZone: '1区',
    smallCategories: [{ category: 'CS', zone: '2区' }, { category: 'EE', zone: '1区' }] } };
  const [a, b] = data.journals;
  const before = buildBundle({ ...data, journals: [{ ...a, ...value, impactFactor: '1.800' }, b] });
  const after = buildBundle({ ...data, journals: [{ ...b, ...value }, { ...a, impactFactorReview: undefined }] });
  const diff = catalogChanges(before, after);
  assert.equal(diff.summary.coverage.impactFactors, 1);
  assert.equal(diff.summary.previousCoverage.impactFactors, 1);
  assert.equal(diff.summary.changed, 2);
  assert.deepEqual(diff.summary.losses, { impactFactors: 1, reviewedIF: 1, previousIF: 1, casZones: 1, casSubjects: 1, casPairs: 2 });
  assert.equal(diff.changed.find(row => row.journalid === '1').impactFactor, null);
  assert.equal(diff.summary.removed, 0);
});

test('identity matching ignores order and refuses namesakes, changed IDs and ambiguous serials', () => {
  const journal = { isCCF: true, name: 'One', journalAbbr: 'Q', issn: '1000-9000' };
  const compare = (a, b) => catalogChanges(buildBundle({ ...data, journals: a }), buildBundle({ ...data, journals: b })).summary;
  const withID = { ...journal, journalid: '5' };
  assert.equal(compare([journal], [withID]).changed, 1);
  assert.equal(compare([withID], [{ ...withID, journalid: '6' }]).removed, 1);
  assert.equal(compare([journal], [{ ...journal, issn: '0016-0032' }]).added, 1);
  assert.equal(compare([journal], [journal, withID]).removed, 1);
  assert.equal(compare(data.journals, [...data.journals].reverse()).changed, 0);
});

test('first and unchanged previews distinguish generated titles and shared abbreviations from identity errors', () => {
  const journals = [
    { journalid: '1868', isCCF: false, journalAbbr: 'CC', journalAbbrSource: 'generated',
      name: require('./journal_abbr_overrides.json')['1868'].full, issn: '1386-7857' },
    { isCCF: true, journalAbbr: 'cc', journalAbbrSource: 'ccf', ccfFull: 'Computer Communications',
      ccfAbbr: 'cc', issn: '0140-3664', journalAbbrSourceUrl: 'https://example.org/catalog' },
  ];
  const bundle = buildBundle({ ...data, journals });
  for (const previous of [null, bundle]) {
    const { summary, review } = catalogChanges(previous, bundle);
    assert.deepEqual(summary.abbreviationSources, { ccf: 1, official: 0, community: 0, generated: 1 });
    assert.equal(summary.sharedAbbreviations, 1);
    assert.equal(summary.identityIssues, 0);
    assert.deepEqual(review.shared[0].map(row => row.issn), ['1386-7857', '0140-3664']);
    assert.equal(review.generated[0].fromTitle, 'Cluster Computing');
  }
});

test('local review flags duplicate serials, changed rule identities and invalid abbreviation sources', () => {
  const old = { isCCF: true, journalid: '3417', ccfFull: 'IEEE Transactions on Robotics', journalAbbr: 'T-RO',
    journalAbbrSource: 'official', journalAbbrSourceUrl: 'https://example.org/robotics', issn: '1552-3098' };
  const bundle = journals => buildBundle({ ...data, journals });
  const report = catalogChanges(bundle([old]), bundle([
    { ...old, ccfFull: 'Another Title', journalAbbr: 'AT', journalAbbrSource: 'generated', issn: '1530-9312', eissn: '1530-9312' },
    { ...old, journalid: '1234567', journalAbbrSourceUrl: 'https://user:secret@example.org/unsafe' },
    { isCCF: true, journalAbbr: '', journalAbbrSource: 'unverified', eissn: 'bad', previousISSNs: ['1552-3098'] },
  ]));
  assert.equal(report.summary.identityIssues, 8);
  assert.deepEqual(report.review.issues.map(row => row.code).sort(), [
    'abbreviation_id_changed', 'abbreviation_title_changed', 'invalid_abbreviation_link', 'invalid_serial',
    'missing_abbreviation', 'repeated_serial', 'repeated_serial', 'unknown_abbreviation_source',
  ]);
  assert.equal(report.changed[0].previousISSN, '1552-3098');
  assert.equal(report.changed[0].previousEISSN, null);
  assert.equal(report.changed[0].previousSource, 'official');
  assert.equal(report.changed[0].source, 'generated');
  assert.doesNotMatch(JSON.stringify(report), /secret/);
});
