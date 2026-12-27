import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import GrowIntegrationBuildPanel from "@/components/integrations/GrowIntegrationBuildPanel";

const mockRequest = jest.fn();
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockRequest(...args)
}));
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "owner" }, token: "fixture", isAuthed: true, isHydrating: false })
}));

const facilityId = "test-facility";
const targetRef = "a".repeat(24);
const connectionId = "b".repeat(24);
const spaceId = "c".repeat(24);
const roomId = "d".repeat(24);
const sourceId = "e".repeat(24);
const deviceId = "test-device";
const destination = { targetType: "grow", targetRef, requestedTargetRef: targetRef };
const scope = { workspaceType: "facility", workspaceId: facilityId, facilityId };
const windowRange = { startIso: "2026-08-10T00:00:00.000Z", endIso: "2026-08-11T00:00:00.000Z" };
const ts = "2026-08-10T12:00:00.000Z";
const action = "View first saved reading for East / Canopy";
const options = { method: "GET", expectedStatus: 200, retries: 0, cache: "no-store" };
const ok = (data: unknown) => ({ ok: true, data });
const reads = () => mockRequest.mock.calls.filter(([path]) => path.startsWith("/api/telemetry/"));
type Provider = "pulse" | "ubibot" | "zentra";

function fixture(provider: Provider = "pulse") {
  const summary = {
    ...scope, ...destination, ...windowRange, provider, devices: 1, failures: 0,
    pulled: 2, updated: 0, ingested: 2,
    results: [{ sourceId, deviceId, spaceId, status: "succeeded", pulled: 2, ingested: 2, updated: 0 }]
  };
  const connection = {
    ...scope, id: connectionId, provider, label: "Monitor", status: "connected",
    permissionLevel: "read_only", readOnly: true, lastSync: { status: "succeeded", summary }
  };
  const space = {
    ...scope, ...destination, provider, id: spaceId, connectionId, roomId, growId: targetRef,
    name: "East", zoneName: "Canopy", permissionLevel: "read_only",
    devices: [{ providerDeviceId: deviceId, name: "Canopy", metrics: [], permissionLevel: "read_only" }]
  };
  const source = {
    ...scope, ...destination, id: sourceId, type: "integration", isActive: true, deletedAt: null,
    growId: targetRef,
    provenance: { provider, connectionId, spaceId, roomId, deviceId, permissionLevel: "read_only" }
  };
  const point = {
    facilityId, sourceId, deviceId, roomId, ts, synthetic: false,
    rawValue: {
      ...(provider === "ubibot" ? { field1: { value: 0, unit: null, label: "Air temperature" } }
        : provider === "zentra" ? { "Air Temperature": { value: 24.5, unit: "deg C" } }
          : { temperatureF: { value: 77, unit: null } }),
      secretMetadata: { value: 19561, unit: "private-note" },
      humidity: { value: 60, unit: "private-note" }
    }
  };
  const sources = { workspace: scope, ...destination, requestedGrowId: targetRef, sources: [source] };
  const points = { sourceId, ...windowRange, points: [point] };
  const sourceRead = jest.fn().mockResolvedValue(ok(sources));
  const pointRead = jest.fn().mockResolvedValue(ok(points));
  mockRequest.mockImplementation(async (path: string) => {
    if (path.startsWith("/api/integrations/connections?")) return ok({ connections: [connection] });
    if (path.startsWith("/api/integrations/spaces?")) return ok({ spaces: [space] });
    if (path === "/api/integrations/providers") return ok({ providers: [{
      id: provider, name: provider, contractStatus: "implemented", capabilities: [],
      permissionLevel: "read_only", readOnly: true
    }] });
    if (path.startsWith("/api/telemetry/sources?")) return sourceRead();
    if (path.startsWith("/api/telemetry/points?")) return pointRead();
    throw new Error("Unexpected request");
  });
  const props = { mode: "facility" as const, setupProvider: provider, facilityId, targetRef };
  return { props, summary, space, source, sources, point, sourceRead, pointRead, connection };
}

