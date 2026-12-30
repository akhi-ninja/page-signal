import { readPdf } from '../pdf-reader.mjs';
import { parseDocument } from './intake.mjs';
import { readSpreadsheet } from './spreadsheet.mjs';
import { parseSov } from './sov.mjs';

export const template = 'Location ID,Address,Building Value,Contents Value,Business Income,Total Insured Value';
export const maxFiles = 10;

// Read an entire selection before changing the case. Failed imports never leave a partial schedule.
export async function importDocuments(files, pdfReader = readPdf) {
  if (!files.length || files.length > maxFiles) throw Error('Select 1–10 files.');
  const documents = [];
  for (const file of files) {
    const { name, size } = file;
    try {
      if (!size || size > 5 * 1024 * 1024) throw Error('Choose a nonempty file up to 5 MB.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (/\.(xlsx|csv)$/i.test(name)) {
        const rows = parseSov(await readSpreadsheet(bytes, name));
        documents.push({ name, type: 'Statement of values', rows });
      } else {
        let pages;
        if (/\.pdf$/i.test(name)) pages = await pdfReader(bytes);
        else if (/\.txt$/i.test(name)) {
          if (size > 400000) throw Error('Text file exceeds the character limit.');
          const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
          if (text.includes('\0')) throw Error('Choose UTF-8 text.');
          pages = text.split('\f').map(page => page.split(/\r\n?|\n/));
        } else throw Error('Choose a text PDF, TXT, XLSX or CSV file.');
        if (pages.some(page => !page.some(line => line.trim()))) {
          throw Error('A page has no readable text. Supply a text layer or remove blank pages.');
        }
        documents.push({ name, pageCount: pages.length, ...parseDocument(pages) });
      }
    } catch (error) {
      throw Error(name + ' — ' + error.message);
    }
  }
  return documents;
}

// The sample uses the same text and CSV import path as a user-selected packet.
export function exampleFiles() {
  return [
    new File([[
      'Commercial property application',
      'Named insured: Harbor Light Foods LLC',
      'Effective date: 2027-04-01',
      'Business description: Wholesale bakery',
      'Number of locations: 3',
      'Total insured value: $4,650,000'
    ].join('\n')], 'Application.txt'),
    new File([[
      'Property supplement',
      'Named insured: Harbor Light Foods LLC',
      'Proposed effective date: 2027-05-01',
      'Location ID: 02',
      'Property address: 84 Orchard Street',
      'Building value: $900,000'
    ].join('\n')], 'Supplement.txt'),
    new File([[
      template,
      '01,10 Harbor Way,1500000,350000,150000,2000000',
      '02,48 Orchard Street,900000,200000,100000,1200000',
      '03,17 Pier Avenue,1100000,250000,100000,1450000'
    ].join('\n')], 'Locations.csv')
  ];
}
