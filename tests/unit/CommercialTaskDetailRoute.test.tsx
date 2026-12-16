import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import CommercialTaskDetailRoute from "@/app/(commercial)/tasks/[id]";

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockApiRequest = jest.fn();
let taskOverrides: Record<string, any> = {};
const mockApiErrorHandler = Object.assign(
  jest.fn(() => null),
  {
    toInlineError: jest.fn(() => null)
  }
);

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "task-1" }),
  useRouter: () => ({ back: mockBack, push: mockPush })
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => mockApiErrorHandler
}));

describe("CommercialTaskDetailRoute", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    taskOverrides = {};
    mockApiRequest.mockImplementation((url: string, options?: any) => {
      if (url === "/api/tasks/task-1" && options?.method === "GET") {
        return Promise.resolve({
          id: "task-1",
          title: "Connect Stripe price",
          description: "Product cannot publish until Stripe is ready.",
          priority: "high",
          status: "open",
          sourceType: "product",
          sourceId: "product-1",
          linkedStorefrontSlug: "grow-shop",
          actionItemType: "product_missing_batch",
          actionItemTitle: "Bloom Topdress",
          setupItemLabel: "Stripe price",
          setupItemHelper: "Paid storefront products need checkout before publishing.",
          campaignKind: "live_ad",
          campaignTitle: "Friday mix demo",
          alertSourceType: "product",
          alertSourceId: "product-1",
          growInterests: ["living soil", "dry amendments"],
          linkedProductIds: [],
          linkedProductId: "product-1",
          linkedProductLineId: "line-1",
          linkedRecipeId: "recipe-1",
          linkedProductBatchId: "batch-1",
          linkedCourseIds: [],
          linkedCourseId: "course-1",
          linkedLiveIds: [],
          linkedLiveId: "live-1",
          linkedFeedPostIds: [],
          linkedFeedCampaignId: "campaign-1",
          linkedForumThreadId: "thread-product",
          linkedGrowIds: [],
          linkedGrowId: "grow-1",
          linkedFacilityId: "facility-1",
          linkedRoomId: "room-1",
          linkedOrderId: "order-1",
          linkedAlertId: "alert-1",
          campaignStartsAt: "2026-07-17T21:00:00Z",
          campaignEndsAt: "2026-07-24T21:00:00Z",
          recurrenceRule: "weekly",
          reminderPlan: { label: "1 hour before", channels: ["in_app"] },
          ...taskOverrides
        });
      }
      if (url === "/api/tasks/task-1" && options?.method === "PATCH") {
        return Promise.resolve({
          success: true,
          task: {
            id: "task-1",
            title: "Connect Stripe price",
            description: "Product cannot publish until Stripe is ready.",
            priority: "high",
            status: "complete",
            completed: true,
            completedAt: options.body.completedAt
          }
        });
      }
      return Promise.resolve(null);
    });
  });

  it("marks a commercial task complete through the global task endpoint", async () => {
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );
    expect(mockApiRequest).toHaveBeenCalledWith("/api/tasks/task-1", {
      method: "GET",
      params: { workspaceType: "commercial" }
    });

    await fireEvent.press(screen.getByLabelText("Complete commercial task"));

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
    expect(screen.getByText("Task marked complete.")).toBeTruthy();
  });

  it("sends the owning grow when completing an aggregated grow task", async () => {
    taskOverrides = {
      recordStore: "commercial_grow",
      sourceGrowId: "grow-record-7"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );
    await fireEvent.press(screen.getByLabelText("Complete commercial task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks/task-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            workspaceType: "commercial",
            growId: "grow-record-7"
          })
        })
      )
    );
  });

  it("opens the compatible task envelope returned by the Commercial aggregate", async () => {
    mockApiRequest.mockImplementation((url: string, options?: any) => {
      if (url === "/api/tasks/task-1" && options?.method === "GET") {
        return Promise.resolve({
          task: {
            id: "task-1",
            title: "Nested commercial task",
            status: "open",
            recordStore: "commercial_grow",
            sourceGrowId: "grow-record-7"
          }
        });
      }
      return Promise.resolve(null);
    });

    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Nested commercial task").length).toBeGreaterThan(0)
    );
  });

  it("opens the linked source object from the task detail", async () => {
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );
    expect(screen.getByText("Task context")).toBeTruthy();
    expect(screen.getByText("living soil, dry amendments")).toBeTruthy();
    expect(screen.getAllByText("grow-shop").length).toBeGreaterThan(0);
    expect(screen.getByText("Action item type")).toBeTruthy();
    expect(screen.getAllByText("product_missing_batch").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bloom Topdress").length).toBeGreaterThan(0);
    expect(screen.getByText("Campaign type")).toBeTruthy();
    expect(screen.getAllByText("live_ad").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Friday mix demo").length).toBeGreaterThan(0);
    expect(screen.getByText("Alert source type")).toBeTruthy();
    expect(screen.getByText("Alert source ID")).toBeTruthy();
    expect(
      screen.getAllByText("Paid storefront products need checkout before publishing.")
        .length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Products")).toBeTruthy();
    expect(screen.getByText("Courses")).toBeTruthy();
    expect(screen.getByText("Lives")).toBeTruthy();
    expect(screen.getByText("Feed campaigns")).toBeTruthy();
    expect(screen.getByText("Evidence run")).toBeTruthy();
    expect(screen.getAllByText("product-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("line-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("recipe-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("batch-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("course-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("live-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("campaign-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("thread-product").length).toBeGreaterThan(0);
    expect(screen.getAllByText("grow-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("facility-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("room-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("order-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("alert-1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2026-07-17T21:00:00Z").length).toBeGreaterThan(0);
    expect(screen.getAllByText("weekly").length).toBeGreaterThan(0);
    expect(screen.getByText("1 hour before")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith("/home/commercial/products/product-1");
  });

  it("opens alert-backed task sources at the underlying commercial object", async () => {
    taskOverrides = {
      sourceType: "alert",
      sourceId: "alert-1",
      linkedAlertId: "alert-1"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith("/home/commercial/products/product-1");
    expect(screen.queryByLabelText("View commercial task linked object")).toBeNull();
  });

  it("does not duplicate linked object action when the source already opens it", async () => {
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );

    expect(screen.queryByLabelText("View commercial task linked object")).toBeNull();
  });

  it("opens forum-backed task sources in the shared forum route", async () => {
    taskOverrides = {
      sourceType: "forum",
      sourceId: "",
      linkedForumThreadId: "thread-product"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith("/forum/post?id=thread-product");
  });

  it("opens lesson-backed task sources in the commercial course workflow", async () => {
    taskOverrides = {
      sourceType: "lesson",
      sourceId: "lesson-1",
      linkedCourseId: "course-1",
      linkedLessonId: "lesson-1"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith(
      "/home/commercial/courses/course-1?lessonId=lesson-1"
    );
  });

  it("opens course-assignment-backed task sources in the commercial course workflow", async () => {
    taskOverrides = {
      sourceType: "course_assignment",
      sourceId: "assignment-1",
      linkedCourseId: "course-1",
      linkedLessonId: "lesson-1",
      linkedCourseAssignmentId: "assignment-1"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );
    expect(screen.getByText("Course assignment")).toBeTruthy();
    expect(screen.getAllByText("assignment-1").length).toBeGreaterThan(0);
    expect(screen.getByText("Lesson")).toBeTruthy();
    expect(screen.getAllByText("lesson-1").length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith(
      "/home/commercial/courses/course-1?lessonId=lesson-1&assignmentId=assignment-1"
    );
  });

  it("opens linked-only feed campaign task sources in the commercial feed workflow", async () => {
    taskOverrides = {
      sourceType: "feed_campaign",
      sourceId: "",
      sourceObjectId: "",
      linkedFeedCampaignId: "campaign-1"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith("/home/commercial/feed?campaignId=campaign-1");
  });

  it("opens product-linked batch task sources in the product workspace", async () => {
    taskOverrides = {
      sourceType: "product_batch",
      sourceId: "",
      sourceObjectId: "",
      linkedProductId: "product-1",
      linkedProductBatchId: "batch-1"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith(
      "/home/commercial/products/product-1?batchId=batch-1"
    );
  });

  it("opens linked-only product trial alias task sources in the trial workflow", async () => {
    taskOverrides = {
      sourceType: "product_trial",
      sourceId: "",
      sourceObjectId: "",
      linkedProductTrialId: "",
      linkedTrialId: "trial-linked-1"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );
    expect(screen.getByText("Product trial")).toBeTruthy();
    expect(screen.getAllByText("trial-linked-1").length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith(
      "/home/commercial/evidence-runs/trial-linked-1"
    );
  });

  it("opens storefront alias task sources in the commercial storefront workflow", async () => {
    taskOverrides = {
      sourceType: "storefront",
      sourceId: "",
      sourceObjectId: "",
      linkedStorefrontSlug: "",
      linkedStorefrontId: "",
      publicSlug: "living-soil-labs"
    };
    const screen = await render(<CommercialTaskDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Connect Stripe price").length).toBeGreaterThan(0)
    );
    expect(screen.getByText("Storefront")).toBeTruthy();
    expect(screen.getAllByText("living-soil-labs").length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByLabelText("View commercial task source"));

    expect(mockPush).toHaveBeenCalledWith("/home/commercial/storefront");
  });
});
