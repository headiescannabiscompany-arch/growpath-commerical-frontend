export type FacilityReport = {
  facilityId: string;
  viewerAccess?: { canPrepareMarylandCsv: boolean };
  tasks: {
    total: number;
    open: number;
    overdue: number;
    completedLast7d: number;
  };
  compliance: {
    totalLogs: number;
    missedLast7d: number | null;
    byType: Record<string, number>;
  };
  automation: {
    policiesEnabled: number;
    triggersLast7d: number;
  };
  team: {
    totalMembers: number;
    byRole: Record<string, number>;
  };
};
