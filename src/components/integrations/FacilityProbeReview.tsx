import { FacilityProbeAccess } from "./FacilityProbeAccess";
import React, { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FacilityProbeRemoval } from "./FacilityProbeRemoval";
import type { RemovalTransport } from "@/api/facilitySensorRemoval";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useAuth } from "@/auth/AuthContext";
import { facilityProbeStage } from "@/api/facilityProbeStage";
import { createFacilitySensorTransport } from "@/api/facilitySensorTransport";
import { parseSensorRows } from "@/utils/sensorRows.js";
import {
  createFacilitySensorReview, type Selection
} from "@/api/facilitySensorReview";
import { recentSensorReadings, type ProbeTransport as Transport } from "@/api/facilitySensorRecent";
import type { createFacilityIntegrationsStyles } from "@/app/home/facility/(tabs)/integrations";

type Styles = ReturnType<typeof createFacilityIntegrationsStyles>;
type Props = {
  transport: Transport | null;
  styles: Styles;
  facilityId: string;
  role: string;
  grow: Record<string, unknown> | undefined;
  ready: boolean;
  previewRevision?: number;
  localPreview?: React.ReactNode;
};
type Result = Awaited<ReturnType<ReturnType<typeof createFacilitySensorReview>["preview"]>>;
type Destination = Pick<Selection, "operatorId" | "facilityId" | "role" | "grow">;
const canonical = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{24}$/.test(value);

// Standalone injected clients keep their own lifecycle. The website must explicitly
// offer a session and the operator must open it. Never infer opt-in from a login.
export function FacilityProbeReview(props: Props) {
  if (!props.ready || Platform.OS !== "web") return null;
  if (!props.transport && !facilityProbeStage()) return null;
  return <BoundReview {...props} />;
}

function BoundReview({ transport, styles, facilityId, role, grow, previewRevision, localPreview }: Props) {
  const auth = useAuth();
  const focused = useIsFocused();
  const operatorId = auth.user?.id || auth.user?._id;
  if (!focused || !auth.token || !auth.isAuthed || auth.isHydrating || auth.meStatus !== "ready" ||
      !canonical(operatorId) || !canonical(facilityId) || (role !== "OWNER" && role !== "MANAGER") ||
      !grow || grow.facilityId !== facilityId || !canonical(grow._id) ||
      grow.isActive !== true || grow.archived !== false || grow.isArchived !== false ||
      grow.archivedAt !== null || grow.deletedAt !== null ||
      !["private", "facility", "public"].some(v => grow.visibility === v) ||
      typeof grow.name !== "string" || !grow.name.trim()) return null;
  const destination = {
    operatorId, role, facilityId, grow: { _id: grow._id, facilityId, isActive: true }
  };
  // The parent Facility route already remounts on account, token, role and Facility changes.
  const key = JSON.stringify([operatorId, role, facilityId, grow._id, grow.name]);
  if (transport) return <ReviewForm key={key}
    destination={destination} name={grow.name} transport={transport} styles={styles} />;
  if (auth.meError || typeof auth.token !== "string" || auth.isHydrating !== false ||
      auth.isAuthed !== true || !/^[\x21-\x7e]{1,8192}$/.test(auth.token.replace(/^Bearer /, "")) ||
      auth.token.replace(/^Bearer /, "").startsWith("local-preview-") ||
      (auth.user?.id && auth.user?._id && auth.user.id !== auth.user._id)) return null;
  const name = grow.name;
  return (
    <FacilityProbeAccess key={key} operatorId={operatorId} token={auth.token.replace(/^Bearer /, "")}
      target={{ facilityId, targetRef: grow._id }}>
      {current => <>
        {localPreview}
        <Offer key={previewRevision} destination={destination} name={name} styles={styles} current={current} />
      </>}
    </FacilityProbeAccess>
  );
}

type SessionProps = { current: () => boolean; destination: Destination; name: string; styles: Styles };

function Offer(props: SessionProps) {
  const [open, setOpen] = useState(false);
  const { styles, name } = props;
  if (open) return <SessionReview {...props} close={() => setOpen(false)} />;
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>In testing · Saved probe readings</Text>
      <Text style={styles.body}>
        Use only the supplied Bluelab and Grodan examples for {name}. Opening this panel sends
        no readings. Choose a file again here to share it. Changing the local preview closes this panel.
      </Text>
      <Pressable accessibilityRole="button" style={styles.secondaryAction} onPress={() => setOpen(true)}>
        <Text style={styles.secondaryActionText}>Open probe review and history</Text>
      </Pressable>
    </View>
  );
}

