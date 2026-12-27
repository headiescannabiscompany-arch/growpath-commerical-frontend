import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import GrowIntegrationBuildPanel from "@/components/integrations/GrowIntegrationBuildPanel";

const mockListConnections = jest.fn();
const mockListSpaces = jest.fn();
const mockListProviders = jest.fn();
const mockCreateConnection = jest.fn();
const mockTestConnection = jest.fn();
const mockFetchStructure = jest.fn();
const mockPreview = jest.fn();
const mockConfirm = jest.fn();
const mockAutoBuild = jest.fn();
const mockReadTrolMasterCurrent = jest.fn();
const mockImportHistory = jest.fn();
let mockAuth: any;

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockAuth
}));

function deferred<T = any>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: any) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function pressHandler(node: any): () => void {
  let current = node;
  while (current && typeof current.props.onPress !== "function") current = current.parent;
  if (!current) throw new Error("Expected an actionable control");
  return current.props.onPress;
}

const connectedPulse = {
  id: "connection-1",
  provider: "pulse",
  label: "Pulse greenhouse",
  status: "connected",
  capabilities: [],
  lastSync: { status: "never" }
};
const builtSpace = {
  id: "space-1",
  connectionId: "connection-1",
  provider: "pulse",
  name: "Tent 1",
  zoneName: "Canopy",
  devices: [],
  permissionLevel: "read_only"
};
const integrationProps = {
  mode: "facility" as const,
  facilityId: "facility-1",
  targetRef: "grow-1"
};
const contextChanges = ["grow", "facility", "permission", "account", "session", "hydration", "unmount"] as const;
type ContextChange = typeof contextChanges[number];

function changeContext(view: ReturnType<typeof render>, change: ContextChange) {
  if (change === "unmount") {
    view.unmount();
    return;
  }
  if (change === "account") mockAuth = { ...mockAuth, user: { id: "user-2" } };
  if (change === "session") mockAuth = { ...mockAuth, token: "session-2" };
  if (change === "hydration") mockAuth = { ...mockAuth, isHydrating: true };
  view.rerender(<GrowIntegrationBuildPanel {...integrationProps}
    targetRef={change === "grow" ? "grow-2" : "grow-1"}
    facilityId={change === "facility" ? "facility-2" : "facility-1"}
    canConfigure={change !== "permission"}
  />);
}

async function discoverMapping() {
  await screen.findByText("Pulse greenhouse");
  fireEvent.press(screen.getByLabelText("Discover devices from Pulse greenhouse"));
  await screen.findByText("Greenhouse sensor");
}

async function confirmMapping() {
  await discoverMapping();
  fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
  await screen.findByLabelText("Create or update the confirmed grow spaces");
}

jest.mock("@/api/integrations", () => ({
  listIntegrationConnections: (...args: any[]) => mockListConnections(...args),
  listIntegrationSpaces: (...args: any[]) => mockListSpaces(...args),
  listIntegrationProviders: (...args: any[]) => mockListProviders(...args),
  createIntegrationConnection: (...args: any[]) => mockCreateConnection(...args),
  testIntegrationConnection: (...args: any[]) => mockTestConnection(...args),
  fetchIntegrationStructure: (...args: any[]) => mockFetchStructure(...args),
  previewIntegrationMapping: (...args: any[]) => mockPreview(...args),
  confirmIntegrationMapping: (...args: any[]) => mockConfirm(...args),
  autoBuildIntegrationSpaces: (...args: any[]) => mockAutoBuild(...args),
  readTrolMasterCurrent: (...args: any[]) => mockReadTrolMasterCurrent(...args),
  importIntegrationHistory: (...args: any[]) => mockImportHistory(...args)
}));

