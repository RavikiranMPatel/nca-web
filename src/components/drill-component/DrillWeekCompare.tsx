import { useEffect, useMemo, useState, useCallback } from "react";
import { toast } from "react-hot-toast";
import { AlertTriangle, ArrowUp, ArrowDown, Minus } from "lucide-react";
import {
  drillService,
  CATEGORY_LABELS,
  type DrillWeekCompare as DrillWeekCompareData,
  type DrillCompareRow,
  type DrillCategory,
} from "../../api/drillService";
import { AssessmentChip, DrillRow } from "./DrillWeeklyReport";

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

function MovementBadge({ movement }: { movement: DrillCompareRow["movement"] }) {
  switch (movement) {
    case "IMPROVED":
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex-shrink-0" title="Improved">
          <ArrowUp size={13} />
        </span>
      );
    case "REGRESSED":
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-red-100 text-red-700 flex-shrink-0" title="Regressed">
          <ArrowDown size={13} />
        </span>
      );
    case "UNCHANGED":
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-400 flex-shrink-0" title="Unchanged">
          <Minus size={13} />
        </span>
      );
    case "ONLY_IN_WEEK_A":
      return <span className="text-[11px] text-gray-400 italic flex-shrink-0">Only in A</span>;
    case "ONLY_IN_WEEK_B":
      return <span className="text-[11px] text-gray-400 italic flex-shrink-0">Only in B</span>;
  }
}

function CompareDrillRow({ row }: { row: DrillCompareRow }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-2.5">
      <p className="text-sm font-semibold text-gray-900 truncate mb-1.5">{row.drillName}</p>
      <div className="flex items-center gap-2 flex-wrap">
        <AssessmentChip assessment={row.weekACombined} />
        <MovementBadge movement={row.movement} />
        <AssessmentChip assessment={row.weekBCombined} />
      </div>
    </div>
  );
}

function TransferGapsBlock({
  label,
  hasData,
  disagreements,
}: {
  label: string;
  hasData: boolean;
  disagreements: DrillWeekCompareData["weekADisagreements"];
}) {
  return (
    <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3">
      <div className="flex items-center gap-2 mb-2">
        <AlertTriangle size={16} className="text-amber-600 flex-shrink-0" />
        <h3 className="text-sm font-bold text-amber-900">Transfer Gaps — {label}</h3>
      </div>
      {!hasData ? (
        <p className="text-xs text-amber-800">No drills recorded this week.</p>
      ) : disagreements.length === 0 ? (
        <p className="text-xs text-amber-800">No gaps — every drill done in both settings matched.</p>
      ) : (
        <div className="space-y-2">
          {disagreements.map((row) => (
            <DrillRow key={row.drillPublicId} row={row} highlightGap />
          ))}
        </div>
      )}
    </div>
  );
}

function DrillWeekCompare({ playerPublicId }: Props) {
  const [weekA, setWeekA] = useState(addDaysISO(todayLocalISO(), -7));
  const [weekB, setWeekB] = useState(todayLocalISO());
  const [compare, setCompare] = useState<DrillWeekCompareData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    drillService
      .compareWeeks(playerPublicId, weekA, weekB)
      .then(setCompare)
      .catch(() => toast.error("Failed to load comparison"))
      .finally(() => setLoading(false));
  }, [playerPublicId, weekA, weekB]);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    if (!compare) return [];
    return CATEGORIES.map((cat) => ({
      category: cat,
      drills: compare.drills.filter((d) => d.category === cat),
    })).filter((g) => g.drills.length > 0);
  }, [compare]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">Week A</label>
          <input
            type="date"
            value={weekA}
            max={todayLocalISO()}
            onChange={(e) => setWeekA(e.target.value)}
            aria-label="Week A"
            className="w-full h-11 px-2 border border-gray-200 rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">Week B</label>
          <input
            type="date"
            value={weekB}
            max={todayLocalISO()}
            onChange={(e) => setWeekB(e.target.value)}
            aria-label="Week B"
            className="w-full h-11 px-2 border border-gray-200 rounded-lg text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-10">
          <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs text-gray-500">Loading…</p>
        </div>
      ) : !compare ? null : (
        <>
          <p className="text-xs text-gray-500 text-center">
            Week A: {formatRange(compare.weekAStart, compare.weekAEnd)} · Week B:{" "}
            {formatRange(compare.weekBStart, compare.weekBEnd)}
          </p>

          {!compare.weekAHasData && !compare.weekBHasData ? (
            <div className="text-center py-10 bg-white rounded-xl border border-gray-200">
              <p className="text-sm text-gray-500">No drills recorded in either week.</p>
            </div>
          ) : (
            <>
              <TransferGapsBlock
                label="Week A"
                hasData={compare.weekAHasData}
                disagreements={compare.weekADisagreements}
              />
              <TransferGapsBlock
                label="Week B"
                hasData={compare.weekBHasData}
                disagreements={compare.weekBDisagreements}
              />

              <div className="bg-white rounded-xl border border-gray-200 p-3">
                <h3 className="text-sm font-bold text-gray-900 mb-2">Change Between Weeks</h3>
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-lg font-bold text-gray-900">
                        {compare.change.drillsPractisedDelta > 0 ? "+" : ""}
                        {compare.change.drillsPractisedDelta}
                      </p>
                      <p className="text-[10px] text-gray-500 uppercase">Drills</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-gray-900">
                        {compare.change.practiceRecordsDelta > 0 ? "+" : ""}
                        {compare.change.practiceRecordsDelta}
                      </p>
                      <p className="text-[10px] text-gray-500 uppercase">Practice</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-gray-900">
                        {compare.change.netsRecordsDelta > 0 ? "+" : ""}
                        {compare.change.netsRecordsDelta}
                      </p>
                      <p className="text-[10px] text-gray-500 uppercase">Nets</p>
                    </div>
                  </div>
                  {compare.change.newlyImproving.length > 0 && (
                    <div className="flex items-start gap-1.5 text-xs text-emerald-700">
                      <ArrowUp size={14} className="flex-shrink-0 mt-0.5" />
                      <span>Newly improved: {compare.change.newlyImproving.join(", ")}</span>
                    </div>
                  )}
                  {compare.change.newlyNotImproving.length > 0 && (
                    <div className="flex items-start gap-1.5 text-xs text-red-700">
                      <ArrowDown size={14} className="flex-shrink-0 mt-0.5" />
                      <span>Newly stuck: {compare.change.newlyNotImproving.join(", ")}</span>
                    </div>
                  )}
                </div>
              </div>

              {grouped.map((g) => (
                <div key={g.category} className="bg-white rounded-xl border border-gray-200 p-3">
                  <h3 className="text-sm font-bold text-gray-900 mb-2">{CATEGORY_LABELS[g.category]}</h3>
                  <div className="space-y-2">
                    {g.drills.map((row) => (
                      <CompareDrillRow key={row.drillPublicId} row={row} />
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}

export default DrillWeekCompare;
