import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { localCalendarDate } from "@/features/grows/routeUtils";

// A Personal due date is a calendar day. Recalculate without reloading the
// task list or remounting a draft when the day changes or the app wakes.
export default function useLocalTaskDay(enabled = true) {
  const [day, setDay] = useState(() => localCalendarDate());

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (timer !== undefined) clearTimeout(timer);
      const now = new Date();
      setDay(localCalendarDate(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, midnight.getTime() - now.getTime() + 50);
    };
    refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      subscription?.remove();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [enabled]);

  return day;
}
