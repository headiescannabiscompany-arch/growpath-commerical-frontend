import { useLayoutEffect, useMemo } from "react";
import { useAuth } from "@/auth/AuthContext";
import { getToken } from "@/auth/tokenStore";

let nextVisit = 0;

// A new login, including a renewal for the same account, starts a new form
// and picker. Only the opaque visit number is used in the query cache.
export function useFacilityOnboarding() {
  const { token, user, isHydrating } = useAuth();
  const owner = user?.id || user?._id;
  const visit = useMemo(() => {
    let mounted = false;
    const active = !!token && !!owner && !isHydrating;
    return {
      id: ++nextVisit,
      active,
      mount() {
        mounted = true;
        return () => { mounted = false; };
      },
      current: () => mounted && active,
      async check() {
        if (!active || !token || (await getToken()) !== token || !mounted) {
          throw new Error("Session changed. Reopen Facility setup.");
        }
        return token;
      }
    };
  }, [owner, token, isHydrating]);
  useLayoutEffect(visit.mount, [visit]);
  return visit;
}

export type FacilityVisit = ReturnType<typeof useFacilityOnboarding>;