describe("First saved Facility reading", () => {
  beforeEach(() => { mockRequest.mockReset(); });

  it.each(["pulse", "ubibot", "zentra"] as const)(
    "reads a saved %s value on request with no vendor action or assumed unit", async provider => {
      const { props } = fixture(provider);
      render(<GrowIntegrationBuildPanel {...props} />);
      const button = await screen.findByText(action);
      expect(reads()).toHaveLength(0);
      fireEvent.press(button);
      await screen.findByText(ts);
      const expected = {
        pulse: "temperatureF: 77 (unit unavailable)",
        ubibot: "field1: 0 (unit unavailable)",
        zentra: "Air Temperature: 24.5 deg C"
      };
      expect(screen.getByText(expected[provider])).toBeTruthy();
      expect(screen.queryByText(/private-note|secretMetadata|19561/)).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(5);
      const query = { workspaceType: "facility", facilityId, targetType: "grow", targetRef };
      expect(reads()).toEqual([
        ["/api/telemetry/sources?" + new URLSearchParams({ ...query, growId: targetRef }), options],
        ["/api/telemetry/points?" + new URLSearchParams({ ...query, sourceId, ...windowRange, limit: "1" }), options]
      ]);
      fireEvent.press(screen.getByText("Refresh integrations"));
      await waitFor(() => expect(screen.queryByText(ts)).toBeNull());
      expect(reads()).toHaveLength(2);
    }
  );

  it("shows a saved Pulse humidityRh reading without exposing the device or guessing its unit", async () => {
    const { props, point, pointRead } = fixture("pulse");
    pointRead.mockResolvedValue(ok({
      sourceId, ...windowRange, points: [{
        ...point,
        rawValue: {
          deviceId: { value: 42, unit: null },
          humidityRh: { value: 60, unit: null },
          humidityRhPrivate: { value: 19561, unit: "private-note" }
        }
      }]
    }));
    render(<GrowIntegrationBuildPanel {...props} />);
    const button = await screen.findByText(action);
    expect(reads()).toHaveLength(0);
    fireEvent.press(button);
    await screen.findByText(ts);
    expect(screen.getByText("humidityRh: 60 (unit unavailable)")).toBeTruthy();
    expect(screen.queryByText(/deviceId:|humidityRhPrivate|private-note|19561|60 %/)).toBeNull();
    expect(reads()).toHaveLength(2);
    expect(mockRequest).toHaveBeenCalledTimes(5);
  });

  it("enables an explicit check after the import receipt is refreshed", async () => {
    const { props, connection, summary, point, pointRead } = fixture();
    const before = { ...connection, lastSync: { status: "never", summary: null } };
    const initial = mockRequest.getMockImplementation()!;
    let imports = 0;
    let connectionReads = 0;
    let range = { ...windowRange };
    mockRequest.mockImplementation(async (path: string, opts?: any) => {
      if (path.startsWith("/api/integrations/connections?")) {
        connectionReads++;
        if (!imports) return ok({ connections: [before] });
        return ok({ connections: [{
          ...connection, lastSync: { status: "succeeded", summary: { ...summary, ...range } }
        }] });
      }
      if (path !== "/api/integrations/connections/" + connectionId + "/history/import")
        return initial(path, opts);
      imports++;
      range = { startIso: opts.body.startIso, endIso: opts.body.endIso };
      const receipt = { ...summary, ...range };
      pointRead.mockResolvedValueOnce(ok({
        sourceId, ...range, points: [{ ...point, ts: range.startIso }]
      }));
      return ok({
        connection: { ...connection, lastSync: { status: "succeeded", summary: receipt } },
        summary: receipt
      });
    });
    render(<GrowIntegrationBuildPanel {...props} />);
    await screen.findByText("Monitor");
    expect(screen.queryByText(action)).toBeNull();
    const importLabel = "Import the last 7 days from Monitor";
    fireEvent.press(screen.getByLabelText(importLabel));
    await screen.findByText(action);
    await waitFor(() => {
      expect(connectionReads).toBe(2);
      expect(screen.getByLabelText(importLabel).props.accessibilityState.disabled).toBe(false);
    });
    expect(reads()).toHaveLength(0);
    fireEvent.press(screen.getByText(action));
    await screen.findByText(range.startIso);
    expect(screen.getByText("temperatureF: 77 (unit unavailable)")).toBeTruthy();
    expect(reads()).toHaveLength(2);
    expect(reads()[1][0]).toContain("startIso=" + encodeURIComponent(range.startIso));
    expect(reads()[1][0]).toContain("endIso=" + encodeURIComponent(range.endIso));
    expect(imports).toBe(1);
  });

  it.each(["wrong grow", "missing device", "failed device", "viewer"])(
    "offers no saved read for %s", async reason => {
      const { props, summary, space } = fixture();
      if (reason === "wrong grow") summary.targetRef = "other";
      if (reason === "missing device") space.devices = [];
      if (reason === "failed device") summary.failures = 1;
      render(<GrowIntegrationBuildPanel {...props} canConfigure={reason !== "viewer"} />);
      await screen.findByText("Monitor");
      expect(screen.queryByText(action)).toBeNull();
      expect(reads()).toHaveLength(0);
    }
  );

  it.each(["duplicate", "connection", "facility", "grow", "device", "space"])(
    "stops before fetching points on a source mismatch in %s", async mismatch => {
      const { props, sources, source } = fixture();
      if (mismatch === "duplicate") sources.sources.push(source);
      if (mismatch === "connection") source.provenance.connectionId = "other";
      if (mismatch === "facility") source.facilityId = "other";
      if (mismatch === "grow") source.growId = "other";
      if (mismatch === "device") source.provenance.deviceId = "other";
      if (mismatch === "space") source.provenance.spaceId = "other";
      render(<GrowIntegrationBuildPanel {...props} />);
      fireEvent.press(await screen.findByText(action));
      await screen.findByText(/Could not verify a saved reading/);
      expect(reads()).toHaveLength(1);
      expect(screen.queryByText(ts)).toBeNull();
    }
  );

  it.each(["source", "device", "time", "synthetic"])(
    "withholds an unverified point for %s", async mismatch => {
      const { props, point } = fixture();
      if (mismatch === "source") point.sourceId = "other";
      if (mismatch === "device") point.deviceId = "other";
      if (mismatch === "time") point.ts = "2026-08-09T12:00:00.000Z";
      if (mismatch === "synthetic") point.synthetic = true;
      render(<GrowIntegrationBuildPanel {...props} />);
      fireEvent.press(await screen.findByText(action));
      await screen.findByText(/Could not verify a saved reading/);
      expect(reads()).toHaveLength(2);
      expect(screen.queryByText(/temperatureF/)).toBeNull();
    }
  );

  it.each(["sources", "points"])("drops a late %s reply after a grow change", async leg => {
    const { props, sources, sourceRead, pointRead, point } = fixture();
    let resolve!: (value: unknown) => void;
    const pending = new Promise(yes => { resolve = yes; });
    const delayed = leg === "sources" ? sourceRead : pointRead;
    delayed.mockReturnValueOnce(pending);
    const page = render(<GrowIntegrationBuildPanel {...props} />);
    fireEvent.press(await screen.findByText(action));
    await waitFor(() => expect(delayed).toHaveBeenCalledTimes(1));
    page.rerender(<GrowIntegrationBuildPanel {...props} targetRef={"0".repeat(24)} />);
    await act(async () => {
      resolve(ok(leg === "sources" ? sources : { sourceId, ...windowRange, points: [point] }));
      await pending;
    });
    expect(reads()).toHaveLength(leg === "sources" ? 1 : 2);
    expect(screen.queryByText(/temperatureF|Could not verify a saved reading/)).toBeNull();
  });
});
