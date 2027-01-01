import { useEffect, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { ChevronLeft, ChevronRight, AlertTriangle, TrendingUp, TrendingDown } from "lucide-react";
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

function AssessmentChip({ assessment }: { assessment?: string }) {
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

function DrillRow({ row, highlightGap = false }: { row: DrillWeekRow; highlightGap?: boolean }) {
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
    </div>
  );
}

export default DrillWeeklyReport;
