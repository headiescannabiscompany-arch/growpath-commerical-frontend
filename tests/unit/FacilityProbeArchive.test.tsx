import React from "react";
import { Platform } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import AccountModePage from "@/app/account/mode";
import { archiveEnabled, createSensorArchive } from "@/api/facilitySensorArchive";

jest.mock("@/config/facilityProbeReview", () => ({
  get allowFacilityProbeReview() { return mockEnable; }
}));
jest.mock("@/auth/tokenStore", () => ({ getToken: jest.fn(async () => "different-session") }));
jest.mock("@/api/apiRequest", () => {
  const env = globalThis as any;
  const previous = env.API_URL_OVERRIDE;
  try {
    env.API_URL_OVERRIDE = "https://growpath-api-staging.onrender.com";
    const actual = jest.requireActual("@/api/apiRequest");
    // Avoid spreading a getter into a snapshot before the fixture origin is set.
    return {
      get API_URL() { return mockOrigin; },
      apiRequest: actual.apiRequest,
      ApiError: actual.ApiError
    };
  } finally {
    if (previous === undefined) delete env.API_URL_OVERRIDE;
    else env.API_URL_OVERRIDE = previous;
  }
});
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => mockFocused }));
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/components/ModeSwitcher", () => ({ ModeSwitcher: () => null }));
jest.mock("@/components/ThemeModeSelector", () => () => null);
jest.mock("@/auth/RequireAuthGate", () => ({ children }: any) => children);
jest.mock("@/components/layout/AppPage", () => ({ children }: any) => children);
jest.mock("@/theme/appTheme", () => ({ useAppTheme: () => ({ palette: {} }) }));

const origin = "https://growpath-api-staging.onrender.com";
const scopesURL = origin + "/api/sensor-archive/scopes";
const id = (n: number) => n.toString(16).padStart(24, "0");
const scope = {
  facilityId: id(2), targetRef: id(7), facilityName: "South", growName: "Bed 7", archived: true
};
const root = "/api/facility/" + scope.facilityId + "/sensor-import/";
const active = { ...scope, targetRef: id(8), archived: false };
const point = { ts: "2026-12-01T14:00:00.000Z", readings: { ph: 5.85, ecMsCm: 1.82, solutionTempC: 20.6 } };
const reviewId = "00000000-0000-4000-8000-000000000009";
const find = "Find saved grows";
const select = "View South / Bed 7 (archived)";
const probes = "Find Bluelab / Edenic probes";
const confirm = "Permanently delete this reading";
const fresh = () => ({
  user: { id: id(1), _id: id(1) }, token: "Bearer session", isAuthed: true,
  isHydrating: false, meStatus: "ready", meError: null,
  ctx: { mode: "personal", facilityId: id(3), facilityRole: "STAFF", plan: "free" }
});
const reply = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body)
});
const originalFetch = globalThis.fetch;
const originalOS = Object.getOwnPropertyDescriptor(Platform, "OS")!;
const accessURL = origin + "/api/sensor-archive/access";
const access = jest.fn();
const posts = jest.fn();
let mockAuth: any;
let mockEnable = true;
let mockFocused = true;
let mockOrigin = origin;
type Page = ReturnType<typeof render>;
function saved(page: Page, text: string): () => void {
  let node: any = page.getByText(text);
  while (node && !node.props.onPress) node = node.parent;
  expect(typeof node?.props?.onPress).toBe("function");
  return node.props.onPress;
}
async function review(scopes = [scope, active]) {
  posts.mockResolvedValueOnce(reply({ scopes, more: false }))
    .mockResolvedValueOnce(reply({ probes: ["Probe A"] }))
    .mockResolvedValueOnce(reply({ rows: [point] }))
    .mockResolvedValueOnce(reply({ ...point, reviewId }));
  const page = render(<AccountModePage />);
  expect(posts).not.toHaveBeenCalled();
  expect(page.queryByText(/Choose .* file|Preview .* CSV|Save new readings/)).toBeNull();
  fireEvent.press(await page.findByText(find));
  fireEvent.press(await page.findByText(select));
  fireEvent.press(page.getByText(probes));
  fireEvent.press(await page.findByText("Use saved probe Probe A"));
  fireEvent.press(await page.findByText("Review deletion for " + point.ts));
  await page.findByText(confirm);
  expect(page.getByText("South / Bed 7 (archived)")).toBeTruthy();
  expect(page.getByText(/pH 5.85/)).toBeTruthy();
  expect(posts).toHaveBeenCalledTimes(4);
  return page;
}

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const webOrigin = "https://growpath-web-staging.onrender.com";
function browser(origin: string) {
  Object.defineProperty(globalThis, "window", {
    configurable: true, value: { location: { origin } }
  });
}

