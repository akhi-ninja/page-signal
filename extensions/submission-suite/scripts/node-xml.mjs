import { DOMParser as XMLParser } from '@xmldom/xmldom';

// Keep the parser scoped to this bundle. No global DOM or resolver is installed.
// Fail closed even on recoverable errors, without logging workbook contents.
export class DOMParser extends XMLParser {
  constructor() {
    super({ onError() { throw new Error('Invalid workbook XML.'); } });
  }
}
