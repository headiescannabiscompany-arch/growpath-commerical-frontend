import {
  buildMarylandCsv,
  marylandColumns,
  validateMarylandCsv,
  type MarylandCsvValues
} from "./metrcMarylandCsv";

const maxBytes = 256 * 1024;
const maxRows = 1000;
const headings = marylandColumns("move").map((column) => column.heading);

// Ranges use zero-based inclusive start and exclusive end, as in Array.slice.
type Part = { start: number; end: number };
export type LocationCheckPlan = { parts: Part[]; oversizedRow?: number };

export function planLocationCheck(rows: readonly MarylandCsvValues[]): LocationCheckPlan {
  // Validate the entire draft first, including duplicate labels across part boundaries.
  // The move writer forbids embedded newlines, so each CRLF starts a whole row.
  const [header, ...lines] = buildMarylandCsv("move", rows).split("\r\n");
  const parts: Part[] = [];
  const encoder = new TextEncoder();
  const headerBytes = encoder.encode(header).byteLength;
  let bytes = headerBytes;
  let start = 0;
  for (const [index, line] of lines.entries()) {
    // Each part repeats the header and has a CRLF before each quoted data row.
    const added = 2 + (line.length > maxBytes ? maxBytes : encoder.encode(line).byteLength);
    if (headerBytes + added > maxBytes) return { parts: [], oversizedRow: index + 1 };
    if (index - start === maxRows || bytes + added > maxBytes) {
      parts.push({ start, end: index });
      start = index;
      bytes = headerBytes;
    }
    bytes += added;
  }
  parts.push({ start, end: lines.length });
  return { parts };
}

// The existing Plants Location validator rejects line breaks inside a field.
// Keep commas, doubled quotes, spaces and leading zeroes intact.
function fields(line: string): string[] | null {
  const cells: string[] = [];
  let offset = 0;
  while (cells.length < headings.length) {
    let cell = "";
    if (line[offset] === '"') {
      offset++;
      while (true) {
        const quote = line.indexOf('"', offset);
        if (quote < 0) return null;
        cell += line.slice(offset, quote);
        offset = quote + 1;
        if (line[offset] !== '"') break;
        cell += '"';
        offset++;
      }
      if (offset < line.length && line[offset] !== ",") return null;
    } else {
      const comma = line.indexOf(",", offset);
      const end = comma < 0 ? line.length : comma;
      cell = line.slice(offset, end);
      if (cell.includes('"')) return null;
      offset = end;
    }
    cells.push(cell);
    if (offset === line.length) return cells.length === headings.length ? cells : null;
    offset++;
  }
  return null;
}

// Return only counts and fixed validation messages, never file contents or names.
export async function checkMarylandLocationFile(file: File): Promise<string> {
  if (!/\.csv$/i.test(file.name) || !Number.isSafeInteger(file.size) ||
      file.size <= 0 || file.size > maxBytes) {
    return "Choose a nonempty CSV file up to 256 KB.";
  }
  let csv: string;
  try {
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength !== file.size) return "The file changed. Choose it again.";
    csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return "Couldn’t read this file. Choose a UTF-8 CSV.";
  }
  const lines = csv.split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  const header = fields(lines.shift() ?? "");
  if (!header || header.some((name, index) => name !== headings[index])) {
    return "Use the Plants Location columns in this order. " + headings.join(", ");
  }
  if (!lines.length || lines.length > maxRows) return "Choose a file with 1 to 1,000 data rows.";
  const rows = [];
  for (const [index, line] of lines.entries()) {
    const cells = fields(line);
    if (!cells) return "Row " + (index + 1) + " needs four fields with valid CSV quoting.";
    rows.push(Object.fromEntries(headings.map((heading, i) => [heading, cells[i]])));
  }
  const issues = validateMarylandCsv("move", rows);
  if (issues.length) {
    const additional = issues.length > 3 ? " More issues remain. Correct the file and check again." : "";
    return issues.slice(0, 3).map((issue) => issue.message).join("\n") + additional;
  }
  return rows.length === 1
    ? "1 row passed GrowPath’s file checks."
    : rows.length + " rows passed GrowPath’s file checks.";
}
