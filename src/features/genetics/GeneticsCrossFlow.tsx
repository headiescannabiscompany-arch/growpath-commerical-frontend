import React from "react";
import { Text, View } from "react-native";
import { useAppTheme } from "@/theme/appTheme";
import {
  crossFlowText,
  displayCatalogDate,
  isFuturePlan,
  parentLabel,
  recordLabel,
  type GeneticsRecord
} from "./catalogContract";

export default function GeneticsCrossFlow({
  record,
  records
}: {
  record: GeneticsRecord;
  records: GeneticsRecord[];
}) {
  const { palette } = useAppTheme();
  const proposed = record.payload.kind === "genetics_cross_plan";
  const children = proposed ? [] : record.payload.offspringRecordIds || [];
  const node = {
    padding: 12,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 10,
    backgroundColor: palette.surface,
    minWidth: 0
  };
  return (
    <View
      style={{ gap: 8, width: "100%" }}
      accessibilityLabel={crossFlowText(record, records)}
      testID={`cross-flow-${record.id}`}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(record.payload.parents || []).map((parent, index) => (
          <View key={`${index}-${parent.recordId}`} style={[node, { flex: 1 }]}>
            <Text style={{ color: palette.textMuted }}>
              {index === 0 ? "Seed parent" : "Pollen parent"}
            </Text>
            <Text style={{ color: palette.text, fontWeight: "700" }}>
              {parentLabel(records, parent)}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              Parentage:{" "}
              {records.find((row) => row.id === parent.recordId)?.payload.parentage ||
                "Unknown"}
            </Text>
            {parent.sampleRef ? (
              <Text style={{ color: palette.textSoft }}>
                Plant / sample: {parent.sampleRef}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <Text style={{ textAlign: "center", color: palette.text }} accessible={false}>
        ↓
      </Text>
      <View style={[node, { borderColor: palette.accent }]}>
        <Text style={{ color: palette.accent, fontWeight: "800" }}>
          {isFuturePlan(record)
            ? "Future plan"
            : proposed
              ? "Proposed pairing"
              : "Recorded cross"}
        </Text>
        <Text style={{ color: palette.text }}>{record.title}</Text>
        <Text style={{ color: palette.textSoft }}>
          {proposed
            ? `Goals: ${record.payload.traitGoals || "Unknown"}`
            : `Recorded date: ${displayCatalogDate(record.payload.occurredAt)}`}
        </Text>
      </View>
      <Text style={{ textAlign: "center", color: palette.text }} accessible={false}>
        ↓
      </Text>
      <View style={node}>
        <Text style={{ color: palette.text, fontWeight: "700" }}>Linked offspring</Text>
        {children.length ? (
          children.map((id) => (
            <Text key={id} style={{ color: palette.text }}>
              {recordLabel(records, id)}
            </Text>
          ))
        ) : (
          <Text style={{ color: palette.textSoft }}>
            {proposed
              ? "None. A proposal does not record a completed cross or offspring."
              : "No offspring linked yet."}
          </Text>
        )}
      </View>
      <Text style={{ color: palette.textMuted }}>{crossFlowText(record, records)}</Text>
    </View>
  );
}
