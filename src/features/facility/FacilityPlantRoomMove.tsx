import React, { useLayoutEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { apiRequest } from "@/api/apiRequest";
import { endpoints } from "@/api/endpoints";
import { fetchRooms, type Room } from "@/api/rooms";
import { isCalendarDate } from "@/utils/metrcMarylandPlantLocationCsv";
import type { createFacilityPlantDetailStyles } from "@/app/home/facility/plants/[id]";

type Move = {
  requestId: string;
  fromRoomId: string;
  toRoomId: string;
  fromRoomName: string;
  toRoomName: string;
  movedOn: string;
  revision: number;
};
type SavedMove = Move & { recordedAt: string };
type History = {
  facilityId: string;
  plantId: string;
  roomId: string;
  revision: number;
  moves: SavedMove[];
  originName?: string;
};
type Choice = Pick<Room, "id" | "name"> & { label: string };
type Selection = { history: History; origin: Choice; destinations: Choice[] };
type Props = {
  facilityId: string;
  plantId: string;
  plantName: string;
  canonicalFacilityId?: string;
  plantTag: string;
  plantLabel: string;
  roomId: string;
  styles: ReturnType<typeof createFacilityPlantDetailStyles>;
  onChecking: (locked: boolean) => void;
  onReload: () => Promise<void>;
  onRecorded: (roomId: string) => Promise<void>;
};

// Only a structured refusal from this write can retire a pending request.
// A transport failure, an unexpected status or an uncertain receipt stays read-only.
function refusedMove(error: unknown): string | undefined {
  if (!(error instanceof Error) || error.name !== "ApiError") return;
  const { status, code, data } = error as Error & {
    status?: number; code?: string; data?: { error?: { code?: string } };
  };
  if (!code || data?.error?.code !== code) return;
  if (status === 409 && code === "ROOM_MOVE_CONFLICT")
    return "The plant or room changed. Reload the plant and review a new move.";
  if (status === 409 && code === "ROOM_MOVE_HISTORY_LIMIT")
    return "This plant has reached its room move history limit. Contact your Facility manager.";
  if (status === 404 && code === "NOT_FOUND")
    return "The plant or room is unavailable. Reload the plant to check the current rooms.";
  if (status === 400 && code === "INVALID_ROOM_MOVE")
    return "The move details were rejected. Reload the plant and review the rooms and date.";
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && Boolean(value.trim());
}

function roomNameKey(name: string) {
  return name.trim().normalize("NFC").toLowerCase();
}

function lastMoveRooms(move: SavedMove) {
  const { fromRoomName, toRoomName, fromRoomId, toRoomId } = move;
  // Use the saved labels even if one room has since been renamed or retired.
  if (roomNameKey(fromRoomName) === roomNameKey(toRoomName)) {
    return fromRoomName + " (" + fromRoomId + ") → " + toRoomName + " (" + toRoomId + ")";
  }
  return fromRoomName + " → " + toRoomName;
}

function latestDay() {
  return new Date(Date.now() + 14 * 3600000).toISOString().slice(0, 10);
}

function verifyHistory(history: History, facilityId: string, plantId: string) {
  if (history?.facilityId !== facilityId || history.plantId !== plantId ||
      !nonempty(history.roomId) || !Array.isArray(history.moves) ||
      history.revision !== history.moves.length) return false;
  const ids = new Set<string>();
  return history.moves.every((move, index, moves) => {
    if (!move || !nonempty(move.requestId) || ids.has(move.requestId)) return false;
    ids.add(move.requestId);
    return move.revision === index && nonempty(move.fromRoomId) && nonempty(move.toRoomId) &&
      move.fromRoomId !== move.toRoomId && nonempty(move.fromRoomName) && nonempty(move.toRoomName) &&
      isCalendarDate(move.movedOn) && move.movedOn <= latestDay() &&
      nonempty(move.recordedAt) && Number.isFinite(Date.parse(move.recordedAt)) &&
      (!index || (moves[index - 1].toRoomId === move.fromRoomId &&
        moves[index - 1].movedOn <= move.movedOn)) &&
      (index !== moves.length - 1 || move.toRoomId === history.roomId);
  });
}

export default function FacilityPlantRoomMove({
  facilityId, canonicalFacilityId, plantId, plantName, plantTag, plantLabel, roomId, styles, onChecking, onRecorded, onReload
}: Props) {
  const path = endpoints.plant(facilityId, plantId) + "/room-moves";
  const [selection, setSelection] = useState<Selection | null>(null);
  const [room, setRoom] = useState<Choice | null>(null);
  const [date, setDate] = useState("");
  const [review, setReview] = useState<Move | null>(null);
  const [reloadRequired, setReloadRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const alive = useRef(false);
  const working = useRef(false);
  const sent = useRef<Move | null>(null);
  const approved = useRef<Move | null>(null);

  useLayoutEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  function lock(value: boolean) {
    working.current = value;
    setBusy(value);
    // Keep competing edits and CSV disabled between checks of an uncertain save.
    onChecking(value || sent.current !== null);
  }

  async function history() {
    const result = await apiRequest<History>(path, { cache: "no-store" });
    if (!verifyHistory(result, facilityId, plantId)) throw new Error("Invalid history");
    return result;
  }

  async function open() {
    if (!alive.current || working.current || sent.current) return;
    lock(true);
    setMessage("");
    try {
      const current = await history();
      if (!alive.current) return;
      if (current.roomId !== roomId) {
        setReloadRequired(true);
        setMessage("The plant’s room changed. Reload the plant before choosing a destination.");
        return;
      }
      const rooms = await fetchRooms(facilityId);
      if (!alive.current) return;
      type ScopedRoom = Room & { facilityId?: string; deletedAt?: unknown; isActive?: boolean };
      const valid: ScopedRoom[] = rooms.filter((row: ScopedRoom) =>
        nonempty(row.id) && nonempty(row.name) && !row.deletedAt &&
        (row.facilityId === undefined || row.facilityId === facilityId ||
          (nonempty(canonicalFacilityId) && row.facilityId === canonicalFacilityId)));
      if (new Set(valid.map((row) => row.id)).size !== valid.length)
        throw new Error("Ambiguous room identity");
      const source = valid.find((row) => row.id === roomId);
      // Only the scoped server history can identify a retired origin absent from Rooms.
      if (source && current.originName !== undefined && source.name !== current.originName)
        throw new Error("Changed origin");
      const originName = source?.name ?? current.originName;
      if (!nonempty(originName)) {
        setMessage("The current room is unavailable. Ask a Facility manager to verify the plant’s room.");
        return;
      }
      const choices = [
        { id: roomId, name: originName },
        ...valid.filter((row) => row.id !== roomId && row.isActive !== false)
      ];
      const counts = new Map<string, number>();
      const key = roomNameKey;
      for (const { name } of choices) counts.set(key(name), (counts.get(key(name)) ?? 0) + 1);
      const [origin, ...destinations] = choices.map(({ id, name }) => ({
        id, name, label: counts.get(key(name)) === 1 ? name : name + " (" + id + ")"
      }));
      setSelection({ history: current, origin, destinations });
    } catch {
      if (alive.current) setMessage("Couldn’t verify the plant and rooms. Refresh the plant before trying again.");
    } finally {
      if (alive.current) lock(false);
    }
  }

  const latest = selection?.history.moves[selection.history.moves.length - 1];
  const validDate = isCalendarDate(date) && date <= latestDay() && (!latest || date >= latest.movedOn);

  function prepare() {
    if (!alive.current || working.current || sent.current || !selection || !room || !validDate) return;
    try {
      const requestId = globalThis.crypto.randomUUID();
      if (!/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) throw new Error("Invalid reference");
      const move = {
        requestId, fromRoomId: roomId, toRoomId: room.id,
        fromRoomName: selection.origin.name, toRoomName: room.name, movedOn: date,
        revision: selection.history.revision
      };
      approved.current = move;
      setReview(move);
      setMessage("");
    } catch {
      setMessage("This browser can’t create a move reference. Open GrowPath in a secure browser.");
    }
  }

  async function checkSaved(move: Move) {
    try {
      const current = await history();
      if (!alive.current) return;
      const saved = current.moves[move.revision];
      if (!saved || saved.requestId !== move.requestId || saved.movedOn !== move.movedOn ||
          saved.fromRoomId !== move.fromRoomId || saved.toRoomId !== move.toRoomId ||
          saved.fromRoomName !== move.fromRoomName || saved.toRoomName !== move.toRoomName)
        throw new Error("Move not confirmed");
      approved.current = null;
      sent.current = null;
      await onRecorded(current.roomId);
    } catch {
      if (alive.current) setMessage("Couldn’t confirm the move. Check saved moves before taking further action.");
    } finally {
      if (alive.current) lock(false);
    }
  }

  async function confirm() {
    if (!alive.current || working.current || sent.current || !review || approved.current !== review) return;
    sent.current = review;
    lock(true);
    setMessage("");
    try {
      await apiRequest(path, { method: "POST", body: review, retries: 0 });
    } catch (error) {
      if (!alive.current) return;
      const reason = refusedMove(error);
      if (reason) {
        approved.current = null;
        setReloadRequired(true);
        setMessage(reason);
        lock(false);
        return;
      }
      // A lost reply can follow a successful save. Read the exact entry in either case.
    }
    if (alive.current) await checkSaved(review);
  }

  function reload() {
    if (!alive.current || working.current || !reloadRequired) return;
    lock(true);
    void onReload();
  }

  function recheck() {
    if (!alive.current || working.current || !sent.current) return;
    lock(true);
    setMessage("");
    void checkSaved(sent.current);
  }

  function button(label: string, action: () => void, disabled = false) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ disabled }} disabled={disabled} onPress={action}
        style={[styles.secondaryButton, disabled && styles.disabled]}>
        <Text style={styles.v}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.labelEditor}>
      {reloadRequired ? button("Reload plant", reload, busy) :
        !selection ? button("Record room move", open, busy) : (
        <>
          <Text accessibilityRole="header" style={styles.h1}>Room move</Text>
          <Text style={styles.hint}>This updates the GrowPath plant record only.</Text>
          <Text style={styles.v}>Plant: {plantName}{plantTag ? " · Tag " + plantTag : ""}{plantLabel ? " · Label " + plantLabel : ""}</Text>
          <Text style={styles.v}>From: {selection.origin.label}</Text>
          {selection.history.originName ? <Text style={styles.hint}>The previous room is no longer active.</Text> : null}
          {latest ? (
            <Text style={styles.hint}>Last move: {lastMoveRooms(latest)} on {latest.movedOn}</Text>
          ) : null}
          {review ? (
            <>
              <Text style={styles.v}>To: {room?.label}</Text>
              <Text style={styles.v}>Actual move date: {review.movedOn}</Text>
              {sent.current ? button("Check saved moves", recheck, busy) : (
                <>
                  {button("Confirm room move", confirm, busy)}
                  {button("Edit room move", () => {
                    approved.current = null;
                    setReview(null);
                  }, busy)}
                </>
              )}
            </>
          ) : (
            <>
              <Text style={styles.hint}>{selection.destinations.length ? "Choose the new room" : "No other rooms are available."}</Text>
              {selection.destinations.map((target) => (
                <Pressable key={target.id} accessibilityRole="button" accessibilityLabel={"Move to " + target.label}
                  aria-pressed={room?.id === target.id} style={styles.secondaryButton}
                  onPress={() => setRoom(target)}>
                  <Text style={styles.v}>{room?.id === target.id ? "✓ " : ""}{target.label}</Text>
                </Pressable>
              ))}
              <Text style={styles.hint}>Actual move date (YYYY-MM-DD)</Text>
              <TextInput accessibilityLabel="Actual move date" placeholder="YYYY-MM-DD"
                style={styles.input} value={date} onChangeText={setDate} />
              {date && !validDate ? (
                <Text style={styles.fieldError}>Enter a valid date from the last recorded move through today.</Text>
              ) : null}
              {button("Review room move", prepare, !room || !validDate)}
              {button("Cancel room move", () => {
                setRoom(null);
                setSelection(null);
                setMessage("");
                setDate("");
              })}
            </>
          )}
        </>
      )}
      {busy ? <Text accessibilityLiveRegion="polite" style={styles.hint}>Checking room move…</Text> : null}
      {message ? <Text accessibilityRole="alert" style={styles.fieldError}>{message}</Text> : null}
    </View>
  );
}
