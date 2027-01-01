import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { Plus, Trash2, X } from "lucide-react";
import DrillAssessmentChips from "../../components/drill-component/DrillAssessmentChips";
import DrillWeeklyReport from "../../components/drill-component/DrillWeeklyReport";
import DrillWeekCompare from "../../components/drill-component/DrillWeekCompare";
import {
  drillService,
  CATEGORY_LABELS,
  ASSESSMENT_LABELS,
  ASSESSMENT_STYLES,
  type DrillAssessment,
  type DrillCategory,
  type DrillLibraryItem,
  type DrillRecordResponse,
  type DrillSessionType,
} from "../../api/drillService";

const CATEGORIES: DrillCategory[] = ["BATTING", "BOWLING_FAST", "BOWLING_SPIN", "FIELDING"];

function todayLocalISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

type View = "REPORT" | "COMPARE" | "LOG";

function PlayerDrillsTab() {
  const { playerPublicId } = useParams<{ playerPublicId: string }>();
  const todayStr = todayLocalISO();

  const [view, setView] = useState<View>("REPORT");
  const [records, setRecords] = useState<DrillRecordResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [library, setLibrary] = useState<DrillLibraryItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [trainingDate, setTrainingDate] = useState(todayStr);
  const [sessionType, setSessionType] = useState<DrillSessionType>("PRACTICE");
  const [category, setCategory] = useState<DrillCategory>("BATTING");
  const [drillPublicId, setDrillPublicId] = useState<string>("");
  const [assessment, setAssessment] = useState<DrillAssessment | undefined>();
  const [comment, setComment] = useState("");

  const loadRecords = () => {
    if (!playerPublicId) return;
    setLoading(true);
    drillService
      .getForPlayer(playerPublicId)
      .then(setRecords)
      .catch(() => toast.error("Failed to load drill records"))
      .finally(() => setLoading(false));
  };

  useEffect(loadRecords, [playerPublicId]);

  useEffect(() => {
    drillService.getLibrary().then(setLibrary);
  }, []);

  const drillsInCategory = useMemo(
    () => library.filter((d) => d.category === category),
    [library, category],
  );

  useEffect(() => {
    if (drillsInCategory.length > 0) setDrillPublicId(drillsInCategory[0].publicId);
  }, [drillsInCategory]);

  const resetForm = () => {
    setTrainingDate(todayStr);
    setSessionType("PRACTICE");
    setCategory("BATTING");
    setAssessment(undefined);
    setComment("");
    setShowForm(false);
  };

  const handleSave = async () => {
    if (!playerPublicId || !drillPublicId || !assessment || saving) {
      if (!assessment) toast.error("Pick an assessment");
      return;
    }
    setSaving(true);
    try {
      await drillService.recordIndividual(playerPublicId, {
        drillPublicId,
        trainingDate,
        sessionType,
        assessment,
        comment: comment.trim() || undefined,
      });
      toast.success("Drill record saved");
      resetForm();
      loadRecords();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to save drill record");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (recordPublicId: string) => {
    if (!playerPublicId) return;
    if (!confirm("Delete this drill record?")) return;
    try {
      await drillService.deleteRecord(playerPublicId, recordPublicId);
      toast.success("Drill record deleted");
      loadRecords();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to delete");
    }
  };

  if (!playerPublicId) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-900">Drills</h2>
        {view === "LOG" && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-1.5 px-3 h-9 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
          >
            <Plus size={16} /> Add
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setView("REPORT")}
          className={`flex-1 h-10 rounded-lg text-sm font-semibold transition ${
            view === "REPORT" ? "bg-indigo-600 text-white" : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          Weekly Report
        </button>
        <button
          onClick={() => setView("COMPARE")}
          className={`flex-1 h-10 rounded-lg text-sm font-semibold transition ${
            view === "COMPARE" ? "bg-indigo-600 text-white" : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          Compare
        </button>
        <button
          onClick={() => setView("LOG")}
          className={`flex-1 h-10 rounded-lg text-sm font-semibold transition ${
            view === "LOG" ? "bg-indigo-600 text-white" : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          Log
        </button>
      </div>

      {view === "REPORT" && <DrillWeeklyReport playerPublicId={playerPublicId} />}
      {view === "COMPARE" && <DrillWeekCompare playerPublicId={playerPublicId} />}

      {view === "LOG" && showForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-900">New Drill Record</p>
            <button onClick={resetForm} className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-gray-100">
              <X size={16} />
            </button>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Training Date</label>
            <div className="relative inline-flex items-center h-11 w-full">
              <input
                type="date"
                value={trainingDate}
                max={todayStr}
                onChange={(e) => setTrainingDate(e.target.value)}
                aria-label="Select training date"
                className="w-full h-11 px-3 border border-gray-200 rounded-lg text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Session</label>
            <div className="flex gap-2">
              {(["PRACTICE", "NETS"] as DrillSessionType[]).map((type) => (
                <button
                  key={type}
                  onClick={() => setSessionType(type)}
                  className={`flex-1 h-11 rounded-lg text-sm font-semibold transition ${
                    sessionType === type
                      ? "bg-indigo-600 text-white"
                      : "bg-white text-gray-600 border border-gray-200"
                  }`}
                >
                  {type === "PRACTICE" ? "Practice" : "Nets"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Category</label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`px-3 h-9 rounded-full text-xs font-medium border transition ${
                    category === cat
                      ? "bg-slate-800 text-white border-slate-800"
                      : "bg-white text-gray-700 border-gray-200"
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Drill</label>
            <div className="flex flex-wrap gap-2">
              {drillsInCategory.map((drill) => (
                <button
                  key={drill.publicId}
                  onClick={() => setDrillPublicId(drill.publicId)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border text-left transition ${
                    drillPublicId === drill.publicId
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-gray-700 border-gray-200"
                  }`}
                >
                  {drill.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Assessment</label>
            <DrillAssessmentChips value={assessment} onChange={setAssessment} />
          </div>

          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">
              Comment <span className="text-gray-400">(optional)</span>
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
              placeholder="Anything worth noting…"
            />
          </div>

          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full h-11 bg-indigo-600 text-white rounded-lg font-semibold text-sm hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            {saving ? "Saving…" : "Save Record"}
          </button>
        </div>
      )}

      {view === "LOG" && (loading ? (
        <div className="text-center py-10">
          <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs text-gray-500">Loading…</p>
        </div>
      ) : records.length === 0 ? (
        <div className="text-center py-10">
          <p className="text-sm text-gray-500">No drills recorded yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {records.map((r) => (
            <div
              key={r.publicId}
              className="bg-white rounded-xl border border-gray-200 p-3 flex items-start gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap text-xs text-gray-500 mb-1">
                  <span>{formatDate(r.trainingDate)}</span>
                  <span>·</span>
                  <span>{r.sessionType === "PRACTICE" ? "Practice" : "Nets"}</span>
                  <span>·</span>
                  <span>{CATEGORY_LABELS[r.category]}</span>
                </div>
                <p className="font-semibold text-sm text-gray-900 truncate">{r.drillName}</p>
                <span
                  className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-semibold ${ASSESSMENT_STYLES[r.assessment].bg} ${ASSESSMENT_STYLES[r.assessment].text}`}
                >
                  {ASSESSMENT_LABELS[r.assessment]}
                </span>
                {r.comment && <p className="text-xs text-gray-600 mt-1">{r.comment}</p>}
              </div>
              <button
                onClick={() => handleDelete(r.publicId)}
                className="w-9 h-9 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition flex-shrink-0"
                aria-label="Delete record"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export default PlayerDrillsTab;
