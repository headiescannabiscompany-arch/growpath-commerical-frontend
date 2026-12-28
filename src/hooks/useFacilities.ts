import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getFacilities, Facility } from "../api/facilities";
import { useApiGuards } from "../api/hooks";

import type { FacilityVisit } from "./useFacilityOnboarding";

export function useFacilities(visit: FacilityVisit) {
  const { onError } = useApiGuards();
  const query = useQuery<Facility[]>({
    queryKey: ["facilities", visit.id],
    enabled: visit.active,
    gcTime: 0,
    queryFn: async () => {
      const token = await visit.check();
      const rows = await getFacilities(token);
      await visit.check();
      return rows;
    },
    staleTime: 1000 * 60 * 5
  });

  useEffect(() => {
    if (query.error && visit.current()) {
      const error = query.error;
      void visit.check().then(() => {
        if (visit.current()) onError(error);
      }, () => undefined);
    }
  }, [query.error, onError, visit]);

  return query;
}
