import { localCalendarDate } from "@/features/grows/routeUtils";

// Start with a local day, then add whole calendar days independently of clock changes.
export function toolDay(days: number, start = localCalendarDate()) {
  const date = new Date(`${start}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
