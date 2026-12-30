import { readSpreadsheet, parseSov } from './dist/browser.mjs';
export * from './dist/browser.mjs';

export async function readSov(bytes, filename) {
  return parseSov(await readSpreadsheet(bytes, filename));
}
