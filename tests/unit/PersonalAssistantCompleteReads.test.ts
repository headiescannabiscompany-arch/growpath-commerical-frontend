import { listPersonalLogs } from "@/api/logs";
import { listPersonalTasks } from "@/api/tasks";

jest.mock("@/auth/tokenStore", () => ({ getToken: async () => null }));

const originalFetch = global.fetch;
const transport = jest.fn();
beforeEach(() => {
  transport.mockReset();
  global.fetch = transport;
});
afterEach(() => {
  global.fetch = originalFetch;
});

function respond(body: unknown, status = 200) {
  transport.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => JSON.stringify(body)
  });
}

for (const key of ["tasks", "logs"] as const) {
  const read = () =>
    key === "logs"
      ? listPersonalLogs({ requireCompleteList: true })
      : listPersonalTasks({ requireCompleteList: true });
  const empty = { success: true, data: { [key]: [] }, [key]: [], items: [] };
  const row = { id: "record", _id: "record", growId: "chosen", title: "Selected" };

  it("complete Assistant " + key + " rejects a partial HTTP response", async () => {
    respond(empty, 206);
    await expect(read()).rejects.toMatchObject({
      code: "UNEXPECTED_RESPONSE_STATUS",
      status: 206
    });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("complete Assistant " + key + " rejects incomplete list metadata", async () => {
    for (const fields of [
      { partial: true },
      { data: { ...empty.data, hasMore: true } },
      { pagination: { nextCursor: "later" } },
      { data: { ...empty.data, pagination: { truncated: true } } },
      { pagination: { complete: false } }
    ]) {
      respond({ ...empty, ...fields });
      await expect(read()).rejects.toThrow(/Incomplete/);
    }
  });

  it("complete Assistant " + key + " rejects conflicting list aliases", async () => {
    for (const fields of [{ [key]: [row] }, { items: [row] }, { items: null }]) {
      respond({ ...empty, ...fields });
      await expect(read()).rejects.toThrow(/Conflicting/);
    }
  });

  it("complete Assistant " + key + " still rejects conflicting record IDs", async () => {
    respond({ [key]: [{ ...row, _id: "other" }] });
    await expect(read()).rejects.toThrow(/could not be verified/);
  });

  it("complete Assistant " + key + " preserves verified empty and account-wide lists", async () => {
    respond(empty);
    await expect(read()).resolves.toEqual([]);
    const rows = [
      ...Array.from({ length: 21 }, (_, i) => ({ _id: "id-" + i, growId: "other" })),
      row
    ];
    respond({ success: true, data: { [key]: rows }, [key]: rows, items: rows });
    await expect(read()).resolves.toEqual(rows);
    expect(transport).toHaveBeenCalledTimes(2);
    for (const [url, options] of transport.mock.calls) {
      expect(String(url)).toMatch(new RegExp("/api/personal/" + key + "\\?_fresh=\\d+$"));
      expect(options).toMatchObject({ method: "GET", cache: "no-store" });
    }
  });
}

it("keeps existing Journal reader behavior without the completeness option", async () => {
  respond({ logs: [], partial: true }, 206);
  await expect(listPersonalLogs({ verifyRecords: true })).resolves.toEqual([]);
  respond({ logs: [], items: [{ id: "alternate" }] });
  await expect(listPersonalLogs()).resolves.toEqual([]);
  respond({}, 503);
  await expect(listPersonalLogs()).resolves.toEqual([]);
  respond({}, 503);
  await expect(listPersonalLogs({ throwOnError: true })).rejects.toMatchObject({ status: 503 });
});
