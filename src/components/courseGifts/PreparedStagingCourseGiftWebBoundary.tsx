import React, { useLayoutEffect, useState } from "react";
import { createStagingCourseGiftWebContextInternal } from "@/utils/courseGiftStagingWebContext";
import { InternalCourseGiftScopedEntryBoundary } from "./CourseGiftCourseEntry";
import { InternalCourseGiftTransportContext } from "./CourseGiftTransportContext";

type Context = ReturnType<typeof createStagingCourseGiftWebContextInternal>;
function prepare(): Context | null {
  try {
    return createStagingCourseGiftWebContextInternal();
  } catch {
    return null;
  }
}

/** Selected by the staging candidate's ordinary root. The existing exact
 * website/API/platform guards keep production, native and unknown targets inert.
 * Local selection is not a deployment or server/provider activation. No public
 * env/query/account toggle, new auth store or alternate payment engine.
 */
export function PreparedStagingCourseGiftWebBoundary({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <PreparedCourseGiftWebBoundaryInternal prepareContext={prepare}>
      {children}
    </PreparedCourseGiftWebBoundaryInternal>
  );
}

/** Trusted source composition shared by the separately pinned wrappers. */
export function PreparedCourseGiftWebBoundaryInternal({
  children,
  prepareContext
}: {
  children: React.ReactNode;
  prepareContext: () => Context | null;
}) {
  // Select synchronously so the existing private-route screen cannot scrub an
  // invitation as "unreleased" before its continuation owner mounts.
  const [initial] = useState(() => ({
    context: prepareContext(),
    prepareContext
  }));
  const [context, setContext] = useState<Context | null>(initial.context);
  useLayoutEffect(() => {
    let current = initial.context;
    try {
      current?.assertCurrent();
    } catch {
      // React Strict Mode may replay setup after cleanup. Fresh context only;
      // never reopen the closed one or carry its outstanding work forward.
      current = initial.prepareContext();
      setContext(current);
    }
    if (!current) return;
    const mounted = current;
    // Leaving the document (including bfcache) cancels pending gift operations.
    // Returning requires a fresh page; no automatic retries or recovery sends.
    const hide = () => {
      mounted.close();
      setContext(null);
    };
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      mounted.close();
    };
  }, [initial]);
  if (!context) return <>{children}</>;
  try {
    context.assertCurrent();
  } catch {
    return <>{children}</>;
  }
  return (
    <InternalCourseGiftTransportContext.Provider value={context.invoke}>
      <InternalCourseGiftScopedEntryBoundary
        storage={context.storage}
        newRequestId={context.newRequestId}
        onNavigateToCheckout={context.onNavigateToCheckout}
      >
        {children}
      </InternalCourseGiftScopedEntryBoundary>
    </InternalCourseGiftTransportContext.Provider>
  );
}
