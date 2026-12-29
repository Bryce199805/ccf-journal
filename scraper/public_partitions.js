// Offline by default. --collect reads public detail pages for known IDs only.
// --apply writes a separate digest-bound supplement, never the metrics snapshot.
const fs = require('node:fs');
const path = require('node:path');
const { atomicWriteJSON, fetchWithRetry, readJSON, sleep, jitter } = require('./lib/runtime');
const { parseDetailHTML, DETAIL_PARSER_VERSION } = require('./lib/letpub_parser');
const { applyEvidence, detailUrl, makeOverlay, verifyPage } = require('./lib/partition_evidence');
const { snapshotDigest } = require('./lib/snapshot_digest');

const published = path.join(__dirname, '..', 'data', 'letpub_full.json');
const supplement = published + '.partitions.json';
const output = path.join(__dirname, 'output');

async function collect(rows, directory, request = fetchWithRetry) {
  const marker = path.join(directory, 'last-request.json');
  let failures = 0;
  for (const row of rows) {
    const id = row.journalid;
    if (!/^\d+$/.test(id)) continue;
    const file = path.join(directory, id + '.json');
    const cached = readJSON(file, null);
    if (cached?.ok && cached.detailParserVersion === DETAIL_PARSER_VERSION &&
        Date.parse(cached.when) >= Date.parse(row.lastScrapedAt || row.fetchedAt)) continue;
    await sleep(Math.max(0, readJSON(marker, 0) + jitter(30000, 4000) - Date.now()));
    atomicWriteJSON(marker, Date.now());
    const response = await request(detailUrl(id), { retries: 1, timeoutMs: 20000, cookie: '' });
    const when = new Date().toISOString();
    const record = { id, when, detailParserVersion: DETAIL_PARSER_VERSION,
      access: 'public', status: response.statusCode, ok: false };
    if (response.ok) {
      try {
        const detail = parseDetailHTML(id, response.body, { fetchedAt: when });
        const { journalid, name, issn, eissn, letpubUrl, fetchedAt, casPartitions, xinrui } = detail;
        record.detail = { journalid, name, issn, eissn, letpubUrl, fetchedAt, casPartitions, xinrui };
        record.ok = true;
      } catch { record.kind = 'parse_error'; }
    } else record.kind = response.kind;
    atomicWriteJSON(file, record);
    failures = record.ok ? 0 : failures + 1;
    console.log(id, record.ok ? 'parsed' : record.kind);
    if (record.kind === 'rate_limited' || [401, 403, 429].includes(record.status) || failures >= 4) {
      throw new Error('Public collection stopped; saved progress. Inspect source availability before resuming.');
    }
  }
}

function audit(rows, directory, previous) {
  const records = new Map();
  if (previous && previous.snapshot === snapshotDigest(rows)) {
    applyEvidence(rows, previous);
    for (const record of previous.records) records.set(record.journalid, record);
  }
  const skipped = [];
  for (const row of rows) {
    const id = row.journalid;
    if (!/^\d+$/.test(id)) continue;
    const result = readJSON(path.join(directory, id + '.json'), null);
    if (!result?.ok) {
      skipped.push({ id, reason: result?.kind || 'missing' });
      continue;
    }
    const { evidence, reason, skipped: years } = verifyPage(row, result);
    if (!evidence || years.length) skipped.push({ id, reason: reason || 'partial', years });
    if (!evidence) continue;
    const prior = records.get(id);
    if (prior && (Date.parse(prior.checkedAt) >= Date.parse(evidence.checkedAt) ||
        Object.keys(prior.partitions).some(year => !evidence.partitions[year]))) continue;
    records.set(id, evidence);
  }
  const overlay = makeOverlay(rows, [...records.values()]);
  const enriched = applyEvidence(rows, overlay);
  const editions = {};
  for (const record of records.values()) {
    for (const [key, pairs] of Object.entries(record.partitions)) {
      const count = editions[key] ||= { journals: 0, multiple: 0, subjectsInMultiple: 0 };
      count.journals++;
      if (pairs.length > 1) { count.multiple++; count.subjectsInMultiple += pairs.length; }
    }
  }
  const report = { snapshot: overlay.snapshot, matched: records.size, editions,
    latestChecked: enriched.filter(row => row.partitionCheckedAt).length, skipped };
  return { overlay, report };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--collect', '--apply'].includes(arg) && !arg.startsWith('--from='))) {
    throw new Error('Usage: node public_partitions.js [--collect] [--from=DIRECTORY] [--apply]');
  }
  const rows = readJSON(published);
  const directory = args.find(arg => arg.startsWith('--from='))?.slice(7) || path.join(output, 'public-partitions');
  if (args.includes('--collect')) await collect(rows, directory);
  const { overlay, report } = audit(rows, directory, readJSON(supplement, null));
  atomicWriteJSON(path.join(output, 'partition-audit.json'), report);
  console.log(JSON.stringify({ ...report, skipped: report.skipped.length }, null, 2));
  if (args.includes('--apply')) {
    if (!overlay.records.length) throw new Error('No verified partitions to install');
    atomicWriteJSON(supplement, overlay);
  }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { collect, audit };
