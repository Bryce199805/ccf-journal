const { normalizeName, normalizeISSN, strongMatch } = require('./identity');
const { aliases: auditedAliases } = require('../ccf_title_aliases.json');
const { items: auditedHints } = require('../ccf_identity_hints.json');

// Remove only an explicitly audited wrong association. On an older snapshot,
// rebuild the catalog identity from verified fields and leave the metrics empty.
function separateNamesakes(rows, retirements = [], hints = auditedHints) {
  const conflicts = retirements.filter(rule => rule.kind === 'same_title_mismatch');
  if (!conflicts.length) return rows;
  return rows.flatMap(row => {
    const rule = conflicts.find(item => item.journalid === row.journalid && item.successorFull === row.ccfFull);
    if (!rule) return [row];
    const hint = hints.find(item => item.officialFull === rule.successorFull);
    if (row.isCCF === false || row.name !== rule.expectedName || row.issn !== rule.issn ||
        (row.eissn && row.eissn !== rule.eissn) || !hint?.journalid || hint.issn !== rule.successorIssn ||
        hint.journalid === rule.journalid) throw new Error('Unverified namesake correction: ' + row.ccfFull);
    if (rows.some(other => other.journalid === hint.journalid && other.issn === hint.issn &&
        other.ccfFull === hint.officialFull)) return [];
    return [{
      type: 'journal', isCCF: true, ccfFull: hint.officialFull, name: hint.publisherTitle,
      journalid: hint.journalid, issn: hint.issn, eissn: hint.eissn, officialUrl: hint.officialUrl,
      wosStatus: 'source_missing', wosReason: 'wos_section_absent',
    }];
  });
}

// Official membership is independent of whether a metrics provider has a record.
function mergeJournalCatalog(metrics, source, aliases = auditedAliases, hints = auditedHints) {
  const groups = new Map();
  for (const [domain, entries] of Object.entries(source)) {
    for (const entry of entries) {
      const key = normalizeName(entry.full);
      if (!key || !['A', 'B', 'C'].includes(entry.level)) throw new Error('Invalid CCF journal');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...entry, domain });
    }
  }
  if (!groups.size) throw new Error('CCF journal catalog must not be empty');
  const used = new Set();
  const journals = [];
  for (const [key, relations] of groups) {
    const titleAliases = aliases.filter(alias => normalizeName(alias.officialFull) === key);
    const matches = metrics.map((entry, index) => ({ entry, index })).filter(({ entry }) => {
      const names = [entry.ccfFull, entry.name, ...(entry.ccfRelations || []).map(r => r.full)].map(normalizeName);
      if (names.includes(key)) return true;
      return titleAliases.some(alias => names.includes(normalizeName(alias.legacyFull))
        && strongMatch(entry, alias.letpubIdentity).matched);
    });
    const identified = matches.filter(({ entry }) => entry.journalid || entry.issn || entry.eissn);
    const hint = hints.find(item => normalizeName(item.officialFull) === key);
    const expectedSerials = [hint?.issn, hint?.eissn].map(normalizeISSN).filter(Boolean);
    if (expectedSerials.length) {
      for (const { entry } of identified) {
        const actualSerials = [entry.issn, entry.eissn].map(normalizeISSN).filter(Boolean);
        const provider = hint.letpubIdentity;
        const knownOldRecord = provider && entry.journalid === provider.journalid &&
          entry.issn === provider.issn && (!entry.eissn || entry.eissn === provider.eissn);
        if (!knownOldRecord && !actualSerials.some(serial => expectedSerials.includes(serial))) {
          throw new Error(`CCF serial identity conflict: ${relations[0].full}`);
        }
      }
    }
    if (identified.length > 1 && identified.some(({ entry }) => !strongMatch(identified[0].entry, entry).matched)) {
      throw new Error(`Ambiguous journal identity: ${relations[0].full}`);
    }
    // Catalog-only placeholders contribute no metrics and must not erase a
    // verified snapshot when a renamed journal is subsequently identified.
    const snapshotQuality = entry => Number(Boolean(entry.journalid)) * 2
      + Number(Boolean(entry.issn || entry.eissn));
    matches.sort((a, b) => snapshotQuality(a.entry) - snapshotQuality(b.entry));
    const existing = matches.reduce((result, { entry, index }) => {
      used.add(index);
      return { ...result, ...entry };
    }, {});
    const primary = [...relations].sort((a, b) => a.level.localeCompare(b.level))[0];
    journals.push({
      ...existing,
      name: existing.name || primary.full,
      isCCF: true, catalogSource: 'ccf', inclusionReason: 'CCF推荐目录',
      ccfDomain: primary.domain, ccfLevel: primary.level,
      ccfAbbr: primary.abbr || '', ccfFull: primary.full,
      ccfPublisher: primary.publisher || '', ccfUrl: primary.url || '',
      ccfRelations: relations,
    });
  }
  // Retain every existing non-CCF entry without changing its admission policy.
  metrics.forEach((entry, index) => {
    if (!used.has(index) && entry.isCCF === false
      && !journals.some(journal => journal.isCCF && strongMatch(journal, entry).matched)) {
      journals.push(entry);
    }
  });
  return journals;
}

module.exports = { mergeJournalCatalog, separateNamesakes };
