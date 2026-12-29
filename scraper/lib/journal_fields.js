const { validISSN } = require('./identity');

// Keep the original snapshot intact. Only recognized values enter the searchable catalog.
function cleanOA(value) {
  const text = String(value || '').trim();
  if (/^(?:Yes\s*[(（])?Hybrid\b/i.test(text)) return 'Hybrid';
  return /^Yes(?:$|\s+LetPub)/i.test(text) ? 'Yes'
    : /^No(?:$|\s+LetPub)/i.test(text) ? 'No' : '';
}

function journalFields(journal, corrections = []) {
  const fields = {};
  const correction = corrections.find(row => row.kind === 'verified_eissn' && row.journalid === journal.journalid);
  if (correction) {
    const { before, after } = correction.changes.eissn;
    if (journal.ccfFull !== correction.title || journal.issn !== correction.issn || !validISSN(after) ||
        (journal.eissn && ![before, after].includes(journal.eissn))) {
      throw new Error('Unexpected identity for verified eISSN: ' + correction.title);
    }
    fields.eissn = after;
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
