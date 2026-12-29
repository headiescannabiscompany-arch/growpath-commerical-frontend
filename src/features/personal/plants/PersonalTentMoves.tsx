import React, { useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import { ApiError } from "@/api/apiRequest";
import { listPersonalPlants, personalPlantRecordId as id, type PersonalPlant } from "@/api/plants";
import {
  canMove, hasCreation, hasTentRecord, plantOrganization, postTentMove, spaceTypes, tentKey,
  validCreation, validTentMove, validTentName, verifiedTentHistory, verifiedTents,
  type Creation, type Organization, type PlacedPlant, type SpaceType, type TentMove
} from "@/api/personalTentMoves";
import { journalSaveKey } from "@/features/personal/logs/journalSaveReceipt";
import type { createGrowPlantsStyles } from "@/app/home/personal/(tabs)/grows/[growId]/plants";

type Styles = ReturnType<typeof createGrowPlantsStyles>;
type Props = {
  accountId: string;
  growId: string;
  rows: PersonalPlant[];
  styles: Styles;
  onReload: (rows: PersonalPlant[]) => void;
};
type Request = TentMove | Creation;
type Mode = "closed" | "spaces" | "new" | "select" | "batch" | "review";

const unassigned = "Unassigned";
const active = (plant: PlacedPlant) => plant.lifecycleStatus === "active" && plant.isActive === true;
const displayName = (plant: PersonalPlant) => plant.name || "Unnamed plant";
const labels = { tent: "Tent", room: "Room", flowerbed: "Flowerbed", other: "Other" };
const checkRequest = (input: Request, growId: string) => !!input && typeof input === "object" &&
  ("kind" in input ? validCreation(input, growId) : validTentMove(input, growId));

export function PlantTentHistory({ plant, growId, styles }: {
  plant: PersonalPlant; growId: string; styles: Styles;
}) {
  const [limit, setLimit] = useState(0);
  if (Platform.OS !== "web" || !hasTentRecord(plant, growId)) return null;
  const count = plant.tentMoves.length;
  const label = limit ? "Hide move history" : "View move history";
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Space · {plant.tentName || unassigned}</Text>
      {count > 0 && (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: limit > 0 }}
          accessibilityLabel={label + " for " + displayName(plant)}
          style={[styles.secondaryButton, styles.retry]} onPress={() => setLimit(limit ? 0 : 5)}>
          <Text style={styles.secondaryButtonText}>{label} ({count})</Text>
        </Pressable>
      )}
      {limit > 0 && plant.tentMoves.slice(-limit).reverse().map(event => (
        <View key={event.operationId}>
          <Text style={styles.subtitle}>{event.from || unassigned} → {event.to}</Text>
          <Text style={styles.help}>{new Date(event.recordedAt).toLocaleString()}</Text>
        </View>
      ))}
      {limit > 0 && limit < count && (
        <Pressable accessibilityRole="button" onPress={() => setLimit(limit + 5)} style={styles.retry}>
          <Text style={styles.secondaryButtonText}>Show earlier moves</Text>
        </Pressable>
      )}
    </View>
  );
}

function restore(key: string, growId: string): Request | null | false {
  try {
    const value = window.sessionStorage.getItem(key);
    if (value === null) return null;
    const parsed = JSON.parse(value);
    return checkRequest(parsed, growId) ? parsed : false;
  } catch { return false; }
}

// A pending save survives reload in this tab. Never overwrite another view's request.
function remember(key: string, before: Request | null, after: Request | null) {
  try {
    const storage = window.sessionStorage;
    if (storage.getItem(key) !== (before && JSON.stringify(before))) return false;
    if (after) storage.setItem(key, JSON.stringify(after));
    else storage.removeItem(key);
    return storage.getItem(key) === (after && JSON.stringify(after));
  } catch { return false; }
}

export default function PersonalTentMoves(props: Props) {
  const { rows, accountId, growId } = props;
  if (Platform.OS !== "web" || !accountId || !growId || !verifiedTents(rows, growId)) return null;
  const storageKey = "personal-space-v1:" + JSON.stringify([accountId, growId]);
  return <MovePanel {...props} rows={rows} storageKey={storageKey} key={storageKey} />;
}

