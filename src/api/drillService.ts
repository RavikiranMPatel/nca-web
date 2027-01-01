/**
 * DRILL SERVICE - Drill library + practice/nets assessment records
 *
 * Endpoints:
 * GET    /api/admin/drills/library                              - Drill catalog
 * GET    /api/admin/drills/records                               - Existing records for one batch/drill/date/session
 * POST   /api/admin/drills/bulk                                  - Batch-wise upsert (fast path)
 * GET    /api/admin/players/{playerPublicId}/drills               - Timeline for the Drills tab
 * POST   /api/admin/players/{playerPublicId}/drills               - Individual entry (upsert)
 * DELETE /api/admin/players/{playerPublicId}/drills/{recordPublicId} - Remove a wrong entry
 * GET    /api/admin/players/{playerPublicId}/drills/weekly-report     - Weekly comparison report
 * GET    /api/admin/players/{playerPublicId}/drills/compare             - Compare any two weeks
 * POST   /api/admin/players/{playerPublicId}/drills/weekly-report/email-report - Email the weekly report (SUPER_ADMIN, manual)
 */

import api from "./axios";

// ==================== TYPES ====================

export type DrillCategory = "BATTING" | "BOWLING_FAST" | "BOWLING_SPIN" | "FIELDING";
export type DrillSessionType = "PRACTICE" | "NETS";
export type DrillAssessment = "IMPROVED" | "IMPROVING" | "NOT_IMPROVING";

export interface DrillLibraryItem {
  publicId: string;
  category: DrillCategory;
  name: string;
  displayOrder: number;
}

export interface DrillRecordViewItem {
  playerId: string;
  drillRecordId: string;
  assessment: DrillAssessment;
  comment?: string;
}

export interface DrillRecordResponse {
  publicId: string;
  playerPublicId: string;
  playerName: string;
  batchId?: string;
  drillPublicId: string;
  drillName: string;
  category: DrillCategory;
  trainingDate: string;
  sessionType: DrillSessionType;
  assessment: DrillAssessment;
  comment?: string;
}

export interface DrillRecordRequest {
  drillPublicId: string;
  trainingDate: string;
  sessionType: DrillSessionType;
  assessment: DrillAssessment;
  comment?: string;
}

export interface BulkDrillRecordItem {
  playerId: string;
  assessment: DrillAssessment;
  comment?: string;
}

export interface DrillWeekRow {
  drillPublicId: string;
  drillName: string;
  category: DrillCategory;
  practiceAssessment?: DrillAssessment;
  practiceComment?: string;
  netsAssessment?: DrillAssessment;
  netsComment?: string;
  disagreement: boolean;
}

export interface CategoryWeekSummary {
  category: DrillCategory;
  drills: DrillWeekRow[];
}

export interface WeekOverWeekChange {
  drillsPractisedDelta: number;
  practiceRecordsDelta: number;
  netsRecordsDelta: number;
  newlyImproving: string[];
  newlyNotImproving: string[];
}

export interface WeeklyDrillReport {
  playerPublicId: string;
  playerName: string;
  weekStart: string;
  weekEnd: string;
  hasData: boolean;
  hasPreviousWeek: boolean;
  categories: CategoryWeekSummary[];
  disagreements: DrillWeekRow[];
  improvingDrills: string[];
  notImprovingDrills: string[];
  weekOverWeek?: WeekOverWeekChange;
}

/** Which way a drill's combined status moved between the earlier and later of the two
 * compared weeks — chronological, regardless of which picker each week came from.
 * ONLY_IN_WEEK_A/ONLY_IN_WEEK_B is the graceful-degradation case for a drill recorded
 * in only one of the two selected weeks. */
export type DrillMovement = "IMPROVED" | "REGRESSED" | "UNCHANGED" | "ONLY_IN_WEEK_A" | "ONLY_IN_WEEK_B";

