import api from "./axios";

export type AttendanceStatus = "PRESENT" | "ABSENT";

export type BulkAttendanceItem = {
  playerId: string;
  status: AttendanceStatus;
};

export type BulkAttendanceRequest = {
  date: string; // yyyy-mm-dd
  batchId: string; // ← Changed from "batch" to "batchId" (UUID)
  records: BulkAttendanceItem[];
};

export function submitBulkAttendance(payload: {
  date: string;
  batchId: string; // ← Changed from "batch" to "batchId"
  records: { playerId: string; status: "PRESENT" | "ABSENT" }[];
}) {
  const { date, batchId, records } = payload; // ← Changed from "batch" to "batchId"

  return api.post(
    "/admin/attendance/bulk",
    { records }, // ✅ BODY
    {
      params: {
        date, // ✅ QUERY PARAM
        batchId, // ✅ QUERY PARAM (was "batch")
      },
    },
  );
}

export function overrideAttendance(params: {
  attendanceRecordId: string; // ← Fixed: was "recordId", should be "attendanceRecordId"
  newStatus: "PRESENT" | "ABSENT";
  reason: string;
}) {
  return api.post("/admin/attendance/override", params);
}

export type PlayerAttendanceSummary = {
  displayName: string;
  totalDays: number;
  present: number;
  absent: number;
  attendancePercentage: number;
};

export const fetchPlayerAttendanceSummary = async (playerId: string) => {
  const res = await api.get(`/admin/players/${playerId}/attendance/summary`);
  return res.data;
};

// Mirrors backend PlayerBatchAttendanceReportDTO — one player, one date range,
// sectioned by batch rather than blended into one average.
export type BatchColumn = {
  batchPublicId: string;
  batchName: string;
  sessionsHeld: number;
  present: number;
  absent: number;
  percentage: number;
  currentStreak: number;
  currentStreakType: "PRESENT" | "ABSENT" | "NONE";
  longestPresentStreak: number;
};

export type DayRow = {
  date: string;
  cellStatus: Record<string, "PRESENT" | "ABSENT" | "OVERRIDDEN" | "NO_SESSION">;
};

export type PlayerBatchAttendanceReport = {
  playerPublicId: string;
  displayName: string;
  excludeFromAttendance: boolean;
  rangeStart: string;
  rangeEnd: string;
  rangeLabel: string;
  totalDistinctDays: number;
  totalSessions: number;
  totalPresent: number;
  totalAbsent: number;
  overallPercentage: number;
  batches: BatchColumn[];
  days: DayRow[];
};

export async function fetchPlayerBatchAttendanceReport(
  playerPublicId: string,
  start: string,
  end: string,
  rangeLabel: string,
): Promise<PlayerBatchAttendanceReport> {
  const res = await api.get(
    `/admin/players/${playerPublicId}/attendance/report/range`,
    { params: { start, end, rangeLabel } },
  );
  return res.data;
}

export type AttendanceEmailRange = {
  start: string;
  end: string;
  rangeLabel: string;
};

/**
 * Emails the attendance report for one or more ranges (This Month, Last Month,
 * or both) to recipientEmail, or the parent address on file when omitted.
 * SUPER_ADMIN only — the backend refuses anyone else with a 403.
 */
export async function emailPlayerAttendanceReport(
  playerPublicId: string,
  ranges: AttendanceEmailRange[],
  recipientEmail?: string,
): Promise<{ message: string; sentTo: string }> {
  const res = await api.post(
    `/admin/players/${playerPublicId}/attendance/report/email`,
    { recipientEmail: recipientEmail || undefined, ranges },
  );
  return res.data;
}

export type GroupedDay<T> = {
  date: string;
  sessions: T[];
};

export function groupByDate<T extends { date: string }>(
  records: T[],
): GroupedDay<T>[] {
  const map: Record<string, T[]> = {};

  records.forEach((r) => {
    if (!map[r.date]) map[r.date] = [];
    map[r.date].push(r);
  });

  return Object.entries(map).map(([date, sessions]) => ({
    date,
    sessions,
  }));
}
