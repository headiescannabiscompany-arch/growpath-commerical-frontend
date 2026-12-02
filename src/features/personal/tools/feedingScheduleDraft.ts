import type { AssistantReference } from "@/api/personalAssistant";

export type FeedingScheduleHandoff = {
  growId: string;
  growName?: string;
  title?: string;
  plantId?: string;
  journalDate?: string;
  reviewDueDate?: string;
  conversationId?: string;
  question: string;
  notes: string;
  references: AssistantReference[];
  recordedDates: Array<{ label: string; date: string; sourceId: string }>;
};

// Navigation-only memory: private conversation text never enters the URL or disk.
// Reloading requires returning to the Assistant to open the draft again.
let pending: {
  id: string;
  accountId: string;
  at: number;
  value: FeedingScheduleHandoff;
} | null = null;
let sequence = 0;

export function putFeedingScheduleDraft(
  value: FeedingScheduleHandoff,
  accountId: string
) {
  if (!accountId) return "";
  const id = `feeding-${Date.now()}-${++sequence}`;
  pending = { id, accountId, at: Date.now(), value: JSON.parse(JSON.stringify(value)) };
  return id;
}

export function getFeedingScheduleDraft(id: string, growId: string, accountId: string) {
  if (
    !pending ||
    !accountId ||
    pending.accountId !== accountId ||
    pending.id !== id ||
    pending.value.growId !== growId ||
    Date.now() - pending.at > 30 * 60 * 1000
  )
    return null;
  return pending.value;
}

export function calendarDay(value: unknown): string {
  if (typeof value !== "string") return "";
  const day = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
    ? day
    : "";
}

export function readableDay(value: string) {
  const day = calendarDay(value);
  return day
    ? new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC" })
    : "Not set";
}

export function recordedFeedingDates(grow: any, logs: any[] = []) {
  const growId = String(grow?.id || grow?._id || "");
  const dates: FeedingScheduleHandoff["recordedDates"] = [];
  for (const [key, label] of [
    ["startDate", "Recorded grow start"],
    ["floweringStartDate", "Recorded flowering start"]
  ]) {
    const date = calendarDay(grow?.[key]);
    if (date) dates.push({ label, date, sourceId: growId });
  }
  for (const log of logs.filter((item) => String(item.growId) === growId).slice(0, 20)) {
    const date = calendarDay(log.date);
    if (date)
      dates.push({
        label: `Journal date: ${log.title || "Untitled entry"} (not proof of feeding)`,
        date,
        sourceId: String(log.id || log._id || "")
      });
  }
  return dates;
}
