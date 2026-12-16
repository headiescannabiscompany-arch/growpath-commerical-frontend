import React from "react";
import { render } from "@testing-library/react-native";

import FacilityAuditLogDetailRoute, {
  createFacilityAuditDetailStyles
} from "@/app/home/facility/audit-logs/[id]";
import FacilityAuditLogEntityRoute, {
  createFacilityAuditEntityStyles
} from "@/app/home/facility/audit-logs/[entity]/[entityId]";
import FacilityAuditLogsIndexRoute from "@/features/facility/routes/FacilityAuditLogsIndexRoute";
import FacilityComplianceAiDashboardRoute, {
  createComplianceAiDashboardStyles
} from "@/app/home/facility/compliance/ai4.dashboard";
import FacilityComplianceReportDetailRoute, {
  createComplianceReportDetailStyles
} from "@/app/home/facility/compliance/report-detail";
import { getThemePalette } from "@/theme/appTheme";

const mockUseAuditLogs = jest.fn();
const mockUseFacilityReport = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Link: ({ children, href }: any) =>
      React.createElement(
        Text,
        { accessibilityLabel: `link-${JSON.stringify(href)}` },
        children
      ),
    useLocalSearchParams: () => mockParams
  };
});

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return {
    ScreenBoundary: ({ children, showBack, backFallbackHref, title }: any) =>
      React.createElement(
        View,
        { accessibilityLabel: `screen-${title}` },
        showBack
          ? React.createElement(Text, null, `Shared Back ${backFallbackHref}`)
          : null,
        children
      )
  };
});

jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: "facility-1" })
}));

jest.mock("@/features/facility/useFacilityAuditRead", () => ({
  ...jest.requireActual("@/features/facility/useFacilityAuditRead"),
  useFacilityAuditRead: (...args: any[]) => {
    const result = mockUseAuditLogs(...args);
    return {
      selectedId: "facility-1",
      hasLoaded: !result.isLoading && !result.error,
      ...result
    };
  }
}));

jest.mock("@/hooks/useFacilityReport", () => ({
  useFacilityReport: (...args: any[]) => mockUseFacilityReport(...args)
}));