describe("Staging Facility sensor archive", () => {
  beforeEach(() => {
    browser(webOrigin);
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    mockAuth = fresh();
    mockOrigin = origin;
    mockEnable = mockFocused = true;
    posts.mockReset();
    access.mockReset().mockImplementation(async () => reply({ allowed: true }));
    globalThis.fetch = (url, options) =>
      url === accessURL ? access(url, options) : posts(url, options);
    expect(archiveEnabled()).toBe(true);
  });
  afterEach(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    globalThis.fetch = originalFetch;
    Object.defineProperty(Platform, "OS", originalOS);
  });

  it("stays off by default and never offers this path on native or a different origin", () => {
    mockEnable = jest.requireActual("@/config/facilityProbeReview").allowFacilityProbeReview;
    expect(mockEnable).toBe(false);
    const page = render(<AccountModePage />);
    expect(page.queryByText(find)).toBeNull();
    mockEnable = true;
    mockOrigin = origin + ".invalid";
    page.rerender(<AccountModePage />);
    expect(page.queryByText(find)).toBeNull();
    mockOrigin = origin;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    page.rerender(<AccountModePage />);
    expect(page.queryByText(find)).toBeNull();
    expect(posts).not.toHaveBeenCalled();
    expect(access).not.toHaveBeenCalled();
  });

  it("requires a verified signed-in current account before offering lookup", () => {
    mockAuth = { ...fresh(), user: null };
    const page = render(<AccountModePage />);
    for (const override of [{ user: null }, { user: { id: id(1), _id: id(2) } }, { user: { id: "bad" } },
      { isHydrating: true }, { token: "local-preview-facility-token" }, { token: "a b" }, { token: null },
      { meError: "PRIVATE" }, { meStatus: "loading" }, { isAuthed: false }]) {
      mockAuth = { ...fresh(), ...override };
      page.rerender(<AccountModePage />);
      expect(page.queryByText(find)).toBeNull();
    }
    expect(posts).not.toHaveBeenCalled();
    expect(access).not.toHaveBeenCalled();
  });

  it("uses only owner archive calls for a retained secondary grow from a Free Personal account", async () => {
    const page = await review();
    posts.mockResolvedValueOnce(reply({ removed: 1, ts: point.ts })).mockResolvedValueOnce(reply({ rows: [] }));
    const send = saved(page, confirm);
    act(() => { send(); send(); });
    expect(await page.findByText("One reading deleted.")).toBeTruthy();
    const probe = { provider: "bluelab", targetRef: scope.targetRef, probe: "Probe A" };
    expect(posts.mock.calls.map(([url, o]) => [url, JSON.parse(o.body)])).toEqual([
      [scopesURL, {}],
      [origin + root + "remove-probes", { provider: "bluelab", targetRef: scope.targetRef }],
      [origin + root + "recent", { ...probe, purpose: "remove" }],
      [origin + root + "remove-preview", { ...probe, ...point }],
      [origin + root + "remove-confirm", { ...probe, ...point, reviewId }],
      [origin + root + "recent", { ...probe, purpose: "remove" }]
    ]);
    for (const [, options] of posts.mock.calls) {
      expect(options).toMatchObject({ method: "POST", cache: "no-store", redirect: "error",
        headers: { Authorization: "Bearer session", "Content-Type": "application/json" } });
    }
    posts.mockResolvedValueOnce(reply({ scopes: [active], more: false }));
    fireEvent.press(page.getByText("Back to saved grows"));
    fireEvent.press(await page.findByText("View South / Bed 7 (active)"));
    expect(posts.mock.calls[6][0]).toBe(scopesURL);
    expect(JSON.parse(posts.mock.calls[6][1].body)).toEqual({});
    posts.mockResolvedValueOnce(reply({ probes: [] }));
    fireEvent.press(page.getByText(probes));
    await page.findByText("No more probe names found.");
    expect(JSON.parse(posts.mock.calls[7][1].body)).toEqual({ targetRef: active.targetRef, provider: "bluelab" });
  });

  it("refreshes saved grows once after deleting the final reading", async () => {
    const page = await review([scope]);
    posts.mockResolvedValueOnce(reply({ removed: 1, ts: point.ts }))
      .mockResolvedValueOnce(reply({ rows: [] }))
      .mockResolvedValueOnce(reply({ scopes: [], more: false }));
    fireEvent.press(page.getByText(confirm));
    await page.findByText("One reading deleted.");
    expect(posts).toHaveBeenCalledTimes(6);
    const back = saved(page, "Back to saved grows");
    act(() => { back(); back(); });
    await page.findByText("No saved grows found on this page.");
    expect(page.queryByText(/South|Bed 7|Probe A/)).toBeNull();
    expect(posts.mock.calls.slice(4).map(([url]) => url)).toEqual([
      origin + root + "remove-confirm", origin + root + "recent", scopesURL
    ]);
    expect(JSON.parse(posts.mock.calls[6][1].body)).toEqual({});
  });

  for (const conflict of ["remove-preview", "remove-confirm"] as const) {
    it("refreshes saved grows once after another view deletes the final reading before " + conflict, async () => {
      const probe = "QA Example";
      const target = { targetRef: scope.targetRef, provider: "bluelab", probe, purpose: "remove" };
      posts.mockResolvedValueOnce(reply({ scopes: [scope], more: false }))
        .mockResolvedValueOnce(reply({ probes: [probe] }))
        .mockResolvedValueOnce(reply({ rows: [point] }));
      if (conflict === "remove-confirm") posts.mockResolvedValueOnce(reply({ ...point, reviewId }));
      posts.mockResolvedValueOnce(reply({ code: "SENSOR_PREVIEW_CHANGED" }, 409))
        .mockResolvedValueOnce(reply({ rows: [] }))
        .mockResolvedValueOnce(reply({ scopes: [], more: false }));
      const page = render(<AccountModePage />);
      fireEvent.press(await page.findByText(find));
      fireEvent.press(await page.findByText(select));
      fireEvent.press(page.getByText(probes));
      fireEvent.press(await page.findByText("Use saved probe " + probe));
      fireEvent.press(await page.findByText("Review deletion for " + point.ts));
      if (conflict === "remove-confirm") fireEvent.press(await page.findByText(confirm));
      await page.findByText("No saved readings found for this probe.");
      expect(page.getByText(/The review is no longer valid/)).toBeTruthy();
      expect(page.queryByText(/One reading deleted|Deletion unconfirmed|Permanently delete|5\.85/)).toBeNull();
      const back = saved(page, "Back to saved grows");
      act(() => { back(); back(); });
      await page.findByText("No saved grows found on this page.");
      expect(page.queryByText(/South|Bed 7|QA Example/)).toBeNull();
      const ops = ["remove-probes", "recent", "remove-preview"];
      if (conflict === "remove-confirm") ops.push("remove-confirm");
      ops.push("recent");
      expect(posts.mock.calls.map(([url]) => url)).toEqual([
        scopesURL, ...ops.map(op => origin + root + op), scopesURL
      ]);
      expect(JSON.parse(posts.mock.calls[ops.length][1].body)).toEqual(target);
      expect(JSON.parse(posts.mock.calls[ops.length + 1][1].body)).toEqual({});
    });
  }

  it("preserves the current grow page after cancelling a deletion review", async () => {
    const earlier = Array.from({ length: 10 }, (_, n) => ({
      ...scope, facilityId: id(1), targetRef: id(n + 1), growName: "Earlier " + n
    }));
    posts.mockResolvedValueOnce(reply({ scopes: earlier, more: true }))
      .mockResolvedValueOnce(reply({ scopes: [scope], more: false }))
      .mockResolvedValueOnce(reply({ probes: ["Probe A"] }))
      .mockResolvedValueOnce(reply({ rows: [point] }))
      .mockResolvedValueOnce(reply({ ...point, reviewId }));
    const page = render(<AccountModePage />);
    fireEvent.press(await page.findByText(find));
    fireEvent.press(await page.findByText("Next grows"));
    fireEvent.press(await page.findByText(select));
    fireEvent.press(page.getByText(probes));
    fireEvent.press(await page.findByText("Use saved probe Probe A"));
    fireEvent.press(await page.findByText("Review deletion for " + point.ts));
    fireEvent.press(await page.findByText("Cancel deletion"));
    fireEvent.press(page.getByText("Back to saved grows"));
    expect(page.getByText(select)).toBeTruthy();
    expect(page.queryByText(/Earlier|Next grows/)).toBeNull();
    expect(posts.mock.calls.map(([url]) => url)).toEqual([
      scopesURL, scopesURL, origin + root + "remove-probes", origin + root + "recent",
      origin + root + "remove-preview"
    ]);
  });

  it("drops a late grow refresh after deletion on account replacement", async () => {
    const page = await review([scope]);
    let finish!: (value: unknown) => void;
    posts.mockResolvedValueOnce(reply({ removed: 1, ts: point.ts }))
      .mockResolvedValueOnce(reply({ rows: [] }))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    fireEvent.press(page.getByText(confirm));
    await page.findByText("One reading deleted.");
    const back = saved(page, "Back to saved grows");
    act(() => { back(); });
    expect(posts.mock.calls[6][0]).toBe(scopesURL);
    mockAuth = { ...fresh(), user: { id: id(11), _id: id(11) }, token: "next-session" };
    page.rerender(<AccountModePage />);
    expect(posts.mock.calls[6][1].signal.aborted).toBe(true);
    await act(async () => { finish(reply({ scopes: [scope], more: false })); });
    act(() => { back(); });
    expect(await page.findByText(find)).toBeTruthy();
    expect(page.queryByText(/South|Bed 7|Probe A|One reading deleted/)).toBeNull();
    expect(posts).toHaveBeenCalledTimes(7);
  });

  it("handles no owned records and withholds denied responses and private details", async () => {
    posts.mockResolvedValueOnce(reply({ scopes: [], more: false }))
      .mockResolvedValueOnce(reply({ detail: "PRIVATE" }, 403));
    const page = render(<AccountModePage />);
    fireEvent.press(await page.findByText(find));
    await page.findByText("No saved grows found on this page.");
    fireEvent.press(page.getByText("Refresh from first page"));
    await page.findByText("Couldn’t verify your saved grows.");
    expect(page.queryByText(/PRIVATE|No saved grows/)).toBeNull();
    expect(posts).toHaveBeenCalledTimes(2);
  });

  it("paginates only by the last returned pair and refuses a repeated boundary", async () => {
    const scopes = Array.from({ length: 10 }, (_, n) => ({ ...scope, targetRef: id(n + 1), growName: "Bed " + (n + 1) }));
    posts.mockResolvedValueOnce(reply({ scopes, more: true }))
      .mockResolvedValueOnce(reply({ scopes: [scopes[9]], more: false }));
    const page = render(<AccountModePage />);
    fireEvent.press(await page.findByText(find));
    await page.findByText("Next grows");
    const stale = saved(page, select);
    const more = saved(page, "Next grows");
    act(() => { more(); more(); stale(); });
    await page.findByText("Couldn’t verify your saved grows.");
    expect(posts).toHaveBeenCalledTimes(2);
    expect(JSON.parse(posts.mock.calls[1][1].body)).toEqual({ after: { facilityId: id(2), targetRef: id(10) } });
    expect(page.queryByText(probes)).toBeNull();
  });

  it("rejects partial, unordered, ambiguous and overbroad pages without offering a selection", async () => {
    const page = render(<AccountModePage />);
    for (const response of [reply({ scopes: [scope], more: false }, 206),
      reply({ scopes: [scope], more: true }), reply({ scopes: [active, scope], more: false }),
      reply({ scopes: [scope, scope], more: false }), reply({ scopes: [scope], more: false, private: true }),
      reply({ scopes: [{ ...scope, facilityId: "../wrong" }], more: false }),
      reply({ scopes: [{ ...scope, archived: "false" }], more: false }),
      reply({ scopes: [{ ...scope, facilityName: " " }], more: false }),
      reply({ scopes: [{ ...scope, private: true }], more: false })]) {
      posts.mockResolvedValueOnce(response);
      fireEvent.press(await page.findByText(find));
      await page.findByText("Couldn’t verify your saved grows.");
      expect(page.queryByText(/South/)).toBeNull();
      fireEvent.press(page.getByText("Close sensor archive"));
    }
  });

  it.each(["token", "account", "blur", "logout"])("drops a pending owner lookup on %s", async reason => {
    let finish!: (value: unknown) => void;
    posts.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const page = render(<AccountModePage />);
    await page.findByText(find);
    const open = saved(page, find);
    act(() => { open(); });
    if (reason === "token") mockAuth.token = "second";
    if (reason === "account") mockAuth.user = { id: id(9) };
    if (reason === "blur") mockFocused = false;
    if (reason === "logout") mockAuth.isAuthed = false;
    page.rerender(<AccountModePage />);
    expect(posts.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => { finish(reply({ scopes: [scope], more: false })); });
    act(() => { open(); });
    expect(page.queryByText(select)).toBeNull();
    expect(posts).toHaveBeenCalledTimes(1);
  });

  it("invalidates a retained destructive handler on same-account token replacement", async () => {
    const page = await review();
    const remove = saved(page, confirm);
    mockAuth.token = "replacement";
    page.rerender(<AccountModePage />);
    act(() => { remove(); });
    expect(await page.findByText(find)).toBeTruthy();
    expect(page.queryByText(confirm)).toBeNull();
    expect(posts).toHaveBeenCalledTimes(4);
  });

  it("refuses ordinary history, import, wrong grow and copied scope through the archive transport", async () => {
    const archive = createSensorArchive("session", () => true);
    const signal = new AbortController().signal;
    posts.mockResolvedValueOnce(reply({ scopes: [scope], more: false }));
    const page = await archive.list(signal);
    const send = archive.removal(page!.scopes[0], () => true);
    const base = { targetRef: scope.targetRef, provider: "bluelab" as const };
    const request = { method: "POST" as const, path: root + "remove-probes", body: base, signal, retries: 0 as const };
    for (const op of ["confirm", "preview", "recent", "remove-confirm?x=1", "remove-preview/"]) {
      expect((await send({ ...request, path: root + op, body: { ...base, probe: "Probe A" } } as any)).status).toBe(0);
    }
    expect((await send({ ...request, body: { ...base, targetRef: id(8) } })).status).toBe(0);
    expect((await archive.removal({ ...scope }, () => true)(request)).status).toBe(0);
    expect(posts).toHaveBeenCalledTimes(1);
  });

  it("requires the exact staging web origin as well as the staging API", async () => {
    browser(webOrigin + ".invalid");
    const page = render(<AccountModePage />);
    expect(page.queryByText(find)).toBeNull();
    expect(access).not.toHaveBeenCalled();
    browser(webOrigin);
    page.rerender(<AccountModePage />);
    expect(await page.findByText(find)).toBeTruthy();
    expect(posts).not.toHaveBeenCalled();
  });

  it("drops a late scope response if the staging window changes", async () => {
    const archive = createSensorArchive("session", () => true);
    const signal = new AbortController().signal;
    posts.mockImplementationOnce(async () => {
      browser(webOrigin);
      return reply({ scopes: [scope], more: false });
    });
    expect(await archive.list(signal)).toBeNull();
    expect(await archive.list(signal)).toBeNull();
    expect(posts).toHaveBeenCalledTimes(1);
  });

  it("does not dispatch an approved deletion from a replacement browser", async () => {
    const page = await review();
    const remove = saved(page, confirm);
    browser(webOrigin);
    await act(async () => { remove(); });
    expect(posts).toHaveBeenCalledTimes(4);
    expect(page.queryByText("One reading deleted.")).toBeNull();
    expect(page.getByText(/Deletion unconfirmed/)).toBeTruthy();
  });

  describe("Owner archive revocation", () => {
    const denied = "Couldn’t verify owner access. Check saved readings before trying to delete again.";
    const steps = ["remove-probes", "recent", "remove-preview", "remove-confirm"];
    const buttons = [probes, "Use saved probe Probe A", "Review deletion for " + point.ts, confirm];
    const replies = [{ probes: ["Probe A"] }, { rows: [point] }, { ...point, reviewId }];
    function cleared(page: Page) {
      expect(page.queryByText(/South|Bed 7|Probe A|5\.85|PRIVATE/)).toBeNull();
      expect(page.queryByText(new RegExp(scope.facilityId + "|" + scope.targetRef))).toBeNull();
      expect(page.queryByText("Back to saved grows")).toBeNull();
      expect(page.queryByText(confirm)).toBeNull();
      expect(page.getByText(find)).toBeTruthy();
    }

    for (const status of [401, 403]) {
      it.each(steps)("drops cached ownership after " + status + " on %s", async step => {
        const index = steps.indexOf(step);
        posts.mockResolvedValueOnce(reply({ scopes: [scope, active], more: false }));
        for (const ok of replies.slice(0, index)) posts.mockResolvedValueOnce(reply(ok));
        posts.mockResolvedValueOnce(reply({ detail: "PRIVATE" }, status));
        const page = render(<AccountModePage />);
        fireEvent.press(await page.findByText(find));
        await page.findByText(select);
        const oldSelection = saved(page, select);
        fireEvent.press(page.getByText(select));
        const oldBack = saved(page, "Back to saved grows");
        for (let i = 0; i < index; i++) fireEvent.press(await page.findByText(buttons[i]));
        await page.findByText(buttons[index]);
        const rejected = saved(page, buttons[index]);
        fireEvent.press(page.getByText(buttons[index]));
        await page.findByText(denied);
        cleared(page);
        act(() => { oldSelection(); oldBack(); rejected(); });
        cleared(page);
        expect(posts.mock.calls.map(([url]) => url)).toEqual([
          scopesURL, ...steps.slice(0, index + 1).map(op => origin + root + op)
        ]);
        // The old session remains signed in. Its fresh directory reflects the transfer.
        posts.mockResolvedValueOnce(reply({ scopes: [], more: false }));
        fireEvent.press(await page.findByText(find));
        await page.findByText("No saved grows found on this page.");
        expect(posts).toHaveBeenCalledTimes(index + 3);
        expect(posts.mock.calls[index + 2][0]).toBe(scopesURL);
        expect(JSON.parse(posts.mock.calls[index + 2][1].body)).toEqual({});
        expect(page.queryByText(/South|Bed 7|Probe A|5\.85|PRIVATE/)).toBeNull();
      });
    }

    it("invalidates the whole transport page even when old callbacks still report selected", async () => {
      const client = createSensorArchive("session", () => true);
      const signal = new AbortController().signal;
      posts.mockResolvedValueOnce(reply({ scopes: [scope, active], more: false }))
        .mockResolvedValueOnce(reply({ detail: "PRIVATE" }, 403));
      const list = await client.list(signal);
      const send = client.removal(list!.scopes[0], () => true);
      const other = client.removal(list!.scopes[1], () => true);
      const request = { method: "POST" as const, path: root + "remove-probes", retries: 0 as const,
        body: { targetRef: scope.targetRef, provider: "bluelab" as const }, signal };
      expect(await send(request)).toEqual({ status: 403, body: null });
      expect((await send(request)).status).toBe(0);
      expect((await other({ ...request, body: { ...request.body, targetRef: active.targetRef } })).status).toBe(0);
      expect(posts).toHaveBeenCalledTimes(2);
    });

    it("reloads once after a lost confirmation without resending or claiming success", async () => {
      const page = await review();
      posts.mockRejectedValueOnce(new Error("PRIVATE")).mockResolvedValueOnce(reply({ rows: [] }));
      fireEvent.press(page.getByText(confirm));
      await page.findByText(/Deletion unconfirmed/);
      expect(page.queryByText(/One reading deleted|PRIVATE/)).toBeNull();
      expect(page.getByText("Back to saved grows")).toBeTruthy();
      expect(posts.mock.calls.slice(4).map(([url]) => url)).toEqual([
        origin + root + "remove-confirm", origin + root + "recent"
      ]);
      expect(JSON.parse(posts.mock.calls[5][1].body)).toEqual({
        provider: "bluelab", targetRef: scope.targetRef, probe: "Probe A", purpose: "remove"
      });
    });

    it("rechecks the grow list after a lost reply without repeating the deletion", async () => {
      const page = await review([scope]);
      posts.mockRejectedValueOnce(new Error("PRIVATE"))
        .mockResolvedValueOnce(reply({ rows: [] }))
        .mockResolvedValueOnce(reply({ scopes: [scope], more: false }));
      fireEvent.press(page.getByText(confirm));
      await page.findByText(/Deletion unconfirmed/);
      expect(page.queryByText(/One reading deleted|PRIVATE/)).toBeNull();
      fireEvent.press(page.getByText("Back to saved grows"));
      expect(await page.findByText(select)).toBeTruthy();
      expect(posts.mock.calls.slice(4).map(([url]) => url)).toEqual([
        origin + root + "remove-confirm", origin + root + "recent", scopesURL
      ]);
      expect(JSON.parse(posts.mock.calls[6][1].body)).toEqual({});
    });

    it("clears cached names if ownership is denied while reloading an uncertain deletion", async () => {
      const page = await review();
      posts.mockResolvedValueOnce(reply({}, 503)).mockResolvedValueOnce(reply({ detail: "PRIVATE" }, 403));
      fireEvent.press(page.getByText(confirm));
      await page.findByText(denied);
      cleared(page);
      expect(page.queryByText(/One reading deleted/)).toBeNull();
      expect(posts.mock.calls.slice(4).map(([url]) => url)).toEqual([
        origin + root + "remove-confirm", origin + root + "recent"
      ]);
    });
  });

  describe("Account admission", () => {

    it("clears the page on browser suspension and rechecks before showing it again", async () => {
      const listeners: Record<string, () => void> = {};
      Object.assign(window, {
        addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; },
        removeEventListener: (type: string) => { delete listeners[type]; }
      });
      const page = render(<AccountModePage />);
      await page.findByText(find);
      const stale = saved(page, find);
      act(() => { listeners.pagehide(); });
      expect(page.queryByText(find)).toBeNull();
      access.mockRejectedValueOnce(new Error("PRIVATE"));
      await act(async () => { listeners.pageshow(); });
      act(() => { stale(); });
      expect(access).toHaveBeenCalledTimes(2);
      expect(page.queryByText(find)).toBeNull();
      expect(page.queryByText(/PRIVATE/)).toBeNull();
      expect(posts).not.toHaveBeenCalled();
      page.unmount();
      expect(listeners).toEqual({});
    });
    it("uses an empty signed request for an owner on a Free Personal plan", async () => {
      const page = render(<AccountModePage />);
      await page.findByText(find);
      expect(access).toHaveBeenCalledTimes(1);
      const [url, init] = access.mock.calls[0];
      expect(url).toBe(accessURL);
      expect(JSON.parse(init.body)).toEqual({});
      expect(init).toMatchObject({ method: "POST", cache: "no-store", redirect: "error",
        headers: { Authorization: "Bearer session", "Content-Type": "application/json" } });
      expect(posts).not.toHaveBeenCalled();
    });

    it("denies nonexact decisions and unexpected status codes without retrying", async () => {
      const invalid = [
        reply({ allowed: true }, 201), reply({ allowed: true }, 206),
        reply({ allowed: true }, 403), reply({ allowed: true }, 503),
        reply({ allowed: false }), reply({ allowed: "true" }), reply({ allowed: 1 }),
        reply({ allowed: true, scope: "PRIVATE" }), reply([{ allowed: true }]), reply(null),
        { ok: true, status: 200, text: async () => "invalid" }
      ];
      for (const [index, response] of invalid.entries()) {
        access.mockResolvedValueOnce(response);
        const page = render(<AccountModePage />);
        await act(async () => {});
        expect(access).toHaveBeenCalledTimes(index + 1);
        expect(page.queryByText(find)).toBeNull();
        expect(page.queryByText(/PRIVATE/)).toBeNull();
        page.unmount();
      }
      expect(posts).not.toHaveBeenCalled();
    });

    it("requires fresh admission when the login disappears and another token arrives", async () => {
      let resolve!: (x: unknown) => void;
      access.mockImplementationOnce(() => new Promise(done => { resolve = done; }))
        .mockResolvedValueOnce(reply({ allowed: false }));
      const page = render(<AccountModePage />);
      mockAuth.token = null;
      page.rerender(<AccountModePage />);
      expect(access.mock.calls[0][1].signal.aborted).toBe(true);
      mockAuth.token = "next-session";
      page.rerender(<AccountModePage />);
      await act(async () => { resolve(reply({ allowed: true })); });
      expect(access).toHaveBeenCalledTimes(2);
      expect(access.mock.calls[1][1].headers.Authorization).toBe("Bearer next-session");
      expect(page.queryByText(find)).toBeNull();
      expect(posts).not.toHaveBeenCalled();
    });

    it("rejects a delayed admission from a replaced browser", async () => {
      let resolve!: (x: unknown) => void;
      access.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
      const page = render(<AccountModePage />);
      browser(webOrigin);
      await act(async () => { resolve(reply({ allowed: true })); });
      expect(page.queryByText(find)).toBeNull();
      expect(posts).not.toHaveBeenCalled();
    });

    it("keeps a successful renewal and closes the archive on the next denial", async () => {
      jest.useFakeTimers();
      const page = render(<AccountModePage />);
      try {
        await act(async () => {});
        expect(page.getByText(find)).toBeTruthy();
        posts.mockResolvedValueOnce(reply({ scopes: [scope], more: false }));
        await act(async () => { fireEvent.press(page.getByText(find)); });
        expect(page.getByText(select)).toBeTruthy();
        await act(async () => { jest.advanceTimersByTime(45000); });
        expect(access).toHaveBeenCalledTimes(2);
        expect(page.getByText(select)).toBeTruthy();
        access.mockResolvedValueOnce(reply({ allowed: false }));
        await act(async () => { jest.advanceTimersByTime(45000); });
        expect(access).toHaveBeenCalledTimes(3);
        expect(page.queryByText(select)).toBeNull();
        expect(page.queryByText(find)).toBeNull();
        expect(posts).toHaveBeenCalledTimes(1);
      } finally {
        page.unmount();
        jest.useRealTimers();
      }
    });

    it("expires when renewal stalls and ignores its late approval", async () => {
      jest.useFakeTimers();
      const page = render(<AccountModePage />);
      try {
        await act(async () => {});
        const stale = saved(page, find);
        let resolve!: (x: unknown) => void;
        access.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        await act(async () => { jest.advanceTimersByTime(45000); });
        expect(access).toHaveBeenCalledTimes(2);
        await act(async () => { jest.advanceTimersByTime(15000); });
        expect(access.mock.calls[1][1].signal.aborted).toBe(true);
        expect(page.queryByText(find)).toBeNull();
        await act(async () => { resolve(reply({ allowed: true })); stale(); });
        expect(page.queryByText(find)).toBeNull();
        expect(posts).not.toHaveBeenCalled();
      } finally {
        page.unmount();
        jest.useRealTimers();
      }
    });
  });
});
