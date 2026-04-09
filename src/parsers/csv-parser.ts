/**
 * Lightweight CSV parsing utilities — no external dependencies.
 *
 * Handles:
 *  - Quoted fields (including embedded commas and newlines)
 *  - Tab, comma, and pipe delimiters
 *  - Trailing \r from Windows-style line endings
 */

/**
 * Detect the most likely delimiter for the given text.
 * Examines the first non-empty line and picks the delimiter with the
 * highest count among comma, tab, and pipe.
 */
export function detectDelimiter(text: string): string {
  const firstLine = text.split("\n").find((l) => l.trim().length > 0) ?? "";

  const counts: ReadonlyArray<[string, number]> = [
    [",", (firstLine.match(/,/g) ?? []).length],
    ["\t", (firstLine.match(/\t/g) ?? []).length],
    ["|", (firstLine.match(/\|/g) ?? []).length],
  ];

  const best = counts.reduce((a, b) => (b[1] > a[1] ? b : a));
  // Default to comma when nothing is found
  return best[1] > 0 ? best[0] : ",";
}

/**
 * Parse a CSV string into an array of row arrays.
 *
 * Supports RFC-4180–style quoting:
 *  - Fields wrapped in double quotes may contain delimiters, newlines, and
 *    escaped quotes (represented as "").
 *  - Unquoted fields are trimmed of surrounding whitespace.
 */
export function parseCsvRows(
  text: string,
  delimiter?: string,
): readonly string[][] {
  const delim = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  const len = text.length;

  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  while (i < len) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        // Peek ahead: doubled quote is an escape
        if (i + 1 < len && text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        // End of quoted field
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    // Not inside quotes
    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      i++;
      continue;
    }

    if (ch === delim) {
      row.push(field.trim());
      field = "";
      i++;
      continue;
    }

    if (ch === "\r") {
      // Skip bare \r (handle \r\n as just \n)
      i++;
      continue;
    }

    if (ch === "\n") {
      row.push(field.trim());
      field = "";
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      i++;
      continue;
    }

    field += ch;
    i++;
  }

  // Flush the last field / row
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}
