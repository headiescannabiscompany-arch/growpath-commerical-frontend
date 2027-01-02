import { describe, expect, it } from "@jest/globals";
import {
  buildMarylandPlantLocationCsv,
  validateMarylandPlantLocationRows
} from "../../src/utils/metrcMarylandPlantLocationCsv";

const row = {
  label: "000012340001",
  location: "North Room",
  actualDate: "2024-02-29"
};

describe("Maryland Plants Location CSV", () => {
  it("writes the exact header, preserves tag text and names, and quotes CSV cells", () => {
    expect(
      buildMarylandPlantLocationCsv([
        row,
        {
          label: "000012340002",
          location: 'Flower, "A"',
          sublocation: "  Bench A  ",
          actualDate: "2025-07-08"
        },
        {
          label: "000012340003",
          location: "+North",
          sublocation: "=Upper",
          actualDate: "2025-07-08"
        },
        { ...row, label: "000012340004", sublocation: "" }
      ])
    ).toBe(
      [
        "Label,Location,Sublocation,ActualDate",
        "000012340001,North Room,,2024-02-29",
        '000012340002,"Flower, ""A""","  Bench A  ",2025-07-08',
        "000012340003,+North,=Upper,2025-07-08",
        "000012340004,North Room,,2024-02-29"
      ].join("\r\n")
    );
  });

  it("rejects invisible required fields and preserves visible text verbatim", () => {
    expect(() => buildMarylandPlantLocationCsv([{ ...row, location: "\u200B" }])).toThrow("Location is required");
    expect(() => buildMarylandPlantLocationCsv([{ ...row, label: " \u2060\uFE0F" }])).toThrow("Label is required");
    expect(buildMarylandPlantLocationCsv([{ ...row, location: "A\u200CB" }])).toContain("A\u200CB");
  });

  it.each(["   ", "\u200B", " \u2060\uFE0F"])(
    "rejects an invisible sublocation %p without writing a partial file",
    (sublocation) => {
      const rows = [row, { ...row, label: "000012340002", sublocation }];
      const message = "Row 2: Sublocation must be blank or contain text.";
      expect(validateMarylandPlantLocationRows(rows)).toEqual([
        { rowNumber: 2, field: "sublocation", message }
      ]);
      expect(() => buildMarylandPlantLocationCsv(rows)).toThrow(message);
    }
  );

  it("preserves visible sublocations including spacing and joiners", () => {
    const sublocation = "  東, A\u200CB  ";
    expect(buildMarylandPlantLocationCsv([{ ...row, sublocation }])).toContain(
      '000012340001,North Room,"  東, A\u200CB  ",2024-02-29'
    );
  });

  it("identifies missing fields and duplicate labels without exporting a partial file", () => {
    const rows = [row, { ...row, location: "" }, { ...row, label: "  ", actualDate: "" }];

    expect(validateMarylandPlantLocationRows(rows)).toEqual([
      {
        rowNumber: 2,
        field: "label",
        message: "Row 2: Label must be unique in this file."
      },
      { rowNumber: 2, field: "location", message: "Row 2: Location is required." },
      { rowNumber: 3, field: "label", message: "Row 3: Label is required." },
      {
        rowNumber: 3,
        field: "actualDate",
        message: "Row 3: Actual date must be a valid calendar date in YYYY-MM-DD format."
      }
    ]);
    expect(() => buildMarylandPlantLocationCsv(rows)).toThrow(
      "Row 2: Label must be unique"
    );
  });

  it("requires at least one row", () => {
    expect(validateMarylandPlantLocationRows([])).toEqual([
      { rowNumber: null, field: "rows", message: "Add at least one plant location row." }
    ]);
    expect(() => buildMarylandPlantLocationCsv([])).toThrow(
      "Add at least one plant location row."
    );
  });

  it.each([
    "2023-02-29",
    "1900-02-29",
    "2024-04-31",
    "2024-01-00",
    "2024-13-01",
    "2024-2-09",
    "2024-02-09\n",
    "2024-02-09T01:00:00Z",
    "0000-01-01"
  ])("rejects an invalid date value %p", (actualDate) => {
    expect(validateMarylandPlantLocationRows([{ ...row, actualDate }])).toEqual([
      expect.objectContaining({ rowNumber: 1, field: "actualDate" })
    ]);
  });

  it.each(["2000-02-29", "2024-02-29", "2025-12-31"])(
    "accepts the calendar date %s",
    (actualDate) => {
      expect(validateMarylandPlantLocationRows([{ ...row, actualDate }])).toEqual([]);
    }
  );

  it.each([
    { field: "label", text: "0000\n1234" },
    { field: "location", text: "Room\rA" },
    { field: "sublocation", text: "Bench\t1" },
    { field: "sublocation", text: "Bench\x00" },
    { field: "sublocation", text: "Bench\x85" },
    { field: "sublocation", text: "Bench\u2028A" },
    { field: "sublocation", text: "Bench\u2029A" }
  ])("rejects a line break or control character in $field", ({ field, text }) => {
    expect(validateMarylandPlantLocationRows([{ ...row, [field]: text }])).toEqual([
      expect.objectContaining({ rowNumber: 1, field })
    ]);
  });
});
