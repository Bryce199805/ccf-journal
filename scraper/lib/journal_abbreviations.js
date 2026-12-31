'use strict';

const { normalizeName } = require('./identity');
const overrides = require('../journal_abbr_overrides.json');

// Catalog-only journals have no metrics ID. Resolve them by exact normalized
// title, but never reuse a rule for a different title after an ID correction.
const byTitle = new Map(Object.entries(overrides).map(([id, rule]) => [normalizeName(rule.full), id]));

const stopWords = new Set([
  'a', 'an', 'the', 'and', 'or', 'nor', 'but', 'as', 'at', 'by', 'for', 'from',
  'in', 'into', 'of', 'on', 'onto', 'over', 'to', 'via', 'with', 'without',
  'about', 'across', 'among', 'between', 'beyond', 'through', 'under', 'within',
  'is', 'are', 'be', 'its', 'their'
]);

function constructJournalAbbreviation(fullName) {
  const words = String(fullName || '').normalize('NFKC').match(/[\p{L}\p{N}]+/gu) || [];
  return words.filter(word => !stopWords.has(word.toLowerCase()))
    .map(word => word[0].toUpperCase()).join('');
}

// Keep the audited CCF fields verbatim. Historical labels are search aliases,
// never the display name of the current journal.
function abbreviationContext(entry, rules = overrides) {
  const current = value => String(value || '').replace(/[（(]原[^）)]*[）)]/g, '').trim();
  const title = current(entry.ccfFull || entry.full || entry.name);
  const ccf = current(entry.ccfAbbr);
  const key = normalizeName(title);
  const titleID = rules === overrides ? byTitle.get(key) : undefined;
  const rule = rules[String(entry.journalid || titleID || '')];
  const matches = rule && (!rule.full || normalizeName(rule.full) === key);
  return { title, ccf, titleID, rule, matches };
}

function journalAbbreviation(entry, rules = overrides) {
  const { title, ccf, rule, matches } = abbreviationContext(entry, rules);
  const result = (journalAbbr, journalAbbrSource, journalAbbrSourceUrl = '') => {
    const fields = { journalAbbr, journalAbbrSource, journalAbbrSourceUrl };
    if (matches && rule.full && rule.searchAliases !== undefined) {
      // Match the search index. Never carry a former display name to a new title.
      const key = value => value.replace(/[-. ]/g, '').toUpperCase();
      const seen = new Set(['', key(journalAbbr), key(ccf)]);
      if (!Array.isArray(rule.searchAliases)) throw new Error(`Invalid search aliases for ${title}`);
      for (const alias of rule.searchAliases) {
        if (typeof alias !== 'string' || alias !== alias.trim() || seen.has(key(alias))) {
          throw new Error(`Invalid search alias for ${title}`);
        }
        seen.add(key(alias));
      }
      if (rule.searchAliases.length) fields.journalAbbrAliases = [...rule.searchAliases];
    }
    return fields;
  };

  if (matches && rule.abbr && rule.source === 'official') return result(rule.abbr, rule.source, rule.sourceUrl);
  if (ccf) return result(ccf, 'ccf');
  if (matches && rule.abbr && rule.source === 'community') return result(rule.abbr, rule.source, rule.sourceUrl);
  // Some metrics records append a location or a descriptive subtitle. Only
  // shorten titles explicitly checked against the publisher, never all hyphens.
  const base = matches && rule.shortTitle ? rule.shortTitle : title;
  return result(constructJournalAbbreviation(base), 'generated', matches && rule.shortTitle ? rule.sourceUrl : '');
}

function resolveCandidateJournalAbbreviations(candidates, rules = overrides) {
  return candidates.map(candidate => ({ ...candidate, ...journalAbbreviation(candidate, rules) }));
}

module.exports = { abbreviationContext, constructJournalAbbreviation, journalAbbreviation, resolveCandidateJournalAbbreviations };
