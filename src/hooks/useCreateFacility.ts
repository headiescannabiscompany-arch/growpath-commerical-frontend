import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFacility } from "../api/facilities";
import { useFacility } from "../facility/FacilityProvider";

import type { FacilityVisit } from "./useFacilityOnboarding";

export function useCreateFacility(visit: FacilityVisit) {
  const qc = useQueryClient();
  const facilityStore = useFacility();
  return useMutation({
    mutationFn: async (input: Parameters<typeof createFacility>[0]) => {
      const token = await visit.check();
      const result = await createFacility(input, token);
      await visit.check();
      return result;
    },
    retry: false,
    gcTime: 0,
    onSuccess: (facility) => {
      if (!visit.current()) return;
      facilityStore.selectFacility(facility);
      void qc.invalidateQueries({ queryKey: ["facilities"] });
    }
  });
}
