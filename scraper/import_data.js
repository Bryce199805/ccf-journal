// Import scraped data into SQLite database
// Usage: node import_data.js [letpub_full.json] [conferences.json] [output.json]
const { createHash } = require('node:crypto');
const { snapshotDigest } = require('./lib/snapshot_digest');
const fs = require('fs');
const path = require('path');
const { journalFields } = require('./lib/journal_fields');
const { journalAbbreviation } = require('./lib/journal_abbreviations');
const { mergeJournalCatalog } = require('./lib/catalog_merge');

const LETPUB_FILE = process.argv[2] || path.join(__dirname, '..', 'data', 'letpub_full.json');
const CONFERENCES_FILE = process.argv[3] || path.join(__dirname, '..', 'data', 'all_conferences_correct.json');
const OUTPUT_FILE = process.argv[4] || process.env.IMPORT_OUTPUT_FILE || path.join(__dirname, '..', 'server', 'db', 'import_data.json');

function buildImportData(letpubData, conferencesData, journalCatalog, identityCorrections = {}) {
    return {
        journalCatalogComplete: false,
        retiredJournalIdentities: identityCorrections.retiredJournalIdentities || [],
        journals: (journalCatalog ? mergeJournalCatalog(letpubData, journalCatalog) : letpubData).map(j => ({
            ...j,
            ...journalAbbreviation(j),
            ...journalFields(j),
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

function main() {
    console.log('Importing data...');
    console.log('LetPub file:', LETPUB_FILE);
    console.log('Conferences file:', CONFERENCES_FILE);

    // Load data
    const letpubData = JSON.parse(fs.readFileSync(LETPUB_FILE, 'utf8'));
    const conferencesData = JSON.parse(fs.readFileSync(CONFERENCES_FILE, 'utf8'));

    console.log(`LetPub entries: ${letpubData.length}`);
    const confEntries = Object.entries(conferencesData).flatMap(([domain, entries]) => entries);
    console.log(`Conference entries: ${confEntries.length}`);

    // Generate a JSON file that the Go server can import directly
    const catalogFile = process.env.CCF_SOURCE_FILE || path.join(__dirname, '..', 'data', 'all_journals_correct.json');
    const journalCatalog = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
    const correctionsFile = path.join(__dirname, '..', 'data', 'journal_identity_corrections.json');
    const identityCorrections = fs.existsSync(correctionsFile)
        ? JSON.parse(fs.readFileSync(correctionsFile, 'utf8')) : {};
    const importData = buildImportData(letpubData, conferencesData, journalCatalog, identityCorrections);
    const metadataFile = process.env.CCF_METADATA_FILE || path.join(__dirname, '..', 'data', 'ccf_catalog_meta.json');
    const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8'));
    verifyCatalog(importData.journals, metadata.pdfAudit);
    for (const journal of importData.journals) {
        if (journal.journalAbbrSource === 'ccf') journal.journalAbbrSourceUrl = metadata.officialAnnouncement;
    }
    importData.journalCatalog = metadata;
    importData.journalCatalogComplete = true;
    const retirementsFile = LETPUB_FILE + '.retirements.json';
    if (fs.existsSync(retirementsFile)) {
        const manifest = JSON.parse(fs.readFileSync(retirementsFile, 'utf8'));
        const ids = manifest[snapshotDigest(letpubData)];
        if (!Array.isArray(ids)) throw new Error('Retirements and metrics are from different publications');
        importData.rejectedNonCCF = ids;
    }
    fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(importData, null, 2));
    console.log(`Generated import JSON: ${OUTPUT_FILE}`);
    console.log(`Total entries: ${importData.journals.length + importData.conferences.length}`);
}

if (require.main === module) main();

module.exports = { buildImportData, verifyCatalog };
