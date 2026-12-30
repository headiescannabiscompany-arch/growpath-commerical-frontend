import { assistantPlantScope } from "../../src/features/personal/tools/assistantPlantScope";

const growId = "grow-a";
const rows = Array.from({ length: 32 }, (_, i) => ({
  id: String(i + 1),
  name: "Roma " + (i + 1),
  growId
}));
const ask = (message: string) => assistantPlantScope(rows, growId, message, true);

describe("Personal Assistant harvest context", () => {
  it("keeps the named plant for the Updates harvest question without changing advice or photo scope", () => {
    const direct = "How much did I harvest from Roma 31?";
    expect(ask(direct)[0]).toBe(rows[30]);
    expect(ask("How much did we harvest from ROMA   31?")[0]).toBe(rows[30]);
    expect(ask("How much should I harvest from Roma 31?")).toEqual(rows.slice(0, 30));
    expect(assistantPlantScope(rows, growId, direct, false)).toEqual(rows.slice(0, 30));
  });

  it("includes the named plant past the first 30 without raising the limit", () => {
    const result = ask("What harvest weight was recorded for ROMA   31?");
    expect(result).toHaveLength(30);
    expect(result[0]).toBe(rows[30]);
    expect(result.slice(1)).toEqual(rows.slice(0, 29));
  });

  it("keeps both plants when comparing two older records", () => {
    expect(ask("Compare recorded yield for Roma 32 and Roma 31").slice(0, 2)).toEqual(rows.slice(30));
  });

  it("does not match part of a plant label", () => {
    expect(ask("What was Roma 312's harvest weight?")).toEqual(rows.slice(0, 30));
  });

  it("keeps equivalent Unicode labels together across the 30-plant limit", () => {
    const first = rows[30];
    const twin = { ...first, id: "twin", name: "\uff32\uff4f\uff4d\uff41 \uff13\uff11" };
    const input = [first, ...rows.slice(0, 30), twin];
    for (const label of [first.name, twin.name]) {
      const selected = assistantPlantScope(input, growId, label + " harvest weight?", true);
      expect(selected).toHaveLength(30);
      expect(selected.slice(0, 2)).toEqual([first, twin]);
    }
  });

  it("withholds an oversized group of equivalent harvest names instead of splitting it", () => {
    const input = rows.slice(0, 31).map((row, i) => ({
      ...row,
      name: i === 30 ? "Roma \uff13\uff11" : "Roma 31"
    }));
    expect(assistantPlantScope(input, growId, "Roma 31 harvest weight?", true)).toEqual([]);
  });

  it("matches a literal label and keeps ambiguous names together", () => {
    const extra = [31, 32].map(id => ({ id: String(id), name: "Early [A]+", growId }));
    const input = rows.slice(0, 30).concat(extra);
    expect(assistantPlantScope(input, growId, "Early [A]+ harvest weight?", true).slice(0, 2)).toEqual(extra);
  });

  it("does not promote unassigned or different-grow rows", () => {
    const input = rows.slice(0, 30).concat([{ ...rows[30], growId: "" }, { ...rows[30], growId: "grow-b" }]);
    expect(assistantPlantScope(input, growId, "Roma 31 recorded harvest?", true)).toEqual(rows.slice(0, 30));
  });

  it("preserves existing behavior outside selected Personal text harvest requests", () => {
    expect(ask("Create a watering task for Roma 31")).toEqual(rows.slice(0, 30));
    expect(assistantPlantScope(rows, growId, "Roma 31 harvest weight?", false)).toEqual(rows.slice(0, 30));
    expect(assistantPlantScope(rows, "", "Roma 31 harvest weight?", true)).toEqual(rows.slice(0, 30));
    expect(ask("What was my total harvest weight?")).toEqual(rows.slice(0, 30));
    expect(assistantPlantScope(rows.slice(0, 10), growId, "Roma 9 harvest weight?", true)).toEqual(rows.slice(0, 10));
  });

  it("withholds an ambiguous set that exceeds the plant limit", () => {
    const repeated = rows.map(row => ({ ...row, name: "Roma" }));
    expect(assistantPlantScope(repeated, growId, "What was Roma's harvest weight?", true)).toEqual([]);
  });
});
