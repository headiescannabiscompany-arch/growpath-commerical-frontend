import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import CommercialTasksRoute from "@/app/home/commercial/tasks";

const mockApiRequest = jest.fn();

function addDaysKey(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    useRouter: () => ({ back: jest.fn(), canGoBack: () => true }),
    Link: ({ children, href }: any) =>
      React.createElement(
        React.Fragment,
        null,
        children,
        React.createElement(Text, { accessibilityLabel: `Commercial task link ${href}` })
      )
  };
});

describe("CommercialTasksRoute", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/tasks" && options?.method === "GET") {
        return Promise.resolve({
          tasks: [
            {
              id: "task-1",
              title: "Connect Stripe price",
              description: "Product cannot publish until Stripe is ready.",
              dueAt: "2020-01-01T10:00:00Z",
              priority: "high",
              status: "open",
              sourceType: "product",
              sourceId: "product-1",
              assignedToUserId: "user-1",
              reminderPlan: { label: "24 hours before" },
              recurrence: { rule: "weekly" }
            },
            {
              id: "task-2",
              title: "Publish storefront",
              status: "complete",
              completed: true,
              sourceType: "storefront"
            },
            {
              id: "task-3",
              title: "Review launch alert",
              status: "open",
              sourceType: "alert",
              sourceId: "alert-1"
            },
            {
              id: "task-4",
              title: "Answer product Q&A",
              status: "open",
              sourceType: "forum",
              sourceId: "thread-product"
            },
            {
              id: "task-5",
              title: "Add lesson worksheet",
              status: "open",
              sourceType: "lesson",
              sourceId: "lesson-1",
              linkedCourseId: "course-1"
            },
            {
              id: "task-5b",
              title: "Review course assignment",
              status: "open",
              sourceType: "course_assignment",
              sourceId: "assignment-1",
              linkedCourseId: "course-1",
              linkedLessonId: "lesson-1",
              linkedCourseAssignmentId: "assignment-1"
            },
            {
              id: "task-6",
              title: "Prepare live demo",
              status: "open",
              sourceType: "live",
              linkedLiveId: "live-linked-1"
            },
            {
              id: "task-7",
              title: "Review linked batch",
              status: "open",
              sourceType: "product_batch",
              linkedProductId: "product-1",
              linkedProductBatchId: "batch-linked-1"
            },
            {
              id: "task-8",
              title: "Review feed campaign",
              status: "open",
              sourceType: "feed_campaign",
              linkedProductId: "product-1",
              linkedFeedPostId: "campaign-linked-1"
            },
            {
              id: "task-9",
              title: "Review linked trial evidence",
              status: "open",
              sourceType: "product_trial",
              linkedProductId: "product-1",
              linkedTrialId: "trial-linked-1"
            },
            {
              id: "task-10",
              title: "Review alert-linked product",
              status: "open",
              sourceType: "alert",
              sourceId: "alert-product-1",
              linkedProductId: "product-1"
            },
            {
              id: "task-11",
              title: "Review public storefront alias",
              status: "open",
              sourceType: "storefront",
              brandSlug: "living-soil-labs"
            },
            {
              id: "grow-task-1",
              title: "Inspect commercial grow",
              growId: "grow-7",
              linkedGrowId: "grow-7",
              sourceGrowId: "grow-7",
              completed: false,
              status: "OPEN",
              sourceType: "tool_run",
              recordStore: "commercial_grow",
              workspaceType: "commercial"
            }
          ]
        });
      }
      if (path === "/api/tasks" && options?.method === "POST") {
        return Promise.resolve({ task: { id: "task-new", ...options.body } });
      }
      if (path === "/api/tasks/task-1" && options?.method === "PATCH") {
        return Promise.resolve({ task: { id: "task-1", ...options.body } });
      }
      return Promise.resolve({});
    });
  });

  it("keeps pending task counts unknown", async () => {
    mockApiRequest.mockReturnValue(new Promise(() => {}));
    const screen = await render(<CommercialTasksRoute />);
    expect(screen.getAllByText("—")).toHaveLength(4);
    expect(screen.queryByText("No tasks.")).toBeNull();
  });

  it("retries an unavailable list once without losing the unfinished task", async () => {
    let resolveRead!: (value: any) => void;
    mockApiRequest.mockRejectedValueOnce(new Error("offline"));
    const screen = await render(<CommercialTasksRoute />);
    await waitFor(() =>
      expect(screen.getByText("Unable to load commercial tasks.")).toBeTruthy()
    );
    expect(screen.queryByText("No tasks.")).toBeNull();
    expect(screen.getAllByText("—")).toHaveLength(4);
    await fireEvent.changeText(
      screen.getByLabelText("Commercial task title"),
      "Unsubmitted draft"
    );
    mockApiRequest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        })
    );
    const retry = screen.getByLabelText("Retry commercial tasks");
    await fireEvent.press(retry);
    await fireEvent.press(retry);
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    await act(async () => resolveRead({ tasks: [] }));
    expect(screen.getAllByText("No tasks.")).toHaveLength(4);
    expect(screen.getByLabelText("Commercial task title").props.value).toBe(
      "Unsubmitted draft"
    );
    expect(
      mockApiRequest.mock.calls.every(([, options]) => options.method === "GET")
    ).toBe(true);
  });

  it("keeps prior tasks and separate success feedback when the post-write read fails", async () => {
    const screen = await render(<CommercialTasksRoute />);
    await waitFor(() => expect(screen.getByText("Connect Stripe price")).toBeTruthy());
    mockApiRequest
      .mockResolvedValueOnce({ task: { id: "new-task" } })
      .mockRejectedValueOnce(new Error("offline"));
    await fireEvent.changeText(
      screen.getByLabelText("Commercial task title"),
      "Synthetic task"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial task"));
    await waitFor(() =>
      expect(screen.getByText("Commercial task created.")).toBeTruthy()
    );
    expect(screen.getByText("Unable to load commercial tasks.")).toBeTruthy();
    expect(
      screen.getByText("Showing previously loaded tasks; the queue may be out of date.")
    ).toBeTruthy();
    expect(screen.getByText("Connect Stripe price")).toBeTruthy();
    expect(screen.getByLabelText("Retry commercial tasks")).toBeTruthy();
  });

  it("retries a failed later page at its original offset without dropping earlier tasks", async () => {
    mockApiRequest.mockResolvedValueOnce({
      tasks: [{ id: "first", title: "First page" }],
      hasMore: true,
      nextOffset: 100
    });
    const screen = await render(<CommercialTasksRoute />);
    await waitFor(() => expect(screen.getByText("First page")).toBeTruthy());
    mockApiRequest.mockRejectedValueOnce(new Error("offline"));
    await fireEvent.press(screen.getByLabelText("Load more commercial tasks"));
    await waitFor(() =>
      expect(screen.getByLabelText("Retry commercial tasks")).toBeTruthy()
    );
    expect(screen.getByText("First page")).toBeTruthy();
    mockApiRequest.mockResolvedValueOnce({
      tasks: [{ id: "second", title: "Second page" }],
      hasMore: false
    });
    await fireEvent.press(screen.getByLabelText("Retry commercial tasks"));
    await waitFor(() => expect(screen.getByText("Second page")).toBeTruthy());
    expect(screen.getByText("First page")).toBeTruthy();
    expect(mockApiRequest.mock.calls[2][1].params.offset).toBe(100);
  });

  it("ignores an older read after the post-create refresh has completed", async () => {
    let resolveOld!: (value: any) => void;
    mockApiRequest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        })
    );
    const screen = await render(<CommercialTasksRoute />);
    mockApiRequest
      .mockResolvedValueOnce({ task: { id: "new" } })
      .mockResolvedValueOnce({ tasks: [{ id: "new", title: "Current saved task" }] });
    await fireEvent.changeText(
      screen.getByLabelText("Commercial task title"),
      "Current saved task"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial task"));
    await waitFor(() => expect(screen.getByText("Current saved task")).toBeTruthy());
    await act(async () => resolveOld({ tasks: [{ id: "old", title: "Outdated task" }] }));
    expect(screen.queryByText("Outdated task")).toBeNull();
    expect(screen.getByText("Current saved task")).toBeTruthy();
  });

  it("keeps a visible Back control on the task center", async () => {
    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("Connect Stripe price")).toBeTruthy());
    expect(screen.getByLabelText("Back")).toBeTruthy();
  });

  it("filters the commercial queue by assignment, status, and source", async () => {
    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("Connect Stripe price")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Commercial task queue filter assigned"));
    expect(screen.getByText("Connect Stripe price")).toBeTruthy();
    expect(screen.queryByText("Publish storefront")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Commercial task queue filter all"));
    await fireEvent.press(screen.getByLabelText("Commercial task source filter storefront"));
    expect(screen.getByText("Publish storefront")).toBeTruthy();
    expect(screen.getByText("Review public storefront alias")).toBeTruthy();
    expect(screen.queryByText("Connect Stripe price")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Commercial task queue filter completed"));
    expect(screen.getByText("Publish storefront")).toBeTruthy();
    expect(screen.queryByText("Review public storefront alias")).toBeNull();
  });

  it("loads, creates, and completes source-linked commercial tasks", async () => {
    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("Commercial Task Center")).toBeTruthy());
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/tasks", {
        method: "GET",
        params: { workspaceType: "commercial", limit: 100, offset: 0 }
      })
    );
    expect(screen.getByText("Connect Stripe price")).toBeTruthy();
    expect(screen.getByText("Publish storefront")).toBeTruthy();
    expect(screen.getByText("Review launch alert")).toBeTruthy();
    expect(screen.getByText("Answer product Q&A")).toBeTruthy();
    expect(screen.getByText("Add lesson worksheet")).toBeTruthy();
    expect(screen.getByText("Review course assignment")).toBeTruthy();
    expect(screen.getByText("Prepare live demo")).toBeTruthy();
    expect(screen.getByText("Review linked batch")).toBeTruthy();
    expect(screen.getByText("Review feed campaign")).toBeTruthy();
    expect(screen.getByText("Review linked trial evidence")).toBeTruthy();
    expect(screen.getByText("Review alert-linked product")).toBeTruthy();
    expect(screen.getByText("Review public storefront alias")).toBeTruthy();
    expect(screen.getByText(/Source ID: product-1/)).toBeTruthy();
    expect(screen.getByText(/Source ID: living-soil-labs/)).toBeTruthy();
    expect(screen.getByText(/Source ID: live-linked-1/)).toBeTruthy();
    expect(screen.getByText(/Source ID: batch-linked-1/)).toBeTruthy();
    expect(screen.getByText(/Source ID: campaign-linked-1/)).toBeTruthy();
    expect(screen.getByText(/Source ID: trial-linked-1/)).toBeTruthy();
    expect(
      screen.getByLabelText("Commercial task link /home/alerts?alertId=alert-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Commercial task link /forum/post?id=thread-product")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Commercial task link /home/commercial/courses/course-1?lessonId=lesson-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Commercial task link /home/commercial/courses/course-1?lessonId=lesson-1&assignmentId=assignment-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Commercial task link /home/commercial/lives?liveId=live-linked-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Commercial task link /home/commercial/products/product-1?batchId=batch-linked-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Commercial task link /home/commercial/feed?campaignId=campaign-linked-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Commercial task link /home/commercial/evidence-runs/trial-linked-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Commercial task link /home/alerts?alertId=alert-product-1")
    ).toBeTruthy();
    expect(
      screen.getAllByLabelText("Commercial task link /home/commercial/storefront").length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByLabelText("Commercial task link /home/commercial/products/product-1")
        .length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByLabelText("View commercial task linked object").length
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Reminder: 24 hours before/)).toBeTruthy();
    expect(screen.getAllByText("feed campaign").length).toBeGreaterThan(0);

    await fireEvent.changeText(screen.getByLabelText("Commercial task title"), "Launch live");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial task description"),
      "Schedule product demo and replay follow-up."
    );
    await fireEvent.press(screen.getByLabelText("Commercial task quick date In 7 days"));
    await fireEvent.press(screen.getByLabelText("Commercial task source live"));
    await fireEvent.changeText(screen.getByLabelText("Commercial task source ID"), "live-1");
    await fireEvent.changeText(screen.getByLabelText("Commercial task assignee"), "user-1");
    await fireEvent.press(
      screen.getByLabelText("Commercial task reminder preset 24 hours before")
    );
    await fireEvent.press(
      screen.getByLabelText("Commercial task recurrence preset does not repeat")
    );
    await fireEvent.press(screen.getByLabelText("Create commercial task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Launch live",
            description: "Schedule product demo and replay follow-up.",
            dueAt: addDaysKey(7),
            priority: "normal",
            allDay: true,
            calendarType: "live_commercial_task",
            sourceStage: "live_event_prep",
            sourceType: "live",
            sourceId: "live-1",
            linkedLiveId: "live-1",
            assignedToUserId: "user-1",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    await waitFor(() =>
      expect(screen.getByText("Commercial task created.")).toBeTruthy()
    );

    await fireEvent.press(screen.getAllByLabelText("Complete commercial task")[0]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks/task-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            workspaceType: "commercial",
            status: "complete",
            completed: true,
            completedAt: expect.any(String)
          })
        })
      )
    );
  });

  it("updates grow-scoped tasks through the aggregate task contract with canonical grow scope", async () => {
    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("Inspect commercial grow")).toBeTruthy());
    const completeButtons = screen.getAllByLabelText("Complete commercial task");
    await fireEvent.press(completeButtons[completeButtons.length - 1]);

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks/grow-task-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            workspaceType: "commercial",
            growId: "grow-7",
            completed: true,
            status: "complete"
          })
        })
      )
    );
    await waitFor(() =>
      expect(
        mockApiRequest.mock.calls.filter(
          ([path, options]) => path === "/api/tasks" && options?.method === "GET"
        )
      ).toHaveLength(2)
    );
    expect(screen.getAllByText("Inspect commercial grow")).toHaveLength(1);
    expect(mockApiRequest).not.toHaveBeenCalledWith(
      "/api/commercial/grows/grow-7/tasks/grow-task-1",
      expect.anything()
    );
  });

  it("loads later Commercial task pages without replacing or duplicating the first page", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path !== "/api/tasks" || options?.method !== "GET") {
        return Promise.resolve({});
      }
      if (options?.params?.offset === 100) {
        return Promise.resolve({
          tasks: [
            {
              id: "task-page-2",
              title: "Second page task",
              status: "open",
              sourceType: "manual"
            }
          ],
          hasMore: false,
          nextOffset: null
        });
      }
      return Promise.resolve({
        tasks: [
          {
            id: "task-page-1",
            title: "First page task",
            status: "open",
            sourceType: "manual"
          }
        ],
        hasMore: true,
        nextOffset: 100
      });
    });

    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("First page task")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Load more commercial tasks"));

    await waitFor(() => expect(screen.getByText("Second page task")).toBeTruthy());
    expect(screen.getByText("First page task")).toBeTruthy();
    expect(mockApiRequest).toHaveBeenCalledWith("/api/tasks", {
      method: "GET",
      params: { workspaceType: "commercial", limit: 100, offset: 100 }
    });
    expect(screen.queryByLabelText("Load more commercial tasks")).toBeNull();
  });

  it("creates feed-campaign linked commercial tasks with campaign ids", async () => {
    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("Commercial Task Center")).toBeTruthy());

    await fireEvent.changeText(
      screen.getByLabelText("Commercial task title"),
      "Review campaign analytics"
    );
    await fireEvent.press(screen.getByLabelText("Commercial task source feed_campaign"));
    await fireEvent.changeText(
      screen.getByLabelText("Commercial task source ID"),
      "campaign-7"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Review campaign analytics",
            sourceType: "feed_campaign",
            sourceId: "campaign-7",
            linkedFeedCampaignId: "campaign-7",
            allDay: true,
            calendarType: "feed_campaign_commercial_task",
            sourceStage: "campaign_review",
            status: "open"
          })
        })
      )
    );
  });

  it("creates product-trial linked commercial tasks with both trial aliases", async () => {
    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("Commercial Task Center")).toBeTruthy());

    await fireEvent.changeText(
      screen.getByLabelText("Commercial task title"),
      "Review product trial"
    );
    await fireEvent.press(screen.getByLabelText("Commercial task source product_trial"));
    await fireEvent.changeText(screen.getByLabelText("Commercial task source ID"), "trial-7");
    await fireEvent.press(screen.getByLabelText("Create commercial task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Review product trial",
            sourceType: "product_trial",
            sourceId: "trial-7",
            linkedProductTrialId: "trial-7",
            linkedTrialId: "trial-7",
            allDay: true,
            calendarType: "product_trial_commercial_task",
            sourceStage: "product_trial_review",
            status: "open"
          })
        })
      )
    );
  });

  it("creates course-assignment linked commercial tasks with assignment ids", async () => {
    const screen = await render(<CommercialTasksRoute />);

    await waitFor(() => expect(screen.getByText("Commercial Task Center")).toBeTruthy());

    await fireEvent.changeText(
      screen.getByLabelText("Commercial task title"),
      "Review course assignment"
    );
    await fireEvent.press(screen.getByLabelText("Commercial task source course_assignment"));
    await fireEvent.changeText(
      screen.getByLabelText("Commercial task source ID"),
      "assignment-7"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Review course assignment",
            sourceType: "course_assignment",
            sourceId: "assignment-7",
            linkedCourseAssignmentId: "assignment-7",
            allDay: true,
            calendarType: "course_assignment_commercial_task",
            sourceStage: "course_assignment_review",
            status: "open"
          })
        })
      )
    );
  });
});
