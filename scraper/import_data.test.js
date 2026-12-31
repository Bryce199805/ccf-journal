const test = require('node:test');
const assert = require('node:assert/strict');
const { buildImportData } = require('./import_data');
const { journalAbbreviation } = require('./lib/journal_abbreviations');
const { mergeJournalCatalog } = require('./lib/catalog_merge');

test('identity retirements accompany a complete catalog without copying predecessor metrics', () => {
  const retirement = { journalid: 'old', issn: '1532-060X', expectedName: 'Previous Journal',
    legacyFull: 'Previous Journal', successorFull: 'Current Journal', successorIssn: '2047-7473' };
  const packet = buildImportData([
    { name: 'Current Journal', ccfFull: 'Current Journal', journalid: 'new', issn: '2047-7473' }
  ], {}, { Software: [{ full: 'Current Journal', level: 'C' }] },
  { retiredJournalIdentities: [retirement] });
  assert.deepEqual(packet.retiredJournalIdentities, [retirement]);
  assert.equal(packet.journals.length, 1);
  assert.equal(packet.journals[0].journalid, 'new');
  assert.equal(packet.journals[0].impactFactor, undefined);
});

test('audited renames preserve metrics while identity conflicts abort the import', () => {
  const source = { AI: [{ full: 'New Journal Name', level: 'B', abbr: '' }] };
  const aliases = [{ officialFull: 'New Journal Name', legacyFull: 'Old Journal Name', letpubIdentity: { journalid: '42', issn: '1234-5678' } }];
  const result = mergeJournalCatalog([
    { ccfFull: 'Old Journal Name', journalid: '42', issn: '1234-5678', impactFactor: 4.2 },
    { ccfFull: 'New Journal Name', name: 'New Journal Name', journalid: '', issn: '1234-5678', impactFactor: null },
  ], source, aliases);
  assert.equal(result.length, 1);
  assert.equal(result[0].ccfFull, 'New Journal Name');
  assert.equal(result[0].journalid, '42');
  assert.equal(result[0].impactFactor, 4.2);
  assert.throws(() => mergeJournalCatalog([
    { ccfFull: 'New Journal Name', journalid: '42' },
    { ccfFull: 'New Journal Name', journalid: '99' },
  ], source, aliases), /Ambiguous/);
});

test('current serial constraints reject a historical journal after its title is reused', () => {
  const source = { AI: [{ full: 'Reused Journal Title', level: 'B' }] };
  const hints = [{ officialFull: 'Reused Journal Title', eissn: '2998-4173' }];
  assert.throws(() => mergeJournalCatalog([
    { ccfFull: 'Reused Journal Title', journalid: 'old', issn: '1558-7916', impactFactor: 9 },
  ], source, [], hints), /serial identity conflict/);
  const current = mergeJournalCatalog([
    { ccfFull: 'Reused Journal Title', journalid: 'current', eissn: '2998-4173' },
  ], source, [], hints);
  assert.equal(current[0].journalid, 'current');
});

test('a verified CCF detail supersedes the same Non-CCF identity despite a title descriptor', () => {
  const result = mergeJournalCatalog([
    { ccfFull: 'Journal: An International Journal', journalid: '42', issn: '1234-5678', isCCF: true },
    { name: 'Journal', journalid: '42', issn: '1234-5678', isCCF: false },
  ], { Theory: [{ full: 'Journal: An International Journal', level: 'B' }] }, [], []);
  assert.equal(result.length, 1);
  assert.equal(result[0].isCCF, true);
});

test('official catalog supplies missing journals and updates all relations without losing metrics', () => {
  const metrics = [
    { ccfFull: 'Existing Journal', ccfAbbr: 'OLD', ccfLevel: 'C', impactFactor: 5, journalid: '1' },
    { name: 'Other Journal', isCCF: false, journalid: '2' },
    { ccfFull: 'Removed Journal', ccfAbbr: 'REMOVED' },
  ];
  const result = buildImportData(metrics, {}, {
    Networks: [{ full: 'Existing Journal', abbr: 'NEW', level: 'B' }, { full: 'Missing Journal', abbr: '', level: 'C' }],
    Security: [{ full: 'Existing Journal', abbr: 'NEW', level: 'A' }],
  });
  assert.equal(result.journalCatalogComplete, false); // An unaudited source is never authoritative.
  assert.equal(result.journals.length, 3);
  assert.equal(result.journals[0].impactFactor, 5);
  assert.equal(result.journals[0].journalid, '1');
  assert.equal(result.journals[0].ccfAbbr, 'NEW');
  assert.equal(result.journals[0].ccfLevel, 'A');
  assert.equal(result.journals[0].ccfRelations.length, 2);
  assert.equal(result.journals[1].name, 'Missing Journal');
  assert.equal(result.journals[1].isCCF, true);
  assert.equal(result.journals[1].lastScrapedAt, null);
  assert.equal(result.journals[2].isCCF, false);
  assert.throws(() => buildImportData(metrics, {}, {}), /empty/);
});

