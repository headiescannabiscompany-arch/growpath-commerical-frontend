const mockApiRequest = jest.fn();

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: unknown[]) => mockApiRequest(...args)
}));

import {
  coursePaymentReconciliationState,
  getCourseAccessStatus
} from "@/api/coursePayments";

describe("course Checkout recovery", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("requires server-confirmed enrollment and fails closed on terminal payment state", () => {
    expect(
      coursePaymentReconciliationState({ paymentStatus: "paid", enrolled: false })
    ).toBe("pending");
    expect(
      coursePaymentReconciliationState({ paymentStatus: "paid", enrolled: true })
    ).toBe("confirmed");
    expect(
      coursePaymentReconciliationState({ paymentStatus: "refunded", enrolled: true })
    ).toBe("terminal");
    expect(
      coursePaymentReconciliationState({
        paymentStatus: "paid",
        enrolled: true,
        providerDisputeStatus: "open"
      })
    ).toBe("terminal");
  });

  it.each([true, false])(
    "leaves disagreeing storefront enrollment unresolved when payment says enrolled=%s",
    async (fromPayment) => {
      mockApiRequest
        .mockResolvedValueOnce({ paymentStatus: "paid", enrolled: fromPayment, isEnrolled: fromPayment })
        .mockResolvedValueOnce({ data: { enrolled: !fromPayment } });
      const result = await getCourseAccessStatus("course 1");
      expect(result).toMatchObject({ enrollmentConflict: true, enrolled: false, isEnrolled: false });
      expect(coursePaymentReconciliationState(result)).toBe("unknown");
      expect(coursePaymentReconciliationState({ ...result, paymentStatus: "refunded" })).toBe("terminal");
    }
  );

  it.each(["payment", "enrollment"])(
    "keeps single enrollment confirmation when the independent %s read fails",
    async (unavailable) => {
      const valid = { enrolled: true };
      const failure = new Error("Synthetic status unavailable");
      if (unavailable === "payment") {
        mockApiRequest.mockRejectedValueOnce(failure).mockResolvedValueOnce(valid);
      } else {
        mockApiRequest.mockResolvedValueOnce({ ...valid, isEnrolled: true }).mockRejectedValueOnce(failure);
      }
      expect(coursePaymentReconciliationState(await getCourseAccessStatus("course 1"))).toBe("confirmed");
    }
  );

  it("rejects contradictory aliases and leaves missing evidence unknown", async () => {
    expect(coursePaymentReconciliationState({ enrolled: false, isEnrolled: true })).toBe("unknown");
    expect(coursePaymentReconciliationState({})).toBe("unknown");
    mockApiRequest.mockRejectedValueOnce(new Error("Payment unavailable"))
      .mockRejectedValueOnce(new Error("Enrollment unavailable"));
    await expect(getCourseAccessStatus("course 1")).rejects.toThrow("Payment unavailable");
  });

  it("combines canonical payment and enrollment authority", async () => {
    mockApiRequest
      .mockResolvedValueOnce({ paymentStatus: "paid", checkoutStatus: "completed" })
      .mockResolvedValueOnce({ enrolled: true, enrollmentId: "enrollment-1" });

    await expect(getCourseAccessStatus("course 1")).resolves.toMatchObject({
      paymentStatus: "paid",
      checkoutStatus: "completed",
      enrolled: true,
      enrollmentId: "enrollment-1"
    });
    expect(mockApiRequest).toHaveBeenNthCalledWith(
      1,
      "/api/payments/course/course 1/status",
      { method: "GET" }
    );
    expect(mockApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/courses/course 1/enrollment-status",
      { method: "GET" }
    );
  });
});