describe("GrowIntegrationBuildPanel", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockAuth = {
      user: { id: "user-1" },
      token: "session-1",
      isHydrating: false,
      isAuthed: true
    };
    mockListConnections.mockResolvedValue([
      {
        id: "connection-1",
        provider: "pulse",
        label: "Pulse greenhouse",
        status: "connected",
        capabilities: [],
        lastSync: { status: "never" }
      }
    ]);
    mockListSpaces.mockResolvedValue([]);
    mockListProviders.mockResolvedValue([
      {
        id: "zentra",
        name: "METER Group / ZENTRA Cloud",
        category: "cloud_api",
        contractStatus: "implemented",
        access: "personal_api_token",
        credentialRequired: true,
        capabilities: [],
        permissionLevel: "read_only",
        readOnly: true,
        setupNote: "Use the customer token."
      }
    ]);
    mockCreateConnection.mockResolvedValue({
      id: "connection-zentra",
      label: "METER Group / ZENTRA Cloud",
      provider: "zentra",
      status: "configured"
    });
    mockTestConnection.mockResolvedValue(connectedPulse);
    mockFetchStructure.mockResolvedValue({
      devices: [],
      suggestedMappings: [
        {
          deviceId: "device-1",
          deviceName: "Greenhouse sensor",
          roomName: "Greenhouse",
          zoneName: "Canopy",
          metrics: ["air_temperature", "relative_humidity"]
        }
      ]
    });
    mockPreview.mockImplementation(async (_id, mappings, destination) => ({
      provider: "pulse",
      permissionLevel: "read_only",
      deviceCount: mappings.length,
      roomCount: 1,
      zoneCount: 1,
      mappings,
      ...(destination ? { ...destination, requestedTargetRef: destination.targetRef } : {})
    }));
    mockConfirm.mockImplementation(async (id, _mappings, destination) => ({
      id,
      ...(destination ? {
        mappingConfirmation: { id: "review-1", ...destination, requestedTargetRef: destination.targetRef }
      } : {})
    }));
    mockAutoBuild.mockResolvedValue({
      mode: "commercial",
      targetRef: "trial-1",
      spaces: [],
      createdOrUpdated: 1
    });
    mockImportHistory.mockResolvedValue({
      provider: "pulse",
      startIso: "2026-07-15T00:00:00.000Z",
      endIso: "2026-08-14T00:00:00.000Z",
      devices: 1,
      failures: 0,
      pulled: 30,
      ingested: 30,
      updated: 0
    });
  });

  const offered = {
    id: "ubibot", name: "UbiBot", contractStatus: "implemented",
    readOnly: true, permissionLevel: "read_only"
  };

  const scoped = { ...connectedPulse, provider: "ubibot", label: "Own monitor",
    workspaceType: "facility", facilityId: "facility-1", permissionLevel: "read_only", readOnly: true };

  function nextDiscovery(sourceRevision: string) {
    mockFetchStructure.mockResolvedValueOnce({
      sourceRevision, devices: [], suggestedMappings: [{
        deviceId: "new-sensor", deviceName: "Greenhouse sensor", roomName: "New room",
        zoneName: "Canopy", metrics: ["humidity"]
      }]
    });
  }

  it("keeps the discovered Facility source revision through edits and both mapping calls", async () => {
    nextDiscovery("source-b");
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await discoverMapping();
    fireEvent.changeText(screen.getByDisplayValue("New room"), "Edited room");
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await screen.findByLabelText("Create or update the confirmed grow spaces");
    const scope = { targetRef: "grow-1", targetType: "grow", sourceRevision: "source-b" };
    const mappings = [expect.objectContaining({ deviceId: "new-sensor", roomName: "Edited room" })];
    expect(mockPreview).toHaveBeenCalledWith("connection-1", mappings, scope);
    expect(mockConfirm).toHaveBeenCalledWith("connection-1", mappings, scope);
    expect(mockAutoBuild).not.toHaveBeenCalled();
  });

  it.each(["preview", "confirmation"])("clears stale Facility devices on a changed source during %s", async phase => {
    const failure = Object.assign(new Error("Connection changed"), { code: "MAPPING_SOURCE_CHANGED" });
    (phase === "preview" ? mockPreview : mockConfirm).mockRejectedValueOnce(failure);
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await discoverMapping();
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await screen.findByText(/Choose Discover devices again/);
    expect(screen.queryByText("Greenhouse sensor")).toBeNull();
    expect(screen.queryByLabelText("Confirm reviewed grow space mappings")).toBeNull();
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
    expect(mockConfirm).toHaveBeenCalledTimes(phase === "preview" ? 0 : 1);
    expect(mockAutoBuild).not.toHaveBeenCalled();
    nextDiscovery("source-new");
    await confirmMapping();
    expect(mockConfirm).toHaveBeenLastCalledWith("connection-1", expect.any(Array),
      expect.objectContaining({ sourceRevision: "source-new" }));
    expect(mockAutoBuild).not.toHaveBeenCalled();
  });

  it("rejects a Facility preview for a different source revision", async () => {
    nextDiscovery("source-b");
    mockPreview.mockResolvedValueOnce({
      sourceRevision: "source-a", targetRef: "grow-1", requestedTargetRef: "grow-1", targetType: "grow"
    });
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await discoverMapping();
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await screen.findByText(/Choose Discover devices again/);
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(screen.queryByText("Greenhouse sensor")).toBeNull();
  });

  it("rejects a Facility confirmation missing the discovered revision", async () => {
    nextDiscovery("source-b");
    mockConfirm.mockResolvedValueOnce({ id: "connection-1", mappingConfirmation: {
      id: "review-1", targetRef: "grow-1", requestedTargetRef: "grow-1", targetType: "grow"
    } });
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await discoverMapping();
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await screen.findByText(/Choose Discover devices again/);
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
    expect(mockAutoBuild).not.toHaveBeenCalled();
  });

  it("requires a new Facility review after a superseded confirmation", async () => {
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await confirmMapping();
    mockAutoBuild.mockRejectedValueOnce(Object.assign(new Error("Stale review"), { code: "MAPPING_REVIEW_REQUIRED" }));
    fireEvent.press(screen.getByLabelText("Create or update the confirmed grow spaces"));
    await screen.findByText(/Review the mapping again before building/);
    expect(mockAutoBuild).toHaveBeenCalledWith("connection-1", {
      mode: "facility", targetRef: "grow-1", targetType: "grow", confirmationId: "review-1"
    });
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
    expect(screen.getByLabelText("Confirm reviewed grow space mappings")).toBeEnabled();
  });

  it("does not enable a Facility build when confirmation is for another destination", async () => {
    mockConfirm.mockResolvedValueOnce({ id: "connection-1", mappingConfirmation: {
      id: "review-other", targetRef: "grow-2", requestedTargetRef: "grow-2", targetType: "grow"
    } });
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await discoverMapping();
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await screen.findByText(/Mapping confirmation did not match the selected grow/);
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
    expect(mockAutoBuild).not.toHaveBeenCalled();
  });

  it.each(["ubibot", "zentra"] as const)("binds %s discovery and review to the selected Facility grow", async provider => {
    const row = { ...scoped, provider };
    mockListProviders.mockResolvedValue([{ ...offered, id: provider, name: provider === "zentra" ? "ZENTRA" : "UbiBot" }]);
    mockListConnections.mockResolvedValue([row]);
    mockTestConnection.mockResolvedValue(row);
    nextDiscovery("source-current");
    mockPreview.mockImplementationOnce(async (_id, mappings, destination) => ({
      ...destination, requestedTargetRef: destination.targetRef, provider, permissionLevel: "read_only",
      deviceCount: mappings.length, roomCount: 1, zoneCount: 1, mappings
    }));
    mockAutoBuild.mockRejectedValueOnce(Object.assign(new Error("private details"), { code: "MAPPING_REVIEW_REQUIRED" }));
    render(<GrowIntegrationBuildPanel {...integrationProps} setupProvider={provider} />);
    fireEvent.press(await screen.findByLabelText("Discover devices from Own monitor"));
    await screen.findByText("Greenhouse sensor");
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    fireEvent.press(await screen.findByLabelText("Create or update the confirmed grow spaces"));
    await screen.findByText(/Review the mapping again before building/);
    const destination = { targetType: "grow", targetRef: "grow-1", sourceRevision: "source-current" };
    expect(mockPreview).toHaveBeenCalledWith("connection-1", expect.any(Array), destination);
    expect(mockConfirm).toHaveBeenCalledWith("connection-1", expect.any(Array), destination);
    expect(mockAutoBuild).toHaveBeenCalledWith("connection-1", {
      mode: "facility", targetRef: "grow-1", targetType: "grow", confirmationId: "review-1"
    });
    expect(screen.queryByText(/private details/)).toBeNull();
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
  });

  it("limits provider actions to the selected Facility and mapped grow", async () => {
    mockListProviders.mockResolvedValue([offered]);
    mockListConnections.mockResolvedValue([scoped,
      { ...scoped, id: "2", label: "Foreign", facilityId: "facility-2" },
      { ...scoped, id: "3", label: "Other", provider: "zentra" }]);
    mockListSpaces.mockResolvedValue([{ ...builtSpace, growId: "other", provider: "ubibot" }]);
    render(<GrowIntegrationBuildPanel {...integrationProps} setupProvider="ubibot" />);
    await screen.findByLabelText("Discover devices from Own monitor");
    expect(screen.queryByText("Foreign")).toBeNull();
    expect(screen.queryByText("Other")).toBeNull();
    expect(screen.queryByLabelText(/Import the last/)).toBeNull();
    expect(mockTestConnection).not.toHaveBeenCalled();
  });

  it("rejects a mismatched save before testing and keeps provider errors private", async () => {
    mockListProviders.mockResolvedValue([offered]);
    mockCreateConnection.mockResolvedValueOnce({ ...scoped, provider: "pulse" })
      .mockRejectedValueOnce(new Error("private-provider-message"));
    render(<GrowIntegrationBuildPanel {...integrationProps} setupProvider="ubibot" />);
    for (const count of [1, 2]) {
      fireEvent.changeText(await screen.findByLabelText("UbiBot API key or token"), "example");
      fireEvent.press(screen.getByText("Save and test connection"));
      await waitFor(() => expect(mockCreateConnection).toHaveBeenCalledTimes(count));
      await screen.findByText(/The request could not be verified/);
      expect(screen.queryByText(/private-provider-message/)).toBeNull();
      expect(mockTestConnection).not.toHaveBeenCalled();
    }
  });

  it("drops the previous key and locks an old save handler when switching providers", async () => {
    mockListProviders.mockResolvedValue([offered, { ...offered, id: "zentra", name: "ZENTRA" }]);
    const page = render(<GrowIntegrationBuildPanel {...integrationProps} setupProvider="ubibot" />);
    const input = await page.findByLabelText("UbiBot API key or token");
    fireEvent.changeText(input, "fixture-value");
    const saved = pressHandler(page.getByText("Save and test connection"));
    page.rerender(<GrowIntegrationBuildPanel {...integrationProps} setupProvider="zentra" />);
    expect((await page.findByLabelText("ZENTRA API key or token")).props.value).toBe("");
    expect(page.queryByLabelText("UbiBot API key or token")).toBeNull();
    act(() => { saved(); });
    expect(mockCreateConnection).not.toHaveBeenCalled();
    expect(mockTestConnection).not.toHaveBeenCalled();
    expect(mockFetchStructure).not.toHaveBeenCalled();
  });

  it.each(["missing", "duplicate", "pending", "writable"])(
    "withholds the key form for a %s provider without falling back to Pulse", async (kind) => {
      const pulse = { ...offered, name: "Pulse", id: "pulse" };
      const rows = kind === "missing" ? [] : kind === "duplicate" ? [offered, offered] :
        kind === "pending" ? [{ ...offered, contractStatus: "access_required", credentialRequired: true }] :
          [{ ...offered, readOnly: false }];
      mockListProviders.mockResolvedValue([pulse, ...rows]);
      render(<GrowIntegrationBuildPanel {...integrationProps} setupProvider="ubibot" />);
      await screen.findByText(/Setup is unavailable for the selected provider/);
      expect(screen.queryByLabelText(/API key or token/)).toBeNull();
      expect(mockCreateConnection).not.toHaveBeenCalled();
      expect(mockTestConnection).not.toHaveBeenCalled();
    }
  );

  it("distinguishes key storage from a TrolMaster device test", async () => {
    mockListProviders.mockResolvedValue([{ ...offered, id: "trolmaster", name: "TrolMaster",
      credentialRequired: true, contractStatus: "access_required" }]);
    const stored = { ...connectedPulse, label: "TrolMaster", provider: "trolmaster",
      workspaceType: "facility", facilityId: "facility-1", readOnly: true,
      permissionLevel: "read_only", status: "configured" };
    mockListConnections.mockResolvedValue([stored]);
    mockListSpaces.mockResolvedValue([{ ...builtSpace, provider: "trolmaster", growId: "grow-1" }]);
    mockCreateConnection.mockResolvedValue(stored);
    render(<GrowIntegrationBuildPanel {...integrationProps} setupProvider="trolmaster" />);
    fireEvent.changeText(await screen.findByLabelText("TrolMaster API key or token"), "fixture");
    fireEvent.press(screen.getByText("Save key only"));
    await screen.findByText(/TrolMaster key saved/);
    expect(screen.getByText(/trolmaster · configured/)).toBeTruthy();
    expect(screen.queryByLabelText(/Discover devices from/)).toBeNull();
    expect(screen.queryByLabelText(/Import the last/)).toBeNull();
    expect(mockTestConnection).not.toHaveBeenCalled();
    expect(mockFetchStructure).not.toHaveBeenCalled();
  });

  describe("TrolMaster current sensors", () => {
    const scope = {
      mode: "facility" as const,
      setupProvider: "trolmaster" as const,
      facilityId: "6b31500e8afc928d2150e956",
      targetRef: "6b31500e8afc928d2150e954"
    };
    const provider = {
      ...offered,
      id: "trolmaster",
      name: "TrolMaster",
      category: "cloud_api",
      contractStatus: "access_required",
      access: "developer_api_key_per_account",
      credentialRequired: true,
      capabilities: ["telemetry", "devices", "controller_data"]
    };
    const stored = {
      ...scoped,
      id: "6b31501e8afc928d2150e978",
      label: "Test greenhouse",
      workspaceId: scope.facilityId,
      facilityId: scope.facilityId,
      provider: provider.id,
      status: "configured",
      config: {},
      auth: { type: provider.access, encrypted: true, configured: true },
      hasCredentials: true,
      capabilities: provider.capabilities,
      connectionRevision: "ab".repeat(32)
    };
    const controllerId = "FEBCA01234567890";
    const report = {
      model: "HCS-1",
      kind: "current",
      status: "parsed",
      samples: [{
        timeField: "timestamp",
        timestamp: 1798416000,
        measurements: {
          hy: { scalar: "48.7" },
          co2: { scalar: "720" },
          lp: { scalar: "0" },
          vpd: { scalar: "1.23" },
          tp: { scalar: "21.4" }
        }
      }]
    };

    beforeEach(() => {
      mockListProviders.mockResolvedValue([provider]);
      mockListConnections.mockResolvedValue([stored]);
      mockReadTrolMasterCurrent.mockResolvedValue(report);
    });

    async function enterController(model: string) {
      fireEvent.press(await screen.findByText(model));
      fireEvent.changeText(screen.getByLabelText("Controller ID"), controllerId);
      return screen.getByText("Read current sensors");
    }

    it.each(["missing revision", "malformed revision", "missing credentials"])(
      "withholds current reads for a saved connection with %s", async reason => {
        const changes = reason === "missing credentials"
          ? { hasCredentials: false, auth: { type: provider.access, encrypted: false, configured: false } }
          : { connectionRevision: reason === "missing revision" ? undefined : "AB".repeat(32) };
        mockListConnections.mockResolvedValue([{ ...stored, ...changes }]);
        render(<GrowIntegrationBuildPanel {...scope} />);
        await screen.findByText(stored.label);
        expect(screen.queryByLabelText("Controller ID")).toBeNull();
        expect(screen.queryByText("Read current sensors")).toBeNull();
        expect(mockReadTrolMasterCurrent).not.toHaveBeenCalled();
      }
    );

    it("reads only on request with the selected grow and saved revision, without discovery or import", async () => {
      render(<GrowIntegrationBuildPanel {...scope} />);
      await screen.findByText(stored.label);
      expect(screen.getByText("HCS-2")).toBeTruthy();
      expect(screen.getByText("NFS-1")).toBeTruthy();
      const read = await enterController("HCS-1");
      expect(mockReadTrolMasterCurrent).not.toHaveBeenCalled();
      fireEvent.press(read);
      await screen.findByText(/Current sensor data/);
      expect(screen.getByText(/48\.7/)).toBeTruthy();
      expect(mockReadTrolMasterCurrent.mock.calls).toEqual([[{
        facilityId: scope.facilityId,
        connectionId: stored.id,
        connectionRevision: stored.connectionRevision,
        targetType: "grow",
        targetRef: scope.targetRef,
        model: "HCS-1",
        controllerId
      }]]);
      expect(mockTestConnection).not.toHaveBeenCalled();
      expect(mockFetchStructure).not.toHaveBeenCalled();
      expect(mockImportHistory).not.toHaveBeenCalled();
      expect(mockAutoBuild).not.toHaveBeenCalled();
    });

    it("rejects a wrong-model response and hides unverified values", async () => {
      render(<GrowIntegrationBuildPanel {...scope} />);
      fireEvent.press(await enterController("HCS-2"));
      await screen.findByText(/Could not verify readings/);
      expect(screen.queryByText("48.7")).toBeNull();
    });

    it("keeps zero and distinguishes a reported zone from the first value", async () => {
      mockReadTrolMasterCurrent.mockResolvedValueOnce({
        ...report, samples: [{ ...report.samples[0], measurements: {
          ...report.samples[0].measurements,
          vpd: { leading: "0.99", zones: [{ zone: "2", value: "1.02" }] }
        }}]
      });
      render(<GrowIntegrationBuildPanel {...scope} />);
      fireEvent.press(await enterController("HCS-1"));
      await screen.findByText("VPD · zone 2");
      expect(screen.getByText("0")).toBeTruthy();
      expect(screen.getByText("0.99")).toBeTruthy();
      expect(screen.getByText("1.02")).toBeTruthy();
      fireEvent.press(screen.getByText("NFS-1"));
      expect(screen.queryByText("0.99")).toBeNull();
    });

    it("treats an empty NFS-1 response as no readings", async () => {
      mockReadTrolMasterCurrent.mockResolvedValueOnce({
        model: "NFS-1", kind: "current", status: "no_readings", samples: []
      });
      render(<GrowIntegrationBuildPanel {...scope} />);
      fireEvent.press(await enterController("NFS-1"));
      await screen.findByText("No current readings returned.");
      expect(mockReadTrolMasterCurrent).toHaveBeenCalledTimes(1);
      expect(mockReadTrolMasterCurrent.mock.calls[0][0].model).toBe("NFS-1");
      expect(screen.queryByText(/48\.7/)).toBeNull();
    });

    it("rejects a duplicate press and discards a late report when the selected grow changes", async () => {
      const pending = deferred();
      mockReadTrolMasterCurrent.mockReturnValueOnce(pending.promise);
      const view = render(<GrowIntegrationBuildPanel {...scope} />);
      const savedRead = pressHandler(await enterController("HCS-1"));
      act(() => { savedRead(); savedRead(); });
      await waitFor(() => expect(mockReadTrolMasterCurrent).toHaveBeenCalledTimes(1));
      view.rerender(<GrowIntegrationBuildPanel {...scope} targetRef="6b31500e8afc928d2150e955" />);
      await screen.findByText(stored.label);
      await act(async () => pending.resolve(report));
      act(() => { savedRead(); });
      expect(screen.queryByText(/Current sensor data/)).toBeNull();
      expect(screen.queryByText(/48\.7/)).toBeNull();
      expect(mockReadTrolMasterCurrent).toHaveBeenCalledTimes(1);
    });

    it("shows a server cooldown without a retry or an empty reading claim", async () => {
      const message = "Please wait 10 minutes before trying this key again.";
      mockReadTrolMasterCurrent.mockRejectedValueOnce(
        Object.assign(new Error("Wait ten minutes between current reading requests on this account key."), {
          code: "TROLMASTER_COOLDOWN",
          status: 429
        })
      );
      render(<GrowIntegrationBuildPanel {...scope} />);
      fireEvent.press(await enterController("HCS-2"));
      await screen.findByText(message);
      expect(mockReadTrolMasterCurrent).toHaveBeenCalledTimes(1);
      expect(mockReadTrolMasterCurrent.mock.calls[0][0].model).toBe("HCS-2");
      expect(screen.queryByText("No current readings returned.")).toBeNull();
      expect(screen.queryByText(/Current sensor data/)).toBeNull();
    });
  });

  it("lets each configurable workspace save and test a customer provider key", async () => {
    mockTestConnection.mockResolvedValue({
      id: "connection-zentra",
      label: "METER Group / ZENTRA Cloud",
      provider: "zentra",
      status: "connected"
    });
    render(
      <GrowIntegrationBuildPanel
        mode="facility"
        targetRef="facility-grow-1"
        facilityId="facility-1"
      />
    );

    await waitFor(() =>
      expect(screen.getByText("METER Group / ZENTRA Cloud")).toBeTruthy()
    );
    fireEvent.changeText(
      screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"),
      "customer-token"
    );
    fireEvent.press(screen.getByText("Save and test connection"));

    await waitFor(() =>
      expect(mockCreateConnection).toHaveBeenCalledWith({
        provider: "zentra",
        label: "METER Group / ZENTRA Cloud",
        credentials: { apiKey: "customer-token" },
        workspaceType: "facility",
        facilityId: "facility-1",
        config: { facilityId: "facility-1" }
      })
    );
    expect(mockListConnections).toHaveBeenCalledWith({
      workspaceType: "facility",
      facilityId: "facility-1"
    });
    expect(mockListSpaces).toHaveBeenCalledWith({
      workspaceType: "facility",
      facilityId: "facility-1",
      targetRef: "facility-grow-1",
      targetType: "grow"
    });
    expect(mockTestConnection).toHaveBeenCalledWith("connection-zentra");
  });

  it("notifies the destination boundary while discovery is active", async () => {
    let finish!: (value: any) => void;
    mockFetchStructure.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const onBusyChange = jest.fn();
    render(
      <GrowIntegrationBuildPanel
        mode="facility"
        targetRef="grow-1"
        facilityId="facility-1"
        onBusyChange={onBusyChange}
      />
    );
    await screen.findByText("Pulse greenhouse");
    fireEvent.press(screen.getByText("Discover devices"));
    await waitFor(() => expect(mockFetchStructure).toHaveBeenCalled());
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    await act(async () => finish({ suggestedMappings: [] }));
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  it("does not show a stale Facility when two Facilities reuse the same grow ID", async () => {
    let resolveFacilityOneSpaces: (spaces: any[]) => void = () => undefined;
    const facilityOneSpaces = new Promise<any[]>((resolve) => {
      resolveFacilityOneSpaces = resolve;
    });
    mockListSpaces.mockImplementation(({ facilityId }) => {
      if (facilityId === "facility-1") return facilityOneSpaces;
      return Promise.resolve([
        {
          id: "facility-2-space",
          connectionId: "connection-1",
          provider: "pulse",
          name: "Facility Two Room",
          zoneName: "Canopy",
          devices: [],
          permissionLevel: "read_only"
        }
      ]);
    });

    const view = render(
      <GrowIntegrationBuildPanel
        mode="facility"
        facilityId="facility-1"
        targetRef="duplicate-grow-id"
      />
    );
    await waitFor(() =>
      expect(mockListSpaces).toHaveBeenCalledWith({
        workspaceType: "facility",
        facilityId: "facility-1",
        targetRef: "duplicate-grow-id",
        targetType: "grow"
      })
    );

    view.rerender(
      <GrowIntegrationBuildPanel
        mode="facility"
        facilityId="facility-2"
        targetRef="duplicate-grow-id"
      />
    );
    expect(await screen.findByText("Facility Two Room / Canopy")).toBeTruthy();

    await act(async () => {
      resolveFacilityOneSpaces([
        {
          id: "facility-1-space",
          connectionId: "connection-1",
          provider: "pulse",
          name: "Facility One Room",
          zoneName: "Canopy",
          devices: [],
          permissionLevel: "read_only"
        }
      ]);
    });

    await waitFor(() =>
      expect(screen.queryByText("Facility One Room / Canopy")).toBeNull()
    );
    expect(screen.getByText("Facility Two Room / Canopy")).toBeTruthy();
  });

  it("requires reviewed mapping before an idempotent workspace build", async () => {
    render(<GrowIntegrationBuildPanel mode="commercial" targetRef="trial-1" />);

    await waitFor(() => expect(screen.getByText("Pulse greenhouse")).toBeTruthy());
    fireEvent.press(screen.getByLabelText("Discover devices from Pulse greenhouse"));
    await waitFor(() => expect(screen.getByText("Greenhouse sensor")).toBeTruthy());
    expect(
      screen.queryByLabelText("Create or update the confirmed grow spaces")
    ).toBeNull();

    fireEvent.changeText(
      screen.getByLabelText("Space name for Greenhouse sensor"),
      "Greenhouse Bay 1"
    );
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await waitFor(() =>
      expect(
        screen.getByLabelText("Create or update the confirmed grow spaces")
      ).toBeTruthy()
    );
    fireEvent.press(screen.getByLabelText("Create or update the confirmed grow spaces"));

    await waitFor(() =>
      expect(mockAutoBuild).toHaveBeenCalledWith("connection-1", {
        mode: "commercial",
        targetRef: "trial-1",
        targetType: "grow"
      })
    );
    expect(mockConfirm).toHaveBeenCalledWith(
      "connection-1",
      expect.arrayContaining([expect.objectContaining({ roomName: "Greenhouse Bay 1" })])
    );
  });

  it("keeps mapping controls disabled for a read-only Facility role", async () => {
    render(
      <GrowIntegrationBuildPanel
        mode="facility"
        targetRef="facility-grow-1"
        facilityId="facility-1"
        canConfigure={false}
      />
    );
    await waitFor(() => expect(screen.getByText("Pulse greenhouse")).toBeTruthy());
    expect(
      screen.getByLabelText("Discover devices from Pulse greenhouse").props
        .accessibilityState.disabled
    ).toBe(true);
    expect(screen.getByText(/cannot change device mappings/)).toBeTruthy();
  });

  it("imports reviewed history into an already built grow space", async () => {
    mockListSpaces.mockResolvedValue([
      {
        id: "space-1",
        connectionId: "connection-1",
        provider: "pulse",
        name: "Tent 1",
        zoneName: "Canopy",
        devices: [
          {
            providerDeviceId: "device-1",
            name: "Canopy monitor",
            metrics: ["temperature", "humidity"],
            permissionLevel: "read_only"
          }
        ],
        permissionLevel: "read_only"
      }
    ]);
    render(<GrowIntegrationBuildPanel mode="personal" targetRef="grow-1" />);

    await waitFor(() =>
      expect(
        screen.getByLabelText("Import the last 30 days from Pulse greenhouse")
      ).toBeTruthy()
    );
    fireEvent.press(
      screen.getByLabelText("Import the last 30 days from Pulse greenhouse")
    );
    await waitFor(() => expect(mockImportHistory).toHaveBeenCalledTimes(1));
    expect(mockImportHistory.mock.calls[0][0]).toBe("connection-1");
    expect(mockImportHistory.mock.calls[0][1]).toMatchObject({
      mode: "personal",
      targetRef: "grow-1",
      targetType: "grow",
      startIso: expect.any(String),
      endIso: expect.any(String),
      timezone: expect.any(String)
    });
  });

  it("keeps pending and failed initial reads distinct from an empty connection list", async () => {
    const pending = deferred();
    mockListConnections.mockReturnValueOnce(pending.promise);
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    expect(screen.getByText(/Loading integration connections/)).toBeTruthy();
    expect(screen.queryByText(/No controller connection is saved yet/)).toBeNull();
    expect(screen.queryByText("Save and test connection")).toBeNull();

    await act(async () => pending.reject(new Error("Connection lookup unavailable")));
    expect(screen.getByText(/Integration data is unavailable/)).toBeTruthy();
    expect(screen.getByText(/Connection lookup unavailable/)).toBeTruthy();
    expect(screen.queryByText(/No controller connection is saved yet/)).toBeNull();
    expect(screen.queryByText("Save and test connection")).toBeNull();
    expect(screen.getByText("Retry integrations")).toBeTruthy();
  });

  it("shows the empty connection guidance only after a successful complete read", async () => {
    mockListConnections.mockResolvedValue([]);
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    expect(await screen.findByText(/No controller connection is saved yet/)).toBeTruthy();
    expect(screen.queryByText(/Integration data is unavailable/)).toBeNull();
    expect(screen.getByText("Refresh integrations")).toBeTruthy();
  });

  it.each(["connections", "spaces", "providers"] as const)(
    "treats a failed %s read as unavailable without enabling setup",
    async (part) => {
      ({ connections: mockListConnections, spaces: mockListSpaces, providers: mockListProviders }[part])
        .mockRejectedValueOnce(new Error(`${part} offline`));
      render(<GrowIntegrationBuildPanel {...integrationProps} />);
      await screen.findByText("Retry integrations");
      expect(screen.queryByText(/No controller connection is saved yet/)).toBeNull();
      expect(screen.queryByText("Save and test connection")).toBeNull();
      fireEvent.press(screen.getByText("Retry integrations"));
      await screen.findByText("Pulse greenhouse");
      expect(mockCreateConnection).not.toHaveBeenCalled();
      expect(mockTestConnection).not.toHaveBeenCalled();
      expect(mockImportHistory).not.toHaveBeenCalled();
    }
  );

  it("serializes repeated Refresh and Retry handlers and preserves the key draft", async () => {
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.changeText(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"), "unsaved-test-key");
    const refresh = pressHandler(screen.getByText("Refresh integrations"));
    const pendingRefresh = deferred();
    mockListConnections.mockReturnValueOnce(pendingRefresh.promise);
    act(() => { refresh(); refresh(); });
    expect(mockListConnections).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Refreshing integrations/)).toBeTruthy();
    expect(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token").props.value).toBe("unsaved-test-key");

    await act(async () => pendingRefresh.reject(new Error("Refresh failed")));
    const retry = pressHandler(screen.getByText("Retry integrations"));
    const pendingRetry = deferred();
    mockListConnections.mockReturnValueOnce(pendingRetry.promise);
    act(() => { retry(); retry(); });
    expect(mockListConnections).toHaveBeenCalledTimes(3);
    await act(async () => pendingRetry.resolve([connectedPulse]));
    expect(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token").props.value).toBe("unsaved-test-key");
    expect(mockCreateConnection).not.toHaveBeenCalled();
  });

  it("labels retained data after failure and rejects saved action handlers until retry succeeds", async () => {
    mockListSpaces.mockResolvedValue([builtSpace]);
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    const discover = pressHandler(screen.getByLabelText("Discover devices from Pulse greenhouse"));
    const history = pressHandler(screen.getByLabelText("Import the last 30 days from Pulse greenhouse"));
    mockListConnections.mockRejectedValueOnce(new Error("Refresh failed"));
    fireEvent.press(screen.getByText("Refresh integrations"));
    await screen.findByText("Retry integrations");
    expect(screen.getByText(/Previously loaded integration data is shown/)).toBeTruthy();
    expect(screen.getByText("Tent 1 / Canopy")).toBeTruthy();
    expect(screen.getByLabelText("Discover devices from Pulse greenhouse").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByLabelText("Import the last 30 days from Pulse greenhouse").props.accessibilityState.disabled).toBe(true);
    act(() => { discover(); history(); });
    expect(mockTestConnection).not.toHaveBeenCalled();
    expect(mockImportHistory).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Retry integrations"));
    await waitFor(() => expect(screen.getByLabelText("Discover devices from Pulse greenhouse").props.accessibilityState.disabled).toBe(false));
    expect(screen.queryByText(/Previously loaded integration data is shown/)).toBeNull();
  });

  it("keeps the confirmed import receipt separate from a failed follow-up read", async () => {
    mockListSpaces.mockResolvedValue([builtSpace]);
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    mockListConnections.mockRejectedValueOnce(new Error("Follow-up lookup unavailable"));
    fireEvent.press(screen.getByLabelText("Import the last 30 days from Pulse greenhouse"));
    await screen.findByText("Retry integrations");
    expect(screen.getByText(/Imported 30 new and 0 updated readings/)).toBeTruthy();
    expect(screen.getByText(/Follow-up lookup unavailable/)).toBeTruthy();
    expect(mockImportHistory).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText("Retry integrations"));
    await screen.findByText("Refresh integrations");
    expect(screen.getByText(/Imported 30 new and 0 updated readings/)).toBeTruthy();
    expect(mockImportHistory).toHaveBeenCalledTimes(1);
  });

  it("keeps a confirmed build receipt when the following refresh fails", async () => {
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await confirmMapping();
    mockListSpaces.mockRejectedValueOnce(new Error("Spaces refresh unavailable"));
    fireEvent.press(screen.getByLabelText("Create or update the confirmed grow spaces"));
    await screen.findByText("Retry integrations");
    expect(screen.getByText(/Created or updated 1 read-only grow space/)).toBeTruthy();
    expect(screen.getByText(/Spaces refresh unavailable/)).toBeTruthy();
    expect(mockAutoBuild).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
  });

  it("invalidates the confirmation after refresh but preserves the review draft", async () => {
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await confirmMapping();
    const oldBuild = pressHandler(screen.getByLabelText("Create or update the confirmed grow spaces"));
    fireEvent.press(screen.getByText("Refresh integrations"));
    await waitFor(() => expect(mockListConnections).toHaveBeenCalledTimes(2));
    await screen.findByText("Refresh integrations");
    expect(screen.getByLabelText("Space name for Greenhouse sensor").props.value).toBe("Greenhouse");
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
    act(() => oldBuild());
    expect(mockAutoBuild).not.toHaveBeenCalled();
  });

  it("locks duplicate save handlers, provider selection, key input, and refresh during save", async () => {
    const pending = deferred();
    mockCreateConnection.mockReturnValueOnce(pending.promise);
    const zentra = await mockListProviders();
    mockListProviders.mockResolvedValue([...zentra, { ...zentra[0], id: "ubibot", name: "UbiBot" }]);
    mockListProviders.mockClear();
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.changeText(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"), "test-key");
    const save = pressHandler(screen.getByText("Save and test connection"));
    const refresh = pressHandler(screen.getByText("Refresh integrations"));
    const chooseUbiBot = pressHandler(screen.getByText("UbiBot"));
    act(() => { save(); save(); refresh(); chooseUbiBot(); });
    expect(mockCreateConnection).toHaveBeenCalledTimes(1);
    expect(mockListConnections).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token").props.editable).toBe(false);
    expect(screen.getByRole("button", { name: "UbiBot" }).props.accessibilityState.disabled).toBe(true);
    mockTestConnection.mockResolvedValueOnce({ ...connectedPulse, id: "connection-zentra", provider: "zentra" });
    await act(async () => pending.resolve({ ...connectedPulse, id: "connection-zentra", provider: "zentra" }));
    expect(mockCreateConnection.mock.calls[0][0].provider).toBe("zentra");
  });

  it("serializes saved same-tick history handlers without duplicate imports or refresh", async () => {
    mockListSpaces.mockResolvedValue([builtSpace]);
    const pending = deferred();
    mockImportHistory.mockReturnValueOnce(pending.promise);
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    const history = pressHandler(screen.getByLabelText("Import the last 30 days from Pulse greenhouse"));
    const refresh = pressHandler(screen.getByText("Refresh integrations"));
    act(() => { history(); history(); refresh(); });
    expect(mockImportHistory).toHaveBeenCalledTimes(1);
    expect(mockListConnections).toHaveBeenCalledTimes(1);
    await act(async () => pending.resolve({ devices: 1, failures: 0, ingested: 12, updated: 0 }));
    expect(mockListConnections).toHaveBeenCalledTimes(2);
  });

  it("selects only a freshly connectable provider after catalog changes and clears the old key", async () => {
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.changeText(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"), "old-provider-key");
    mockListProviders.mockResolvedValue([
      { id: "zentra", name: "METER Group / ZENTRA Cloud", contractStatus: "unavailable", credentialRequired: false },
      { id: "ubibot", name: "UbiBot", contractStatus: "implemented", credentialRequired: true }
    ]);
    fireEvent.press(screen.getByText("Refresh integrations"));
    const key = await screen.findByLabelText("UbiBot API key or token");
    expect(key.props.value).toBe("");
    expect(screen.queryByLabelText("METER Group / ZENTRA Cloud API key or token")).toBeNull();
    expect(mockCreateConnection).not.toHaveBeenCalled();
  });

  it.each(["configured", "error"])("does not claim a %s provider test is connected or fetch devices", async (status) => {
    mockTestConnection.mockResolvedValue({ ...connectedPulse, status });
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.press(screen.getByLabelText("Discover devices from Pulse greenhouse"));
    await waitFor(() => expect(mockTestConnection).toHaveBeenCalledTimes(1));
    expect(mockFetchStructure).not.toHaveBeenCalled();
    expect(screen.queryByText("Greenhouse sensor")).toBeNull();
    expect(screen.queryByText(/The connection worked/)).toBeNull();
  });

  it("does not claim success after saving a key whose provider test remains unverified", async () => {
    mockTestConnection.mockResolvedValue({ ...connectedPulse, id: "connection-zentra", provider: "zentra", status: "configured" });
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.changeText(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"), "test-key");
    fireEvent.press(screen.getByText("Save and test connection"));
    await waitFor(() => expect(mockTestConnection).toHaveBeenCalledWith("connection-zentra"));
    expect(screen.queryByText(/ZENTRA Cloud connected/)).toBeNull();
    expect(mockFetchStructure).not.toHaveBeenCalled();
  });

  it.each(contextChanges)("stops discovery after a pending test when %s changes", async (change) => {
    const pending = deferred();
    mockTestConnection.mockReturnValueOnce(pending.promise);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.press(screen.getByLabelText("Discover devices from Pulse greenhouse"));
    await waitFor(() => expect(mockTestConnection).toHaveBeenCalledTimes(1));
    await act(async () => changeContext(view, change));
    await act(async () => pending.resolve(connectedPulse));
    expect(mockFetchStructure).not.toHaveBeenCalled();
    expect(mockConfirm).not.toHaveBeenCalled();
    if (change !== "unmount") expect(screen.queryByText("Greenhouse sensor")).toBeNull();
  });

  it.each(contextChanges)("discards an old discovery structure when %s changes", async (change) => {
    const pending = deferred();
    mockFetchStructure.mockReturnValueOnce(pending.promise);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.press(screen.getByLabelText("Discover devices from Pulse greenhouse"));
    await waitFor(() => expect(mockFetchStructure).toHaveBeenCalledTimes(1));
    await act(async () => changeContext(view, change));
    await act(async () => pending.resolve({ devices: [], suggestedMappings: [{ deviceId: "late-device", deviceName: "Old context sensor", roomName: "Old room", zoneName: "Old zone", metrics: [] }] }));
    if (change !== "unmount") {
      expect(screen.queryByText("Old context sensor")).toBeNull();
      expect(screen.queryByLabelText("Confirm reviewed grow space mappings")).toBeNull();
    }
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it.each(contextChanges)("does not confirm an old preview after %s changes", async (change) => {
    const pending = deferred();
    mockPreview.mockReturnValueOnce(pending.promise);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await discoverMapping();
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(1));
    const reviewed = mockPreview.mock.calls[0][1];
    await act(async () => changeContext(view, change));
    await act(async () => pending.resolve({ deviceCount: 1, roomCount: 1, mappings: reviewed }));
    expect(mockConfirm).not.toHaveBeenCalled();
    if (change !== "unmount") expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
  });

  it.each(contextChanges)("does not enable a build from a stale confirmation after %s changes", async (change) => {
    const pending = deferred();
    mockConfirm.mockReturnValueOnce(pending.promise);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await discoverMapping();
    fireEvent.press(screen.getByLabelText("Confirm reviewed grow space mappings"));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    await act(async () => changeContext(view, change));
    await act(async () => pending.resolve(connectedPulse));
    if (change !== "unmount") {
      expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
      expect(screen.queryByText(/Reviewed 1 device/)).toBeNull();
    }
    expect(mockAutoBuild).not.toHaveBeenCalled();
  });

  it.each(contextChanges)("does not reload or report a previous build after %s changes", async (change) => {
    const pending = deferred();
    mockAutoBuild.mockReturnValueOnce(pending.promise);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await confirmMapping();
    fireEvent.press(screen.getByLabelText("Create or update the confirmed grow spaces"));
    await waitFor(() => expect(mockAutoBuild).toHaveBeenCalledTimes(1));
    await act(async () => changeContext(view, change));
    const readsBeforeOldWriteSettles = mockListConnections.mock.calls.length;
    await act(async () => pending.resolve({ createdOrUpdated: 7, spaces: [] }));
    expect(mockListConnections).toHaveBeenCalledTimes(readsBeforeOldWriteSettles);
    if (change !== "unmount") expect(screen.queryByText(/Created or updated 7/)).toBeNull();
  });

  it.each(contextChanges)("does not reload or report a previous history import after %s changes", async (change) => {
    mockListSpaces.mockResolvedValue([builtSpace]);
    const pending = deferred();
    mockImportHistory.mockReturnValueOnce(pending.promise);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.press(screen.getByLabelText("Import the last 30 days from Pulse greenhouse"));
    await waitFor(() => expect(mockImportHistory).toHaveBeenCalledTimes(1));
    await act(async () => changeContext(view, change));
    const readsBeforeOldWriteSettles = mockListConnections.mock.calls.length;
    await act(async () => pending.resolve({ devices: 1, failures: 0, ingested: 77, updated: 0 }));
    expect(mockListConnections).toHaveBeenCalledTimes(readsBeforeOldWriteSettles);
    if (change !== "unmount") expect(screen.queryByText(/Imported 77 new/)).toBeNull();
  });

  it.each(contextChanges)("does not test a previous credential save after %s changes", async (change) => {
    const pending = deferred();
    mockCreateConnection.mockReturnValueOnce(pending.promise);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.changeText(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"), "test-key");
    fireEvent.press(screen.getByText("Save and test connection"));
    await waitFor(() => expect(mockCreateConnection).toHaveBeenCalledTimes(1));
    await act(async () => changeContext(view, change));
    const readsBeforeOldWriteSettles = mockListConnections.mock.calls.length;
    await act(async () => pending.resolve({ ...connectedPulse, id: "new-old-context" }));
    expect(mockTestConnection).not.toHaveBeenCalled();
    expect(mockListConnections).toHaveBeenCalledTimes(readsBeforeOldWriteSettles);
  });

  it("rejects stale saved write handlers after permission is revoked", async () => {
    mockListSpaces.mockResolvedValue([builtSpace]);
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await confirmMapping();
    fireEvent.changeText(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"), "test-key");
    const handlers = [
      pressHandler(screen.getByText("Save and test connection")),
      pressHandler(screen.getByLabelText("Discover devices from Pulse greenhouse")),
      pressHandler(screen.getByLabelText("Confirm reviewed grow space mappings")),
      pressHandler(screen.getByLabelText("Create or update the confirmed grow spaces")),
      pressHandler(screen.getByLabelText("Import the last 30 days from Pulse greenhouse"))
    ];
    const testedCount = mockTestConnection.mock.calls.length;
    const previewCount = mockPreview.mock.calls.length;
    await act(async () => changeContext(view, "permission"));
    act(() => handlers.forEach((handler) => handler()));
    expect(mockCreateConnection).not.toHaveBeenCalled();
    expect(mockTestConnection).toHaveBeenCalledTimes(testedCount);
    expect(mockPreview).toHaveBeenCalledTimes(previewCount);
    expect(mockAutoBuild).not.toHaveBeenCalled();
    expect(mockImportHistory).not.toHaveBeenCalled();
  });

  it("keeps actions usable when the already selected provider is pressed", async () => {
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.press(screen.getByRole("button", { name: "METER Group / ZENTRA Cloud" }));
    fireEvent.changeText(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token"), "fresh-test-key");
    expect(screen.getByLabelText("METER Group / ZENTRA Cloud API key or token").props.value).toBe("fresh-test-key");
    fireEvent.press(screen.getByLabelText("Discover devices from Pulse greenhouse"));
    await screen.findByText("Greenhouse sensor");
    expect(mockTestConnection).toHaveBeenCalledTimes(1);
  });

  it("removes an old review draft when refresh no longer returns its connection", async () => {
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await confirmMapping();
    const confirm = pressHandler(screen.getByLabelText("Confirm reviewed grow space mappings"));
    mockListConnections.mockResolvedValueOnce([]);
    fireEvent.press(screen.getByText("Refresh integrations"));
    await screen.findByText(/No controller connection is saved yet/);
    expect(screen.queryByText("Greenhouse sensor")).toBeNull();
    expect(screen.queryByLabelText("Create or update the confirmed grow spaces")).toBeNull();
    act(() => confirm());
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockAutoBuild).not.toHaveBeenCalled();
  });

  it("replaces a previous connected row with the actual failed test status", async () => {
    mockTestConnection.mockResolvedValue({ ...connectedPulse, status: "error" });
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    fireEvent.press(screen.getByLabelText("Discover devices from Pulse greenhouse"));
    await screen.findByText(/pulse · error · read only/);
    expect(screen.queryByText(/pulse · connected · read only/)).toBeNull();
    expect(mockFetchStructure).not.toHaveBeenCalled();
  });

  it.each(["connections", "spaces", "providers"] as const)("recovers from a non-array %s response without a false empty", async (part) => {
    ({ connections: mockListConnections, spaces: mockListSpaces, providers: mockListProviders }[part]).mockResolvedValueOnce(null);
    render(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Retry integrations");
    expect(screen.queryByText(/No controller connection is saved yet/)).toBeNull();
    expect(screen.queryByText("Save and test connection")).toBeNull();
    fireEvent.press(screen.getByText("Retry integrations"));
    await screen.findByText("Pulse greenhouse");
    expect(mockCreateConnection).not.toHaveBeenCalled();
  });

  it("waits for authenticated context before reading integration records", async () => {
    mockAuth = { user: null, token: null, isHydrating: true, isAuthed: false };
    const view = render(<GrowIntegrationBuildPanel {...integrationProps} />);
    expect(mockListConnections).not.toHaveBeenCalled();
    expect(screen.queryByText(/No controller connection is saved yet/)).toBeNull();
    mockAuth = { user: { id: "user-1" }, token: "session-1", isHydrating: false, isAuthed: true };
    view.rerender(<GrowIntegrationBuildPanel {...integrationProps} />);
    await screen.findByText("Pulse greenhouse");
    expect(mockListConnections).toHaveBeenCalledTimes(1);
  });
});