test('import adapter accepts legacy journals and preserves current metadata', () => {
  const result = buildImportData([{
    ccfAbbr: 'OLD',
    impactFactor: '1.2'
  }, {
    journalid: '101',
    name: 'Current Journal',
    journalAbbr: 'CURR J',
    isCCF: false,
    fetchedAt: '2026-09-03T00:00:00Z',
    wosStatus: 'not_indexed',
    wosReason: 'not_in_latest_jcr',
    ccfRelations: []
  }], {
    AI: [{ abbr: 'CONF', full: 'Conference' }]
  });
  assert.equal(result.journals[0].isCCF, true);
  assert.equal(result.journals[0].catalogSource, 'ccf');
  assert.equal(result.journals[1].isCCF, false);
  assert.equal(result.journals[1].journalAbbr, 'CJ');
  assert.equal(result.journals[1].lastScrapedAt, '2026-09-03T00:00:00Z');
  assert.equal(result.journals[1].wosStatus, 'not_indexed');
  assert.deepEqual(result.conferences[0], { domain: 'AI', abbr: 'CONF', full: 'Conference' });
});

test('the published edition digest detects a missing domain or changed grade', () => {
  const { verifyCatalog } = require('./import_data');
  const source = require('../data/all_journals_correct.json');
  const { pdfAudit } = require('../data/ccf_catalog_meta.json');
  const journals = mergeJournalCatalog([], source);
  verifyCatalog(journals, pdfAudit);
  const partial = { ...source };
  delete partial['计算机网络'];
  assert.throws(() => verifyCatalog(mergeJournalCatalog([], partial), pdfAudit), /audited relations/);
  journals[0].ccfRelations[0].level = 'X';
  assert.throws(() => verifyCatalog(journals, pdfAudit), /audited relations/);
});

test('display abbreviations preserve audited CCF names, prioritize publisher usage and replace stale snapshots', () => {
  const { journals } = buildImportData([
    { journalid: '3417', name: 'IEEE Transactions on Robotics', journalAbbr: 'WRONG' },
    { journalid: '1920', name: 'COMMUNICATIONS OF THE ACM', journalAbbr: 'CA', isCCF: false },
    { journalid: '42972', name: 'Digital Discovery', journalAbbr: 'Digit Discov', isCCF: false },
    { journalid: '1868', name: 'Cluster Computing-The Journal of Networks Software Tools and Applications', isCCF: false },
  ], {}, { AI: [
    { full: 'IEEE Transactions on Robotics', level: 'A', abbr: 'TR' },
    { full: 'Medical Image Analysis', level: 'B', abbr: '' },
    { full: 'Discover Computing（原 Information Retrieval Journal）', level: 'C', abbr: '（原 IR）' },
    { full: 'Example Journal', level: 'C', abbr: 'EJ（原 OLD）' }
  ] });
  assert.deepEqual(journals.map(j => j.journalAbbr), ['T-RO', 'MedIA', 'DC', 'EJ', 'CACM', 'DD', 'CC']);
  assert.equal(journals[0].ccfAbbr, 'TR');
  assert.equal(journals[0].ccfRelations[0].abbr, 'TR');
  assert.equal(journals[1].ccfAbbr, '');
  assert.equal(journals[1].journalAbbrSource, 'community');
  assert.equal(journals[5].journalAbbrSource, 'official');
  assert.equal(journals[6].journalAbbrSource, 'generated');
});

