import { commercialProfile } from '../engine/commercial.mjs';
import { parseCents } from './sov.mjs';

const profile = commercialProfile('commercial-property');
const components = ['building', 'contents', 'bi'];
const columns = { propertyAddress: 'address', building: 'building', contents: 'contents', bi: 'bi', locationTotal: 'total' };
const labels = {
  ...Object.fromEntries(profile.fields.map(rule => [rule.key, rule.aliases[0]])),
  building: 'Building value', contents: 'Contents value', bi: 'Business income',
  locationTotal: 'Location TIV', locationCount: 'Location count', totalInsuredValue: 'Total insured value'
};
const fold = text => text.trim().replace(/\s+/g, ' ').toLowerCase();
const money = key => components.includes(key) || key === 'locationTotal' || key === 'totalInsuredValue' ||
  key === 'incomplete' || key === 'subtotal';
function sum(values) {
  if (!values.length || values.includes(null)) return null;
  const total = values.reduce((a, b) => a + b, 0);
  if (!Number.isSafeInteger(total)) throw Error('Schedule exceeds the safe total in cents.');
  return total;
}

function pageSource(doc, field) {
  return { document: doc.name, page: field.page, evidence: field.evidence, value: field.value };
}
function cellSource(row, column) {
  const letter = row.columns[column];
  return { document: row.document, sheet: row.sheet, row: row.row,
    cell: letter ? letter + row.row : null, evidence: row.raw[column], value: row[column] };
}
function normalized(key, value) {
  if (typeof value === 'number') return value;
  if (money(key)) return parseCents(value);
  if (key === 'locationCount') {
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw Error('Invalid count');
    return Number(value);
  }
  return fold(value);
}

