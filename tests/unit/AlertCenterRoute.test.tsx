import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import AlertCenterRoute, { createStyles } from "@/app/home/alerts";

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
    Link: ({ children, href }: any) =>
      React.createElement(
        React.Fragment,
        null,
        children,
        React.createElement(Text, { accessibilityLabel: `Alert link ${href}` })
      ),
    useLocalSearchParams: () => ({ alertId: "alert-1" })
  };
});

describe("AlertCenterRoute", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/alerts" && options?.method === "GET") {
        return Promise.resolve({
          alerts: [
            {
              id: "alert-1",
              title: "Paid product missing Stripe price",
              message: "Publish is blocked until checkout is ready.",
              severity: "critical",
              status: "active",
              workspaceType: "commercial",
              sourceType: "product",
              sourceId: "product-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-2",
              title: "Facility task overdue",
              severity: "urgent",
              status: "active",
              workspaceType: "facility",
              sourceType: "task",
              sourceId: "task-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-3",
              title: "Replay available",
              severity: "info",
              status: "resolved",
              sourceType: "live",
              sourceId: "live-1"
            },
            {
              id: "alert-4",
              title: "Facility SOP question needs response",
              severity: "warning",
              status: "active",
              workspaceType: "facility",
              sourceType: "forum",
              sourceId: "thread-sop",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-5",
              title: "Facility run needs review",
              severity: "warning",
              status: "active",
              workspaceType: "facility",
              sourceType: "facility_run",
              sourceId: "run-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-6",
              title: "SOP retraining due",
              severity: "warning",
              status: "active",
              workspaceType: "facility",
              sourceType: "sop",
              sourceId: "sop-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-7",
              title: "Product reply from followed brand",
              severity: "info",
              status: "active",
              workspaceType: "personal",
              sourceType: "product",
              sourceId: "veg-mix-1",
              storefrontSlug: "living-soil-labs",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-8",
              title: "Course lesson unlocked",
              severity: "info",
              status: "active",
              workspaceType: "personal",
              sourceType: "course",
              sourceId: "course-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-9",
              title: "Facility input stock alert",
              severity: "warning",
              status: "active",
              workspaceType: "facility",
              sourceType: "product",
              sourceId: "input-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-10",
              title: "Recipe timeline needs review",
              severity: "warning",
              status: "active",
              workspaceType: "personal",
              sourceType: "recipe",
              sourceId: "recipe-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-11",
              title: "Feed campaign destination is broken",
              severity: "critical",
              status: "active",
              workspaceType: "commercial",
              sourceType: "feed_campaign",
              sourceId: "campaign-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-12",
              title: "Product trial follow-up overdue",
              severity: "warning",
              status: "active",
              workspaceType: "commercial",
              sourceType: "product_trial",
              sourceId: "trial-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-13",
              title: "Order needs fulfillment",
              severity: "urgent",
              status: "active",
              workspaceType: "commercial",
              sourceType: "order",
              sourceId: "order-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-14",
              title: "Sensor alert follow-up",
              severity: "urgent",
              status: "active",
              workspaceType: "facility",
              sourceType: "sensor_alert",
              sourceId: "sensor-alert-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-15",
              title: "Linked batch alert",
              message: "A product batch needs follow-up.",
              severity: "warning",
              status: "active",
              workspaceType: "personal",
              sourceType: "product_batch",
              linkedProductBatchId: "batch-linked-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-16",
              title: "Linked campaign alert",
              message: "A feed campaign needs follow-up.",
              severity: "warning",
              status: "active",
              workspaceType: "commercial",
              sourceType: "feed_campaign",
              linkedFeedCampaignId: "campaign-linked-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-17",
              title: "Linked trial alert",
              message: "A product trial evidence run needs follow-up.",
              severity: "warning",
              status: "active",
              workspaceType: "commercial",
              sourceType: "product_trial",
              linkedTrialId: "trial-linked-1",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-18",
              title: "Lesson question unanswered",
              message: "A lesson discussion needs instructor follow-up.",
              severity: "warning",
              status: "active",
              workspaceType: "personal",
              sourceType: "lesson",
              sourceId: "lesson-2",
              linkedCourseId: "course-2",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-19",
              title: "Course assignment overdue",
              message: "A student assignment needs follow-up.",
              severity: "urgent",
              status: "active",
              workspaceType: "personal",
              sourceType: "course_assignment",
              sourceId: "assignment-1",
              linkedCourseId: "course-3",
              linkedLessonId: "lesson-3",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-20",
              title: "Storefront launch check",
              message: "Review the public storefront before launch.",
              severity: "warning",
              status: "active",
              workspaceType: "personal",
              sourceType: "storefront",
              linkedStorefrontSlug: "living-soil-labs",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-21",
              title: "Finish account setup",
              severity: "info",
              status: "active",
              workspaceType: "personal",
              sourceType: "setup",
              createdAt: new Date().toISOString()
            },
            {
              id: "alert-22",
              title: "Facility training assignment overdue",
              severity: "urgent",
              status: "active",
              workspaceType: "facility",
              sourceType: "course_assignment",
              sourceId: "training-assignment-1",
              linkedCourseId: "training-course-1",
              linkedLessonId: "training-lesson-1",
              createdAt: new Date().toISOString()
            }
          ]
        });
      }
      if (path === "/api/tasks" && options?.method === "POST") {
        return Promise.resolve({ task: { id: "task-1", ...options.body } });
      }
      if (path === "/api/alerts/alert-1" && options?.method === "PATCH") {
        return Promise.resolve({ alert: { id: "alert-1", ...options.body } });
      }
      return Promise.resolve({});
    });
  });

  it("uses a structured action-free empty state when no alerts exist", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/alerts" && options?.method === "GET") {
        return Promise.reject(new Error("Alerts route unavailable"));
      }
      if (path === "/api/notifications" && options?.method === "GET") {
        return Promise.resolve({ notifications: [] });
      }
      return Promise.resolve({});
    });

    const screen = await render(<AlertCenterRoute />);

    await waitFor(() => expect(screen.getByText("No alerts in this view.")).toBeTruthy());
    expect(screen.getByRole("header", { name: "Alert Center" })).toHaveProp(
      "aria-level",
      1
    );
    expect(screen.getByRole("header", { name: "No alerts in this view." })).toHaveProp(
      "aria-level",
      2
    );
    expect(screen.queryByText("Follow-up Task Schedule")).toBeNull();
    expect(screen.queryByLabelText("Alert task assignee")).toBeNull();
    expect(screen.queryByLabelText("Alert filter active")).toBeNull();
  });

  it("uses the active palette for metrics, scheduling, filters, and cards", () => {
    const palette = {
      page: "#0E141B",
      surface: "#151D27",
      surfaceMuted: "#1A2330",
      surfaceStrong: "#202B39",
      border: "#283545",
      text: "#F4F7FB",
      textMuted: "#C9D4DF",
      textSoft: "#DEE7F0",
      accent: "#78AAFF",
      accentSoft: "#16263A",
      accentText: "#FFFFFF",
      link: "#78AAFF",
      success: "#8FA06E",
      danger: "#E29B9B"
    } as any;
    const styles = createStyles(palette);

    expect(styles.screen.backgroundColor).toBe(palette.page);
    expect(styles.panel).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surfaceMuted,
        borderColor: palette.border
      })
    );
    expect(styles.filterChip.backgroundColor).toBe(palette.surface);
    expect(styles.card.backgroundColor).toBe(palette.surface);
    expect(styles.input).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.border,
        color: palette.text
      })
    );
    expect(styles.title.color).toBe(palette.text);
  });

  it("loads alerts, creates tasks, resolves, and snoozes", async () => {
    const screen = await render(<AlertCenterRoute />);

    await waitFor(() => expect(screen.getByText("Alert Center")).toBeTruthy());
    expect(screen.getByRole("header", { name: "Alert Center" })).toHaveProp(
      "aria-level",
      1
    );
    expect(
      screen.getByRole("header", { name: "Paid product missing Stripe price" })
    ).toHaveProp("aria-level", 2);
    expect(screen.getByText("Paid product missing Stripe price")).toBeTruthy();
    expect(screen.getByText(/Publish is blocked/)).toBeTruthy();
    expect(screen.getByLabelText("Focused alert alert-1")).toBeTruthy();
    expect(screen.getAllByText(/Source product/).length).toBeGreaterThan(0);
    expect(
      screen.getByLabelText("Alert link /home/commercial/products/product-1")
    ).toBeTruthy();
    expect(screen.getByLabelText("Alert link /home/facility/tasks/task-1")).toBeTruthy();
    expect(screen.getByLabelText("Alert link /forum/post?id=thread-sop")).toBeTruthy();
    expect(screen.getByLabelText("Alert link /home/facility/grows/run-1")).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/facility/sop-runs/sop-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /store/living-soil-labs/products/veg-mix-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/personal/courses?courseId=course-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/facility/inventory/input-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Alert link /home/personal/tools/saved-runs?toolRunId=recipe-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/commercial/feed?campaignId=campaign-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Alert link /home/commercial/feed?campaignId=campaign-linked-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/commercial/evidence-runs/trial-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/commercial/evidence-runs/trial-linked-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/commercial/orders?orderId=order-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Alert link /home/alerts?alertId=sensor-alert-1")
    ).toBeTruthy();
    expect(screen.getByLabelText("Alert link /store?q=batch-linked-1")).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Alert link /home/commercial?ai=alerts&alertId=alert-1&sourceType=product"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Alert link /home/facility/ai-ask?preset=alerts&alertId=alert-2&sourceType=task"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Alert link /home/personal/ai?alertId=alert-7&sourceType=product"
      )
    ).toBeTruthy();
    expect(screen.getByLabelText("Alert link /store/living-soil-labs")).toBeTruthy();
    expect(screen.getByText("Finish account setup")).toBeTruthy();
    expect(screen.getByText("Facility training assignment overdue")).toBeTruthy();
    expect(screen.getByLabelText("Alert link /home/personal")).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Alert link /home/facility/sop-runs/training-course-1?lessonId=training-lesson-1&assignmentId=training-assignment-1"
      )
    ).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Alert center quick date In 7 days"));
    await fireEvent.press(
      screen.getByLabelText("Alert center reminder preset 24 hours before")
    );
    await fireEvent.changeText(screen.getByLabelText("Alert task assignee"), "owner-1");
    await fireEvent.press(screen.getAllByLabelText("Create task from alert")[0]);

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Follow up: Paid product missing Stripe price",
            dueAt: addDaysKey(7),
            priority: "critical",
            allDay: true,
            calendarType: "commercial_alert_followup",
            sourceStage: "product_alert_followup",
            sourceType: "alert",
            sourceId: "alert-1",
            linkedAlertId: "alert-1",
            alertSourceType: "product",
            alertSourceId: "product-1",
            linkedProductId: "product-1",
            assignedToUserId: "owner-1",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(screen.getByText("Task created from alert.")).toBeTruthy();

    const createButtons = screen.getAllByLabelText("Create task from alert");
    expect(createButtons).toHaveLength(21);
    await fireEvent.press(createButtons[5]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Product reply from followed brand",
            linkedProductId: "veg-mix-1",
            allDay: true,
            calendarType: "personal_alert_followup",
            sourceStage: "product_alert_followup",
            storefrontSlug: "living-soil-labs",
            linkedStorefrontSlug: "living-soil-labs"
          })
        })
      )
    );
    await fireEvent.press(createButtons[13]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Linked batch alert",
            sourceType: "alert",
            sourceId: "alert-15",
            linkedAlertId: "alert-15",
            alertSourceType: "product_batch",
            alertSourceId: "batch-linked-1",
            allDay: true,
            calendarType: "personal_alert_followup",
            sourceStage: "product_batch_alert_followup",
            linkedProductBatchId: "batch-linked-1",
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await fireEvent.press(createButtons[14]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Follow up: Linked campaign alert",
            sourceType: "alert",
            sourceId: "alert-16",
            linkedAlertId: "alert-16",
            alertSourceType: "feed_campaign",
            alertSourceId: "campaign-linked-1",
            allDay: true,
            calendarType: "commercial_alert_followup",
            sourceStage: "feed_campaign_alert_followup",
            linkedFeedCampaignId: "campaign-linked-1",
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await fireEvent.press(createButtons[15]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Follow up: Linked trial alert",
            sourceType: "alert",
            sourceId: "alert-17",
            linkedAlertId: "alert-17",
            alertSourceType: "product_trial",
            alertSourceId: "trial-linked-1",
            allDay: true,
            calendarType: "commercial_alert_followup",
            sourceStage: "product_trial_alert_followup",
            linkedProductTrialId: "trial-linked-1",
            linkedTrialId: "trial-linked-1",
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await fireEvent.press(createButtons[16]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Lesson question unanswered",
            sourceType: "alert",
            sourceId: "alert-18",
            linkedAlertId: "alert-18",
            alertSourceType: "lesson",
            alertSourceId: "lesson-2",
            allDay: true,
            calendarType: "personal_alert_followup",
            sourceStage: "lesson_alert_followup",
            linkedCourseId: "course-2",
            linkedLessonId: "lesson-2",
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await fireEvent.press(createButtons[17]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Course assignment overdue",
            sourceType: "alert",
            sourceId: "alert-19",
            linkedAlertId: "alert-19",
            alertSourceType: "course_assignment",
            alertSourceId: "assignment-1",
            allDay: true,
            calendarType: "personal_alert_followup",
            sourceStage: "course_assignment_alert_followup",
            linkedCourseId: "course-3",
            linkedLessonId: "lesson-3",
            linkedCourseAssignmentId: "assignment-1",
            priority: "critical",
            status: "open"
          })
        })
      )
    );
    await fireEvent.press(createButtons[18]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Storefront launch check",
            sourceType: "alert",
            sourceId: "alert-20",
            linkedAlertId: "alert-20",
            alertSourceType: "storefront",
            alertSourceId: "living-soil-labs",
            allDay: true,
            calendarType: "personal_alert_followup",
            sourceStage: "storefront_alert_followup",
            linkedStorefrontId: "living-soil-labs",
            storefrontSlug: "living-soil-labs",
            linkedStorefrontSlug: "living-soil-labs"
          })
        })
      )
    );

    await fireEvent.press(screen.getAllByLabelText("Assign alert")[0]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/alerts/alert-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            assignedToUserId: "owner-1",
            assignedAt: expect.any(String)
          })
        })
      )
    );

    await fireEvent.press(screen.getAllByLabelText("Resolve alert")[0]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/alerts/alert-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({ status: "resolved" })
        })
      )
    );

    await fireEvent.press(screen.getAllByLabelText("Snooze alert")[0]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/alerts/alert-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            status: "snoozed",
            snoozedUntil: addDaysKey(7)
          })
        })
      )
    );
  });

  it("uses real notification records when the legacy alert endpoint is unavailable", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/alerts" && options?.method === "GET") {
        return Promise.reject(new Error("Route not found"));
      }
      if (path === "/api/notifications" && options?.method === "GET") {
        return Promise.resolve({
          notifications: [
            {
              id: "notification-1",
              title: "Task assigned",
              body: "Assigned: Verify Facility persistence",
              channel: "in_app",
              read: false,
              data: {
                facilityId: "facility-1",
                taskId: "task-7",
                assignedToUserId: "6a563b7f2fb9f669d2319f8a"
              },
              source: { model: "Task", id: "task-7" },
              createdAt: new Date().toISOString()
            }
          ]
        });
      }
      if (path === "/api/tasks" && options?.method === "POST") {
        return Promise.resolve({ task: { id: "task-created" } });
      }
      if (
        path === "/api/notifications/notification-1/read" &&
        options?.method === "POST"
      ) {
        return Promise.resolve({ success: true });
      }
      return Promise.resolve({});
    });

    const screen = await render(<AlertCenterRoute />);

    await waitFor(() => expect(screen.getByText("Task assigned")).toBeTruthy());
    expect(
      screen.getByText(
        "Showing live notification-backed alerts. Mark Read and Create Task use your saved notification records."
      )
    ).toBeTruthy();
    expect(screen.getByText("Follow-up Task Schedule")).toBeTruthy();
    expect(screen.queryByText("Unable to load alerts.")).toBeNull();
    expect(screen.queryByLabelText("Assign alert")).toBeNull();
    expect(screen.queryByLabelText("Snooze alert")).toBeNull();
    expect(screen.queryByText("Ask AI")).toBeNull();
    expect(screen.queryByText(/Assigned to 6a563b7f2fb9f669d2319f8a/)).toBeNull();
    expect(
      screen.getByText(
        "Review live notification records, mark them read, or create source-linked follow-up tasks."
      )
    ).toBeTruthy();
    expect(screen.getByLabelText("Alert link /home/facility/tasks")).toBeTruthy();
    expect(screen.getByText("Open Tasks")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Create task from alert"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "facility",
            sourceType: "notification",
            sourceId: "notification-1",
            linkedNotificationId: "notification-1",
            notificationSourceType: "task",
            notificationSourceId: "task-7",
            linkedTaskId: "task-7"
          })
        })
      )
    );

    await fireEvent.press(screen.getByLabelText("Mark notification read"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/notifications/notification-1/read",
        { method: "POST" }
      )
    );
    expect(screen.getByText("Notification marked read.")).toBeTruthy();
  });
});
