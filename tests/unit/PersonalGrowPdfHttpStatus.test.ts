/** @jest-environment jsdom */
import { Platform } from "react-native";
import { downloadPersonalGrowTimelinePdf } from "@/utils/personalGrowPdfDownload";

jest.mock("@/auth/tokenStore", () => ({ getToken: async () => "synthetic-session" }));
const mockNativeWrite = jest.fn();
const mockNativeDelete = jest.fn();
const mockNativeShare = jest.fn();
const mockNativeAvailable = jest.fn();
jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///private-cache/",
  EncodingType: { Base64: "base64" },
  writeAsStringAsync: (...args: unknown[]) => mockNativeWrite(...args),
  deleteAsync: (...args: unknown[]) => mockNativeDelete(...args)
}));
jest.mock("expo-sharing", () => ({
  isAvailableAsync: (...args: unknown[]) => mockNativeAvailable(...args),
  shareAsync: (...args: unknown[]) => mockNativeShare(...args)
}));


describe("Personal Timeline PDF HTTP handoff", () => {
  const originalOS = Platform.OS;
  const originalFetch = global.fetch;
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    global.fetch = originalFetch;
    Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
  });

  for (const os of ["web"]) {
    it.each([202, 206, 200])(
      os + " handles HTTP %i before delivering a Timeline PDF",
      async (status) => {
        Object.defineProperty(Platform, "OS", { configurable: true, value: os });
        const anchor = document.createElement("a");
        const click = jest.spyOn(anchor, "click").mockImplementation(() => {});
        jest.spyOn(document, "createElement").mockReturnValue(anchor);
        URL.createObjectURL = jest.fn(() => "blob:synthetic-timeline");
        URL.revokeObjectURL = jest.fn();
        mockNativeAvailable.mockResolvedValue(true);
        mockNativeWrite.mockResolvedValue(undefined);
        mockNativeDelete.mockResolvedValue(undefined);
        mockNativeShare.mockResolvedValue(undefined);
        // Give every response valid-looking PDF boundaries, even a partial response.
        const blob = Object.assign(
          new Blob(["%PDF-1.7\nsynthetic bytes\n%%EOF\n"], { type: "application/pdf" }),
          { close: jest.fn() }
        );
        global.fetch = jest.fn().mockResolvedValue({
          status,
          ok: true,
          headers: { get: () => blob.type },
          blob: async () => blob
        });
        const result = await downloadPersonalGrowTimelinePdf("grow-1", {
          timeZone: "America/New_York",
          isCurrentScope: () => true
        }).then(
          (delivery) => {
            delivery.dispose();
            return delivery.method;
          },
          (error) => error.code
        );
        expect(global.fetch).toHaveBeenCalledTimes(1);
        const web = status === 200 && os === "web" ? 1 : 0;
        const native = status === 200 && os !== "web" ? 1 : 0;
        expect({
          result,
          clicked: click.mock.calls.length,
          writes: mockNativeWrite.mock.calls.length,
          shares: mockNativeShare.mock.calls.length
        }).toEqual({
          result: web ? "web-download" : native ? "native-share-file" : "PDF_RESPONSE_INVALID",
          clicked: web,
          writes: native,
          shares: native
        });
        expect(URL.createObjectURL).toHaveBeenCalledTimes(web);
        expect(URL.revokeObjectURL).toHaveBeenCalledTimes(web);
        expect(mockNativeAvailable).toHaveBeenCalledTimes(native);
        expect(mockNativeDelete).toHaveBeenCalledTimes(native);
        if (status !== 200) expect(blob.close).toHaveBeenCalledTimes(1);
      }
    );
  }
});
