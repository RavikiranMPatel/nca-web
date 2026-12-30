import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  Download,
  Calendar,
  Flame,
  Snowflake,
  ChevronDown,
  ChevronUp,
  Mail,
  X,
} from "lucide-react";
import api from "../../api/axios";
import {
  fetchPlayerBatchAttendanceReport,
  emailPlayerAttendanceReport,
  type PlayerBatchAttendanceReport,
  type BatchColumn,
  type DayRow,
  type AttendanceEmailRange,
} from "../../api/attendance";

type RangeOption = "this_month" | "last_month" | "custom";
type EmailScope = "this_month" | "last_month" | "both";

// Local Date parts, not toISOString(): toISOString() converts to UTC, and between
// 00:00–05:29 IST that shifts a date back a day — see AdminRevenueDashboard's
// last_month, the reference this copies. Built from local parts so a report
// generated just after midnight in Mysuru still names the right day.
function isoFromLocalParts(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function computeRange(
  option: RangeOption,
  customFrom: string,
  customTo: string,
): { from: string; to: string; label: string } | null {
  const now = new Date();

  if (option === "this_month") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthName = now.toLocaleDateString("en-US", { month: "long" });
    return {
      from: isoFromLocalParts(first),
      to: isoFromLocalParts(now),
      label: `${monthName} ${now.getFullYear()} (month to date)`,
    };
  }

  if (option === "last_month") {
    // Day 0 of the current month is the last day of the previous one — handles
    // year rollover and month length without a lookup table.
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    const monthName = first.toLocaleDateString("en-US", { month: "long" });
    return {
      from: isoFromLocalParts(first),
      to: isoFromLocalParts(last),
      label: `${monthName} ${first.getFullYear()}`,
    };
  }

  if (!customFrom || !customTo) return null;
  return { from: customFrom, to: customTo, label: `${customFrom} to ${customTo}` };
}

function attendanceColor(pct: number): string {
  if (pct >= 90) return "text-green-600";
  if (pct >= 75) return "text-blue-600";
  if (pct >= 50) return "text-amber-600";
  return "text-red-600";
}

// Date-only string, parsed as local midnight rather than left to the browser's
// UTC-midnight default — display formatting only, never used to decide anything,
// so CLAUDE.md's "parsing is safe in IST" applies either way; this just removes
// any doubt.
function formatDayLabel(iso: string): { weekday: string; date: string } {
  const d = new Date(iso + "T00:00:00");
  return {
    weekday: d.toLocaleDateString("en-IN", { weekday: "short" }),
    date: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
  };
}

/** This batch's own session rows, in calendar order — a day another batch met on
 * but this one didn't (NO_SESSION) is not this batch's day at all. */
function daysForBatch(days: DayRow[], batchPublicId: string): DayRow[] {
  return days.filter((d) => d.cellStatus[batchPublicId] !== "NO_SESSION");
}

/** Strips a batch-name prefix shared by every batch in this report (almost
 * always the academy name, e.g. "NCA - Evening Batch" / "NCA - Morning Batch"
 * → "Evening Batch" / "Morning Batch"), so the combined view's column headers
 * stay short. Falls back to the full name wherever stripping would be unsafe. */
function shortBatchLabels(batches: BatchColumn[]): Record<string, string> {
  const names = batches.map((b) => b.batchName);
  let prefix = names[0] ?? "";
  for (const n of names.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < n.length && prefix[i] === n[i]) i++;
    prefix = prefix.slice(0, i);
  }
  const lastSeparator = Math.max(prefix.lastIndexOf(" - "), prefix.lastIndexOf(" "));
  const cleanPrefix = lastSeparator > 0 ? prefix.slice(0, lastSeparator + 3) : "";

  const result: Record<string, string> = {};
  for (const b of batches) {
    const stripped =
      cleanPrefix && b.batchName.startsWith(cleanPrefix)
        ? b.batchName.slice(cleanPrefix.length).trim()
        : b.batchName;
    result[b.batchPublicId] = stripped || b.batchName;
  }
  return result;
}