// The schedule anchors location identity. A second row for the same ID is ambiguous,
// not an instruction to merge values or count the property twice.
export function reconcile(documents, decisions = new Map()) {
  const findings = [], fields = {}, rows = [], groups = new Map(), unassigned = [];
  const byId = new Map(), addresses = new Map(), duplicates = new Set();
  function issue(id, title, detail, sources = [], allowed = []) {
    const saved = decisions.get(id);
    const decision = saved && JSON.stringify(saved.sources) === JSON.stringify(sources) ? saved : undefined;
    const accepted = decision?.action === 'select' && allowed.includes(decision.index);
    const status = accepted ? 'resolved' : decision?.action === 'request' ? 'requested' : 'open';
    findings.push({ id, title, detail, sources, allowed, status, decision });
    return accepted ? decision.index : null;
  }

  for (const doc of documents) {
    for (const entry of doc.rows ?? []) {
      const row = { ...entry, document: doc.name };
      const id = row.location ? 'id:' + fold(row.location) : 'addr:' + fold(row.address);
      if (byId.has(id)) duplicates.add(id);
      else byId.set(id, rows.length);
      if (row.address) {
        const address = fold(row.address);
        if (!addresses.has(address)) addresses.set(address, []);
        addresses.get(address).push(row);
      }
      rows.push(row);
    }
  }
  if (!rows.length) issue('schedule', 'Statement of values', 'Add an XLSX or CSV property schedule.');
  if (rows.length > 1000) throw Error('Review up to 1,000 schedule rows in one submission.');
  for (const id of duplicates) {
    const copies = rows.filter(row => (row.location ? 'id:' + fold(row.location) : 'addr:' + fold(row.address)) === id);
    issue('duplicate:' + id, 'Duplicate location · ' + (copies[0].location || copies[0].address),
      'Supply distinct location IDs or remove the duplicate row. Totals are withheld.',
      copies.map(row => cellSource(row, row.location ? 'location' : 'address')));
  }

  let ambiguous = false;
  for (const [address, entries] of addresses) {
    if (!entries.some(row => row.location) || entries.every(row => row.location)) continue;
    ambiguous = true;
    issue('address:' + address, 'Ambiguous location · ' + entries[0].address,
      'The same address appears with and without a location ID. Correct the schedule before totaling.',
      entries.map(row => cellSource(row, 'address')));
  }
  for (const doc of documents) {
    if (!doc.fields) continue;
    if (!doc.fields.length) issue('unread:' + doc.name, 'No mapped fields',
      'Check the labels in ' + doc.name + ' or supply a readable replacement.');
    for (const field of doc.fields) {
      let scope = 'case';
      const source = pageSource(doc, field);
      if (Object.hasOwn(columns, field.key)) {
        const id = field.location ? 'id:' + fold(field.location) : null;
        const index = id ? byId.get(id) : (rows.length === 1 ? 0 : undefined);
        if (index === undefined || duplicates.has(id)) {
          unassigned.push({ ...source, location: field.location ?? null });
          continue;
        }
        scope = 'row:' + index;
      }
      const group = scope + ':' + field.key;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(source);
    }
  }
  if (unassigned.length) issue('unassigned', 'Unmatched property evidence',
    'Add matching, unique location IDs in the documents and schedule.', unassigned);

  // A reviewer can select only an observed value or a reproducible total. Required
  // missing evidence and ambiguous location identities require replacement files.
  function compare(scope, key, title, required, extra = [], computedOnly = false) {
    const id = scope + ':' + key;
    const sources = [...extra, ...(groups.get(id) ?? [])];
    const result = { value: null, sources, unit: money(key) ? 'USD cents' : undefined };
    if (!sources.length) {
      if (required) issue(id, title, 'Missing required evidence. Supply a corrected source.');
      return result;
    }
    let values;
    try {
      values = sources.map(s => normalized(key, s.value));
    } catch {
      issue(id, title, 'An amount or count cannot be read. Supply a corrected source.', sources);
      return result;
    }
    let index = 0;
    if (new Set(values).size > 1) {
      const allowed = computedOnly ? [0] : values.map((_, i) => i);
      index = issue(id, title, computedOnly
        ? 'The declaration differs from the schedule. Confirm the schedule or request a correction.'
        : 'The sources disagree. Select a value or request a correction.', sources, allowed);
    }
    if (index !== null) {
      result.value = typeof values[index] === 'number' ? values[index] : sources[index].value;
      result.selected = index;
    }
    return result;
  }

  for (const rule of profile.fields) {
    if (rule.key !== 'propertyAddress') {
      fields[rule.key] = compare('case', rule.key, labels[rule.key], rule.required);
    }
  }
  const locations = rows.map((row, i) => {
    const name = row.location || row.address || 'Row ' + row.row;
    const scope = 'row:' + i;
    const review = {};
    for (const [key, column] of Object.entries(columns)) {
      const sources = [];
      if (row[column] !== null && row[column] !== '') sources.push(cellSource(row, column));
      let computedOnly = false;
      if (key === 'locationTotal') {
        const values = components.map(k => review[k].value);
        const calculated = sum(values);
        computedOnly = calculated !== null;
        if (computedOnly) sources.unshift({
          evidence: 'Building + contents + business income', value: calculated, calculated: true
        });
      }
      review[key] = compare(scope, key, labels[key] + ' · ' + name, key === 'propertyAddress', sources, computedOnly);
      if (key === 'locationTotal' && !computedOnly) {
        // Check completeness only after matching the row to declarations on document pages.
        const disputed = components.some(k => review[k].sources.length && review[k].value === null);
        if (!review[key].sources.length && !disputed) {
          issue(scope + ':incomplete', 'Incomplete values · ' + name,
            'Provide a location TIV or all three components. Use an explicit zero for no exposure.',
            components.map(k => cellSource(row, k)));
        }
        const known = components.map(k => review[k].value).filter(n => n !== null);
        const minimum = sum(known);
        if (review[key].value !== null && minimum !== null && review[key].value < minimum) {
          issue(scope + ':subtotal', 'Insufficient TIV · ' + name,
            'The total is below the known components. Correct the source values.',
            [...review[key].sources, ...components.flatMap(k => review[k].sources)]);
          review[key].value = null;
          delete review[key].selected;
        }
        if (disputed) {
          review[key].value = null;
          delete review[key].selected;
        }
      }
    }
    return { location: row.location, document: row.document, sheet: row.sheet, row: row.row, fields: review };
  });

  const count = rows.length && !duplicates.size && !ambiguous ? rows.length : null;
  const total = count ? sum(locations.map(l => l.fields.locationTotal.value)) : null;
  for (const [key, value, evidence] of [
    ['locationCount', count, 'Distinct schedule rows'],
    ['totalInsuredValue', total, 'Sum of reviewed location values']
  ]) {
    const computed = value === null ? [] : [{ value, evidence, calculated: true }];
    fields[key] = compare('case', key, labels[key], false, computed, computed.length > 0);
  }
  return { fields, locations, findings, total, count };
}
export { labels, money };
