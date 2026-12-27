// Local preview of one already-normalized file. No data leaves the browser.
export type ProbeFormat = "bluelab" | "grodan";
type Reading = { ts: Date; readings: Record<string, number> };
const { parseSensorRows }: {
  parseSensorRows: (provider: ProbeFormat, csv: string) => Reading[];
} = require("./sensorRows");

const invalid = "Check the column names, units, dates and values. Use one unquoted row per time.";

function describe(reading: Reading) {
  const { ph, ecMsCm, solutionTempC, waterPct, rootTempC } = reading.readings;
  const lines = [reading.ts.toISOString()];
  if (ph !== undefined) lines.push("pH " + ph);
  if (waterPct !== undefined) lines.push("Water " + waterPct + "%");
  if (ecMsCm !== undefined) lines.push("EC " + ecMsCm + " mS/cm");
  if (solutionTempC !== undefined) lines.push("Solution temperature " + solutionTempC + " °C");
  if (rootTempC !== undefined) lines.push("Root temperature " + rootTempC + " °C");
  return lines;
}

export async function previewSensorCsv(provider: ProbeFormat, file: File): Promise<string[]> {
  // 64,000 characters including an optional UTF-8 byte order mark.
  if (!/\.csv$/i.test(file.name) || !Number.isSafeInteger(file.size) ||
      file.size < 1 || file.size > 64002) {
    return ["Choose a nonempty CSV with up to 64,000 characters."];
  }
  let csv: string;
  try {
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength !== file.size) return ["The file changed. Choose it again."];
    csv = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return ["Couldn’t read this file. Choose a UTF-8 CSV."];
  }

  try {
    const rows = parseSensorRows(provider, csv);
    const sample = rows.slice(0, 3);
    const name = provider === "bluelab" ? "Bluelab / Edenic" : "Grodan GroSens";
    return [
      name + " · First " + sample.length + " of " + rows.length + " in file order (UTC)",
      ...sample.flatMap(describe)
    ];
  } catch (error) {
    // Only known diagnostics with a numeric row number may reach the UI.
    if (error instanceof Error &&
        /^(Check the date, time and UTC offset|Check the reading and units|Check the column count|Duplicate timestamp) on row \d{1,3}$/.test(error.message)) {
      return [error.message];
    }
    return [invalid];
  }
}
