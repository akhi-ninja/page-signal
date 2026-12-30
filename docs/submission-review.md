# PageSignal 2.1 preview · Commercial property submission review

This browser preview reconciles labelled text and property schedules for human review. It reuses the insurance commercial profile and PDF reader. The preview runs independently of the versioned packages, account services, agents and simulated business registry.

To embed the same review in an application or run it on a server, see the [submission SDKs, REST API, framework components and LangGraph guide](../extensions/submission-suite/README.md).

## Try it

Serve the repository's `web` directory with a static server, for example `python3 -m http.server 8000 --bind 127.0.0.1 --directory web`. Open [submission review](http://127.0.0.1:8000/insurance/submission.html) in a recent browser. The insurance workspace and Enterprise Intelligence Center also link to the page.

1. The built-in fictional submission contains two text documents and a CSV. Expect three locations, $4,650,000 in total insured value (TIV) and two discrepancies.
2. Compare the two proposed effective dates. Enter reviewer initials, select a source, record a reason and choose **Use selected value**.
3. Inspect the address for location 02. The schedule cites cell B3 and the supplement cites page 1. Record a note and choose **Request correction**. Download the request as plain text. This does not contact anyone. The issue remains pending.
4. Select the address supported by your review and explain the choice. Check the statement of values, submission fields and history. Choose **Mark reviewed** followed by **Export JSON**. Reopen an item to confirm that the export is disabled.
5. **Start submission** replaces the sample with your selected files. Add, replace or remove files in your own fictional submission. Every file change resets the current decisions and signoff. A rejected import leaves the previous revision intact. Clearing the submission or refreshing the tab discards the session.

## Example input

Save the following as `application.txt`. Use one field per line with a label, colon and value. A form feed separates text pages. For property-specific fields place the location ID on the same page. Enter the portfolio TIV before the first location or use the label “Grand total insured value”.

```text
Commercial property application
Named insured: Example Foods LLC
Effective date: 2027-04-01
Business description: Wholesale bakery
Number of locations: 2
Total insured value: $3,200,000
Location ID: A
Property address: 10 Harbor Way
```

Save the following as `locations.csv` or place the same table in an XLSX workbook. Add an optional supplement with a conflicting effective date to test resolution.

```csv
Location ID,Address,Building Value,Contents Value,Business Income,Total Insured Value
A,10 Harbor Way,1500000,350000,150000,2000000
B,48 Orchard Street,900000,200000,100000,1200000
```

## Scope and review rules

- Use fictional documents only. No model calls, browser storage, uploads, backend handoffs or automated underwriting decisions. PDF processing downloads the existing pinned PDF.js module and worker from jsDelivr on demand. The locally downloaded exports contain the matched evidence, so handle them accordingly.
- Maximum 10 distinct filenames, 5 MiB each. Text PDFs or UTF-8 TXT require 1–10 nonempty text pages, up to 100,000 characters per document. No OCR. Classification and extraction use recognized headings and labels. Unrecognized fields can be missed. Check the originals, including dates. Prior policy and loss run headings limit comparisons to the insured name.
- Use comma-separated UTF-8 CSV or a values-only XLSX. One table per nonempty worksheet, including hidden sheets. Up to 20 worksheets, 128 columns, 5,000 nonempty rows per file and 1,000 property rows per submission. The reader limits expanded XLSX content to 24 MiB and each accessed XML part to 4 MiB. It needs DOMParser and raw deflate support. Remove summary rows, convert formulas to values and use text for IDs with leading zeros. Style formatting and unmapped columns are ignored. Use nonnegative USD amounts with at most two decimal places.
- Named insured, proposed effective date, business description and property addresses are required. Text matching ignores case and repeated whitespace. Location IDs match across files. With exactly one schedule row, an unscoped property field can apply to that row. Duplicate IDs and ambiguous matches need corrected sources. IDs must identify individual properties across every sheet.
- A complete set of building, contents and business income values determines the location TIV. An explicit zero counts, a blank does not. With partial components, supply a TIV at least as high as the known components. Conflicting totals require confirmation of the calculation or corrected inputs. A correction request alone never clears a finding.
- The JSON schema identifier is `pagesignal.property-review/2.1-preview`. Normalized amounts are integer USD cents. It includes input candidates, file and page or cell references, chosen values, reviewer notes, revision history and local signoff. Reviewer names are self-entered. The export does not authenticate a reviewer or provide a tamper-proof audit log.

## Tests

After `npm ci --ignore-scripts`, run `node --test test/submission-*.test.mjs`. The tests use synthetic inputs, including an in-memory XLSX. Run `npm run build:packages` and `npm test` for the full workspace checks.
