import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "@/theme/appTheme";

function number(value: number) {
  if (!Number.isFinite(value)) return "Unknown";
  return Number(value.toPrecision(6)).toString();
}

// Display only: never feed rounded measures back into the saved calculation.
export function soilMeasure(amount: number, unit: string) {
  if (!["cup", "tbsp", "tsp"].includes(unit)) return `${number(amount)} ${unit}`;
  const quarters = Math.round(amount * (unit === "cup" ? 192 : unit === "tbsp" ? 12 : 4));
  if (amount > 0 && quarters === 0) return "less than ¼ tsp; use a finer measure";
  const cups = Math.floor(quarters / 192);
  const cupQuarter = Math.floor((quarters % 192) / 48);
  const remainder = quarters % 48;
  const tbsp = Math.floor(remainder / 12);
  const tspQ = remainder % 12;
  const fractions = ["", "¼", "½", "¾"];
  return (
    [
      cups || cupQuarter
        ? `${cups || ""}${fractions[cupQuarter]} cup${cups > 1 || (cups === 1 && cupQuarter) ? "s" : ""}`
        : "",
      tbsp ? `${tbsp} tbsp` : "",
      tspQ ? `${Math.floor(tspQ / 4) || ""}${fractions[tspQ % 4]} tsp` : ""
    ]
      .filter(Boolean)
      .join(" ") || "0 tsp"
  );
}

export default function SoilMixResult({ outputs }: { outputs: Record<string, any> }) {
  const { palette } = useAppTheme();
  const rows = [
    ...(outputs.ingredientBreakdown || []),
    ...(outputs.amendmentBreakdown || [])
  ];
  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        aria-level={2}
        style={[styles.heading, { color: palette.text }]}
      >
        Measure for this batch
      </Text>
      <Text style={{ color: palette.text }}>
        Bulk target: {number(outputs.totalVolume)} {outputs.volumeUnit}. Bulk total:{" "}
        {number(outputs.bulkTotal ?? outputs.totalVolume)} {outputs.volumeUnit}.
      </Text>
      {rows.map((row, index) => (
        <View
          key={`${row.group || row.name}-${index}`}
          style={[styles.row, { borderColor: palette.border }]}
        >
          <Text style={[styles.heading, { color: palette.text }]}>
            {row.name || row.group}
          </Text>
          <Text style={{ color: palette.text }}>
            {number(row.amount)} {row.unit}
            {row.quantityType ? ` · ${row.quantityType}` : ""}
          </Text>
          {["cup", "tbsp", "tsp"].includes(row.unit) ? (
            <Text style={{ color: palette.text }}>
              Approx. {soilMeasure(row.amount, row.unit)} (nearest ¼ tsp)
            </Text>
          ) : null}
          {row.doseRate != null ? (
            <Text style={{ color: palette.text }}>
              Entered rate: {row.doseRate} {String(row.doseUnit).replaceAll("_", " ")}
            </Text>
          ) : null}
        </View>
      ))}
      {!outputs.quantityVersion ? (
        <Text style={{ color: palette.text }}>
          This older result contains bulk groups only. Recalculate from reviewed inputs to
          get amendment amounts.
        </Text>
      ) : null}
      {(outputs.missingInformation || []).map((line: string) => (
        <Text key={line} style={{ color: palette.text }}>
          {line}
        </Text>
      ))}
      {(outputs.assumptions || []).map((line: string) => (
        <Text key={line} style={{ color: palette.text }}>
          {line}
        </Text>
      ))}
      <Text style={{ color: palette.text }}>
        Cup and spoon measures use US customary volume. Rounding is for measuring only;
        saved quantities stay unrounded. No weight conversion is available without
        ingredient-specific density evidence.
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  section: { gap: 10 },
  heading: { fontWeight: "700", fontSize: 16 },
  row: { borderBottomWidth: 1, paddingVertical: 10, gap: 4 }
});