test('publisher and community names keep old initials searchable without merging journals', () => {
  const rules = require('./journal_abbr_overrides.json');
  const examples = [
    ['2744', 'ECJ', 'official', 'EC'],
    ['10775', 'ENTCOM', 'official', 'EC'],
    ['10155', 'SWEVO', 'official', 'SEC'],
    ['11288', 'FSI Digital Investigation', 'official', 'FSIDI'],
    ['15372', 'JDSA', 'official', 'IJDSA'],
    ['18544', 'FTSYS', 'official', 'FTSC'],
    ['9509', 'JoCS', 'community', 'JCS'],
    ['10727', 'JoCCASA', 'community', 'JCC'],
  ];
  const { journals } = buildImportData(examples.map(([journalid]) => ({
    journalid, name: rules[journalid].full, isCCF: false, journalAbbrAliases: ['STALE'],
  })), {});
  assert.equal(journals.length, examples.length);
  for (const [index, [id, abbr, source, alias]] of examples.entries()) {
    const journal = journals[index];
    assert.equal(journal.journalid, id);
    assert.equal(journal.journalAbbr, abbr);
    assert.equal(journal.journalAbbrSource, source);
    assert.equal(journal.journalAbbrSourceUrl, rules[id].sourceUrl);
    assert.deepEqual(journal.journalAbbrAliases, [alias]);
  }
});

test('a journal ID alone cannot transfer an abbreviation across titles', () => {
  const { journals } = buildImportData([{ journalid: '1920', name: 'Journal of New Topics', isCCF: false, journalAbbrAliases: ['OLD'] }], {});
  assert.equal(journals[0].journalAbbr, 'JNT');
  assert.equal(journals[0].journalAbbrAliases, undefined);
});

test('only title-matched, distinct search aliases survive the abbreviation rules', () => {
  const entry = { journalid: '7', name: 'Example Journal', ccfAbbr: 'EJ' };
  const rule = { full: entry.name, abbr: 'ExJ', source: 'official', searchAliases: ['OLD', 'E-X'] };
  const resolved = journalAbbreviation(entry, { 7: rule });
  assert.equal(resolved.journalAbbr, 'ExJ');
  assert.deepEqual(resolved.journalAbbrAliases, ['OLD', 'E-X']);
  assert.equal(journalAbbreviation({ ...entry, name: 'Other' }, { 7: rule }).journalAbbrAliases, undefined);
  for (const searchAliases of ['ABC', [' A'], [''], ['.-'], [3], ['OLD', 'o.l.d.'], ['E J'], ['Ex-J']]) {
    assert.throws(() => journalAbbreviation(entry, { 7: { ...rule, searchAliases } }), /Invalid search alias/);
  }
});

test('only drops zero IF placeholders with explicit unavailable JCR status', () => {
  const rows = [
    { impactFactor: '0.000', wosStatus: 'not_indexed', articleCount: 0 },
    { impactFactor: 0, wosStatus: 'partition_unavailable' },
    { impactFactor: 0, wosStatus: 'available', wosZone: '4区' },
    { impactFactor: '0.0', wosStatus: 'not_indexed', jif: [{ quartile: 'Q3' }] },
    { impactFactor: '0.000', wosStatus: 'source_missing' },
    { impactFactor: '0.5', wosStatus: 'not_indexed' },
  ];
  const { journals } = buildImportData(rows, {});
  assert.deepEqual(journals.map(row => row.impactFactor), [null, null, 0, '0.0', '0.000', '0.5']);
  assert.equal(journals[0].articleCount, 0);
  assert.equal(rows[0].impactFactor, '0.000');
});

test('verified eISSNs apply only to the reviewed title, ID and print serial', () => {
  const corrections = require('../data/journal_identity_corrections.json');
  const { validISSN } = require('./lib/identity');
  assert.equal(validISSN('1558-0062'), false);
  assert.equal(validISSN('1558-254X'), true);
  assert.equal(validISSN('X558-2540'), false);
  const rows = corrections.records.filter(r => r.kind === 'verified_eissn');
  assert.ok(rows.length >= 3);
  for (const rule of rows) {
    const row = { journalid: rule.journalid, issn: rule.issn, ccfFull: rule.title, eissn: rule.changes.eissn.before };
    const apply = input => buildImportData([input], {}, null, corrections).journals[0];
    const fixed = apply(row);
    assert.equal(fixed.eissn, rule.changes.eissn.after);
    assert.equal(apply(fixed).eissn, fixed.eissn);
    assert.equal(apply({ ...row, journalid: 'other' }).eissn, row.eissn);
    for (const diff of [{ issn: 'wrong' }, { ccfFull: 'Other' }, { eissn: 'conflict' }]) {
      assert.throws(() => apply({ ...row, ...diff }), /Unexpected identity/);
    }
  }
});

