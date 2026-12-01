import {
  saveToolRunAndCreateLog,
  saveToolRunAndCreateTask
} from "@/features/personal/tools/saveToolRunAndOpenJournal";
const mockCreateToolRun = jest.fn();
const mockCreatePersonalLog = jest.fn();
const mockCreatePersonalTask = jest.fn();
jest.mock("@/api/toolRuns", () => ({
  createToolRun: (...args: any[]) => mockCreateToolRun(...args)
}));
jest.mock("@/api/logs", () => ({
  createPersonalLog: (...args: any[]) => mockCreatePersonalLog(...args)
}));
jest.mock("@/api/tasks", () => ({
  createPersonalTask: (...args: any[]) => mockCreatePersonalTask(...args)
}));

describe("reviewed Assistant feeding saves through the shared helpers", () => {
  beforeEach(() => {
    mockCreateToolRun.mockResolvedValue({ id: "reviewed-run" });
    mockCreatePersonalLog.mockResolvedValue({ id: "saved-log" });
    mockCreatePersonalTask.mockResolvedValue({ id: "saved-task" });
  });
  it.each([undefined, "named-plant"])(
    "retains the exact log date and grow/plant links for %s",
    async (plantId) => {
      const snapshot = {
        plannedFloweringStart: "2026-11-02",
        plannedFloweringEnd: "2026-12-28"
      };
      const result = await saveToolRunAndCreateLog({
        growId: "synthetic-grow",
        plantId,
        clientSaveKey: "synthetic-save-key",
        toolKey: "feeding-schedule",
        input: { reviewedDraft: snapshot },
        output: { reviewedDraft: snapshot },
        date: "2026-11-30",
        title: "Reviewed plan",
        type: "note",
        notes: "Planned, not a completed feed"
      });
      expect(result).toEqual({ ok: true, toolRunId: "reviewed-run", logId: "saved-log" });
      expect(mockCreateToolRun).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "synthetic-grow",
          plantId,
          input: { reviewedDraft: snapshot },
          output: { reviewedDraft: snapshot }
        })
      );
      expect(mockCreatePersonalLog).toHaveBeenCalledWith(
        expect.objectContaining({
          date: "2026-11-30",
          growId: "synthetic-grow",
          linkedGrowId: "synthetic-grow",
          plantId,
          linkedPlantId: plantId,
          toolRunId: "reviewed-run",
          linkedToolRunId: "reviewed-run",
          clientSaveKey: "synthetic-save-key"
        })
      );
    }
  );
  it("retains the chosen due date, plant and reviewed source on a task", async () => {
    await saveToolRunAndCreateTask({
      growId: "synthetic-grow",
      plantId: "named-plant",
      toolKey: "feeding-schedule",
      toolRunId: "reviewed-run",
      input: {},
      output: {},
      title: "Review",
      dueDate: "2026-12-04"
    });
    expect(mockCreateToolRun).not.toHaveBeenCalled();
    expect(mockCreatePersonalTask).toHaveBeenCalledWith(
      expect.objectContaining({
        dueDate: "2026-12-04",
        growId: "synthetic-grow",
        linkedGrowId: "synthetic-grow",
        plantId: "named-plant",
        linkedPlantId: "named-plant",
        linkedToolRunId: "reviewed-run"
      })
    );
  });
});
