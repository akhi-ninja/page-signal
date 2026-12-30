// These are suggested document types and labelled values, not verified form mappings.
const headings = [
  ['Loss run', /\bloss[ -]+(?:runs?|history|reports?)\b/i],
  ['Prior policy', /\b(?:prior|previous|expiring|expired|existing|current)\s+policy\b|\bpolicy declarations\b/i],
  ['ACORD 125', /\bACORD[\s-]*125\b/i],
  ['ACORD 140', /\bACORD[\s-]*140\b/i],
  ['Property schedule', /\b(?:statement of values|(?:property|location) schedule|schedule of (?:locations|values))\b|^SOV\b/i],
  ['Supplement', /\bsupplement(?:al|ary)?\b/i],
  ['Application', /\b(?:application|commercial property submission|applicant information section)\b/i]
];

const aliases = {
  namedInsured: ['named insured', 'first named insured', 'insured name', 'name of insured', 'applicant name', 'name of applicant', 'applicant', 'insured'],
  effectiveDate: ['effective date', 'proposed effective date', 'requested effective date', 'proposed policy effective date', 'policy effective date'],
  businessDescription: ['business description', 'description of operations', 'nature of business', 'description of business', 'business operations'],
  mailingAddress: ['mailing address', 'applicant mailing address', 'insured mailing address'],
  locationCount: ['location count', 'number of locations', 'total locations', 'total number of locations', 'no. of locations', '# of locations', 'declared locations', 'locations'],
  totalInsuredValue: ['grand total insured value', 'grand total tiv', 'total insured value (all locations)', 'total insured value', 'total insurable value', 'tiv'],
  propertyAddress: ['property address', 'location address', 'risk address', 'premises address'],
  building: ['building', 'building value', 'building limit', 'building coverage'],
  contents: ['contents', 'contents value', 'contents limit', 'business personal property', 'bpp', 'bpp value'],
  bi: ['business income', 'business income value', 'business income limit', 'bi', 'bi value', 'business interruption'],
  locationTotal: ['location total', 'location tiv', 'location total insured value', 'total location value']
};
const keys = new Map(Object.entries(aliases).flatMap(([key, labels]) => labels.map(label => [label, key])));
const locationKeys = new Set(['propertyAddress', 'building', 'contents', 'bi', 'locationTotal']);
const locationLabel = /^(?:location|loc\.?)(?: (?:id|number|no\.?|#))?$/i;
const locationId = /^[\w][\w./-]{0,63}$/;
const locationPrefix = /^(?:location|loc\.?) (?:(?:id|number|no\.?) )?#? *([\w][\w./-]{0,63})(?: (.+))?$/i;

function pageType(lines) {
  // A labelled value or a "Prior policy number" field is not a document heading.
  const titles = [];
  for (const line of lines) {
    const [label, value] = splitLine(line);
    if (!label || keys.has(label.toLowerCase())) continue;
    if (!value || /\b(?:ACORD[\s-]*(?:125|140)|policy|declarations|runs?|reports?|history|application|supplement|schedule|statement of values|sov)$/i.test(label)) {
      titles.push(label);
    }
  }
  return headings.find(([, pattern]) => titles.some(title => pattern.test(title)))?.[0];
}

function splitLine(line) {
  const trimmed = line.trim();
  const separator = /[:=\t]|\s[-–—]\s/.exec(trimmed);
  const label = separator ? trimmed.slice(0, separator.index) : trimmed;
  const value = separator ? trimmed.slice(separator.index + separator[0].length).trim() : '';
  return [label.trim().replace(/\s+/g, ' ').replace(/ \((?:usd|\$|tiv)\)$/i, ''), value];
}

/** Read one file at a time. Never infer a location from row order or an earlier page. */
export function parseDocument(pages) {
  if (!Array.isArray(pages) || !pages.length || pages.length > 10) throw new RangeError('Expected 1–10 pages');
  let characters = 0, lineCount = 0;
  const fields = [], types = new Set();
  let type;
  for (const [index, lines] of pages.entries()) {
    if (!Array.isArray(lines) || (lineCount += lines.length) > 10000) throw new RangeError('Expected at most 10,000 lines');
    for (const line of lines) {
      if (typeof line !== 'string') throw new TypeError('Expected text lines');
      characters += line.length;
      if (characters > 100000) throw new RangeError('Text exceeds 100,000 characters');
    }
    type = pageType(lines) ?? type;
    if (type) types.add(type);
    const historical = type === 'Loss run' || type === 'Prior policy';
    let currentLocation;
    for (const evidence of lines) {
      let [label, value] = splitLine(evidence);
      if (locationLabel.test(label)) {
        if (value && !locationId.test(value)) throw new Error('Invalid location ID on page ' + (index + 1));
        currentLocation = value || undefined;
        continue;
      }
      let location = currentLocation;
      const prefix = !keys.has(label.toLowerCase()) && locationPrefix.exec(label);
      if (prefix) {
        location = prefix[1];
        if (prefix[2]) {
          label = prefix[2]; // "Location 3 Building value" applies only to this line.
        } else {
          currentLocation = location;
          [label, value] = splitLine(value);
        }
      }
      label = label.toLowerCase();
      let key = keys.get(label);
      if (!key || !value || (historical && key !== 'namedInsured')) continue;
      if (key === 'locationCount' && !/^\d+$/.test(value)) continue;
      if (location && ['tiv', 'total insured value', 'total insurable value'].includes(label)) key = 'locationTotal';
      const field = {key, value, page: index + 1, evidence};
      if (location && locationKeys.has(key)) field.location = location;
      fields.push(field);
      if (fields.length > 2000) throw new RangeError('More than 2,000 field candidates');
    }
  }
  return {type: types.size > 1 ? 'Mixed documents' : type ?? 'Unclassified', fields};
}
