import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  clearPendingBuyerCheckout,
  pollAuthoritativeCheckoutStatus,
  readPendingBuyerCheckout,
  rememberPendingBuyerCheckout
} from "@/utils/buyerCheckoutRecovery";

describe("buyer Checkout recovery", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const storage = new Map<string, string>();
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => {
      return storage.get(key) ?? null;
    });
    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
      storage.set(key, value);
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => {
      storage.delete(key);
    });
  });

  it("remembers and clears only the exact pending item", async () => {
    await rememberPendingBuyerCheckout("course", "course-1", "/courses", "buyer-a");
    await expect(readPendingBuyerCheckout("course", "buyer-a")).resolves.toMatchObject({
      kind: "course",
      itemId: "course-1",
      returnPath: "/courses"
    });
    await expect(clearPendingBuyerCheckout("course", "course-2", "buyer-a")).resolves.toBe(false);
    await expect(readPendingBuyerCheckout("course", "buyer-a")).resolves.toMatchObject({
      itemId: "course-1"
    });
    await expect(clearPendingBuyerCheckout("course", "course-1", "buyer-a")).resolves.toBe(true);
    await expect(readPendingBuyerCheckout("course", "buyer-a")).resolves.toBeNull();
  });

  it("keeps course returns separate across two buyers and a signed-out session", async () => {
    await rememberPendingBuyerCheckout("course", "same", "/first", "buyer-a");
    await expect(readPendingBuyerCheckout("course", "buyer-b")).resolves.toBeNull();
    await rememberPendingBuyerCheckout("course", "same", "/second", "buyer-b");
    await expect(readPendingBuyerCheckout("course")).resolves.toBeNull();
    await expect(clearPendingBuyerCheckout("course", "same", " ")).resolves.toBe(false);
    await expect(rememberPendingBuyerCheckout("course", "other")).rejects.toThrow();
    await expect(readPendingBuyerCheckout("course", "buyer-b")).resolves.toMatchObject({
      returnPath: "/second"
    });
    await expect(clearPendingBuyerCheckout("course", "same", "buyer-b")).resolves.toBe(true);
    await expect(readPendingBuyerCheckout("course", "buyer-a")).resolves.toMatchObject({
      returnPath: "/first"
    });
  });

  it("ignores ownerless course returns and preserves marketplace recovery", async () => {
    await AsyncStorage.setItem(
      "@growpath/buyer-checkout-recovery/v1/course",
      JSON.stringify({ kind: "course", startedAt: new Date().toISOString(), itemId: "other" })
    );
    await expect(readPendingBuyerCheckout("course", "buyer-a")).resolves.toBeNull();
    await expect(clearPendingBuyerCheckout("course", "other", "buyer-a")).resolves.toBe(false);
    await rememberPendingBuyerCheckout("marketplace", "item");
    await expect(readPendingBuyerCheckout("marketplace")).resolves.toMatchObject({
      itemId: "item"
    });
  });

  it("polls until server authority confirms or terminates access", async () => {
    const read = jest
      .fn()
      .mockResolvedValueOnce({ status: "pending" })
      .mockResolvedValueOnce({ status: "pending" })
      .mockResolvedValueOnce({ status: "confirmed" });
    const wait = jest.fn().mockResolvedValue(undefined);

    await expect(
      pollAuthoritativeCheckoutStatus<{ status: "pending" | "confirmed" }>({
        classify: (snapshot) => snapshot.status,
        delaysMs: [0, 1, 2],
        read,
        wait
      })
    ).resolves.toMatchObject({
      attempts: 3,
      state: "confirmed",
      snapshot: { status: "confirmed" }
    });
    expect(wait).toHaveBeenCalledTimes(2);
  });
});