function SessionReview({ destination, name, styles, close, current }: SessionProps & { close: () => void }) {
  const sessionEpoch = useId();
  const { token } = useAuth();
  const { operatorId, facilityId, role, grow } = destination;
  // This keyed view is discarded on blur, token/account/role changes, refresh or
  // destination changes. Retained transports must also lose access on unmount.
  const binding = useMemo(() => {
    let active = true;
    const session = {
      operatorId, role, facilityId, grow: { _id: grow._id, facilityId, isActive: true },
      canWrite: true, bearer: token || "", sessionEpoch
    };
    return {
      send: createFacilitySensorTransport(() => active && current() ? session : null),
      setActive(value: boolean) { active = value; }
    };
  }, [operatorId, role, facilityId, grow._id, token, sessionEpoch, current]);
  useLayoutEffect(() => {
    binding.setActive(true);
    return () => binding.setActive(false);
  }, [binding]);
  return <ReviewForm destination={destination} name={name} styles={styles}
    transport={binding.send} close={close}
    removal={role === "OWNER" ? binding.send : undefined} />;
}

function readingLabel(key: string, n: number) {
  switch (key) {
    case "ph": return "pH " + n;
    case "waterPct": return "Water " + n + "%";
    case "ecMsCm": return "EC " + n + " mS/cm";
    case "solutionTempC": return "Solution temperature " + n + " °C";
    case "rootTempC": return "Root temperature " + n + " °C";
    default: return "";
  }
}

// Compare the original UTF-8 text before parsing. The approved examples are
// ASCII and include the final newline. Do not trim, strip a BOM or convert lines.
const examples = {
  bluelab: "timestamp,ph,ecMsCm,solutionTempC\n2026-12-01T09:00:00-05:00,5.85,1.82,20.6\n2026-12-01T09:15:00-05:00,5.89,1.86,20.9\n",
  grodan: "timestamp,waterPct,ecMsCm,rootTempC\n2026-12-01T09:00:00-05:00,56.2,3.35,21.7\n2026-12-01T09:15:00-05:00,54.7,3.43,21.9\n"
};