describe("facility audit and compliance nested back behavior", () => {
  it("uses the active Night palette for audit detail cards and raw evidence", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createFacilityAuditDetailStyles(palette);

    expect(styles.h1.color).toBe(palette.text);
    expect(styles.summaryCard.backgroundColor).toBe(palette.card);
    expect(styles.eventTitle.color).toBe(palette.text);
    expect(styles.card.backgroundColor).toBe(palette.surface);
    expect(styles.json.color).toBe(palette.text);
    expect(styles.status.color).toBe(palette.text);
  });

  it("uses the active Night palette for entity audit history", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createFacilityAuditEntityStyles(palette);

    expect(styles.list.backgroundColor).toBe(palette.page);
    expect(styles.h1.color).toBe(palette.text);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.title.color).toBe(palette.text);
    expect(styles.sub.color).toBe(palette.textMuted);
    expect(styles.link.color).toBe(palette.link);
  });

  beforeEach(() => {
    mockParams = {};
    mockUseAuditLogs.mockReset();
    mockUseFacilityReport.mockReset();
    mockUseAuditLogs.mockReturnValue({
      logs: [
        {
          id: "audit-1",
          action: "Room update",
          details: "Flower Room 1 changed",
          entity: "room",
          entityId: "room-1",
          timestamp: "2026-07-22T19:00:00.000Z",
          userName: "Facility Owner",
          role: "OWNER"
        }
      ],
      isLoading: false,
      error: null
    });
    mockUseFacilityReport.mockReturnValue({
      data: { status: "ready", deviations: [] },
      isLoading: false,
      error: null
    });
  });

  it("uses the shared back fallback on audit log detail", async () => {
    mockParams = { id: "audit-1" };

    const screen = await render(<FacilityAuditLogDetailRoute />);

    expect(screen.getByText("Shared Back /home/facility/audit-logs")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Audit Log Detail" })).toBeTruthy();
    expect(screen.getByText("Room Update")).toBeTruthy();
    expect(screen.getByText("Flower Room 1 changed")).toBeTruthy();
    expect(screen.getByText("Facility Owner")).toBeTruthy();
    expect(screen.getByText("Owner")).toBeTruthy();
    expect(screen.getByText("Immutable audit record")).toBeTruthy();
    expect(screen.queryByText("id: audit-1")).toBeNull();
    expect(screen.getByText("View all for this entity")).toBeTruthy();
  });

  it("uses the shared back fallback on audit entity detail", async () => {
    mockParams = { entity: "room", entityId: "room-1" };

    const screen = await render(<FacilityAuditLogEntityRoute />);

    expect(screen.getByText("Shared Back /home/facility/audit-logs")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Audit Logs for Entity" })).toBeTruthy();
    expect(screen.getByText("Room Update")).toBeTruthy();
    expect(screen.getByText("Room history")).toBeTruthy();
    expect(screen.queryByText("entityId: room-1")).toBeNull();
  });

  it("summarizes the primary audit list without raw JSON or identifier arrays", async () => {
    mockUseAuditLogs.mockReturnValue({
      logs: [
        {
          id: "audit-reorder",
          action: "ROOMS_REORDERED",
          details: JSON.stringify({
            roomIds: [
              "6a563c662fb9f669d231a012",
              "6a563c652fb9f669d231a004",
              "6a563c642fb9f669d2319ff6"
            ]
          }),
          timestamp: "2026-07-22T19:00:00.000Z"
        },
        {
          id: "audit-task",
          action: "TASK_CREATED",
          details: JSON.stringify({ title: "QA room check", status: "OPEN" })
        }
      ],
      isLoading: false,
      isRefreshing: false,
      error: null,
      refetch: jest.fn()
    });

    const screen = await render(<FacilityAuditLogsIndexRoute />);

    expect(screen.getAllByText("Shared Back /home/facility/dashboard")).toHaveLength(1);
    expect(screen.getByRole("header", { name: "Audit Logs" }).props["aria-level"]).toBe(
      1
    );
    expect(screen.getByText("Rooms Reordered")).toBeTruthy();
    expect(screen.getByText("3 rooms reordered.")).toBeTruthy();
    expect(screen.getByText("QA room check | Status: Open")).toBeTruthy();
    expect(screen.queryByText(/roomIds/)).toBeNull();
    expect(screen.queryByText(/6a563c662fb9f669d231a012/)).toBeNull();
    expect(screen.getAllByText("Open Detail")).toHaveLength(2);
  });

  it("keeps the Audit Logs page heading while the list loads", async () => {
    mockUseAuditLogs.mockReturnValue({
      logs: [],
      isLoading: true,
      isRefreshing: false,
      error: null,
      refetch: jest.fn()
    });

    const screen = await render(<FacilityAuditLogsIndexRoute />);

    expect(screen.getAllByText("Shared Back /home/facility/dashboard")).toHaveLength(1);
    expect(screen.getByRole("header", { name: "Audit Logs" }).props["aria-level"]).toBe(
      1
    );
    expect(screen.getByText("Loading audit logs...")).toBeTruthy();
  });

  it("uses the shared back fallback on compliance report detail", async () => {
    mockParams = { id: "latest" };
    mockUseFacilityReport.mockReturnValue({
      data: {
        generatedAt: "2026-08-01T04:19:11.503Z",
        tasks: { total: 1, open: 0, overdue: 0, completedLast7d: 0 },
        compliance: { totalLogs: 0, missedLast7d: null, byType: {} },
        automation: { policiesEnabled: 0, triggersLast7d: 0 },
        team: { totalMembers: 4, byRole: { OWNER: 1, VIEWER: 1 } }
      },
      isLoading: false,
      error: null
    });

    const screen = await render(<FacilityComplianceReportDetailRoute />);

    expect(screen.getByText("Shared Back /home/facility/compliance")).toBeTruthy();
    expect(
      screen.getByRole("header", { name: "Compliance Report Detail" }).props["aria-level"]
    ).toBe(1);
    expect(screen.getByText("Report reference: latest")).toBeTruthy();
    expect(screen.getByText("Tasks")).toBeTruthy();
    expect(screen.getByText("Compliance records")).toBeTruthy();
    expect(screen.getByText(/Missed in 7 days Unknown/)).toBeTruthy();
    expect(screen.getByText("No compliance log types recorded.")).toBeTruthy();
    expect(screen.getByText("Automation")).toBeTruthy();
    expect(screen.getByText("Team")).toBeTruthy();
    expect(screen.queryByText(/"facilityId"/)).toBeNull();
  });

  it("uses the active Night palette for compliance report detail", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createComplianceReportDetailStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.h1.color).toBe(palette.text);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.cardTitle.color).toBe(palette.text);
    expect(styles.detail.color).toBe(palette.textMuted);
    expect(styles.error.color).toBe(palette.danger);
  });

  it("uses the shared back fallback on compliance AI dashboard drill-in", async () => {
    mockUseFacilityReport.mockReturnValue({
      data: {
        status: "ready",
        generatedAt: "2026-08-01T04:09:02.866Z",
        tasks: { total: 1, open: 0, overdue: 0, completedLast7d: 0 },
        compliance: { totalLogs: 0, missedLast7d: null, byType: {} },
        automation: { policiesEnabled: 0, triggersLast7d: 0 },
        team: { totalMembers: 4, byRole: { OWNER: 1, VIEWER: 1 } }
      },
      isLoading: false,
      error: null
    });
    const screen = await render(<FacilityComplianceAiDashboardRoute />);

    expect(screen.getByText("Shared Back /home/facility/compliance")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Compliance AI Dashboard" })).toBeTruthy();
    expect(screen.getByText("Report status")).toBeTruthy();
    expect(screen.getByText("Tasks")).toBeTruthy();
    expect(screen.getByText("Compliance records")).toBeTruthy();
    expect(screen.getByText("Automation")).toBeTruthy();
    expect(screen.getByText("Team")).toBeTruthy();
    expect(screen.getByText("Unknown")).toBeTruthy();
    expect(screen.queryByText(/"status": "ready"/)).toBeNull();
  });

  it("uses the active Night palette for compliance dashboard cards", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createComplianceAiDashboardStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.h1.color).toBe(palette.text);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.metricValue.color).toBe(palette.text);
    expect(styles.metricLabel.color).toBe(palette.textMuted);
    expect(styles.error.color).toBe(palette.danger);
  });

  it("keeps the shared back fallback while the compliance AI dashboard loads", async () => {
    mockUseFacilityReport.mockReturnValue({
      data: null,
      isLoading: true,
      error: null
    });

    const screen = await render(<FacilityComplianceAiDashboardRoute />);

    expect(screen.getByText("Shared Back /home/facility/compliance")).toBeTruthy();
    expect(screen.getByText("Loading AI dashboard...")).toBeTruthy();
  });
});
