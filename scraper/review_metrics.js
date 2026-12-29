// Offline only. Check a reviewer-prepared candidate against today's snapshot
// before installing it. No scraped page can authorize its own annual value.
const path = require('node:path');
const { buildImportData } = require('./import_data');
const { applyMetricReview, makeMetricReview } = require('./lib/metric_evidence');
const { atomicWriteJSON, readJSON } = require('./lib/runtime');
const { snapshotDigest } = require('./lib/snapshot_digest');
const { validateDataset } = require('./validate_data');

function main(args) {
  const source = args.find(arg => arg.startsWith('--from='))?.slice(7);
  const apply = args.includes('--apply');
  if ((apply && !source) || args.some(arg => arg !== '--apply' && !arg.startsWith('--from='))) {
    throw new Error('Usage: node review_metrics.js [--from=FILE [--apply]]');
  }
  const data = path.join(__dirname, '..', 'data');
  const published = path.join(data, 'letpub_full.json');
  const target = published + '.metrics.json';
  const raw = readJSON(published);
  const snapshot = snapshotDigest(raw);
  const input = readJSON(source || target);
  if (!input?.records?.length || input.snapshot !== snapshot) {
    throw new Error('Missing review or wrong snapshot. Expected snapshot ' + snapshot);
  }
  const overlay = source && !input.format && !input.checksum ? makeMetricReview(snapshot, input.records) : input;
  const catalog = readJSON(path.join(data, 'all_journals_correct.json'));
  const rules = readJSON(path.join(data, 'journal_identity_corrections.json'));
  const { journals } = buildImportData(raw, {}, catalog, rules);
  const rows = applyMetricReview(journals, overlay, snapshot, rules.records);
  const validation = validateDataset(rows, { ccfSource: catalog });
  if (!validation.ok) throw new Error(JSON.stringify(validation.errors.slice(0, 5)));
  const reviewed = rows.filter(row => row.impactFactorReview);
  console.log(JSON.stringify({
    snapshot, reviewed: reviewed.length, previous: reviewed.filter(row => row.impactFactorReview.previous).length,
    changed: rows.filter((row, i) => row.impactFactor !== journals[i].impactFactor).length,
    serialsAdded: rows.filter((row, i) => row.eissn && !journals[i].eissn).length,
  }));
  if (apply) atomicWriteJSON(target, overlay);
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