test('Computational Linguistics keeps the current online identifier when restoring the print ISSN', () => {
  const corrections = require('../data/journal_identity_corrections.json');
  const row = { journalid: '8783', ccfFull: 'Computational Linguistics', name: 'COMPUTATIONAL LINGUISTICS',
    issn: '1530-9312', eissn: '1530-9312' };
  const apply = r => buildImportData([r], {}, null, corrections).journals[0];
  const fixed = apply(row);
  assert.deepEqual([fixed.issn, fixed.eissn, fixed.previousISSNs], ['0891-2017', '1530-9312', undefined]);
  assert.deepEqual(apply(fixed), fixed);
  assert.equal(apply({ ...row, eissn: '' }).eissn, row.eissn);
  assert.equal(apply({ ...row, journalid: '100' }).issn, row.issn);
  for (const change of [{ ccfFull: 'Other' }, { name: 'Other' }, { issn: '0016-0032' }, { eissn: '0016-0032' }]) {
    assert.throws(() => apply({ ...row, ...change }), /Unexpected identity/);
  }
});

test('CLSR accepts only its verified LetPub record and retains old serials as lookup aliases', () => {
  const corrections = require('../data/journal_identity_corrections.json');
  const title = 'Computer Law & Security Review';
  const catalog = { law: [{ full: title, abbr: 'CLSR', level: 'C' }] };
  const row = { isCCF: true, journalid: '12923', ccfFull: title, name: title, issn: '0267-3649' };
  const apply = r => buildImportData([r], {}, catalog, corrections).journals[0];
  const fixed = apply(row);
  assert.deepEqual([fixed.issn, fixed.eissn], ['2212-473X', '2212-4748']);
  assert.deepEqual(fixed.previousISSNs, ['0267-3649', '1873-6734']);
  assert.deepEqual(apply(fixed).previousISSNs, fixed.previousISSNs);
  assert.throws(() => apply({ ...row, journalid: '100' }), /conflict/);
  assert.throws(() => apply({ ...row, eissn: '2212-4748' }), /Unexpected identity/);
  assert.throws(() => apply({ ...row, name: 'Other' }), /Unexpected identity/);
  assert.equal(buildImportData([{ previousISSNs: ['0267-3649'] }], {}).journals[0].previousISSNs, undefined);
});

test('catalog import normalizes OA labels and uses the best valid JIF quartile', () => {
  const { journals } = buildImportData([
    { isOA: 'No LetPub与出版方签署协议', jif: [{ quartile: 'N/A' }, { quartile: 'Q3' }, { quartile: 'Q2' }] },
    { isOA: 'Yes (Hybrid，可自选是否OA)', selfCitationRate: '0.0%' },
    { isOA: 'unknown', selfCitationRate: '110%', acceptanceRate: '200%' }
  ], {});
  assert.deepEqual(journals.map(j => j.isOA), ['No', 'Hybrid', '']);
  assert.equal(journals[0].wosZone, '2区');
  assert.equal(journals[1].selfCitationRate, '0.0%');
  assert.equal(journals[2].selfCitationRate, '');
  assert.equal(journals[2].acceptanceRate, '');
});

test('the audited JCST serial replaces the La Plata namesake without carrying any measurements or links', () => {
  const corrections = require('../data/journal_identity_corrections.json');
  const source = require('../data/all_journals_correct.json');
  const old = { name: 'Journal of Computer Science & Technology', ccfFull: 'Journal of Computer Science and Technology',
    journalid: '18181', issn: '1666-6046', eissn: '1666-6038', isCCF: true, impactFactor: '0.700',
    submissionUrl: 'https://example.test/wrong', cas2023: { bigZone: '3区' }, wosZone: '4区', jif: [{ quartile: 'Q4' }] };
  const actual = { name: old.ccfFull, ccfFull: old.ccfFull, isCCF: true, journalid: '4373',
    issn: '1000-9000', eissn: '1860-4749', impactFactor: '1.8' };
  const importJCST = rows => buildImportData(rows, {}, source, corrections).journals.filter(j => j.ccfAbbr === 'JCST');
  const [entry] = importJCST([old]);
  assert.equal(entry.journalid, actual.journalid);
  assert.equal(entry.issn, actual.issn);
  assert.equal(entry.eissn, actual.eissn);
  assert.equal(entry.journalAbbr, 'JCST');
  for (const key of ['impactFactor', 'submissionUrl', 'cas2023', 'wosZone', 'jif']) assert.equal(entry[key], undefined);
  assert.equal(old.impactFactor, '0.700');
  assert.throws(() => importJCST([{ ...old, eissn: '9999-1234' }]), /Unverified namesake/);
  assert.throws(() => importJCST([{ ...old, journalid: '100' }]), /serial identity conflict/);
  for (const rows of [[old, actual], [actual]]) {
    const results = importJCST(rows);
    assert.equal(results.length, 1);
    assert.equal(results[0].impactFactor, '1.8');
  }
});
