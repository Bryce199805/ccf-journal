// Package only the published snapshot, with the retirements that match it.
// The server verifies the exact compact payload bytes before starting a write.
const fs = require('node:fs');
const path = require('node:path');
const { loadCatalog } = require('./import_data');
const { availableCASPartitions } = require('./lib/catalog_policy');
const { validateDataset } = require('./validate_data');
const { snapshotDigest } = require('./lib/snapshot_digest');
const { catalogChanges } = require('./lib/catalog_changes');

const DATA = path.join(__dirname, '..', 'data');
const RELEASE_FILE = path.join(DATA, 'releases', 'catalog.json');
const FIELDS = `ccfDomain ccfLevel ccfAbbr ccfFull ccfPublisher ccfUrl ccfRelations
  letpubUrl journalid name journalAbbr journalAbbrSource journalAbbrSourceUrl journalAbbrAliases issn eissn previousISSNs publisher
  country language periodicity researchArea isOA goldOARatio officialUrl submissionUrl sciType
  impactFactor realtimeIF fiveYearIF jciValue hIndex citeScore sjr snip selfCitationRate
  reviewSpeed acceptanceRate articleCount letpubScore xinrui cas2025 cas2023 casPartitions
  latestCAS latestCASYear wosZone wosStatus wosReason jif jci citeScoreRankings isCCF
  catalogSource inclusionReason lastScrapedAt fetchedAt partitionCheckedAt`.split(/\s+/);

function pick(row, fields) {
  return Object.fromEntries(fields.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]));
}

function releaseCounts(payload) {
  const ccf = payload.journals.filter(row => row.isCCF).length;
  return { journals: payload.journals.length, ccf, nonCCF: payload.journals.length - ccf,
    conferences: payload.conferences.length, retirements: payload.rejectedNonCCF.length };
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
  return {
    format: 'ccf-directory/v1', createdAt: now.toISOString(), sha256: snapshotDigest(payload),
    counts: releaseCounts(payload),
    payload,
  };
}

function writeBundle(file, bundle, indent = 0) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const temp = file + '.tmp-' + process.pid;
  try {
    fs.writeFileSync(temp, JSON.stringify(bundle, null, indent) + '\n', { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function readRelease(file) {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  try {
    const bundle = JSON.parse(text);
    const { payload } = bundle;
    if (bundle.format !== 'ccf-directory/v1' || !Number.isFinite(Date.parse(bundle.createdAt)) ||
        !payload.journalCatalogComplete || !payload.journalCatalog?.pdfAudit ||
        !Array.isArray(payload.conferences) || !Array.isArray(payload.rejectedNonCCF)) return null;
    const counts = releaseCounts(payload);
    if (!counts.ccf || !Object.keys(counts).every(k => bundle.counts?.[k] === counts[k])) return null;
    // The server hashes the exact compact payload bytes, including whitespace.
    if (snapshotDigest(payload) === bundle.sha256 && text.trim() === JSON.stringify(bundle)) return bundle;
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
  }
  return null;
}

function prepareRelease(bundle, file, output, preview = false) {
  const previous = readRelease(file);
  const invalidPrevious = !previous && fs.existsSync(file);
  const report = catalogChanges(previous, bundle);
  const unchanged = previous?.sha256 === bundle.sha256;
  const result = { file, counts: bundle.counts, preview, unchanged, invalidPrevious, ...report.summary };
  if (preview || !unchanged) {
    result.report = path.join(output, preview ? 'catalog-preview.json' : 'catalog-changes.json');
    writeBundle(result.report, report, 2);
  }
  if (!preview && !unchanged) {
    if (previous) {
      result.backup = path.join(output, 'catalog.previous.json');
      writeBundle(result.backup, previous);
    }
    writeBundle(file, bundle);
  }
  return result;
}

function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--preview')) {
    throw new Error('Usage: node bundle_catalog.js [--preview]');
  }
  const { importData, journalCatalog } = loadCatalog(path.join(DATA, 'letpub_full.json'),
    path.join(DATA, 'all_conferences_correct.json'));
  const report = validateDataset(importData.journals, { ccfSource: journalCatalog });
  if (!report.ok) throw new Error('Dataset validation failed: ' + JSON.stringify(report.errors.slice(0, 5)));
  const bundle = buildBundle(importData);
  const result = prepareRelease(bundle, RELEASE_FILE, path.join(__dirname, 'output'), args.includes('--preview'));
  if (result.invalidPrevious) console.warn('本地旧包未通过格式、计数或摘要检查，无法对比。已有备份保持不变。');
  if (result.identityIssues) {
    console.warn('发现 ' + result.identityIssues + ' 个刊号或简称疑点。请在 ' +
      (result.report || '本地 --preview 预览报告') + ' 的 review.issues 中核对。');
  }
  if (result.removed || Object.keys(result.losses).length) {
    console.warn('上传前请在 ' + result.report + ' 中检查退出的期刊和指标覆盖减少的条目。');
  }
  console.log(JSON.stringify(result));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { buildBundle, writeBundle, prepareRelease };
