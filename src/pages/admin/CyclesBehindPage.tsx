import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";
import api from "../../api/axios";
import { formatDateOrDash as formatDate } from "../../utils/date";

type CyclesBehindRow = {
  playerPublicId: string;
  playerName: string;
  batch: string;
  planName: string;
  cyclesBehind: number;
  amount: number;
  oldestUnpaidDueDate: string | null;
  playerActive: boolean;
  excusedCycles: number;
  excusedAmount: number;
};

function CyclesBehindTable({ rows }: { rows: CyclesBehindRow[] }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
          <tr>
            <th className="text-left px-4 py-3">Player</th>
            <th className="text-left px-4 py-3">Batch</th>
            <th className="text-left px-4 py-3">Plan</th>
            <th className="text-right px-4 py-3">Cycles Behind</th>
            <th className="text-right px-4 py-3">Amount</th>
            <th className="text-right px-4 py-3">Excused</th>
            <th className="text-left px-4 py-3">Oldest Unpaid Due</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.playerPublicId} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-medium text-slate-800">
                {r.playerName}
              </td>
              <td className="px-4 py-3 text-slate-500">{r.batch || "—"}</td>
              <td className="px-4 py-3 text-slate-500">{r.planName}</td>
              <td className="px-4 py-3 text-right font-semibold text-red-600">
                {r.cyclesBehind}
              </td>
              <td className="px-4 py-3 text-right text-slate-700">
                ₹{r.amount.toLocaleString("en-IN")}
              </td>
              <td className="px-4 py-3 text-right">
                {r.excusedCycles > 0 ? (
                  <span className="text-amber-600 font-medium">
                    {r.excusedCycles} (₹{r.excusedAmount.toLocaleString("en-IN")})
                  </span>
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </td>
              <td className="px-4 py-3 text-slate-500">
                {formatDate(r.oldestUnpaidDueDate)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CyclesBehindPage() {
  const navigate = useNavigate();

  const [rows, setRows] = useState<CyclesBehindRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/admin/dashboard/cycles-behind");
      setRows(res.data || []);
    } catch {
      setError("Failed to load cycles-behind data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeRows = rows.filter((r) => r.playerActive);
  const inactiveRows = rows.filter((r) => !r.playerActive);

  const activeCycles = activeRows.reduce((s, r) => s + r.cyclesBehind, 0);
  const activeAmount = activeRows.reduce((s, r) => s + r.amount, 0);
  const excusedCycles = activeRows.reduce((s, r) => s + r.excusedCycles, 0);
  const excusedAmount = activeRows.reduce((s, r) => s + r.excusedAmount, 0);
  const inactiveCycles = inactiveRows.reduce((s, r) => s + r.cyclesBehind, 0);
  const inactiveAmount = inactiveRows.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-lg hover:bg-slate-200 text-slate-500 transition"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-lg font-bold text-slate-800">Cycles Behind</h1>
              {!loading && (
                <p className="text-xs text-slate-400">
                  {activeCycles} behind
                  {excusedCycles > 0 ? ` · ${excusedCycles} excused` : ""} ·{" "}
                  {activeRows.length} players · ₹
                  {activeAmount.toLocaleString("en-IN")} missed
                  {excusedCycles > 0 && (
                    <span className="text-amber-600">
                      {" "}
                      (₹{excusedAmount.toLocaleString("en-IN")} waived)
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="h-14 bg-white rounded-xl border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-16">
            <p className="text-red-500 text-sm font-medium">{error}</p>
            <button
              onClick={load}
              className="mt-3 text-xs text-blue-600 hover:underline"
            >
              Try again
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-sm text-slate-400">
            No one is a full cycle behind.
          </div>
        ) : (
          <>
            {activeRows.length === 0 ? (
              <div className="text-center py-10 text-sm text-slate-400">
                No active player is a full cycle behind.
              </div>
            ) : (
              <CyclesBehindTable rows={activeRows} />
            )}

            {inactiveRows.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-medium text-slate-400 uppercase">
                  Inactive players — excluded from the figures above (
                  {inactiveCycles} cycles · {inactiveRows.length} players · ₹
                  {inactiveAmount.toLocaleString("en-IN")})
                </p>
                <div className="opacity-70">
                  <CyclesBehindTable rows={inactiveRows} />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