function MovePanel({ growId, rows, styles, onReload, storageKey }: Omit<Props, "rows"> & {
  rows: PlacedPlant[]; storageKey: string;
}) {
  const [pending, setPending] = useState(() => restore(storageKey, growId));
  const [org, setOrg] = useState<Organization | null>(null);
  const [selected, setSelected] = useState<TentMove["plants"]>([]);
  const [destination, setDestination] = useState("");
  const [batchId, setBatchId] = useState("");
  const [name, setName] = useState("");
  const [spaceType, setType] = useState<SpaceType>("tent");
  const [mode, setMode] = useState<Mode>("closed");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [checked, setChecked] = useState(false);
  const [review, setReview] = useState<TentMove | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const current = useRef<PlacedPlant[] | null>(null);
  useLayoutEffect(() => {
    current.current = rows;
    setBusy(false);
    setChecked(false);
    return () => {
      current.current = null;
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [rows]);

  const movable = rows.filter(active);
  const spaces = org?.spaces ?? [];
  const batches = org?.batches ?? [];
  const batch = batches.find(row => row.id === batchId);
  const lookup = new Map(rows.map(plant => [id(plant), plant]));
  const names = new Map(rows.map((plant, i) => [id(plant), displayName(plant) + " · #" + (i + 1)]));
  const members = batch ? batch.plantIds : selected.map(pick => pick.plantId);
  const skipped: string[] = [];
  const picks: TentMove["plants"] = [];
  members.forEach((plantId, index) => {
    const plant = lookup.get(plantId);
    if (!plant || !active(plant)) skipped.push((names.get(plantId) || "Missing plant") + " · inactive or unavailable");
    else if (destination && tentKey(plant.tentName) === tentKey(destination))
      skipped.push(names.get(plantId) + " · already there");
    else picks.push({ plantId, expectedVersion: batch ? plant.tentVersion : selected[index].expectedVersion });
  });
  const sameTargets = (input: TentMove) => spaces.some(row => row.name === input.destination) &&
    canMove(rows, input) && input.plants.every(pick => !lookup.get(pick.plantId)?.tentMoves.some(
      event => event.operationId === input.operationId));
  const ready = !!org && !!destination && (!!batch || !skipped.length) && canMove(rows, { plants: picks, destination });
  const trimmed = name.normalize("NFC").trim();
  const unique = validTentName(trimmed) &&
    !(mode === "new" ? spaces : batches).some(row => tentKey(row.name) === tentKey(trimmed));
  const canSaveBatch = unique && selected.length > 0 && selected.length <= 100 &&
    selected.every(pick => movable.some(plant => id(plant) === pick.plantId));

  function choose(next: Mode) {
    setSelected([]); setBatchId(""); setDestination(""); setReview(null);
    setMode(next); setName(""); setMessage(""); setChecked(false);
  }
  function retryable(input: Request, saved: Organization, fresh: PlacedPlant[]) {
    if ("kind" in input) {
      const existing = input.kind === "space" ? saved.spaces : saved.batches;
      return !existing.some(row => row.id === input.operationId || tentKey(row.name) === tentKey(input.name)) &&
        (input.kind === "space" || input.plantIds.every(key => fresh.some(p => id(p) === key && active(p))));
    }
    return saved.spaces.some(row => row.name === input.destination) && canMove(fresh, input) &&
      !fresh.some(plant => plant.tentMoves.some(event => event.operationId === input.operationId));
  }
  function finish(input: Request, notice: string, fresh?: PersonalPlant[]) {
    if (!remember(storageKey, input, null)) {
      setMessage("This tab’s request changed. Reload Plants to check it.");
      return;
    }
    setPending(null);
    choose("spaces");
    setMessage(notice);
    if (fresh) onReload(fresh);
  }
  async function execute(input?: Request, send = false) {
    if (current.current !== rows || inFlight.current || pending === false) return;
    if (pending && (input !== pending || (send && (!checked || !org || !retryable(pending, org, rows))))) return;
    if (input) {
      if (!checkRequest(input, growId) ||
          (!pending && (!org || !retryable(input, org, rows))) ||
          !remember(storageKey, pending, input)) {
        setMessage("Nothing was sent. Check browser storage and refresh Plants.");
        return;
      }
      setPending(input);
    }
    const controller = new AbortController();
    inFlight.current = controller;
    const live = () => inFlight.current === controller && current.current === rows;
    setChecked(false); setMessage(""); setBusy(true);
    try {
      let recordedAt: string | undefined;
      let refused = false;
      if (input && send) {
        try {
          if ("kind" in input) {
            const saved = await plantOrganization(growId, controller.signal, input);
            if (!live()) return;
            setOrg(saved);
            finish(input, input.kind === "space" ? "Space added." : "Batch saved.");
            return;
          }
          recordedAt = await postTentMove(input, controller.signal);
        } catch (error) {
          refused = error instanceof ApiError && [400, 403, 404, 409, 422].includes(error.status || 0);
        }
      }
      if (!live()) return;
      const saved = org && input && !("kind" in input) && send
        ? org : await plantOrganization(growId, controller.signal);
      if (!live()) return;
      setOrg(saved);
      if (!input) { choose("spaces"); return; }
      if ("kind" in input && hasCreation(saved, input)) {
        finish(input, input.kind === "space" ? "Space confirmed." : "Batch confirmed.");
        return;
      }
      const fresh = await listPersonalPlants({ growId, verifyRecords: true });
      if (!live()) return;
      if (!verifiedTents(fresh, growId)) throw new Error();
      if (!("kind" in input) && verifiedTentHistory(fresh, input, recordedAt)) {
        finish(input, "Move confirmed. Each plant’s history is shown below.", fresh);
        return;
      }
      const partial = "kind" in input
        ? [...saved.spaces, ...saved.batches].some(row => row.id === input.operationId)
        : fresh.some(row => row.tentMoves.some(event => event.operationId === input.operationId));
      if (partial || recordedAt) {
        setMessage("The full result could not be verified. Check again before making another change.");
      } else if (refused || !retryable(input, saved, fresh)) {
        const missing = "kind" in input ? [] : input.plants.filter(pick => !fresh.some(row => id(row) === pick.plantId));
        if (missing.length) setMessage("Some plants are unavailable. Check the saved request again.");
        else finish(input, "This selection changed or was declined. Review the refreshed list before trying again.", fresh);
      } else {
        setChecked(true);
        setMessage("No matching change yet. Check again or retry this same request.");
      }
    } catch {
      if (live()) setMessage(input ? "Save not confirmed. Check this request again." : "Could not load spaces and batches. Try again.");
    } finally {
      if (live()) { inFlight.current = null; setBusy(false); }
    }
  }

  function button(label: string, action: () => void, disabled = false, primary = false) {
    const unavailable = busy || disabled;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label}
        disabled={unavailable} accessibilityState={{ disabled: unavailable }}
        style={[primary ? styles.primaryButton : styles.secondaryButton, styles.retry, unavailable && styles.disabled]}
        onPress={action}>
        <Text style={primary ? styles.primaryButtonText : styles.secondaryButtonText}>{label}</Text>
      </Pressable>
    );
  }
  function summary(request: Request) {
    const members = "kind" in request ? (request.kind === "batch" ? request.plantIds : [])
      : request.plants.map(pick => pick.plantId);
    return (
      <>
        <Text style={styles.label}>{"kind" in request ?
          (request.kind === "space" ? labels[request.spaceType] : "Batch") + " · " + request.name :
          "Destination · " + request.destination}</Text>
        {members.map(key => (
          <Text key={key} style={styles.subtitle}>
            {names.get(key) || "Plant unavailable"} · {lookup.get(key)?.tentName || unassigned}
          </Text>
        ))}
      </>
    );
  }
  const skippedList = skipped.length > 0 && (
    <Text style={styles.help}>{batch ? "Skipped" : "Deselect before moving"} ({skipped.length}) · {skipped.join(", ")}</Text>
  );
  return (
    <View style={styles.form}>
      {pending === false ? (
        <Text style={styles.help}>This tab can’t check earlier moves. Enable browser storage and reload Plants.</Text>
      ) : pending ? (
        <>
          <Text accessibilityRole="header" style={styles.label}>Check a previous request</Text>
          {summary(pending)}
          <View style={styles.row}>
            {button("Check saved request", () => void execute(pending))}
            {checked && button("Retry same request", () => void execute(pending, true))}
          </View>
        </>
      ) : mode === "closed" ? (
        button("Spaces and batches", () => void execute())
      ) : mode === "spaces" ? (
        <>
          <Text accessibilityRole="header" style={styles.label}>Spaces</Text>
          <Text style={styles.help}>Active plants in this grow</Text>
          {[{ id: "", name: "", spaceType: "" as const }, ...spaces].map(space => {
            const group = movable.filter(plant => plant.tentName === space.name);
            return (
              <View key={space.id} style={{ gap: 2 }}>
                <Text style={styles.label}>{space.name || unassigned} · {group.length}</Text>
                <Text style={styles.help}>{space.spaceType ? labels[space.spaceType] + " · " : ""}
                  {group.map(plant => names.get(id(plant))).join(", ") || "No active plants"}</Text>
              </View>
            );
          })}
          <View style={styles.row}>
            {button("Add space", () => choose("new"))}
            {button("Move plants", () => choose("select"), !movable.length || !spaces.length, true)}
          </View>
          <Text accessibilityRole="header" style={styles.label}>Batches</Text>
          {!batches.length && <Text style={styles.help}>Save a selection to move these plants together again.</Text>}
          {batches.map(row => (
            <View key={row.id} style={{ gap: 4 }}>
              <Text style={styles.label}>{row.name} · {row.plantIds.length}</Text>
              <Text style={styles.help}>{row.plantIds.map(key => names.get(key) || "Unavailable").join(", ")}</Text>
              {button("Move batch · " + row.name, () => { choose("select"); setBatchId(row.id); }, !spaces.length)}
            </View>
          ))}
          <View style={styles.row}>
            {button("New batch", () => choose("batch"), !movable.length)}
            {button("Close", () => choose("closed"))}
          </View>
        </>
      ) : mode === "review" && review ? (
        <>
          <Text accessibilityRole="header" style={styles.label}>
            {batch ? "Move batch · " + batch.name : "Move plants"} ({review.plants.length})
          </Text>
          {summary(review)}
          {skippedList}
          {!sameTargets(review) && <Text style={styles.readError}>The selection changed. Choose the plants again.</Text>}
          <View style={styles.row}>
            {button("Confirm move", () => void execute(review, true), !sameTargets(review), true)}
            {button("Back to selection", () => setMode("select"))}
            {button("Cancel", () => choose("spaces"))}
          </View>
        </>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.label}>{mode === "new" ? "Add space" :
            mode === "batch" ? "New batch" : batch ? "Move batch · " + batch.name : "Move plants"}</Text>
          {mode === "new" && (
            <View style={styles.row}>
              {spaceTypes.map(kind => (
                <View key={kind}>{button(labels[kind], () => setType(kind), false, spaceType === kind)}</View>
              ))}
            </View>
          )}
          {mode !== "select" && (
            <>
              <Text style={styles.label}>{mode === "new" ? "Space name" : "Batch name"}</Text>
              <TextInput accessibilityLabel={mode === "new" ? "Space name" : "Batch name"}
                value={name} maxLength={80} onChangeText={setName} style={styles.input} />
              {name && !unique ? <Text style={styles.help}>Use a unique, visible name up to 80 characters.</Text> : null}
            </>
          )}
          {mode !== "new" && !batch && (
            <>
              <Text style={styles.help}>Choose up to 100 active plants. {selected.length} selected.</Text>
              {movable.map(plant => {
                const plantId = id(plant);
                const picked = selected.some(row => row.plantId === plantId);
                const disabled = busy || (!picked && selected.length >= 100);
                const title = names.get(plantId) + " · " + (plant.tentName || unassigned);
                return (
                  <Pressable key={plantId} accessibilityRole="checkbox" accessibilityLabel={title}
                    accessibilityState={{ checked: picked, disabled }} disabled={disabled}
                    style={[styles.retry, disabled && styles.disabled]} onPress={() => setSelected(previous =>
                      previous.some(row => row.plantId === plantId) ? previous.filter(row => row.plantId !== plantId)
                      : previous.length < 100 ? [...previous, { plantId, expectedVersion: plant.tentVersion }] : previous
                    )}>
                    <Text style={picked ? styles.secondaryButtonText : styles.subtitle}>{picked ? "☑" : "☐"} {title}</Text>
                  </Pressable>
                );
              })}
            </>
          )}
          {mode === "select" && (
            <>
              <Text style={styles.label}>Destination space</Text>
              <View style={styles.row}>
                {spaces.map(space => (
                  <View key={space.id}>{button(space.name, () => setDestination(space.name), false, destination === space.name)}</View>
                ))}
              </View>
              {skippedList}
              {batch && <Text style={styles.help}>{picks.length} to move. Batch membership stays the same.</Text>}
            </>
          )}
          <View style={styles.row}>
            {mode === "new" ? button("Save space", () => void execute({
              growId, operationId: journalSaveKey(), kind: "space", name: trimmed, spaceType
            }, true), !unique, true) : mode === "batch" ? button("Save batch", () => void execute({
              growId, operationId: journalSaveKey(), kind: "batch", name: trimmed, plantIds: members
            }, true), !canSaveBatch, true) : button("Review move", () => {
              if (!ready) return;
              setReview({ growId, destination, plants: picks, operationId: journalSaveKey() });
              setMode("review");
            }, !ready, true)}
            {button("Cancel", () => choose("spaces"))}
          </View>
        </>
      )}
      {busy || message ? <Text accessibilityLiveRegion="polite" style={styles.feedback}>
        {busy ? "Checking saved records…" : message}
      </Text> : null}
    </View>
  );
}
