export type MarylandPlantLocationRow = Readonly<{
  label: string;
  location: string;
  sublocation?: string;
  actualDate: string;
}>;

export type MarylandPlantLocationCsvIssue = {
  rowNumber: number | null;
  field: keyof MarylandPlantLocationRow | "rows";
  message: string;
};

const HEADER = "Label,Location,Sublocation,ActualDate";
const CONTROL_OR_LINE_BREAK = /[\p{Cc}\u2028\u2029]/u;
const TEXT_FIELDS = [
  { field: "label", heading: "Label", required: true },
  { field: "location", heading: "Location", required: true },
  { field: "sublocation", heading: "Sublocation", required: false }
] as const;

// Validate the presence of text without changing the exact label or room name.
export function hasVisibleCsvText(value: string): boolean {
  return /[^\s\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(value);
}

export function isCalendarDate(value: string): boolean {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.length !== 10
  ) {
    return false;
  }
  if (value.startsWith("0000")) return false;

  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateMarylandPlantLocationRows(
  rows: readonly MarylandPlantLocationRow[]
): MarylandPlantLocationCsvIssue[] {
  if (rows.length === 0) {
    return [
      { rowNumber: null, field: "rows", message: "Add at least one plant location row." }
    ];
  }

  const issues: MarylandPlantLocationCsvIssue[] = [];
  const seenLabels = new Set<string>();

  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    for (const { field, heading, required } of TEXT_FIELDS) {
      const value = row[field];
      if (!required && (value === undefined || value === "")) continue;

      let problem: string | undefined;
      if (typeof value !== "string") {
        problem = `${heading} must be text.`;
      } else if (CONTROL_OR_LINE_BREAK.test(value)) {
        problem = `${heading} cannot contain line breaks or control characters.`;
      } else if (!hasVisibleCsvText(value)) {
        problem = required
          ? `${heading} is required.`
          : `${heading} must be blank or contain text.`;
      } else if (field === "label") {
        if (seenLabels.has(value)) {
          problem = "Label must be unique in this file.";
        }
        seenLabels.add(value);
      }
      if (problem) {
        issues.push({ rowNumber, field, message: `Row ${rowNumber}: ${problem}` });
      }
    }

    if (!isCalendarDate(row.actualDate)) {
      issues.push({
        rowNumber,
        field: "actualDate",
        message: `Row ${rowNumber}: Actual date must be a valid calendar date in YYYY-MM-DD format.`
      });
    }
  });

  return issues;
}

export function quoteCell(value: string): string {
  if (!/[",]/.test(value) && value.trim() === value) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

export function buildMarylandPlantLocationCsv(
  rows: readonly MarylandPlantLocationRow[]
): string {
  const [issue] = validateMarylandPlantLocationRows(rows);
  if (issue) throw new Error(issue.message);

  const lines = rows.map(({ label, location, sublocation = "", actualDate }) =>
    [label, location, sublocation, actualDate].map(quoteCell).join(",")
  );
  return [HEADER, ...lines].join("\r\n");
}
