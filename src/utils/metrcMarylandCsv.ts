import {
  buildMarylandPlantLocationCsv,
  isCalendarDate,
  quoteCell,
  validateMarylandPlantLocationRows
} from "./metrcMarylandPlantLocationCsv";

export type MarylandCsvValues = Record<string, string>;
export type MarylandCsvIssue = {
  rowNumber: number | null;
  field: string;
  message: string;
};
type Column = {
  heading: string;
  label: string;
  kind?: "date" | "count" | "weight";
  optional?: boolean;
};

type Format = {
  name: string;
  filename: string;
  guidance: string;
  columns: readonly Column[];
};

const plantLabel = { heading: "Label", label: "Plant label" };
const phase: Column[] = [
  { heading: "GrowthPhase", label: "Growth phase" },
  { heading: "NewLocation", label: "New location" },
  { heading: "NewSublocation", label: "New sublocation", optional: true },
  { heading: "GrowthDate", label: "Growth date", kind: "date" }
];
const patient = {
  heading: "PatientLicenseNumber",
  label: "Patient license number",
  optional: true
};
const harvest: Column[] = [
  { heading: "Plant", label: "Plant" },
  { heading: "Weight", label: "Weight", kind: "weight" },
  { heading: "UnitOfWeight", label: "Unit of weight" },
  { heading: "DryingLocation", label: "Drying location" },
  { heading: "DryingSublocation", label: "Drying sublocation", optional: true },
  { heading: "HarvestName", label: "Harvest name", optional: true },
  patient,
  { heading: "ActualDate", label: "Actual date", kind: "date" }
];

export const marylandFormats = {
  move: {
    name: "Plants Location",
    filename: "maryland-plants-location.csv",
    guidance: "Enter each plant label, destination and actual move date.",
    columns: [
      plantLabel,
      { heading: "Location", label: "Location" },
      { heading: "Sublocation", label: "Sublocation", optional: true },
      { heading: "ActualDate", label: "Actual move date", kind: "date" }
    ]
  },
  tagged: {
    name: "Plants Growth Phase",
    filename: "maryland-plants-growth-phase.csv",
    guidance: "Use the current plant label, new tag, growth phase, destination and date.",
    columns: [plantLabel, { heading: "NewTag", label: "New tag" }, ...phase]
  },
  immature: {
    name: "Immature Plants Growth Phase",
    filename: "maryland-immature-plants-growth-phase.csv",
    guidance: "Use the batch name, plant count and first assigned tag for each group.",
    columns: [
      { heading: "Name", label: "Batch name" },
      { heading: "Count", label: "Count", kind: "count" },
      { heading: "StartingTag", label: "Starting tag" },
      ...phase,
      patient
    ]
  },
  manicure: {
    name: "Manicure Plants",
    filename: "maryland-manicure-plants.csv",
    guidance: "Check the weight, unit, drying location and plant count for each row.",
    columns: [...harvest, { heading: "PlantCount", label: "Plant count", kind: "count" }]
  },
  harvest: {
    name: "Harvest Plants",
    filename: "maryland-harvest-plants.csv",
    guidance: "Check the plant, weight, unit, drying location and actual harvest date.",
    columns: harvest
  }
} satisfies Record<string, Format>;

export type MarylandAction = keyof typeof marylandFormats;
export const marylandActions = Object.keys(marylandFormats) as MarylandAction[];

export function marylandColumns(action: MarylandAction): readonly Column[] {
  return marylandFormats[action].columns;
}

function moveRows(rows: readonly MarylandCsvValues[]) {
  return rows.map((row) => ({
    label: row.Label ?? "",
    location: row.Location ?? "",
    sublocation: row.Sublocation,
    actualDate: row.ActualDate ?? ""
  }));
}