function BatchCard({
  batch,
  days,
}: {
  batch: BatchColumn;
  days: DayRow[];
}) {
  const [expanded, setExpanded] = useState(false);
  const batchDays = daysForBatch(days, batch.batchPublicId);

  const currentRunLabel =
    batch.currentStreakType === "NONE"
      ? "—"
      : `${batch.currentStreak} day${batch.currentStreak === 1 ? "" : "s"}`;

  return (
    <div className="border border-gray-100 rounded-lg p-3 space-y-3">
      <p className="text-sm font-medium text-gray-800 break-words">
        {batch.batchName}
      </p>

      {/* Explicitly labelled, matching the summary row above — never just
          "18/21 · 85.7%" on its own. */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-gray-50 rounded-lg p-2 text-center">
          <p className="text-[9px] text-gray-400 uppercase tracking-wide">
            Total Classes
          </p>
          <p className="text-sm font-bold text-gray-800">{batch.sessionsHeld}</p>
        </div>
        <div className="bg-gray-50 rounded-lg p-2 text-center">
          <p className="text-[9px] text-gray-400 uppercase tracking-wide">
            Attended
          </p>
          <p className="text-sm font-bold text-green-600">{batch.present}</p>
        </div>
        <div className="bg-gray-50 rounded-lg p-2 text-center">
          <p className="text-[9px] text-gray-400 uppercase tracking-wide">
            Percentage
          </p>
          <p className={`text-sm font-bold ${attendanceColor(batch.percentage)}`}>
            {batch.percentage}%
          </p>
        </div>
      </div>

      {/* Current run is a streak, not a count — kept visually and verbally apart
          from Attended/Absent above so the two can't be misread as the same kind
          of number (see Avyukth bhat M: "Absent 3" for the month vs "1 day" here,
          because the most recent session broke an 8-day present run). */}
      <div className="flex items-center justify-between gap-2 text-xs text-gray-500 border-t border-gray-100 pt-2">
        <span className="flex items-center gap-1.5">
          {batch.currentStreakType === "ABSENT" ? (
            <Snowflake size={12} className="text-red-500 flex-shrink-0" />
          ) : (
            <Flame size={12} className="text-green-500 flex-shrink-0" />
          )}
          <span>
            Current run (most recent, not a count):{" "}
            <strong
              className={
                batch.currentStreakType === "ABSENT"
                  ? "text-red-500"
                  : "text-green-600"
              }
            >
              {currentRunLabel}
              {batch.currentStreakType !== "NONE" &&
                ` ${batch.currentStreakType === "PRESENT" ? "present" : "absent"}`}
            </strong>
          </span>
        </span>
        <span className="whitespace-nowrap">
          Best run: {batch.longestPresentStreak} day
          {batch.longestPresentStreak === 1 ? "" : "s"}
        </span>
      </div>

      {/* Drill-down — collapsed by default so the summary stays clean. */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
      >
        {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        {expanded ? "Hide days" : `Show days (${batchDays.length})`}
      </button>

      {expanded && (
        <div className="space-y-1 pt-1 border-t border-gray-100">
          {batchDays.length === 0 && (
            <p className="text-xs text-gray-400 py-2">No sessions in this period.</p>
          )}
          {batchDays.map((d) => {
            const status = d.cellStatus[batch.batchPublicId];
            const { weekday, date } = formatDayLabel(d.date);
            const isPresent = status === "PRESENT";
            const isOverridden = status === "OVERRIDDEN";
            return (
              <div
                key={d.date}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs ${
                  isPresent || isOverridden ? "bg-green-50" : "bg-red-50"
                }`}
              >
                <span className="text-gray-600">
                  {date} <span className="text-gray-400">({weekday})</span>
                </span>
                <span
                  className={`font-semibold ${
                    isPresent || isOverridden ? "text-green-700" : "text-red-700"
                  }`}
                >
                  {isPresent ? "Present" : isOverridden ? "Present (overridden)" : "Absent"}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** One status chip inside a combined-view row. NO_SESSION renders visibly
 * different from ABSENT — a muted dash, not a red pill — so "blank" (this
 * batch didn't meet that day) can never be misread as "absent" (it met and
 * they weren't there). */
function DayStatusChip({ label, status }: { label: string; status: string }) {
  if (status === "NO_SESSION") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] bg-gray-50 text-gray-300 border border-gray-100">
        {label}: —
      </span>
    );
  }
  const isPresent = status === "PRESENT" || status === "OVERRIDDEN";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${
        isPresent ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
      }`}
    >
      {label}: {status === "OVERRIDDEN" ? "Present*" : isPresent ? "Present" : "Absent"}
    </span>
  );
}

/** For players in more than one batch: one row per date, one chip per batch,
 * so comparing a single day doesn't mean scrolling between separate per-batch
 * lists. Stacked chips (flex-wrap), not a squeezed table, so two+ columns stay
 * readable at phone width instead of shrinking to unreadable text. */
function CombinedDayView({
  batches,
  days,
}: {
  batches: BatchColumn[];
  days: DayRow[];
}) {
  if (batches.length < 2) return null;
  const labels = shortBatchLabels(batches);

  return (
    <div className="border border-gray-100 rounded-lg p-3 space-y-2">
      <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
        Combined — All Batches
      </p>
      {days.length === 0 && (
        <p className="text-xs text-gray-400 py-2">No sessions in this period.</p>
      )}
      <div className="space-y-1.5">
        {days.map((d) => {
          const { weekday, date } = formatDayLabel(d.date);
          return (
            <div
              key={d.date}
              className="flex flex-wrap items-center gap-1.5 py-1.5 border-b border-gray-50 last:border-b-0"
            >
              <span className="text-xs text-gray-600 w-[72px] flex-shrink-0">
                {date} <span className="text-gray-400">({weekday})</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {batches.map((b) => (
                  <DayStatusChip
                    key={b.batchPublicId}
                    label={labels[b.batchPublicId]}
                    status={d.cellStatus[b.batchPublicId] ?? "NO_SESSION"}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MonthSection({
  title,
  loading,
  error,
  report,
}: {
  title: string;
  loading: boolean;
  error: boolean;
  report: PlayerBatchAttendanceReport | null;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
        {report && (
          <span className="text-xs text-gray-400">{report.rangeLabel}</span>
        )}
      </div>

      {loading && (
        <div className="py-6 text-center text-xs text-gray-400">
          Loading attendance…
        </div>
      )}

      {!loading && error && (
        <div className="py-6 text-center text-xs text-red-500">
          Could not load attendance for this period.
        </div>
      )}

      {!loading && !error && report && report.batches.length === 0 && (
        <div className="py-6 text-center text-xs text-gray-400">
          No attendance records in this period.
        </div>
      )}

      {!loading && !error && report && report.batches.length > 0 && (
        <>
          {/* Overall summary — four stats, wraps to 2 cols on narrow screens */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-gray-50 rounded-lg p-2.5 text-center">
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">
                Sessions
              </p>
              <p className="text-base font-bold text-gray-800">
                {report.totalSessions}
              </p>
            </div>
            <div className="bg-gray-50 rounded-lg p-2.5 text-center">
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">
                Present
              </p>
              <p className="text-base font-bold text-green-600">
                {report.totalPresent}
              </p>
            </div>
            <div className="bg-gray-50 rounded-lg p-2.5 text-center">
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">
                Absent
              </p>
              <p className="text-base font-bold text-red-600">
                {report.totalAbsent}
              </p>
            </div>
            <div className="bg-gray-50 rounded-lg p-2.5 text-center">
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">
                Overall
              </p>
              <p
                className={`text-base font-bold ${attendanceColor(report.overallPercentage)}`}
              >
                {report.overallPercentage.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* Per-batch breakdown — a card per batch, never blended into one number.
              A player in both Morning and Evening batches gets one card each, every
              one independently expandable. */}
          <div className="space-y-2 pt-1">
            {report.batches.map((b) => (
              <BatchCard key={b.batchPublicId} batch={b} days={report.days} />
            ))}
          </div>

          {/* Additional view, not a replacement — only shown for multi-batch
              players, and only after their per-batch cards and totals above. */}
          <CombinedDayView batches={report.batches} days={report.days} />
        </>
      )}
    </div>
  );
}

function PlayerAttendanceReportTab() {
  const { playerPublicId } = useParams();
  const role = localStorage.getItem("userRole");
  const isSuperAdmin = role === "ROLE_SUPER_ADMIN";

  // ---- Inline monthly view (default) ----
  const [thisMonth, setThisMonth] = useState<PlayerBatchAttendanceReport | null>(null);
  const [lastMonth, setLastMonth] = useState<PlayerBatchAttendanceReport | null>(null);
  const [loadingThisMonth, setLoadingThisMonth] = useState(true);
  const [loadingLastMonth, setLoadingLastMonth] = useState(true);
  const [errorThisMonth, setErrorThisMonth] = useState(false);
  const [errorLastMonth, setErrorLastMonth] = useState(false);

  // ---- Player email (for the send-report modal) ----
  const [playerEmail, setPlayerEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!playerPublicId) return;

    const thisRange = computeRange("this_month", "", "");
    const lastRange = computeRange("last_month", "", "");

    setLoadingThisMonth(true);
    setErrorThisMonth(false);
    if (thisRange) {
      fetchPlayerBatchAttendanceReport(
        playerPublicId,
        thisRange.from,
        thisRange.to,
        thisRange.label,
      )
        .then(setThisMonth)
        .catch(() => setErrorThisMonth(true))
        .finally(() => setLoadingThisMonth(false));
    }

    setLoadingLastMonth(true);
    setErrorLastMonth(false);
    if (lastRange) {
      fetchPlayerBatchAttendanceReport(
        playerPublicId,
        lastRange.from,
        lastRange.to,
        lastRange.label,
      )
        .then(setLastMonth)
        .catch(() => setErrorLastMonth(true))
        .finally(() => setLoadingLastMonth(false));
    }
  }, [playerPublicId]);

  useEffect(() => {
    if (!playerPublicId || !isSuperAdmin) return;
    api
      .get(`/admin/players/${playerPublicId}`)
      .then((res) => setPlayerEmail(res.data.email ?? null))
      .catch(() => setPlayerEmail(null));
  }, [playerPublicId, isSuperAdmin]);

  // ---- PDF export (secondary action, range picker) ----
  const [option, setOption] = useState<RangeOption>("this_month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [downloading, setDownloading] = useState(false);

  const range = computeRange(option, customFrom, customTo);

  const handleDownload = async () => {
    if (!playerPublicId || !range) return;
    if (range.from > range.to) {
      toast.error("Start date must not be after end date");
      return;
    }
    setDownloading(true);
    try {
      const res = await api.get(
        `/admin/players/${playerPublicId}/attendance/report/range.pdf`,
        {
          params: { start: range.from, end: range.to, rangeLabel: range.label },
          responseType: "blob",
        },
      );
      const url = URL.createObjectURL(
        new Blob([res.data], { type: "application/pdf" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-${playerPublicId}-${range.from}-to-${range.to}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Report downloaded");
    } catch {
      toast.error("Failed to generate attendance report");
    } finally {
      setDownloading(false);
    }
  };

  // ---- Email the attendance report ----
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailScope, setEmailScope] = useState<EmailScope>("this_month");
  const [emailAddress, setEmailAddress] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  const openEmailModal = () => {
    setEmailAddress(playerEmail ?? "");
    setEmailScope("this_month");
    setShowEmailModal(true);
  };

  const handleSendEmail = async () => {
    if (!playerPublicId) return;
    const thisRange = computeRange("this_month", "", "");
    const lastRange = computeRange("last_month", "", "");
    if (!thisRange || !lastRange) return;

    const ranges: AttendanceEmailRange[] = [];
    if (emailScope === "this_month" || emailScope === "both") {
      ranges.push({ start: thisRange.from, end: thisRange.to, rangeLabel: thisRange.label });
    }
    if (emailScope === "last_month" || emailScope === "both") {
      ranges.push({ start: lastRange.from, end: lastRange.to, rangeLabel: lastRange.label });
    }

    setSendingEmail(true);
    try {
      const res = await emailPlayerAttendanceReport(playerPublicId, ranges, emailAddress);
      toast.success(`Attendance report sent to ${res.sentTo}`);
      setShowEmailModal(false);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "Failed to send attendance report",
      );
    } finally {
      setSendingEmail(false);
    }
  };

  const emailChanged =
    emailAddress.trim() !== "" && emailAddress.trim() !== (playerEmail ?? "").trim();

  return (
    <div className="space-y-4">
      <MonthSection
        title="This Month"
        loading={loadingThisMonth}
        error={errorThisMonth}
        report={thisMonth}
      />
      <MonthSection
        title="Last Month"
        loading={loadingLastMonth}
        error={errorLastMonth}
        report={lastMonth}
      />

      {/* ---- PDF export: secondary action, any custom range ---- */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Calendar size={16} className="text-blue-600 flex-shrink-0" />
          <p className="text-sm font-semibold text-gray-800">
            Export as PDF
          </p>
        </div>
        <p className="text-xs text-gray-500">
          One PDF for this player, with a separate section for each batch they
          have attendance in during the chosen range — not one blended
          percentage.
        </p>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ["this_month", "This Month"],
              ["last_month", "Last Month"],
              ["custom", "Custom Range"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setOption(value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                option === value
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {option === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-3 py-2 rounded-lg border border-gray-200 text-sm flex-1 min-w-[140px]"
            />
            <span className="text-xs text-gray-400">to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-3 py-2 rounded-lg border border-gray-200 text-sm flex-1 min-w-[140px]"
            />
          </div>
        )}

        {range && (
          <p className="text-xs text-gray-400">
            Range: {range.label}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            disabled={!range || downloading}
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-40"
          >
            <Download size={15} />
            {downloading ? "Generating..." : "Download PDF"}
          </button>

          {isSuperAdmin && (
            <button
              onClick={openEmailModal}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 border border-blue-600 text-blue-600 hover:bg-blue-50 rounded-lg text-sm font-medium transition"
            >
              <Mail size={15} />
              Email Report
            </button>
          )}
        </div>
      </div>

      {/* ── EMAIL ATTENDANCE REPORT MODAL ── */}
      {showEmailModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <Mail size={15} className="text-blue-600" />
                </div>
                <h3 className="font-semibold text-gray-900">
                  Email Attendance Report
                </h3>
              </div>
              <button
                onClick={() => setShowEmailModal(false)}
                className="text-gray-400 hover:text-gray-600 transition p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase mb-1 block">
                  Range
                </label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["this_month", "This Month"],
                      ["last_month", "Last Month"],
                      ["both", "Both"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      onClick={() => setEmailScope(value)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                        emailScope === value
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase mb-1 block">
                  Send to
                </label>
                <input
                  type="email"
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
                />
                {emailChanged && (
                  <p className="text-xs text-amber-600 mt-1.5">
                    This is different from the email on file — sending will
                    save it to the player's record.
                  </p>
                )}
              </div>

              <p className="text-xs text-gray-400">
                This cannot be recalled once sent.
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setShowEmailModal(false)}
                  disabled={sendingEmail}
                  className="flex-1 py-2.5 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendEmail}
                  disabled={sendingEmail || !emailAddress.trim()}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {sendingEmail ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Mail size={14} />
                  )}
                  {sendingEmail ? "Sending..." : "Send Report"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PlayerAttendanceReportTab;
