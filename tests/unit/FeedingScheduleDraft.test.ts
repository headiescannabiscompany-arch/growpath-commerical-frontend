import {
  calendarDay,
  getFeedingScheduleDraft,
  putFeedingScheduleDraft,
  recordedFeedingDates
} from "@/features/personal/tools/feedingScheduleDraft";

describe("feeding schedule handoff boundaries", () => {
  it("rejects impossible dates and preserves calendar days without timezone shifting", () => {
    expect(calendarDay("2026-02-30")).toBe("");
    expect(calendarDay("2026-11-30T00:00:00Z")).toBe("2026-11-30");
  });
  it("keeps source dates scoped and never makes a journal date into a feeding date", () => {
    const dates = recordedFeedingDates({ id: "g", startDate: "2026-10-01" }, [
      { growId: "other", date: "2026-12-01" },
      { growId: "g", id: "log", title: "AI summary", date: "2026-11-30" }
    ]);
    expect(dates).toHaveLength(2);
    expect(dates[1]).toMatchObject({
      label: "Journal date: AI summary (not proof of feeding)",
      date: "2026-11-30",
      sourceId: "log"
    });
  });
  it("isolates navigation drafts by grow and rejects missing or expired handoffs", () => {
    const id = putFeedingScheduleDraft(
      {
        growId: "g",
        question: "Synthetic",
        notes: "Reviewed",
        references: [],
        recordedDates: []
      },
      "account"
    );
    expect(getFeedingScheduleDraft(id, "g", "account")?.notes).toBe("Reviewed");
    expect(getFeedingScheduleDraft(id, "other", "account")).toBeNull();
    expect(getFeedingScheduleDraft(id, "g", "other-account")).toBeNull();
    expect(getFeedingScheduleDraft("missing", "g", "account")).toBeNull();
    const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 31 * 60 * 1000);
    expect(getFeedingScheduleDraft(id, "g", "account")).toBeNull();
    clock.mockRestore();
  });
});
