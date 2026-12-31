import React, { useLayoutEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { apiRequest } from "@/api/apiRequest";
import { endpoints } from "@/api/endpoints";
import { useAuth } from "@/auth/AuthContext";
import { useAppTheme } from "@/theme/appTheme";
import MetrcMarketSelector, { useMetrcSelection } from "./MetrcMarketSelector";
import { onMarylandStage } from "./MarylandGrowChecks";
import MarylandAvailability from "./MarylandAvailability";

type RecordRef = { id: string; revision: number };
type Props = { facilityId: string; plant?: RecordRef; wasteList?: boolean };

export default function MarylandSandboxReview(props: Props) {
  const enabled = onMarylandStage() && process.env.EXPO_PUBLIC_MARYLAND_SANDBOX_REVIEW === "plant";
  const selection = useMetrcSelection(props.facilityId, enabled);
  if (!enabled || !selection.scope.enabled || (props.wasteList && props.plant)) return null;
  return (
    <MetrcMarketSelector selection={selection} facilityId={props.facilityId}>
      {props.wasteList ? <WasteList facilityId={props.facilityId} /> : (
        <>
          <MarylandAvailability facilityId={props.facilityId} plant={props.plant} />
          {!props.plant && process.env.EXPO_PUBLIC_MARYLAND_GROW_LOCATION_READBACK === "enabled"
            ? <GrowCatalogReadback kind="location" facilityId={props.facilityId} /> : null}
          {!props.plant && process.env.EXPO_PUBLIC_MARYLAND_GROW_STRAIN_READBACK === "enabled"
            ? <GrowCatalogReadback kind="strain" facilityId={props.facilityId} /> : null}
          {!props.plant && process.env.EXPO_PUBLIC_MARYLAND_GROW_ITEM_READBACK === "enabled"
            ? <GrowCatalogReadback kind="item" facilityId={props.facilityId} /> : null}
        </>
      )}
    </MetrcMarketSelector>
  );
}

type WasteRow = { id: string; facilityId: string; updatedAt: string; wasteNumber?: string };
function WasteList({ facilityId }: { facilityId: string }) {
  const { palette } = useAppTheme();
  const [records, setRecords] = useState<WasteRow[] | null>();
  const [selected, setSelected] = useState<RecordRef>();
  useLayoutEffect(() => {
    const request = new AbortController();
    void apiRequest<{ success: boolean; logs: WasteRow[] }>(endpoints.greenWaste(facilityId), {
      method: "GET", signal: request.signal, auth: true, retries: 0,
      redirect: "error", cache: "no-store", expectedStatus: 200, responseType: "json"
    }).then(data => {
      if (!request.signal.aborted) setRecords(data?.success === true && Array.isArray(data.logs)
        ? data.logs.filter(row => row?.facilityId === facilityId && /^[a-f0-9]{24}$/.test(row.id) &&
          typeof row.updatedAt === "string" && Date.parse(row.updatedAt) > 0) : null);
    }).catch(() => { if (!request.signal.aborted) setRecords(null); });
    return () => request.abort();
  }, [facilityId]);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: palette.text }}>
        {records === undefined ? "Reading saved waste records…" : records === null
          ? "Could not verify waste records." : records.length ? "Choose a saved waste record"
          : "No eligible waste records."}
      </Text>
      {records?.map(row => (
        <View key={row.id}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: selected?.id === row.id }}
            onPress={() => setSelected(selected?.id === row.id ? undefined : { id: row.id, revision: Date.parse(row.updatedAt) })}
            style={{ paddingVertical: 12 }}>
            <Text style={{ color: palette.accent }}>{row.wasteNumber || "Waste record"} · {row.updatedAt}</Text>
          </Pressable>
          {selected?.id === row.id && <MarylandAvailability facilityId={facilityId} waste={selected} />}
        </View>
      ))}
    </View>
  );
}

const growReadbacks = {
  location: {
    endpoint: "/grow/location-readback",
    heading: "Maryland Grow · Locations · Step 3",
    label: "Verify renamed location",
    prompt: "After the approved creation and rename, check the same location in the sandbox.",
    pending: "Checking the renamed location…",
    failure: "The renamed location could not be verified.",
    match: "The sandbox location matched both approved changes. Its ID, new name, type and uses matched."
  },
  strain: {
    endpoint: "/grow/strain-readback",
    heading: "Maryland Grow · Strains",
    label: "Verify updated strain",
    prompt: "After the approved creation and update, check the same strain and its indica and sativa percentages.",
    pending: "Checking the updated strain…",
    failure: "The updated strain could not be verified.",
    match: "The sandbox strain matched both approved changes. Its ID and updated percentages matched."
  },
  item: {
    endpoint: "/grow/item-readback",
    heading: "Maryland Grow · Items · Step 3",
    label: "Verify updated item",
    prompt: "After the approved creation and update, check the same item and its new unit of measure.",
    pending: "Checking the updated item…",
    failure: "The updated item could not be verified.",
    match: "The sandbox item matched both approved changes. Its ID and updated details matched."
  }
} as const;

function GrowCatalogReadback({ facilityId, kind }: {
  facilityId: string;
  kind: keyof typeof growReadbacks;
}) {
  const control = growReadbacks[kind];
  const { token } = useAuth();
  const { palette } = useAppTheme();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const request = active.current;
      active.current = null;
      request?.abort();
    };
  }, []);

  async function verify() {
    if (!mounted.current || active.current || !token) return;
    const request = new AbortController();
    active.current = request;
    setPending(true);
    setMessage("");
    const path = "/api/maryland-sandbox/facilities/" + encodeURIComponent(facilityId) +
      control.endpoint;
    let result: string = control.failure;
    try {
      const bearer = token.startsWith("Bearer ") ? token : "Bearer " + token;
      const response = await apiRequest<{ success?: boolean; data?: { status?: string } }>(path, {
        auth: false, headers: { Authorization: bearer, "X-Metrc-State": "MD" },
        method: "POST", retries: 0, timeoutMs: 30000, signal: request.signal,
        redirect: "error", cache: "no-store", expectedStatus: 200, responseType: "json",
        invalidateOn401: false, notifyTransport: false, notifyTokenBalance: false
      });
      if (response?.success === true && response.data?.status === "CATALOG_MATCH" &&
          Object.keys(response).length === 2 && Object.keys(response.data).length === 1) {
        result = control.match;
      }
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === "LIMIT_REACHED") result += " The sandbox read limit was reached.";
      if (code === "UNAUTHENTICATED") result += " Sign in again.";
    } finally {
      if (mounted.current && active.current === request) {
        active.current = null;
        setMessage(result);
        setPending(false);
      }
    }
  }

  const { label } = control;
  return (
    <View style={{ gap: 10, paddingVertical: 12 }}>
      <Text accessibilityRole="header" aria-level={3} style={{ fontWeight: "700", color: palette.text }}>
        {control.heading}
      </Text>
      <Text style={{ color: palette.textMuted }}>
        {control.prompt} This uses up to one sandbox read. It makes no changes.
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ busy: pending, disabled: pending }} disabled={pending}
        onPress={() => void verify()}
        style={{ minHeight: 44, padding: 12, borderRadius: 8, justifyContent: "center",
          backgroundColor: palette.accent, opacity: pending ? 0.7 : 1 }}>
        <Text style={{ fontWeight: "700", textAlign: "center", color: palette.accentText }}>
          {pending ? "Verifying…" : label}
        </Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>
        {pending ? control.pending : message}
      </Text>
    </View>
  );
}
