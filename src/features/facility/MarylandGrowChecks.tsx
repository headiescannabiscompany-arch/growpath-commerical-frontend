import React, { useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { API_URL } from "@/api/apiRequest";
import { useAppTheme } from "@/theme/appTheme";
import operations from "./marylandGrowChecks.json";

export function onMarylandStage() {
  return Platform.OS === "web" && typeof window !== "undefined" &&
    window.location.origin === "https://growpath-web-staging.onrender.com" &&
    API_URL === "https://growpath-api-staging.onrender.com";
}

const keys = new Set(operations.map(row => row.operation));
export function readMarylandChecks(input: unknown): boolean[] | null {
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;
  if (body.mode !== "offline" || body.connected !== false || !Array.isArray(body.operations) ||
      keys.size !== 27 || body.operations.length !== keys.size) return null;
  const results = new Map<string, boolean>();
  for (const row of body.operations) {
    if (!row || !keys.has(row.operation) || results.has(row.operation) ||
        typeof row.ok !== "boolean") return null;
    results.set(row.operation, row.ok);
  }
  return operations.map(row => results.get(row.operation) === true);
}


// Fixed, non-identifying worksheet. No page, account or provider values are interpolated.
const worksheet = [
  ["Step", "Check", "Source plant tag", "Transfer ID", "Delivery ID", "Package tag", "Item", "Quantity", "Unit", "Shipper price", "Receiver price", "Checked at UTC", "Evidence reference", "Status", "Evidence needed"],
  ...[
    ["Plants 3", "Package directly from a tracked plant", "Confirm permission and verify the new package against the source plant"],
    ["Transfers 1", "Incoming", "Match the receiving site to a registered transfer"],
    ["Transfers 2", "Outgoing", "Verify the registered manifest at the sending site. A draft is insufficient"],
    ["Transfers 3", "Rejected", "Record an actual rejected transfer or retain the empty result for review"],
    ["Transfers 4", "Deliveries", "Match the delivery ID to its transfer"],
    ["Transfers 5", "Delivery packages", "Verify the assigned package and quantity against the delivery"],
    ["Transfers 6", "Wholesale", "Record returned prices only. Leave missing values blank"]
  ].map(([step, title, evidence]) => [step, title, ...Array(11).fill(""), "Unverified", evidence])
];
// Static, non-identifying outcomes from the December 31 Grow workbook.
// Keep these independent of the simulation and of any current Facility.
const sandboxSummary = [
  ["Step", "Check", "Workbook outcome", "Sandbox observation"],
  ["Plants 3", "Package directly from a tracked plant", "N/A", "The assigned sites did not support this operation."],
  ["Transfers 1", "Incoming", "HTTP 200", "Two incoming plans were listed."],
  ["Transfers 2", "Outgoing", "HTTP 200", "Empty list. No outgoing manifest was verified."],
  ["Transfers 3", "Rejected", "HTTP 200", "Empty list. No rejected transfer was verified."],
  ["Transfers 4", "Deliveries", "HTTP 200", "One delivery matched an incoming plan."],
  ["Transfers 5", "Delivery packages", "HTTP 200", "The package was pending with no assigned ID."],
  ["Transfers 6", "Wholesale", "HTTP 200", "No shipper or receiver price was returned."]
];

function asCsv(rows: string[][]) {
  return rows.map(row => row.map(value => '"' + value.replace(/"/g, '""') + '"').join(",")).join("\r\n") + "\r\n";
}

export function marylandEvidenceCsv() {
  return asCsv(worksheet);
}

export function marylandSandboxSummaryCsv() {
  return asCsv(sandboxSummary);
}

function downloadWorksheet(kind: "summary" | "blank") {
  if (!onMarylandStage()) return;
  const summary = kind === "summary";
  const csv = summary ? marylandSandboxSummaryCsv() : marylandEvidenceCsv();
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = summary ? "Maryland-Grow-sandbox-summary-2026-12-31.csv" : "Maryland-Grow-blank-worksheet.csv";
  document.body.appendChild(a);
  try { a.click(); }
  finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

export default function MarylandGrowChecks() {
  const { palette } = useAppTheme();
  const [result, setResult] = useState<boolean[] | "pending" | "failed" | null>(null);
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);
  if (!onMarylandStage()) return null;

  async function check() {
    if (active.current || !onMarylandStage()) return;
    const request = new AbortController();
    active.current = request;
    setResult("pending");
    const timer = setTimeout(() => request.abort(), 30000);
    try {
      const response = await fetch(API_URL + "/api/metrc/maryland-staging/checks", {
        method: "GET", credentials: "omit", cache: "no-store", redirect: "error",
        referrerPolicy: "no-referrer", signal: request.signal
      });
      const rows = response.status === 200 ? readMarylandChecks(await response.json()) : null;
      if (active.current === request) setResult(rows ?? "failed");
    } catch {
      if (active.current === request) setResult("failed");
    } finally {
      clearTimeout(timer);
      if (active.current === request) active.current = null;
    }
  }

  const summary = Array.isArray(result) ? result.filter(Boolean).length + " of 27 simulated checks passed"
    : result === "pending" ? "Running 27 simulated checks…"
    : result === "failed" ? "Could not verify all 27 results. Please try again." : "";
  return (
    <View style={{ gap: 12, padding: 16, borderRadius: 12, backgroundColor: palette.surface }}>
      <Text accessibilityRole="header" style={{ color: palette.text, fontSize: 20, fontWeight: "700" }}>
        Maryland Grow checks
      </Text>
      <Text style={{ color: palette.textMuted }}>
        Simulation only. GrowPath uses sample data on staging. This check never connects to Metrc,
        changes Facility records or submits an assessment.
      </Text>
      <Pressable accessibilityRole="button" disabled={result === "pending"}
        accessibilityState={{ busy: result === "pending", disabled: result === "pending" }}
        onPress={check} style={{ padding: 12, borderRadius: 8, backgroundColor: palette.accent }}>
        <Text style={{ color: palette.accentText, fontWeight: "700" }}>Run 27 simulated checks</Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.text, fontWeight: "700" }}>{summary}</Text>
      <Text accessibilityRole="header" style={{ color: palette.text, fontWeight: "700" }}>
        Maryland Grow evaluation · December 31, 2026
      </Text>
      <Text style={{ color: palette.text }}>
        The submitted sandbox workbook documents all 34 steps. The simulation above
        covers 27 of them. Running it does not change the workbook.
      </Text>
      <Text style={{ color: palette.textMuted }}>
        Six transfer and wholesale requests returned HTTP 200. Metrc allowed empty lists
        when no records were available. Plants 3 was N/A because the assigned sites
        did not support packaging directly from a plant.
      </Text>
      <Text style={{ color: palette.textMuted }}>
        The summary contains no private identifiers. Use the blank worksheet for your own
        notes and keep it private. Neither CSV registers a transfer or submits a filing.
      </Text>
      <Pressable accessibilityRole="button" onPress={() => downloadWorksheet("summary")}
        style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: palette.textMuted }}>
        <Text style={{ color: palette.text, fontWeight: "700" }}>Download seven-step summary CSV</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => downloadWorksheet("blank")}
        style={{ padding: 12, borderRadius: 8, borderWidth: 1, borderColor: palette.textMuted }}>
        <Text style={{ color: palette.text, fontWeight: "700" }}>Download blank worksheet CSV</Text>
      </Pressable>
      {Array.isArray(result) ? operations.map((row, i) => (
        <View key={row.operation} style={{ gap: 4 }}>
          {row.group !== operations[i - 1]?.group ? (
            <Text accessibilityRole="header" style={{ color: palette.textMuted, fontWeight: "700" }}>{row.group}</Text>
          ) : null}
          <Text style={{ color: palette.text }}>{row.title} · {result[i] ? "Passed" : "Failed"}</Text>
        </View>
      )) : null}
    </View>
  );
}
