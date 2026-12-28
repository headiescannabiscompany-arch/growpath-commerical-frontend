import React, { useLayoutEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { verifiedSensorPage } from "@/api/facilitySensorRecent";
import { savedProbeNames, removedPoint, reviewedPoint, type Point, type RemovalTransport } from "@/api/facilitySensorRemoval";
import type { Selection } from "@/api/facilitySensorReview";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";

type Format = Selection["provider"];
type Page = { provider: Format; before?: string; rows: Point[] };
type Review = { point: Point; reviewId: string; expires: number };
type Props = {
  name: string; probe: string; facilityId: string; targetRef: string;
  styles: {
    card: StyleProp<ViewStyle>; cardTitle: StyleProp<TextStyle>; body: StyleProp<TextStyle>;
    secondaryAction: StyleProp<ViewStyle>; secondaryActionText: StyleProp<TextStyle>;
  };
  backLabel?: string;
  send: RemovalTransport; back: (refreshScopes: boolean) => void;
  readingLabel: (metric: string, value: number) => string;
};
const sourceName = (p: Format) => p === "grodan" ? "Grodan GroSens" : "Bluelab / Edenic";
const changed = "The review is no longer valid. Check the saved readings and review again.";
const uncertain = "Deletion unconfirmed. Check the saved readings before trying again.";

export function FacilityProbeRemoval({ name, probe: requestedProbe, facilityId, targetRef, styles,
  send, back, backLabel = "Back to probe review", readingLabel }: Props) {
  const [probe, setProbe] = useState(requestedProbe);
  const [choices, setChoices] = useState<{ provider: Format; names: string[] } | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const epoch = useRef(0);
  const refreshScopes = useRef(false);
  const request = useRef<AbortController | null>(null);
  const root = "/api/facility/" + facilityId + "/sensor-import/";
  useLayoutEffect(() => {
    epoch.current = 0;
    return () => {
      epoch.current = -1;
      request.current?.abort();
      request.current = null;
    };
  }, []);

  // Consume the rendered button immediately, including on cancel and double taps.
  // Every change of account, login, grow, role, file or focus unmounts this view.
  function consume() {
    if (epoch.current !== version || busy || request.current) return false;
    setVersion(++epoch.current);
    setReview(null);
    return true;
  }

  async function post(op: string, body: Parameters<RemovalTransport>[0]["body"]) {
    const active = new AbortController();
    request.current = active;
    setBusy(true);
    let result;
    try {
      result = await send({ method: "POST", path: root + op, body, signal: active.signal, retries: 0 });
    } catch {
      result = { status: 0, body: null };
    }
    if (active.signal.aborted || active !== request.current) return null;
    request.current = null;
    setBusy(false);
    return result;
  }

  async function find(provider: Format, after?: string) {
    if (!consume()) return;
    setChoices(null);
    setMessage("Looking up saved probe names...");
    const result = await post("remove-probes", { targetRef, provider, ...(after ? { after } : {}) });
    if (!result || epoch.current < 0) return;
    const names = result.status === 200 ? savedProbeNames(result.body, after) : null;
    if (names) setChoices({ provider, names });
    setMessage(names ? "" : "Probe names could not be verified. Check access and try again.");
  }

  function choose(provider: Format, entry: string) {
    if (!consume()) return;
    setProbe(entry);
    setChoices(null);
    void load(provider, undefined, "", entry);
  }

  async function load(provider: Format, before?: string, note = "", entry = probe) {
    setPage(null);
    setMessage((note + " Checking saved readings...").trim());
    const result = await post("recent", {
      targetRef, provider, probe: entry, purpose: "remove", ...(before ? { before } : {})
    });
    if (!result || epoch.current < 0) return;
    const rows = result.status === 200 ? verifiedSensorPage(result.body, provider, before) : null;
    if (rows) setPage({ provider, before, rows });
    setMessage(rows ? note : (note + " Saved readings could not be verified. Check access and refresh.").trim());
  }

  async function preview(point: Point) {
    if (!page || !consume()) return;
    const { provider, before } = page;
    const expires = Date.now() + 300000;
    setMessage("Checking this reading...");
    const result = await post("remove-preview", { targetRef, provider, probe, ...point });
    if (!result || epoch.current < 0) return;
    const reviewId = result.status === 200 && reviewedPoint(result.body, point);
    if (!reviewId || Date.now() >= expires) {
      setPage(null);
      if (result.status === 409) {
        // Another view may have deleted the last reading before this review.
        refreshScopes.current = true;
        await load(provider, before, changed);
      } else setMessage("This reading could not be verified. Reload the saved readings to review again.");
      return;
    }
    setReview({ point, reviewId, expires });
    setMessage("");
  }

  async function remove() {
    if (!page || !review || !consume()) return;
    const { point, reviewId, expires } = review;
    const { provider, before } = page;
    if (Date.now() >= expires) {
      await load(provider, before, changed);
      return;
    }
    setPage(null);
    setMessage("Deleting one reading...");
    const result = await post("remove-confirm", { targetRef, provider, probe, ...point, reviewId });
    if (!result || epoch.current < 0) return;
    if ([400, 401, 402, 403, 429].includes(result.status)) {
      setMessage("Deletion refused. Check access and start a new review.");
      return;
    }
    const success = result.status === 200 && removedPoint(result.body, point.ts);
    // A conflict can mean another view already deleted the last reading.
    // Keep this set even if the owner browses another source before going back.
    refreshScopes.current = true;
    // Refresh the same page once. A missing row cannot confirm a lost reply.
    await load(provider, before, success ? "One reading deleted." : result.status === 409 ? changed : uncertain);
  }

  function action(label: string, onPress: () => void) {
    return <Pressable accessibilityRole="button" style={styles.secondaryAction} onPress={onPress}>
      <Text style={styles.secondaryActionText}>{label}</Text>
    </Pressable>;
  }
  function metrics(point: Point) {
    return <Text style={styles.body}>{Object.entries(point.readings)
      .map(([k, v]) => readingLabel(k, v)).join(", ")}</Text>;
  }
  function browse(provider: Format, before?: string) {
    if (consume()) void load(provider, before);
  }

  if (!probe) return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.cardTitle}>Find saved probe names</Text>
    <Text style={styles.body}>Choose a source for {name}. Select a name to check its saved readings.</Text>
    <Text accessibilityLiveRegion="polite" style={styles.body}>{message}</Text>
    {!busy && <>
      {choices && <>
        <Text style={styles.body}>{sourceName(choices.provider)}</Text>
        {!choices.names.length && <Text style={styles.body}>No more probe names found.</Text>}
        {choices.names.map(entry => <View key={entry}>
          {action("Use saved probe " + entry, () => choose(choices.provider, entry))}
        </View>)}
        {choices.names.length === 10 &&
          action("More probe names", () => find(choices.provider, choices.names[9]))}
      </>}
      {action("Find Bluelab / Edenic probes", () => find("bluelab"))}
      {action("Find Grodan GroSens probes", () => find("grodan"))}
      {action(backLabel, () => { if (consume()) back(refreshScopes.current); })}
    </>}
  </View>;

  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.cardTitle}>Manage saved readings</Text>
    <Text style={styles.body}>{name} / {probe}</Text>
    <Text accessibilityLiveRegion="polite" style={styles.body}>{message}</Text>
    {page && <Text style={styles.body}>{sourceName(page.provider)}</Text>}
    {!busy && (review ? <>
      <Text style={styles.body}>Delete all values at this time for this probe? This cannot be undone.</Text>
      <Text style={styles.body}>{review.point.ts}</Text>
      {metrics(review.point)}
      {action("Cancel deletion", () => { consume(); })}
      {action("Permanently delete this reading", remove)}
    </> : <>
      {page && <>
        {!page.rows.length && <Text style={styles.body}>
          {page.before ? "No older readings found." : "No saved readings found for this probe."}
        </Text>}
        {page.rows.map(point => <View key={point.ts}>
          {metrics(point)}
          {action("Review deletion for " + point.ts, () => preview(point))}
        </View>)}
        {page.rows.length === 10 && action("View older readings", () => browse(page.provider, page.rows[9].ts))}
      </>}
      {action("Load latest Bluelab / Edenic readings", () => browse("bluelab"))}
      {action("Load latest Grodan GroSens readings", () => browse("grodan"))}
      {action(backLabel, () => { if (consume()) back(refreshScopes.current); })}
    </>)}
  </View>;
}
