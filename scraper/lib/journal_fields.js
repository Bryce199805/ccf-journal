const { normalizeName, validISSN } = require('./identity');

// Keep the original snapshot intact. Only recognized values enter the searchable catalog.
function cleanOA(value) {
  const text = String(value || '').trim();
  if (/^(?:Yes\s*[(（])?Hybrid\b/i.test(text)) return 'Hybrid';
  return /^Yes(?:$|\s+LetPub)/i.test(text) ? 'Yes'
    : /^No(?:$|\s+LetPub)/i.test(text) ? 'No' : '';
}

function journalFields(journal, corrections = []) {
  const fields = {};
  const correction = corrections.find(row => row.journalid && row.journalid === journal.journalid);
  if (correction?.kind === 'verified_print_issn') {
    // A provider may repeat the online serial in its primary ISSN field.
    // Keep that serial searchable as the current eISSN, never as a former ISSN.
    const { before, after } = correction.changes.issn;
    if ((journal.ccfFull || journal.name) !== correction.title ||
        (journal.name && normalizeName(journal.name) !== normalizeName(correction.title)) ||
        before !== correction.eissn || before === after || !validISSN(before) || !validISSN(after) ||
        ![before, after].includes(journal.issn) || (journal.eissn && journal.eissn !== before)) {
      throw new Error('Unexpected identity for verified print ISSN: ' + correction.title);
    }
    Object.assign(fields, { issn: after, eissn: before });
  }
  if (correction?.kind === 'verified_eissn') {
    const { before, after } = correction.changes.eissn;
    if ((journal.ccfFull || journal.name) !== correction.title || journal.issn !== correction.issn || !validISSN(after) ||
        (journal.eissn && ![before, after].includes(journal.eissn))) {
      throw new Error('Unexpected identity for verified eISSN: ' + correction.title);
    }
    fields.eissn = after;
  }
  if (correction?.kind === 'verified_serial_change') {
    const { issn, eissn } = correction.changes;
    const pairs = [issn.before, eissn.before, issn.after, eissn.after];
    const matches = key => journal.issn === issn[key] && (!journal.eissn || journal.eissn === eissn[key]);
    if (journal.ccfFull !== correction.title || journal.name !== correction.title ||
        !pairs.every(validISSN) || new Set(pairs).size !== 4 || !(matches('before') || matches('after'))) {
      throw new Error('Unexpected identity for updated ISSN pair: ' + correction.title);
    }
    Object.assign(fields, { issn: issn.after, eissn: eissn.after, previousISSNs: [issn.before, eissn.before] });
  }
  const warn = key => console.warn('Invalid journal field', journal.journalid || journal.ccfFull, key);
  if (journal.isOA) {
    fields.isOA = cleanOA(journal.isOA);
    if (!fields.isOA) warn('isOA');
  }
  for (const key of ['selfCitationRate', 'goldOARatio']) {
    const value = journal[key];
    if (value && (!/^\d+(?:\.\d+)?%$/.test(value) || parseFloat(value) > 100)) {
      warn(key);
      fields[key] = '';
    }
  }
  const ranks = (journal.jif || []).map(row => row.quartile).filter(q => /^Q[1-4]$/.test(q));
  const zone = ranks.length ? ranks.sort()[0][1] + '区' : journal.wosZone;
  if (zone && /^[1-4]区$/.test(zone)) {
    if (journal.wosZone && journal.wosZone !== zone) warn('wosZone');
    Object.assign(fields, { wosZone: zone, wosStatus: 'available', wosReason: 'partition_present' });
  } else if (zone) {
    warn('wosZone');
    Object.assign(fields, { wosZone: '', wosStatus: 'partition_unavailable', wosReason: 'no_partition_data' });
  }
  // LetPub also returns 0.000 as a placeholder on pages explicitly lacking
  // a current JCR entry. Preserve zero when the source has a ranking.
  if (!zone && ['not_indexed', 'partition_unavailable'].includes(journal.wosStatus) &&
      /^0+(?:\.0+)?$/.test(String(journal.impactFactor).trim())) fields.impactFactor = null;
  if (journal.acceptanceRate && [...journal.acceptanceRate.matchAll(/(\d+(?:\.\d+)?)%/g)].some(m => Number(m[1]) > 100)) {
    warn('acceptanceRate');
    fields.acceptanceRate = '';
  }
  return fields;
}

module.exports = { cleanOA, journalFields };
