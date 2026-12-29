// Package only the published snapshot, with the retirements that match it.
// The server verifies the exact compact payload bytes before starting a write.
const fs = require('node:fs');
const path = require('node:path');
const { loadCatalog } = require('./import_data');
const { availableCASPartitions } = require('./lib/catalog_policy');
const { validateDataset } = require('./validate_data');
const { snapshotDigest } = require('./lib/snapshot_digest');

const DATA = path.join(__dirname, '..', 'data');
const RELEASE_FILE = path.join(DATA, 'releases', 'catalog.json');
const FIELDS = `ccfDomain ccfLevel ccfAbbr ccfFull ccfPublisher ccfUrl ccfRelations
  letpubUrl journalid name journalAbbr journalAbbrSource journalAbbrSourceUrl issn eissn previousISSNs publisher
  country language periodicity researchArea isOA goldOARatio officialUrl submissionUrl sciType
  impactFactor realtimeIF fiveYearIF jciValue hIndex citeScore sjr snip selfCitationRate
  reviewSpeed acceptanceRate articleCount letpubScore xinrui cas2025 cas2023 casPartitions
  latestCAS latestCASYear wosZone wosStatus wosReason jif jci citeScoreRankings isCCF
  catalogSource inclusionReason lastScrapedAt fetchedAt partitionCheckedAt`.split(/\s+/);

function pick(row, fields) {
  return Object.fromEntries(fields.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]));
}

function buildBundle(data, now = new Date()) {
  if (!data.journalCatalogComplete || !data.journalCatalog?.pdfAudit || !data.journals.length) {
    throw new Error('A complete audited catalog is required');
  }
  const rejected = data.rejectedNonCCF ?? [];
  const active = new Set();
  for (const row of data.journals) {
    if (typeof row.isCCF !== 'boolean' || (!row.isCCF && !row.journalid)) throw new Error('Missing journal identity');
    if (!row.journalid) continue;
    if (typeof row.journalid !== 'string' || !/^[1-9]\d*$/.test(row.journalid) || active.has(row.journalid)) throw new Error('Invalid or duplicate journal ID');
    active.add(row.journalid);
  }
  if (!Array.isArray(rejected) || new Set(rejected).size !== rejected.length ||
      rejected.some(id => typeof id !== 'string' || !/^[1-9]\d*$/.test(id) || active.has(id))) {
    throw new Error('Invalid or conflicting Non-CCF retirements');
  }
  const payload = {
    journalCatalogComplete: true,
    journalCatalog: data.journalCatalog,
    retiredJournalIdentities: data.retiredJournalIdentities,
    rejectedNonCCF: rejected,
    journals: data.journals.map(row => ({
      ...pick(row, FIELDS), casPartitions: availableCASPartitions(row),
      ...(row.impactFactorReview && {
        impactFactorReview: pick(row.impactFactorReview, ['edition', 'checkedAt', 'sourceUrl', 'previous']),
      }),
    })),
    conferences: data.conferences.map(row => pick(row, ['domain', 'level', 'abbr', 'full', 'publisher', 'url'])),
  };
  const ccf = payload.journals.filter(row => row.isCCF).length;
  return {
    format: 'ccf-directory/v1', createdAt: now.toISOString(), sha256: snapshotDigest(payload),
    counts: { journals: payload.journals.length, ccf, nonCCF: payload.journals.length - ccf,
      conferences: payload.conferences.length, retirements: rejected.length },
    payload,
  };
}

function writeBundle(file, bundle) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const temp = file + '.tmp-' + process.pid;
  try {
    fs.writeFileSync(temp, JSON.stringify(bundle) + '\n', { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function main() {
  const { importData, journalCatalog } = loadCatalog(path.join(DATA, 'letpub_full.json'),
    path.join(DATA, 'all_conferences_correct.json'));
  const report = validateDataset(importData.journals, { ccfSource: journalCatalog });
  if (!report.ok) throw new Error('Dataset validation failed: ' + JSON.stringify(report.errors.slice(0, 5)));
  const bundle = buildBundle(importData);
  writeBundle(RELEASE_FILE, bundle);
  console.log(JSON.stringify({ file: RELEASE_FILE, sha256: bundle.sha256, counts: bundle.counts }));
}

if (require.main === module) main();
module.exports = { buildBundle, writeBundle };