function ReviewForm({ destination, name, transport, styles, close, removal }: {
  removal?: RemovalTransport;
  close?: () => void;
  destination: Destination; name: string; transport: Transport; styles: Styles;
}) {
  const sessionEpoch = useId();
  const selected = useRef<Selection | null>(null);
  const revision = useRef(0);
  const busy = useRef(false);
  const saving = useRef(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [probe, setProbe] = useState(close ? "QA Example" : "");
  const [review, setReview] = useState<Result | null>(null);
  const reading = useRef<AbortController | null>(null);
  const [recent, setRecent] = useState<{
    source: string;
    rows: NonNullable<Awaited<ReturnType<typeof recentSensorReadings>>>;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState<"empty" | "removal" | "lookup" | "recent" | "reading" | "chosen" | "reviewing" | "ready" | "saving">("empty");
  const adapter = useMemo(() => createFacilitySensorReview(() => selected.current, transport), [transport]);

  useLayoutEffect(() => {
    revision.current = 0;
    return () => {
      revision.current = -1;
      reading.current?.abort();
      reading.current = null;
      clearTimeout(timeout.current);
      selected.current = null;
      adapter.cancel();
    };
  }, [adapter]);

  const [rendered, setRendered] = useState(0);
  const submitted = useRef(false);
  function reset(note = "") {
    if (revision.current < 0) return;
    setRendered(++revision.current);
    reading.current?.abort();
    reading.current = null;
    setRecent(null);
    submitted.current = false;
    clearTimeout(timeout.current);
    selected.current = null;
    adapter.cancel();
    busy.current = false;
    saving.current = false;
    setReview(null);
    setStage("empty");
    setMessage(note);
  }

  function choose(provider: Selection["provider"]) {
    if (rendered !== revision.current || busy.current) return;
    reset();
    if (!/^[a-zA-Z0-9._ -]{1,80}$/.test(probe) || probe.trim() !== probe) {
      setMessage("Use a probe name of 1–80 letters, digits, spaces, periods, dashes or underscores.");
      return;
    }
    const ticket = revision.current;
    try {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".csv";
      let consumed = false;
      input.onchange = async () => {
        if (ticket !== revision.current || consumed) return;
        consumed = true;
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;
        if (!/\.csv$/i.test(file.name) || !Number.isSafeInteger(file.size) ||
            file.size < 1 || file.size > 64002) {
          reset("Choose a normalized CSV with up to 64,000 characters.");
          return;
        }
        setStage("reading");
        try {
          const bytes = await file.arrayBuffer();
          if (ticket !== revision.current) return;
          if (bytes.byteLength !== file.size) throw new Error();
          const csv = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
          if (close && csv !== examples[provider]) {
            reset("File not sent. Use the exact example CSV for the selected provider, including its final newline.");
            return;
          }
          try {
            parseSensorRows(provider, csv);
          } catch {
            reset("File not sent. Check the normalized CSV header, units, timestamps and values.");
            return;
          }
          selected.current = {
            ...destination, canWrite: true, sessionEpoch, selectionEpoch: String(ticket), probe, provider, csv
          };
          timeout.current = setTimeout(() => {
            if (ticket === revision.current) reset("Selection expired. Choose the file again.");
          }, 300000);
          setStage("chosen");
        } catch {
          if (ticket !== revision.current) return;
          reset("Couldn’t read the file. Choose a UTF-8 CSV.");
        }
      };
      input.click();
    } catch {
      reset("Couldn’t open the file picker.");
    }
  }

  async function checkSaved(provider: Selection["provider"]) {
    if (stage !== "empty" || revision.current !== rendered || busy.current) return;
    reset();
    if (!/^[a-zA-Z0-9._ -]{1,80}$/.test(probe) || probe.trim() !== probe) {
      setMessage("Enter the exact probe name before checking saved readings.");
      return;
    }
    const op = new AbortController();
    const ticket = revision.current;
    reading.current = op;
    busy.current = true;
    setStage("recent");
    const rows = await recentSensorReadings(transport, destination, provider, probe, op.signal);
    if (revision.current !== ticket || reading.current !== op || op.signal.aborted) return;
    reading.current = null;
    busy.current = false;
    setStage("empty");
    if (!rows) {
      setMessage("Saved readings could not be verified. Check access and try again.");
      return;
    }
    const source = provider === "bluelab" ? "Bluelab / Edenic" : "Grodan GroSens";
    setRecent({ source, rows });
  }

  async function send() {
    if (revision.current !== rendered || busy.current || submitted.current || !selected.current || stage !== "chosen") return;
    busy.current = true;
    submitted.current = true;
    setStage("reviewing");
    const result = await adapter.preview();
    if (revision.current !== rendered) return;
    busy.current = false;
    if (result.state === "ready") {
      setReview(result);
      setStage("ready");
    } else if (result.state === "already-present") {
      reset("These readings are already present. No save needed.");
    } else if (result.state === "conflict") {
      reset("Some readings differ at saved times. This file cannot be saved.");
    } else {
      reset("Review unavailable. Check the file, destination and access before trying again.");
    }
  }

  async function save() {
    if (revision.current !== rendered || busy.current || stage !== "ready" || review?.state !== "ready") return;
    busy.current = true;
    saving.current = true;
    clearTimeout(timeout.current);
    setStage("saving");
    const result = await adapter.confirm(review);
    if (revision.current !== rendered) return;
    reset(result.state === "saved" ? "New readings saved: " + result.added :
      result.state === "unconfirmed" ? "Save unconfirmed. Review the file again to check for existing readings." :
      "Review required. Choose the file again.");
  }

  if ((stage === "removal" || stage === "lookup") && removal && destination.role === "OWNER") {
    return <FacilityProbeRemoval styles={styles} name={name} probe={stage === "lookup" ? "" : probe} send={removal}
      facilityId={destination.facilityId} targetRef={destination.grow._id}
      readingLabel={readingLabel} back={() => {
        if (revision.current === rendered) reset();
      }} />;
  }

  function action(label: string, press: () => void) {
    return (
      <Pressable accessibilityRole="button" style={styles.secondaryAction} onPress={press}>
        <Text style={styles.secondaryActionText}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>Review probe readings for saving</Text>
      <Text style={styles.body}>Destination grow: {name}</Text>
      {close && stage !== "saving" ? action("Close probe review and history", () => {
        if (revision.current === rendered && !saving.current) close();
      }) : null}
      <Text style={styles.body}>
        Use one normalized probe file. Sending it for review shares the entire CSV and probe
        name with GrowPath. Saving new readings requires a separate confirmation.
        Saved readings stay until the Facility owner deletes them.
      </Text>
      <Text style={styles.body}>
        {close
          ? "This trial accepts only the exact Bluelab and Grodan example CSV files. The probe name is fixed to QA Example. Do not choose a real file."
          : "Give each physical probe a unique name. For the same probe, match the spelling, capitalization and spacing exactly."}
      </Text>
      <TextInput accessibilityLabel="Probe name" value={probe} style={styles.input}
        editable={!close && stage !== "saving"} onChangeText={value => {
          if (close || revision.current !== rendered || saving.current) return;
          reset();
          setProbe(value);
        }} />
      {stage === "empty" ? <>
        <Text style={styles.body}>
          View up to ten saved readings for this probe, newest first. This list cannot
          confirm a file import.
        </Text>
        {action("View saved Bluelab / Edenic readings", () => checkSaved("bluelab"))}
        {action("View saved Grodan GroSens readings", () => checkSaved("grodan"))}
        {recent ? (
          <View style={styles.growChoices} accessibilityLiveRegion="polite">
            <Text style={styles.body}>Saved readings · {recent.source} · {probe}</Text>
            {!recent.rows.length ? <Text style={styles.body}>No saved readings found for this probe.</Text> : null}
            {recent.rows.map(row => (
              <View key={row.ts}>
                <Text style={styles.body}>{row.ts}</Text>
                {Object.entries(row.readings).map(([key, value]) => (
                  <Text key={key} style={styles.body}>{readingLabel(key, value)}</Text>
                ))}
              </View>
            ))}
            {action("Hide saved readings", () => {
              if (revision.current === rendered) reset();
            })}
          </View>
        ) : null}
        {removal && destination.role === "OWNER" ? action("Manage saved readings", () => {
          if (revision.current !== rendered || busy.current) return;
          reset();
          if (!/^[a-zA-Z0-9._ -]{1,80}$/.test(probe) || probe.trim() !== probe) {
            setMessage("Enter the exact probe name to manage saved readings.");
            return;
          }
          setStage("removal");
        }) : null}
        {removal && destination.role === "OWNER" ? action("Find saved probe names", () => {
          if (revision.current !== rendered || busy.current) return;
          reset();
          setStage("lookup");
        }) : null}
        {action("Choose Bluelab / Edenic file", () => choose("bluelab"))}
        {action("Choose Grodan GroSens file", () => choose("grodan"))}
      </> : null}
      {selected.current ? (
        <Text style={styles.body}>
          {selected.current.provider === "bluelab" ? "Bluelab / Edenic" : "Grodan GroSens"} · {probe}
        </Text>
      ) : null}
      {stage === "chosen" ? action("Send file for review", send) : null}
      {review?.state === "ready" ? (
        <View style={styles.growChoices}>
          <Text style={styles.body}>
            {review.newCount} new of {review.count} readings. Existing readings will stay unchanged.
          </Text>
          {review.sample.map(row => (
            <Text key={row.ts} style={styles.body}>
              {row.ts} · {Object.entries(row.readings).map(([k, v]) => readingLabel(k, v)).join(", ")}
            </Text>
          ))}
          {stage === "ready" ? action("Save new readings", save) : null}
        </View>
      ) : null}
      <Text accessibilityLiveRegion="polite" style={styles.body}>
        {stage === "recent" ? "Checking saved readings…" :
          stage === "reviewing" ? "Reviewing…" : stage === "saving" ? "Saving…" :
          stage === "reading" ? "Reading file…" : message}
      </Text>
      {stage !== "empty" && stage !== "saving" ? action(stage === "recent" ? "Cancel saved readings check" : "Cancel probe review", () => {
        if (revision.current === rendered && !saving.current) reset();
      }) : null}
    </View>
  );
}