function problem(column: Column, value: string | undefined): string | undefined {
  if (column.optional && (value === undefined || value === "")) return;
  if (typeof value !== "string" || !value.trim())
    return column.optional ? "must be blank or contain text." : "is required.";
  if (/[\p{Cc}\u2028\u2029]/u.test(value))
    return "cannot contain control characters or line breaks.";
  if (/^\s*[=+@-]/u.test(value))
    return "cannot start with a spreadsheet formula character.";
  if (column.kind === "date" && !isCalendarDate(value))
    return "must be a valid calendar date.";
  if (column.kind === "count" && !/^(?=\d*[1-9])\d+$/.test(value))
    return "must be a positive whole number.";
  if (column.kind === "weight" && !/^(?=[\d.]*[1-9])\d+(?:\.\d+)?$/.test(value)) {
    return "must be a positive weight. Use a decimal point for fractions.";
  }
}

// Compare the exact tag text across the complete draft. A replacement may
// conflict with a plant listed later. Never expand a batch into guessed tags.
function harvestPlantIssues(rows: readonly MarylandCsvValues[]): MarylandCsvIssue[] {
  const firstRows = new Map<string, number>();
  const issues: MarylandCsvIssue[] = [];
  rows.forEach(({ Plant }, index) => {
    const rowNumber = index + 1;
    const first = firstRows.get(Plant);
    if (first === undefined) {
      firstRows.set(Plant, rowNumber);
    } else {
      issues.push({
        rowNumber,
        field: "Plant",
        message: `Row ${rowNumber}: This plant is already listed for whole-plant harvest in row ${first}. Use one row per plant.`
      });
    }
  });
  return issues;
}

function growthTagIssues(
  action: MarylandAction,
  rows: readonly MarylandCsvValues[]
): MarylandCsvIssue[] {
  if (action !== "tagged" && action !== "immature") return [];
  const issues: MarylandCsvIssue[] = [];
  const labels = new Map<string, number>();
  const replacements = new Map<string, number>();
  const field = action === "tagged" ? "NewTag" : "StartingTag";
  const title = action === "tagged" ? "New tag" : "Starting tag";

  if (action === "tagged") {
    rows.forEach(({ Label }, index) => {
      if (!labels.has(Label)) labels.set(Label, index + 1);
    });
  }
  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const original = labels.get(row.Label);
    if (original && original !== rowNumber) {
      issues.push({
        rowNumber,
        field: "Label",
        message: `Row ${rowNumber}: Plant label is already used in row ${original}. Use one row per plant.`
      });
    }
    const tag = row[field];
    const current = labels.get(tag);
    const first = replacements.get(tag);
    if (current) {
      issues.push({
        rowNumber,
        field,
        message: `Row ${rowNumber}: New tag is the current plant label in row ${current}. Enter a different tag.`
      });
    } else if (first) {
      issues.push({
        rowNumber,
        field,
        message: `Row ${rowNumber}: ${title} is already used in row ${first}. Enter a different tag.`
      });
    } else {
      replacements.set(tag, rowNumber);
    }
  });
  return issues;
}

export function validateMarylandCsv(
  action: MarylandAction,
  rows: readonly MarylandCsvValues[]
): MarylandCsvIssue[] {
  if (action === "move") return validateMarylandPlantLocationRows(moveRows(rows));
  if (!rows.length)
    return [{ rowNumber: null, field: "rows", message: "Add at least one row." }];
  const issues: MarylandCsvIssue[] = [];
  rows.forEach((row, index) => {
    for (const column of marylandColumns(action)) {
      const message = problem(column, row[column.heading]);
      if (message)
        issues.push({
          rowNumber: index + 1,
          field: column.heading,
          message: `Row ${index + 1}: ${column.label} ${message}`
        });
    }
  });
  if (issues.length) return issues;
  if (action === "harvest") return harvestPlantIssues(rows);
  return growthTagIssues(action, rows);
}

export function buildMarylandCsv(
  action: MarylandAction,
  rows: readonly MarylandCsvValues[]
): string {
  if (action === "move") return buildMarylandPlantLocationCsv(moveRows(rows));
  const [issue] = validateMarylandCsv(action, rows);
  if (issue) throw new Error(issue.message);
  const headings = marylandColumns(action).map(({ heading }) => heading);
  return [
    headings.join(","),
    ...rows.map((row) => headings.map((key) => quoteCell(row[key] ?? "")).join(","))
  ].join("\r\n");
}
