import { readSpreadsheet, parseSov } from './dist/node.mjs';
export * from './dist/node.mjs';

export async function readSov(bytes, filename) {
  return parseSov(await readSpreadsheet(bytes, filename));
}
