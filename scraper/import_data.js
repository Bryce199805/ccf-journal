// Import scraped data into SQLite database
// Usage: node import_data.js [letpub_full.json] [conferences.json] [output.json]
const { createHash } = require('node:crypto');
const { snapshotDigest } = require('./lib/snapshot_digest');
const { applyEvidence } = require('./lib/partition_evidence');
const { applyMetricReview } = require('./lib/metric_evidence');
const fs = require('fs');
const path = require('path');
const { journalFields } = require('./lib/journal_fields');
const { journalAbbreviation } = require('./lib/journal_abbreviations');
const { mergeJournalCatalog, separateNamesakes } = require('./lib/catalog_merge');

const LETPUB_FILE = process.argv[2] || path.join(__dirname, '..', 'data', 'letpub_full.json');
const CONFERENCES_FILE = process.argv[3] || path.join(__dirname, '..', 'data', 'all_conferences_correct.json');
const OUTPUT_FILE = process.argv[4] || process.env.IMPORT_OUTPUT_FILE || path.join(__dirname, '..', 'server', 'db', 'import_data.json');

function buildImportData(letpubData, conferencesData, journalCatalog, identityCorrections = {}) {
    const snapshots = journalCatalog ? separateNamesakes(letpubData, identityCorrections.retiredJournalIdentities) : letpubData;
    return {
        journalCatalogComplete: false,
        retiredJournalIdentities: identityCorrections.retiredJournalIdentities || [],
        journals: (journalCatalog ? mergeJournalCatalog(snapshots, journalCatalog) : snapshots).map(j => ({
            ...j,
            previousISSNs: undefined,
            // Review metadata must come from a verified supplement for this snapshot.
            impactFactorReview: undefined,
            // Discard any stale lookup aliases in the raw metrics snapshot.
            journalAbbrAliases: undefined,
            ...journalAbbreviation(j),
            ...journalFields(j, identityCorrections.records),
            // Existing datasets predate source metadata and contain CCF journals.
            isCCF: j.isCCF ?? true,
            catalogSource: j.catalogSource || 'ccf',
            inclusionReason: j.inclusionReason || 'CCF推荐目录',
            lastScrapedAt: j.lastScrapedAt || j.fetchedAt || null
        })),
        conferences: Object.entries(conferencesData).flatMap(([domain, entries]) =>
            entries.map(e => ({ ...e, domain }))
        )
    };
}

function verifyCatalog(journals, audit) {
    const members = journals.filter(j => j.isCCF);
    const keys = members.flatMap(j => j.ccfRelations.map(r =>
        [r.domain, r.level, r.full, r.abbr || ''].join('\t'))).sort();
    const digest = createHash('sha256').update(keys.join('\n')).digest('hex');
    if (members.length !== audit.uniqueJournalTitles || keys.length !== audit.verifiedRelations ||
        digest !== audit.relationsSha256) throw new Error('Official catalog differs from the audited relations');
}

function loadCatalog(metricsFile, conferencesFile) {
    const letpubData = JSON.parse(fs.readFileSync(metricsFile, 'utf8'));
    const conferencesData = JSON.parse(fs.readFileSync(conferencesFile, 'utf8'));
    // Generate a JSON file that the Go server can import directly
    const catalogFile = process.env.CCF_SOURCE_FILE || path.join(__dirname, '..', 'data', 'all_journals_correct.json');
    const journalCatalog = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
    const correctionsFile = path.join(__dirname, '..', 'data', 'journal_identity_corrections.json');
    const identityCorrections = fs.existsSync(correctionsFile)
        ? JSON.parse(fs.readFileSync(correctionsFile, 'utf8')) : {};
    let journals = letpubData;
    const snapshot = snapshotDigest(letpubData);
    const evidenceFile = metricsFile + '.partitions.json';
    if (fs.existsSync(evidenceFile)) {
        const overlay = JSON.parse(fs.readFileSync(evidenceFile, 'utf8'));
        if (overlay.snapshot === snapshot) journals = applyEvidence(letpubData, overlay);
        else console.warn('Ignoring partition supplement for an older metrics snapshot');
    }
    const importData = buildImportData(journals, conferencesData, journalCatalog, identityCorrections);
    const reviewFile = metricsFile + '.metrics.json';
    if (fs.existsSync(reviewFile)) {
        const review = JSON.parse(fs.readFileSync(reviewFile, 'utf8'));
        if (review.snapshot === snapshot) {
            importData.journals = applyMetricReview(importData.journals, review, snapshot, identityCorrections.records);
        } else console.warn('Ignoring metric review for an older metrics snapshot');
    }
    const metadataFile = process.env.CCF_METADATA_FILE || path.join(__dirname, '..', 'data', 'ccf_catalog_meta.json');
    const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8'));
    verifyCatalog(importData.journals, metadata.pdfAudit);
    for (const journal of importData.journals) {
        if (journal.journalAbbrSource === 'ccf') journal.journalAbbrSourceUrl = metadata.officialAnnouncement;
    }
    importData.journalCatalog = metadata;
    importData.journalCatalogComplete = true;
    const retirementsFile = metricsFile + '.retirements.json';
    if (fs.existsSync(retirementsFile)) {
        const manifest = JSON.parse(fs.readFileSync(retirementsFile, 'utf8'));
        const ids = manifest[snapshot];
        if (!Array.isArray(ids)) throw new Error('Retirements and metrics are from different publications');
        importData.rejectedNonCCF = ids;
    }
    return { importData, journalCatalog };
}

function main() {
    const { importData } = loadCatalog(LETPUB_FILE, CONFERENCES_FILE);
    fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(importData, null, 2));
    console.log(`Generated import JSON: ${OUTPUT_FILE}`);
    console.log(`Total entries: ${importData.journals.length + importData.conferences.length}`);
}

if (require.main === module) main();

module.exports = { buildImportData, loadCatalog, verifyCatalog };