export interface DrillCompareRow {
  drillPublicId: string;
  drillName: string;
  category: DrillCategory;
  weekACombined?: DrillAssessment;
  weekBCombined?: DrillAssessment;
  movement: DrillMovement;
}

export interface DrillWeekCompare {
  playerPublicId: string;
  playerName: string;
  weekAStart: string;
  weekAEnd: string;
  weekAHasData: boolean;
  weekBStart: string;
  weekBEnd: string;
  weekBHasData: boolean;
  weekADisagreements: DrillWeekRow[];
  weekBDisagreements: DrillWeekRow[];
  drills: DrillCompareRow[];
  change: WeekOverWeekChange;
}

// ==================== SERVICE ====================

export const drillService = {
  getLibrary: async (): Promise<DrillLibraryItem[]> => {
    const response = await api.get("/admin/drills/library");
    return response.data;
  },

  getBatchRecords: async (
    batchId: string,
    drillPublicId: string,
    date: string,
    sessionType: DrillSessionType,
  ): Promise<DrillRecordViewItem[]> => {
    const response = await api.get("/admin/drills/records", {
      params: { batchId, drillPublicId, date, sessionType },
    });
    return response.data;
  },

  submitBulk: async (
    batchId: string,
    drillPublicId: string,
    date: string,
    sessionType: DrillSessionType,
    records: BulkDrillRecordItem[],
  ): Promise<void> => {
    await api.post(
      "/admin/drills/bulk",
      { records },
      { params: { batchId, drillPublicId, date, sessionType } },
    );
  },

  getForPlayer: async (playerPublicId: string): Promise<DrillRecordResponse[]> => {
    const response = await api.get(`/admin/players/${playerPublicId}/drills`);
    return response.data;
  },

  recordIndividual: async (
    playerPublicId: string,
    data: DrillRecordRequest,
  ): Promise<DrillRecordResponse> => {
    const response = await api.post(`/admin/players/${playerPublicId}/drills`, data);
    return response.data;
  },

  deleteRecord: async (playerPublicId: string, recordPublicId: string): Promise<void> => {
    await api.delete(`/admin/players/${playerPublicId}/drills/${recordPublicId}`);
  },

  getWeeklyReport: async (playerPublicId: string, weekOf?: string): Promise<WeeklyDrillReport> => {
    const response = await api.get(`/admin/players/${playerPublicId}/drills/weekly-report`, {
      params: weekOf ? { weekOf } : undefined,
    });
    return response.data;
  },

  compareWeeks: async (
    playerPublicId: string,
    weekA: string,
    weekB: string,
  ): Promise<DrillWeekCompare> => {
    const response = await api.get(`/admin/players/${playerPublicId}/drills/compare`, {
      params: { weekA, weekB },
    });
    return response.data;
  },

  emailWeeklyReport: async (
    playerPublicId: string,
    recipientEmail?: string,
    weekOf?: string,
  ): Promise<{ message: string; sentTo: string }> => {
    const response = await api.post(
      `/admin/players/${playerPublicId}/drills/weekly-report/email-report`,
      { recipientEmail: recipientEmail || undefined, weekOf: weekOf || undefined },
    );
    return response.data;
  },
};

export const CATEGORY_LABELS: Record<DrillCategory, string> = {
  BATTING: "Batting",
  BOWLING_FAST: "Fast Bowling",
  BOWLING_SPIN: "Spin Bowling",
  FIELDING: "Fielding",
};

export const ASSESSMENT_LABELS: Record<DrillAssessment, string> = {
  IMPROVED: "Improved",
  IMPROVING: "Improving",
  NOT_IMPROVING: "Not Improving",
};

export const ASSESSMENT_STYLES: Record<DrillAssessment, { bg: string; text: string }> = {
  IMPROVED: { bg: "bg-emerald-100", text: "text-emerald-700" },
  IMPROVING: { bg: "bg-amber-100", text: "text-amber-700" },
  NOT_IMPROVING: { bg: "bg-red-100", text: "text-red-700" },
};

export default drillService;
