// One values-only property schedule per worksheet. Never infer a TIV or merge rows here.
const aliases = {
  location: ['location', 'location id', 'location number', 'location no', 'loc', 'loc id', 'loc number', 'loc no', 'site id', 'property id'],
  address: ['address', 'street address', 'location address', 'property address', 'risk address', 'site address', 'address 1', 'address line 1'],
  building: ['building', 'buildings', 'building value', 'building values', 'building insured value', 'bldg', 'bldg value', 'real property'],
  contents: ['contents', 'contents value', 'contents values', 'contents bpp', 'business personal property', 'business personal property bpp', 'bpp', 'bpp value'],
  bi: ['bi', 'bi value', 'business income', 'business income value', 'business income bi', 'business interruption', 'business interruption value', 'business interruption bi', 'business income extra expense', 'bi ee'],
  total: ['tiv', 'total', 'total value', 'total values', 'total insured value', 'total insurable value', 'total insured value tiv', 'total insurable value tiv']
};
const keys = Object.keys(aliases);
const amounts = ['building', 'contents', 'bi', 'total'];
const labels = new Map(keys.flatMap(key => aliases[key].map(label => [label, key])));

function normalize(text) {
  return text.toLowerCase().replace(/\./g, '').replace(/#/g, ' number ')
    .replace(/[()_$\/\-]/g, ' ').replace(/\busd\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function letter(index) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + (n - 1) % 26) + name;
  }
  return name;
}

export function parseCents(text) {
  const value = typeof text === 'string' ? text.trim().replace(/^(?:USD|\$)\s*/i, '') : '';
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?|\.\d{1,2})$/.test(value)) {
    throw new Error('Expected a nonnegative US dollar amount with at most two decimal places.');
  }
  // Convert digit strings directly so that binary floating point cannot round a cent.
  const [whole, fraction = ''] = value.replace(/,/g, '').split('.');
  const cents = Number(whole + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new Error('Amount exceeds the safe range in cents.');
  return cents;
}

function readHeader(cells, where) {
  const fields = cells.map(cell => labels.get(normalize(cell)));
  if (!(fields.includes('location') || fields.includes('address')) ||
      !amounts.some(key => fields.includes(key))) return null;
  const indexes = {};
  const columns = {};
  for (const key of keys) {
    const index = fields.indexOf(key);
    if (index !== fields.lastIndexOf(key)) throw new Error(`${where}: duplicate ${key} columns.`);
    indexes[key] = index;
    columns[key] = index < 0 ? null : letter(index);
  }
  return {indexes, columns, width: cells.findLastIndex(c => c.trim()) + 1};
}

function readLocation(sheet, row, cells, {indexes, columns, width}) {
  if (cells.slice(width).some(c => c.trim())) {
    throw new Error(`${sheet} row ${row}: values extend beyond the header. Check column alignment and CSV quotes.`);
  }
  const raw = Object.fromEntries(keys.map(key => [key, cells[indexes[key]] ?? '']));
  const location = raw.location.trim();
  const address = raw.address.trim();
  if (cells.some(value =>
    /^(?:(?:grand |portfolio |sub ?)?totals?|total insured value|all locations|sum):?$/.test(normalize(value)))) {
    throw new Error(`${sheet} row ${row}: remove summary rows to avoid double counting.`);
  }
  if (!Object.values(raw).some(value => value.trim())) {
    throw new Error(`${sheet} row ${row}: no values in recognized schedule columns.`);
  }
  const result = {sheet, row, location, address, columns: {...columns}, raw};
  for (const key of amounts) {
    try {
      result[key] = raw[key].trim() ? parseCents(raw[key]) : null;
    } catch (error) {
      throw new Error(`${sheet}!${columns[key]}${row} (${key}): ${error.message}`);
    }
  }
  return result;
}

export function parseSov(sheets) {
  if (!Array.isArray(sheets) || !sheets.length || sheets.length > 20) {
    throw new Error('Provide a schedule with 1–20 worksheets.');
  }
  const locations = [];
  const names = new Set();
  let rowCount = 0;
  for (const sheet of sheets) {
    if (typeof sheet?.name !== 'string' || !sheet.name.trim() || !Array.isArray(sheet.rows)) {
      throw new Error('Invalid worksheet name or rows.');
    }
    const {name, rows} = sheet;
    const id = name.trim().toLowerCase();
    if (names.has(id)) throw new Error(`Duplicate worksheet name: ${name}.`);
    names.add(id);
    let previous = 0;
    let header = null;
    let hasData = false;
    const start = locations.length;
    for (const entry of rows) {
      const {row, cells} = entry ?? {};
      if (!Number.isSafeInteger(row) || row <= previous || row > 1048576 ||
          !Array.isArray(cells) || cells.length > 128 ||
          Array.from(cells).some(c => typeof c !== 'string' || c.length > 4096)) {
        throw new Error(`${name}: invalid row number or cells after row ${previous}.`);
      }
      previous = row;
      const populated = cells.filter(c => c.trim());
      if (!populated.length) continue;
      if (++rowCount > 5000) throw new Error('Schedule exceeds 5,000 nonempty rows.');
      hasData = true;
      const where = `${name} row ${row}`;
      const candidate = readHeader(cells, where);
      if (candidate) {
        if (header) throw new Error(`${where}: use one schedule header per worksheet.`);
        header = candidate;
      } else if (header) {
        locations.push(readLocation(name, row, cells, header));
      } else if (populated.length > 2 || (populated.length === 2 && /^[\d.,$\s]+$/.test(populated[1]))) {
        throw new Error(`${where}: expected Location ID or Address with Building, Contents, Business Income or TIV.`);
      }
    }
    if (hasData && !header) throw new Error(`${name}: no supported property schedule header found.`);
    if (header && locations.length === start) throw new Error(`${name}: no properties after the header.`);
  }
  if (!locations.length) throw new Error('No properties found in this schedule.');
  return locations;
}
