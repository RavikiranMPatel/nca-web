import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { ChevronLeft, ChevronRight, AlertTriangle, TrendingUp, TrendingDown, Mail, X } from "lucide-react";
import api from "../../api/axios";
import {
  drillService,
  CATEGORY_LABELS,
  ASSESSMENT_LABELS,
  ASSESSMENT_STYLES,
  type WeeklyDrillReport,
  type DrillWeekRow,
  type DrillCategory,
} from "../../api/drillService";

type Props = {
  playerPublicId: string;
};

const CATEGORIES: DrillCategory[] = ["BATTING", "BOWLING_FAST", "BOWLING_SPIN", "FIELDING"];

function todayLocalISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDaysISO(iso: string, days: number): string {
  // Sliced construction, never toISOString — see CLAUDE.md date-boundary rule.
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatRange(startIso: string, endIso: string): string {
  const start = new Date(startIso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  const end = new Date(endIso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  return `${start} – ${end}`;
}

export function AssessmentChip({ assessment }: { assessment?: string }) {
  if (!assessment) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-400 border border-dashed border-slate-300">
        Not done
      </span>
    );
  }
  const style = ASSESSMENT_STYLES[assessment as keyof typeof ASSESSMENT_STYLES];
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${style.bg} ${style.text}`}>
      {ASSESSMENT_LABELS[assessment as keyof typeof ASSESSMENT_LABELS]}
    </span>
  );
}

export function DrillRow({ row, highlightGap = false }: { row: DrillWeekRow; highlightGap?: boolean }) {
  return (
    <div
      className={`rounded-lg border p-2.5 ${
        highlightGap ? "bg-amber-50 border-amber-300" : "bg-white border-gray-200"
      }`}
    >
      <p className="text-sm font-semibold text-gray-900 truncate mb-1.5">{row.drillName}</p>
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <span className="text-gray-500">Practice:</span>
        <AssessmentChip assessment={row.practiceAssessment} />
        <span className="text-gray-300">·</span>
        <span className="text-gray-500">Nets:</span>
        <AssessmentChip assessment={row.netsAssessment} />
      </div>
    </div>
  );
}

function DrillWeeklyReport({ playerPublicId }: Props) {
  const [weekOf, setWeekOf] = useState(todayLocalISO());
  const [report, setReport] = useState<WeeklyDrillReport | null>(null);
  const [loading, setLoading] = useState(true);

  const role = localStorage.getItem("userRole");
  const isSuperAdmin = role === "ROLE_SUPER_ADMIN";

  const [playerEmail, setPlayerEmail] = useState<string | null>(null);
  const [showEmailConfirm, setShowEmailConfirm] = useState(false);
  const [emailReportAddress, setEmailReportAddress] = useState("");
  const [emailWeekOf, setEmailWeekOf] = useState("");
  const [sendingEmailReport, setSendingEmailReport] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    drillService
      .getWeeklyReport(playerPublicId, weekOf)
      .then(setReport)
      .catch(() => toast.error("Failed to load weekly report"))
      .finally(() => setLoading(false));
  }, [playerPublicId, weekOf]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!playerPublicId || !isSuperAdmin) return;
    api
      .get(`/admin/players/${playerPublicId}`)
      .then((res) => setPlayerEmail(res.data.email ?? null))
      .catch(() => setPlayerEmail(null));
  }, [playerPublicId, isSuperAdmin]);

  const emailReportAddressChanged =
    emailReportAddress.trim() !== "" &&
    emailReportAddress.trim() !== (playerEmail ?? "").trim();

  const handleSendEmailReport = async () => {
    if (!playerPublicId) return;
    setSendingEmailReport(true);
    try {
      const res = await drillService.emailWeeklyReport(playerPublicId, emailReportAddress, emailWeekOf);
      toast.success(`Weekly drills report sent to ${res.sentTo}`);
      setShowEmailConfirm(false);
      if (emailReportAddressChanged) setPlayerEmail(res.sentTo);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to send weekly drills report");
    } finally {
      setSendingEmailReport(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Week navigator */}
      <div className="flex items-center justify-between bg-white rounded-xl border border-gray-200 px-2 py-1.5">
        <button
          onClick={() => setWeekOf((w) => addDaysISO(w, -7))}
          className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-gray-100 flex-shrink-0"
          aria-label="Previous week"
        >
          <ChevronLeft size={18} />
        </button>
        <p className="text-sm font-semibold text-gray-800 text-center px-1">
          {report ? formatRange(report.weekStart, report.weekEnd) : "…"}
        </p>
        <button
          onClick={() => setWeekOf((w) => addDaysISO(w, 7))}
          className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-gray-100 flex-shrink-0"
          aria-label="Next week"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {isSuperAdmin && report?.hasData && (
        <button
          onClick={() => {
            setEmailReportAddress(playerEmail ?? "");
            setEmailWeekOf(report.weekStart);
            setShowEmailConfirm(true);
          }}
          title="Email this week's drill report to the parent"
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium text-sm hover:bg-gray-50 transition"
        >
          <Mail size={15} /> Email Report
        </button>
      )}

      {loading ? (
        <div className="text-center py-10">
          <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs text-gray-500">Loading…</p>
        </div>
      ) : !report || !report.hasData ? (
        <div className="text-center py-10 bg-white rounded-xl border border-gray-200">
          <p className="text-sm text-gray-500">No drills recorded this week.</p>
        </div>
      ) : (
        <>
          {/* ── TRANSFER GAPS — the single most useful output, shown first ── */}
          <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={16} className="text-amber-600 flex-shrink-0" />
              <h3 className="text-sm font-bold text-amber-900">Practice vs Nets — Transfer Gaps</h3>
            </div>
            {report.disagreements.length === 0 ? (
              <p className="text-xs text-amber-800">
                No gaps this week — every drill done in both settings matched.
              </p>
            ) : (
              <div className="space-y-2">
                {report.disagreements.map((row) => (
                  <DrillRow key={row.drillPublicId} row={row} highlightGap />
                ))}
              </div>
            )}
          </div>

          {/* ── Needs attention ── */}
          {report.notImprovingDrills.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3">
              <h3 className="text-sm font-bold text-red-900 mb-1.5">Needs Attention</h3>
              <div className="flex flex-wrap gap-1.5">
                {report.notImprovingDrills.map((name) => (
                  <span
                    key={name}
                    className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* ── Week over week ── */}
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <h3 className="text-sm font-bold text-gray-900 mb-2">Change vs Previous Week</h3>
            {!report.hasPreviousWeek ? (
              <p className="text-xs text-gray-500">
                This is the first week with data for this player — nothing to compare against yet.
              </p>
            ) : (
              report.weekOverWeek && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-lg font-bold text-gray-900">
                        {report.weekOverWeek.drillsPractisedDelta > 0 ? "+" : ""}
                        {report.weekOverWeek.drillsPractisedDelta}
                      </p>
                      <p className="text-[10px] text-gray-500 uppercase">Drills</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-gray-900">
                        {report.weekOverWeek.practiceRecordsDelta > 0 ? "+" : ""}
                        {report.weekOverWeek.practiceRecordsDelta}
                      </p>
                      <p className="text-[10px] text-gray-500 uppercase">Practice</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-gray-900">
                        {report.weekOverWeek.netsRecordsDelta > 0 ? "+" : ""}
                        {report.weekOverWeek.netsRecordsDelta}
                      </p>
                      <p className="text-[10px] text-gray-500 uppercase">Nets</p>
                    </div>
                  </div>
                  {report.weekOverWeek.newlyImproving.length > 0 && (
                    <div className="flex items-start gap-1.5 text-xs text-emerald-700">
                      <TrendingUp size={14} className="flex-shrink-0 mt-0.5" />
                      <span>Newly improved: {report.weekOverWeek.newlyImproving.join(", ")}</span>
                    </div>
                  )}
                  {report.weekOverWeek.newlyNotImproving.length > 0 && (
                    <div className="flex items-start gap-1.5 text-xs text-red-700">
                      <TrendingDown size={14} className="flex-shrink-0 mt-0.5" />
                      <span>Newly stuck: {report.weekOverWeek.newlyNotImproving.join(", ")}</span>
                    </div>
                  )}
                </div>
              )
            )}
          </div>

          {/* ── By category ── */}
          {CATEGORIES.map((cat) => {
            const summary = report.categories.find((c) => c.category === cat);
            if (!summary || summary.drills.length === 0) return null;
            return (
              <div key={cat} className="bg-white rounded-xl border border-gray-200 p-3">
                <h3 className="text-sm font-bold text-gray-900 mb-2">{CATEGORY_LABELS[cat]}</h3>
                <div className="space-y-2">
                  {summary.drills.map((row) => (
                    <DrillRow key={row.drillPublicId} row={row} />
                  ))}
                </div>
              </div>
            );
          })}
        </>
      )}

      {showEmailConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center">
                  <Mail size={15} className="text-indigo-600" />
                </div>
                <h3 className="font-semibold text-slate-900">Email Weekly Drills Report</h3>
              </div>
              <button
                onClick={() => setShowEmailConfirm(false)}
                className="text-slate-400 hover:text-slate-600 transition p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-500 block mb-1">Week</label>
                <input
                  type="date"
                  value={emailWeekOf}
                  onChange={(e) => setEmailWeekOf(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Any date in the target week — defaults to the week you were viewing.
                </p>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 block mb-1">Send this report to</label>
                <input
                  type="email"
                  value={emailReportAddress}
                  onChange={(e) => setEmailReportAddress(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
                />
                {emailReportAddressChanged && (
                  <p className="text-xs text-amber-600 mt-1.5">
                    {playerEmail?.trim()
                      ? "This is different from the email on file — sending will save it to the player's record."
                      : "This player has no email on file — sending will save this one to their record."}
                  </p>
                )}
              </div>

              <p className="text-xs text-slate-500">
                Includes transfer gaps, drills needing attention, change vs the previous
                week, and every drill recorded that week. This cannot be recalled once sent.
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setShowEmailConfirm(false)}
                  disabled={sendingEmailReport}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendEmailReport}
                  disabled={sendingEmailReport || !emailReportAddress.trim()}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {sendingEmailReport ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Mail size={14} />
                  )}
                  {sendingEmailReport ? "Sending..." : "Send Report"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DrillWeeklyReport;
