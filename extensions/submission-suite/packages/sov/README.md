# @pagesignal/sov

Parse a property statement of values from a values-only XLSX workbook or UTF-8 CSV. The default export map selects the browser or Node implementation. The explicit `/node` entry uses a local XML parser. Both return the same row structure.

```js
import { readFile } from 'node:fs/promises';
import { readSov } from '@pagesignal/sov/node';

const rows = await readSov(await readFile('values.xlsx'), 'values.xlsx');
for (const row of rows) {
  console.log(row.sheet, row.row, row.columns.building, row.raw.building, row.building);
}
```

In a browser pass `new Uint8Array(await file.arrayBuffer())` and `file.name` to `readSov`. To work with intermediate worksheets, use `readSpreadsheet(bytes, name)` and `parseSov(worksheets)`. Each worksheet has a name and ordered `{ row, cells }` entries with one-based row numbers and string cells.

Include a Location ID or Address column plus Building, Contents, Business Income or TIV. Provide one header per nonempty sheet. Remove formulas, macros and subtotal rows. Keep the input under 5 MiB and at most 20 sheets. Submission review accepts up to 1,000 locations.

Amounts use integer USD cents. `parseCents('1,234.56')` returns `123456`. Blank amounts are `null` and zero stays zero. Rows retain source values and column letters. Use the submission SDK to reconcile conflicting amounts and detect missing information before summing a portfolio.
