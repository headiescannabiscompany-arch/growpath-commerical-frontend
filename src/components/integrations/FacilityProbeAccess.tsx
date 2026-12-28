import React, { useLayoutEffect, useMemo, useState } from "react";
import { apiRequest } from "@/api/apiRequest";
import { facilityProbeStage } from "@/api/facilityProbeStage";

type Props = {
  token: string;
  operatorId: string;
  target?: { facilityId: string; targetRef: string };
  children: (current: () => boolean) => React.ReactNode;
};
const canonical = (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v);
const lifetime = 60000;
const refreshAt = 45000;

// The API decides admission for each operation. Never put the allowlist in this build.
// A positive reply only opens this view for the current browser, login and target.
export function FacilityProbeAccess({ token, operatorId, target, children }: Props) {
  const browser = facilityProbeStage();
  const facilityId = target?.facilityId;
  const targetRef = target?.targetRef;
  const archive = target === undefined;
  const session = useMemo(() => ({ token, operatorId, browser, archive, facilityId, targetRef }),
    [token, operatorId, browser, archive, facilityId, targetRef]);
  const [grant, setGrant] = useState<{ session: typeof session; current: () => boolean } | null>(null);

  useLayoutEffect(() => {
    const { token, operatorId, browser, archive, facilityId, targetRef } = session;
    if (!browser || !canonical(operatorId) || !/^[\x21-\x7e]{1,8192}$/.test(token) ||
        token.startsWith("local-preview-") || (!archive && (!canonical(facilityId) || !canonical(targetRef)))) return;
    const document = browser.document;
    let disposed = false;
    let hidden = false;
    let active: AbortController | null = null;
    let refresh: ReturnType<typeof setTimeout> | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;

    function close() {
      active?.abort();
      active = null;
      clearTimeout(refresh);
      clearTimeout(expiry);
      if (!disposed) setGrant(null);
    }
    function visible() {
      return !disposed && !hidden && document?.hidden !== true && facilityProbeStage() === browser;
    }
    function begin() {
      if (!visible() || active) return;
      const controller = new AbortController();
      active = controller;
      let until = 0;
      function current() {
        return active === controller && visible() && Date.now() < until;
      }
      async function check() {
        const start = Date.now();
        if (active !== controller) return;
        if (!visible() || (until && start >= until)) return close();
        try {
          const reply = await apiRequest<unknown>("/api/sensor-archive/access", {
            method: "POST", body: archive ? {} : { facilityId, targetRef },
            headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
            auth: false, invalidateOn401: false, notifyTransport: false, notifyTokenBalance: false,
            signal: controller.signal, timeoutMs: 10000, retries: 0,
            cache: "no-store", redirect: "error", expectedStatus: 200, responseType: "json"
          });
          if (active !== controller) return;
          const now = Date.now();
          if (!visible() || now < start || now - start >= 10000 || (until && now >= until) ||
              !reply || typeof reply !== "object" || Object.getPrototypeOf(reply) !== Object.prototype ||
              Reflect.ownKeys(reply).length !== 1 ||
              Object.getOwnPropertyDescriptor(reply, "allowed")?.value !== true) return close();
          const opening = !until;
          until = start + lifetime;
          clearTimeout(expiry);
          expiry = setTimeout(() => { if (active === controller) close(); }, until - now);
          refresh = setTimeout(() => void check(), start + refreshAt - now);
          if (opening) setGrant({ session, current });
        } catch {
          if (active === controller) close();
        }
      }
      void check();
    }
    function visibility() { if (visible()) begin(); else close(); }
    function hide() { hidden = true; close(); }
    function show() { hidden = false; begin(); }
    browser.addEventListener?.("pagehide", hide);
    browser.addEventListener?.("pageshow", show);
    document?.addEventListener?.("visibilitychange", visibility);
    begin();
    return () => {
      disposed = true;
      close();
      browser.removeEventListener?.("pagehide", hide);
      browser.removeEventListener?.("pageshow", show);
      document?.removeEventListener?.("visibilitychange", visibility);
    };
  }, [session]);

  return grant?.session === session && grant.current() ? <>{children(grant.current)}</> : null;
}
