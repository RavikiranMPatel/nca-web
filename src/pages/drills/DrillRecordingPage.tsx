import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Calendar, Dumbbell } from "lucide-react";
import { toast } from "react-hot-toast";
import DrillBatchRow from "../../components/drill-component/DrillBatchRow";
import {
  fetchActiveBatches,
  getPlayersInBatch,
} from "../../api/batchService";
import {
  drillService,
  CATEGORY_LABELS,
  type DrillCategory,
  type DrillLibraryItem,
  type DrillSessionType,
  type DrillAssessment,
} from "../../api/drillService";
import type { Batch } from "../../types/batch.types";

type BatchPlayer = {
  id: string;
  displayName: string;
  gender?: string;
  photoUrl?: string;
};

const CATEGORIES: DrillCategory[] = ["BATTING", "BOWLING_FAST", "BOWLING_SPIN", "FIELDING"];

function todayLocalISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

function DrillRecordingPage() {
  const navigate = useNavigate();
  const todayStr = todayLocalISO();

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [sessionType, setSessionType] = useState<DrillSessionType>("PRACTICE");

  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [players, setPlayers] = useState<BatchPlayer[]>([]);
  const [isLoadingPlayers, setIsLoadingPlayers] = useState(false);

  const [library, setLibrary] = useState<DrillLibraryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<DrillCategory>("BATTING");
  const [selectedDrillId, setSelectedDrillId] = useState<string>("");

  const [assessments, setAssessments] = useState<Record<string, DrillAssessment>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchActiveBatches("REGULAR").then((data) => {
      setBatches(data);
      if (data.length > 0) setSelectedBatchId(data[0].id);
    });
    drillService.getLibrary().then(setLibrary);
  }, []);

  const drillsInCategory = useMemo(
    () => library.filter((d) => d.category === selectedCategory),
    [library, selectedCategory],
  );

  // Selecting a category resets the drill choice to the first one in it,
  // rather than leaving a drill from the previous category selected.
  useEffect(() => {
    if (drillsInCategory.length > 0) setSelectedDrillId(drillsInCategory[0].publicId);
  }, [drillsInCategory]);

  useEffect(() => {
    if (!selectedBatchId) return;
    setIsLoadingPlayers(true);
    getPlayersInBatch(selectedBatchId)
      .then((data) => setPlayers(data))
      .catch(() => toast.error("Failed to load players for this batch"))
      .finally(() => setIsLoadingPlayers(false));
  }, [selectedBatchId]);

  const loadExistingRecords = useCallback(() => {
    if (!selectedBatchId || !selectedDrillId) {
      setAssessments({});
      return;
    }
    drillService
      .getBatchRecords(selectedBatchId, selectedDrillId, selectedDate, sessionType)
      .then((records) => {
        const map: Record<string, DrillAssessment> = {};
        records.forEach((r) => {
          map[r.playerId] = r.assessment;
        });
        setAssessments(map);
      })
      .catch(() => setAssessments({}));
  }, [selectedBatchId, selectedDrillId, selectedDate, sessionType]);

  useEffect(() => {
    loadExistingRecords();
  }, [loadExistingRecords]);

  const handleChipChange = (playerId: string, assessment: DrillAssessment) => {
    setAssessments((prev) => ({ ...prev, [playerId]: assessment }));
  };

  const recordedCount = Object.keys(assessments).length;

  const handleSubmit = async () => {
    if (!selectedBatchId || !selectedDrillId || isSubmitting) return;
    const records = Object.entries(assessments).map(([playerId, assessment]) => ({
      playerId,
      assessment,
    }));
    if (records.length === 0) {
      toast.error("Tap an assessment for at least one player");
      return;
    }
    setIsSubmitting(true);
    try {
      await drillService.submitBulk(
        selectedBatchId,
        selectedDrillId,
        selectedDate,
        sessionType,
        records,
      );
      toast.success(`Saved ${records.length} ${sessionType.toLowerCase()} record(s)`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to save drill records");
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedBatch = batches.find((b) => b.id === selectedBatchId);
  const selectedDrill = library.find((d) => d.publicId === selectedDrillId);

  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      {/* ── STICKY HEADER ── */}
      <div className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-3xl mx-auto px-4 py-3 space-y-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate("/admin")}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 hover:bg-gray-200 transition flex-shrink-0"
            >
              <ArrowLeft size={17} />
            </button>
            <div className="flex-1 min-w-0 flex items-center gap-1.5">
              <Dumbbell size={18} className="text-indigo-600 flex-shrink-0" />
              <h1 className="text-base font-bold text-gray-900 truncate">Record Drills</h1>
            </div>
          </div>

          {/* Date picker — the absolute input IS the tap target, explicit h-11 on
              both the decorative pill and the input itself, not inherited from a
              min-h-11 ancestor. */}
          <div className="relative inline-flex items-center h-11 ml-6">
            <div className="pointer-events-none inline-flex items-center gap-2 px-3 h-11 bg-gray-100 rounded-full">
              <Calendar size={13} className="text-gray-500 flex-shrink-0" />
              <span className="text-xs font-semibold text-gray-700">
                {formatDisplayDate(selectedDate)}
              </span>
            </div>
            <input
              type="date"
              value={selectedDate}
              max={todayStr}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Select training date"
              className="absolute inset-0 w-full h-11 opacity-0 cursor-pointer"
            />
          </div>

          {/* Practice / Nets toggle */}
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
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="max-w-3xl mx-auto px-4 py-4 space-y-4">
        {/* Batch selector */}
        <div>
          <p className="text-xs font-medium text-gray-500 mb-1.5">Batch</p>
          <div className="flex flex-wrap gap-2">
            {batches.map((batch) => (
              <button
                key={batch.id}
                onClick={() => setSelectedBatchId(batch.id)}
                className={`px-3 h-9 rounded-full text-xs font-medium border transition ${
                  selectedBatchId === batch.id
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white text-gray-700 border-gray-200"
                }`}
              >
                {batch.name}
              </button>
            ))}
          </div>
        </div>

        {/* Category selector */}
        <div>
          <p className="text-xs font-medium text-gray-500 mb-1.5">Category</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 h-9 rounded-full text-xs font-medium border transition ${
                  selectedCategory === cat
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-white text-gray-700 border-gray-200"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        {/* Drill selector */}
        <div>
          <p className="text-xs font-medium text-gray-500 mb-1.5">Drill</p>
          <div className="flex flex-wrap gap-2">
            {drillsInCategory.map((drill) => (
              <button
                key={drill.publicId}
                onClick={() => setSelectedDrillId(drill.publicId)}
                className={`px-3 py-2 rounded-lg text-xs font-medium border text-left transition ${
                  selectedDrillId === drill.publicId
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-gray-700 border-gray-200"
                }`}
              >
                {drill.name}
              </button>
            ))}
          </div>
        </div>

        {/* Summary strip */}
        {selectedDrill && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2 text-xs text-indigo-800">
            <strong>{selectedDrill.name}</strong> · {sessionType === "PRACTICE" ? "Practice" : "Nets"} ·{" "}
            {recordedCount} / {players.length} recorded
          </div>
        )}

        {/* Player list */}
        <div className="space-y-2">
          {isLoadingPlayers ? (
            <div className="text-center py-10">
              <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-2" />
              <p className="text-xs text-gray-500">Loading players…</p>
            </div>
          ) : players.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-sm text-gray-500">
                {selectedBatchId ? "No players found in this batch" : "Please select a batch"}
              </p>
            </div>
          ) : (
            players.map((player) => (
              <DrillBatchRow
                key={player.id}
                player={player}
                value={assessments[player.id]}
                onChange={handleChipChange}
              />
            ))
          )}
        </div>
      </div>

      {/* ── STICKY SAVE BUTTON ── */}
      {selectedBatchId && selectedDrillId && (
        <div className="fixed bottom-16 sm:bottom-4 left-0 right-0 z-20 px-4 pb-safe">
          <div className="max-w-3xl mx-auto">
            <button
              onClick={handleSubmit}
              disabled={isSubmitting || recordedCount === 0}
              className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white py-3.5 rounded-xl shadow-lg font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {isSubmitting ? "Saving…" : `Save ${recordedCount || ""} Record${recordedCount === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default DrillRecordingPage;
