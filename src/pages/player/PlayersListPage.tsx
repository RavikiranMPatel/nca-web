import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { playerService } from "../../api/playerService/playerService";
import { playerAssessmentService } from "../../api/playerService/playerAssessmentService";
import SendSquadModal from "../../components/SendSquadModal";
import {
  ArrowLeft,
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FileArchive,
  Send,
  MessageCircle,
  Mail,
  X,
  Info,
  Building2,
  UserPlus,
  Trash2,
  UserCheck,
  UserMinus,
  CalendarOff,
} from "lucide-react";
import { getImageUrl } from "../../utils/imageUrl";
import { formatDate } from "../../utils/date";
import {
  BOWLING_STYLE_OPTIONS,
  BOWLING_STYLE_LABELS,
  LEGACY_BOWLING_STYLE_LABELS,
} from "../../utils/bowlingStyle";
import { toast } from "react-hot-toast";
import api from "../../api/axios";
import { useAuth } from "../../auth/useAuth";
import { getAdminBranches, type Branch } from "../../api/branch.api";

type Player = {
  id: string;
  publicId: string;
  displayName: string;
  gender: string;
  batch: string;
  profession: string;
  phone?: string;
  email?: string;
  parentsPhone?: string;
  joiningDate?: string;
  dob?: string;
  active: boolean;
  photoUrl?: string;
  branchId?: string;
  feeType?: "MONTHLY" | "ANNUAL" | "OTHER" | null;
  feeStatus?: "PAID" | "DUE" | "OVERDUE" | null;
  nextDueOn?: string | null;
  excludeFromAttendance?: boolean;
  bowlingStyle?: string;
  // Only EXT players can be deleted, so the trash icon is gated on this.
  external?: boolean;
};

const ITEMS_PER_PAGE = 10;

/** No email, and no phone of either kind — unreachable by the mechanisms this app has. */
function isMissingContactInfo(p: Player): boolean {
  return !p.email?.trim() && !p.phone?.trim() && !p.parentsPhone?.trim();
}

// ─── AGE GROUP CALCULATION ───────────────────────────────

// Age-group eligibility is defined once, in the backend AgeGroupService, and served by
// GET /api/admin/age-groups as cutoff dates. Nothing here recomputes the rule: the
// 1 September boundary, the season rollover and the group list all live server-side,
// and this file does a plain dob >= cutoff comparison against what it is given.
//
// The four functions that used to live here (AGE_GROUPS, getSeasonYear,
// getPlayerAgeGroup, isEligibleForGroup) computed the cutoff as seasonYear - age + 1,
// a year later than the BCCI rule, and isEligibleForGroup additionally capped each
// group at the next-younger group's cutoff. That made it a band, not eligibility —
// "Under 16" returned 9 players where 57 were eligible.
type AgeGroupDef = { value: string; label: string; cutoff: string };

type AgeGroupsResponse = {
  seasonYear: number;
  seasonLabel: string;
  groups: AgeGroupDef[];
};

/**
 * Cumulative: eligible for a group means born on or after its cutoff, with no upper
 * bound, so a U-12 player is also eligible for U-14 and every older group. Counts
 * therefore overlap and can exceed the roster — that is expected, and the dropdown
 * says "eligible" for exactly that reason.
 */
function isEligibleForGroup(
  dob: string | undefined,
  groupValue: string,
  groups: AgeGroupDef[],
): boolean {
  if (!dob) return false;
  const g = groups.find((x) => x.value === groupValue);
  if (!g) return false;
  // Both sides are ISO yyyy-MM-dd, so a lexicographic compare is exact and avoids
  // the timezone shifts new Date("yyyy-MM-dd") introduces.
  return dob.slice(0, 10) >= g.cutoff;
}

/** The youngest group a player is eligible for — a label over the same cumulative rule. */
function getPlayerAgeGroup(
  dob: string | undefined,
  groups: AgeGroupDef[],
): string | null {
  if (!dob || groups.length === 0) return null;
  for (const g of groups) {
    if (isEligibleForGroup(dob, g.value, groups)) return g.value;
  }
  return "Senior";
}

/**
 * Additive, display-only — mirrors AgeGroupService.isInBand. The Eligible For filter
 * above stays cumulative (squad selection depends on that, and a banded version of it
 * was reverted once already); this answers a different question, "how many players are
 * in this group and not already counted in a younger one", for the dropdown label only.
 * groups is youngest-first, same order the backend serves it in.
 */
function isInBandForGroup(
  dob: string | undefined,
  groupValue: string,
  groups: AgeGroupDef[],
): boolean {
  if (!isEligibleForGroup(dob, groupValue, groups)) return false;
  const idx = groups.findIndex((g) => g.value === groupValue);
  if (idx <= 0) return true; // youngest group: nothing younger to exclude
  const nextYounger = groups[idx - 1];
  return !isEligibleForGroup(dob, nextYounger.value, groups);
}

// Parent's number first — most players have no phone of their own, and a departed
// player's own number is useless to call. Labeled so nobody dials a child's number
// thinking it's the parent's. Same priority as BroadcastModal/FeeSummaryTable.
function displayPhone(p: { phone?: string; parentsPhone?: string }): string {
  if (p.parentsPhone) return `Parent: ${p.parentsPhone}`;
  if (p.phone) return `Player: ${p.phone}`;
  return "-";
}

// Stored numbers vary in formatting ("+91 7358468224", "7358 468224", plain digits),
// so comparisons strip everything but digits on both sides, then substring-match —
// that alone covers a full number, a middle run, or the last 4 with no special-casing.
const toDigits = (s: string): string => s.replace(/\D/g, "");

// A query only becomes a phone search when it has no letters — a name like "Aditya"
// must never fall through and get scanned against phone fields.
function isPhoneQuery(query: string): boolean {
  return toDigits(query).length > 0 && !/[a-zA-Z]/.test(query);
}

// ─── SHARE MODAL ────────────────────────────────────────

type ShareModalProps = {
  isOpen: boolean;
  onClose: () => void;
  channel: "WHATSAPP" | "EMAIL";
  playerCount: number;
  filterLabel: string;
  playerPublicIds: string[];
};

function ShareModal({
  isOpen,
  onClose,
  channel,
  playerCount,
  filterLabel,
  playerPublicIds,
}: ShareModalProps) {
  const [recipient, setRecipient] = useState("");
  const [sending, setSending] = useState(false);
  if (!isOpen) return null;

  const isWhatsApp = channel === "WHATSAPP";

  const handleSend = async () => {
    if (!recipient.trim()) {
      toast.error(isWhatsApp ? "Enter phone number" : "Enter email address");
      return;
    }
    setSending(true);
    try {
      const res = await api.post("/admin/players/share-list", {
        playerPublicIds,
        filterLabel,
        channel,
        recipientPhone: isWhatsApp ? recipient.trim() : null,
        recipientEmail: !isWhatsApp ? recipient.trim() : null,
      });
      if (res.data.sent) {
        toast.success(
          `Player list sent via ${isWhatsApp ? "WhatsApp" : "Email"}`,
        );
        onClose();
      } else {
        toast.error("Failed to send. Check configuration.");
      }
    } catch (error: any) {
      toast.error(
        error.response?.data?.message || "Failed to send player list",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        <div
          className={`flex items-center justify-between px-5 py-4 rounded-t-xl ${
            isWhatsApp
              ? "bg-gradient-to-r from-green-500 to-green-600"
              : "bg-gradient-to-r from-blue-500 to-blue-600"
          }`}
        >
          <div className="flex items-center gap-2 text-white">
            {isWhatsApp ? <MessageCircle size={20} /> : <Mail size={20} />}
            <h3 className="font-bold">
              Send via {isWhatsApp ? "WhatsApp" : "Email"}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-white/80 hover:text-white transition"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div className="bg-slate-50 rounded-lg p-3 text-sm">
            <p className="text-slate-600">
              Sending{" "}
              <span className="font-bold text-slate-900">
                {playerCount} players
              </span>
              {filterLabel && (
                <span className="text-slate-500"> — {filterLabel}</span>
              )}
            </p>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1.5">
              {isWhatsApp ? "WhatsApp Number" : "Email Address"}
            </label>
            <input
              type={isWhatsApp ? "tel" : "email"}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder={
                isWhatsApp ? "e.g. 9876543210" : "Enter email address"
              }
              className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
            {isWhatsApp && (
              <p className="text-[11px] text-slate-400 mt-1">
                Indian numbers: 10 digits. International: include country code
              </p>
            )}
          </div>
          <div className="flex gap-2 pt-1">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={handleSend}
              disabled={sending}
              className={`flex-1 py-2.5 text-sm font-medium text-white rounded-lg transition flex items-center justify-center gap-2 ${
                isWhatsApp
                  ? "bg-green-600 hover:bg-green-700"
                  : "bg-blue-600 hover:bg-blue-700"
              } disabled:opacity-50`}
            >
              {sending ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Send size={14} />
              )}
              {sending ? "Sending..." : "Send"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── BULK REPORT MODAL ──────────────────────────────────

type BulkReportModalProps = {
  isOpen: boolean;
  onClose: () => void;
  selectedCount: number;
  allCount: number;
  onDownload: (scope: "all" | "selected", mode: "COMBINED" | "ZIP") => void;
  downloading: boolean;
};

function BulkReportModal({
  isOpen,
  onClose,
  selectedCount,
  allCount,
  onDownload,
  downloading,
}: BulkReportModalProps) {
  const [mode, setMode] = useState<"COMBINED" | "ZIP">("COMBINED");
  const [scope, setScope] = useState<"all" | "selected">("all");
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
        <div className="flex items-center justify-between px-5 py-4 bg-purple-600 rounded-t-xl text-white">
          <div className="flex items-center gap-2">
            <FileArchive size={18} />
            <h3 className="font-bold">Attendance Reports</h3>
          </div>
          <button
            onClick={onClose}
            className="text-white/80 hover:text-white transition"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Include</p>
            <div className="flex gap-2">
              <button
                onClick={() => setScope("all")}
                className={`flex-1 py-2 text-sm rounded-lg border transition ${
                  scope === "all"
                    ? "bg-purple-50 border-purple-300 text-purple-700 font-semibold"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                All ({allCount})
              </button>
              <button
                onClick={() => setScope("selected")}
                disabled={selectedCount === 0}
                className={`flex-1 py-2 text-sm rounded-lg border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  scope === "selected"
                    ? "bg-purple-50 border-purple-300 text-purple-700 font-semibold"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Selected ({selectedCount})
              </button>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Format</p>
            <div className="flex gap-2">
              <button
                onClick={() => setMode("COMBINED")}
                className={`flex-1 py-2 text-sm rounded-lg border transition ${
                  mode === "COMBINED"
                    ? "bg-purple-50 border-purple-300 text-purple-700 font-semibold"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Single PDF
              </button>
              <button
                onClick={() => setMode("ZIP")}
                className={`flex-1 py-2 text-sm rounded-lg border transition ${
                  mode === "ZIP"
                    ? "bg-purple-50 border-purple-300 text-purple-700 font-semibold"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                ZIP Archive
              </button>
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={() => onDownload(scope, mode)}
              disabled={downloading || (scope === "selected" && selectedCount === 0)}
              className="flex-1 py-2.5 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {downloading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Download size={14} />
              )}
              {downloading ? "Generating…" : "Download"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── MAIN COMPONENT ─────────────────────────────────────

function PlayersListPage() {
  const navigate = useNavigate();
  const { userRole } = useAuth();
  const isSuperAdmin = userRole === "ROLE_SUPER_ADMIN";
  const [branches, setBranches] = useState<Branch[]>([]);

  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchParams] = useSearchParams();
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >((searchParams.get("status") as "active" | "inactive") ?? "all");
  const [professionFilter, setProfessionFilter] = useState<string>("all");
  const [ageGroupFilter, setAgeGroupFilter] = useState<string>("all");
  // Served by GET /api/admin/age-groups. Empty until it resolves, which makes every
  // age filter a no-op for that moment rather than silently applying a stale rule.
  const [ageGroups, setAgeGroups] = useState<AgeGroupDef[]>([]);
  const [seasonYear, setSeasonYear] = useState<number>(0);
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [genderFilter, setGenderFilter] = useState<string>(
    searchParams.get("gender") ?? "all",
  );
  const [batchTimeFilter, setBatchTimeFilter] = useState<string>(
    searchParams.get("batch") ?? "all",
  );
  const [contactFilter, setContactFilter] = useState<"all" | "missing">("all");
  const [bowlingStyleFilter, setBowlingStyleFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showSquadModal, setShowSquadModal] = useState(false);
  const [shareModal, setShareModal] = useState<{
    open: boolean;
    channel: "WHATSAPP" | "EMAIL";
  }>({ open: false, channel: "WHATSAPP" });
  const [showAgeGroupTooltip, setShowAgeGroupTooltip] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkReportModal, setBulkReportModal] = useState(false);
  const [bulkReportDownloading, setBulkReportDownloading] = useState(false);
  const [sendingAdminWA, setSendingAdminWA] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<{
    open: boolean;
    player: Player | null;
  }>({ open: false, player: null });
  const [deleting, setDeleting] = useState(false);

  const [toggleConfirm, setToggleConfirm] = useState<{
    open: boolean;
    player: Player | null;
  }>({ open: false, player: null });
  const [toggleReason, setToggleReason] = useState("");
  const [toggling, setToggling] = useState(false);

  const [emailReportConfirm, setEmailReportConfirm] = useState<{
    open: boolean;
    player: Player | null;
  }>({ open: false, player: null });
  const [emailReportAddress, setEmailReportAddress] = useState("");
  const [sendingEmailReport, setSendingEmailReport] = useState(false);

  const openEmailReportModal = (player: Player) => {
    setEmailReportAddress(player.email ?? "");
    setEmailReportConfirm({ open: true, player });
  };

  const handleSendEmailReport = async () => {
    if (!emailReportConfirm.player) return;
    setSendingEmailReport(true);
    try {
      const res = await playerAssessmentService.emailReport(
        emailReportConfirm.player.publicId,
        emailReportAddress,
      );
      toast.success(`Analysis report sent to ${res.sentTo}`);
      setEmailReportConfirm({ open: false, player: null });
      if (emailReportAddressChanged) loadPlayers();
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || "Failed to send analysis report",
      );
    } finally {
      setSendingEmailReport(false);
    }
  };

  const emailReportAddressChanged =
    emailReportAddress.trim() !== "" &&
    emailReportAddress.trim() !== (emailReportConfirm.player?.email ?? "").trim();

  const handleToggleStatus = async () => {
    if (!toggleConfirm.player) return;
    if (toggleConfirm.player.active && !toggleReason.trim()) {
      toast.error("Please provide a reason for deactivating");
      return;
    }
    setToggling(true);
    try {
      await api.put(
        `/admin/players/${toggleConfirm.player.publicId}/toggle-status`,
        {
          reason: toggleReason.trim() || "Reactivated by admin",
        },
      );
      toast.success(
        `${toggleConfirm.player.displayName} marked as ${toggleConfirm.player.active ? "Inactive" : "Active"}`,
      );
      setToggleConfirm({ open: false, player: null });
      setToggleReason("");
      loadPlayers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update status");
    } finally {
      setToggling(false);
    }
  };

  const handleDeleteExt = async () => {
    if (!deleteConfirm.player) return;
    setDeleting(true);
    try {
      await playerService.deleteExtPlayer(deleteConfirm.player.publicId);
      toast.success(`${deleteConfirm.player.displayName} deleted`);
      setDeleteConfirm({ open: false, player: null });
      loadPlayers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete player");
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleAttendanceExclusion = async (player: Player) => {
    const newValue = !player.excludeFromAttendance;
    setPlayers((prev) =>
      prev.map((p) =>
        p.publicId === player.publicId
          ? { ...p, excludeFromAttendance: newValue }
          : p,
      ),
    );
    try {
      await api.patch(
        `/admin/players/${player.publicId}/attendance-exclusion`,
        { exclude: newValue },
      );
      toast.success(
        newValue
          ? `${player.displayName} excluded from attendance`
          : `${player.displayName} included in attendance`,
      );
    } catch (err: any) {
      setPlayers((prev) =>
        prev.map((p) =>
          p.publicId === player.publicId
            ? { ...p, excludeFromAttendance: !newValue }
            : p,
        ),
      );
      toast.error(
        err.response?.data?.message || "Failed to update attendance exclusion",
      );
    }
  };

  const loadAgeGroups = async () => {
    try {
      const res = await api.get<AgeGroupsResponse>("/admin/age-groups");
      setAgeGroups(res.data.groups || []);
      setSeasonYear(res.data.seasonYear);
    } catch {
      // Leave the list empty: an age filter then matches nobody, which is visibly wrong
      // and recoverable, rather than quietly reverting to a hardcoded rule.
      setAgeGroups([]);
    }
  };

  const loadPlayers = async (showLoadingSpinner = false) => {
    if (showLoadingSpinner) setLoading(true);
    try {
      const players = await playerService.getAllPlayers();
      setPlayers(players);
    } catch {
      setPlayers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlayers();
    loadAgeGroups();
    if (isSuperAdmin) {
      getAdminBranches()
        .then(setBranches)
        .catch(() => setBranches([]));
    }
  }, [isSuperAdmin]);

  const getBranchName = (branchId?: string) =>
    branches.find((b) => b.id === branchId)?.name ?? "—";

  const professions = Array.from(new Set(players.map((p) => p.profession)));
  // The full canonical list, always offered — plus any legacy value (Right/
  // Left-arm Spin) that's actually still on a real record, so the filter never
  // shows an option nobody can match and never hides one that's in use.
  const presentBowlingStyles = new Set(
    players.map((p) => p.bowlingStyle).filter((v): v is string => !!v?.trim()),
  );
  const bowlingStyleFilterOptions = [
    ...BOWLING_STYLE_OPTIONS.map((o) => o.value),
    ...Object.keys(LEGACY_BOWLING_STYLE_LABELS).filter((v) => presentBowlingStyles.has(v)),
  ];

  const filteredPlayers = players.filter((p) => {
    const matchesSearch = isPhoneQuery(search)
      ? [p.phone, p.parentsPhone].some(
          (num) => !!num && toDigits(num).includes(toDigits(search)),
        )
      : p.displayName.toLowerCase().includes(search.toLowerCase()) ||
        p.publicId.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && p.active) ||
      (statusFilter === "inactive" && !p.active);
    const matchesProfession =
      professionFilter === "all" || p.profession === professionFilter;
    const matchesAgeGroup =
      ageGroupFilter === "all" ||
      isEligibleForGroup(p.dob, ageGroupFilter, ageGroups);
    const matchesBranch =
      !isSuperAdmin || branchFilter === "all" || p.branchId === branchFilter;

    const matchesGender = genderFilter === "all" || p.gender === genderFilter;
    const matchesBatchTime =
      batchTimeFilter === "all" ||
      p.batch?.toLowerCase().includes(batchTimeFilter);
    const matchesContact =
      contactFilter === "all" || isMissingContactInfo(p);
    const matchesBowlingStyle =
      bowlingStyleFilter === "all" || p.bowlingStyle === bowlingStyleFilter;

    return (
      matchesSearch &&
      matchesStatus &&
      matchesProfession &&
      matchesAgeGroup &&
      matchesBranch &&
      matchesGender &&
      matchesBatchTime &&
      matchesContact &&
      matchesBowlingStyle
    );
  });

  const totalPages = Math.ceil(filteredPlayers.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedPlayers = filteredPlayers.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    statusFilter,
    professionFilter,
    ageGroupFilter,
    branchFilter,
    contactFilter,
    bowlingStyleFilter,
  ]);

  // Cumulative by design: each group counts everyone eligible for it, so U-23 includes
  // every younger player and the totals overlap. "count" stays the filter's own number —
  // bandCount is a second, display-only figure for "how many are in this group and not
  // already counted in a younger one", shown alongside it, never replacing it.
  const ageGroupCounts = ageGroups.map((g) => ({
    ...g,
    count: players.filter((p) => isEligibleForGroup(p.dob, g.value, ageGroups)).length,
    bandCount: players.filter((p) => isInBandForGroup(p.dob, g.value, ageGroups)).length,
  }));

  const getFilterLabel = (): string => {
    const parts: string[] = [];
    if (isSuperAdmin && branchFilter !== "all") {
      const b = branches.find((b) => b.id === branchFilter);
      if (b) parts.push(b.name);
    }
    if (ageGroupFilter !== "all") {
      const g = ageGroups.find((g) => g.value === ageGroupFilter);
      if (g) parts.push(g.label);
    }
    if (statusFilter !== "all")
      parts.push(statusFilter === "active" ? "Active" : "Inactive");
    if (professionFilter !== "all") parts.push(professionFilter);
    if (search) parts.push(`Search: "${search}"`);
    return parts.length > 0 ? parts.join(" • ") : "All Players";
  };

  const getFilteredPublicIds = (): string[] =>
    filteredPlayers.map((p) => p.publicId);

  const handleSendToAdminWA = async () => {
    const ids = selectedIds.size > 0 ? [...selectedIds] : getFilteredPublicIds();
    if (ids.length === 0) { toast.error("No players to send"); return; }
    setSendingAdminWA(true);
    try {
      const res = await api.post("/admin/players/list-to-admin-wa", {
        playerPublicIds: ids,
        filterLabel: getFilterLabel(),
      });
      if (res.data.sent) {
        toast.success(`Player list (${res.data.playerCount}) sent to ${res.data.sentTo}`);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to send — check WhatsApp config");
    } finally {
      setSendingAdminWA(false);
    }
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    setShowExportMenu(false);
    try {
      const res = await api.post(
        "/admin/players/export-excel",
        {
          playerPublicIds: getFilteredPublicIds(),
          filterLabel: getFilterLabel(),
        },
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = `players-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      window.URL.revokeObjectURL(url);
      toast.success("Excel downloaded!");
    } catch {
      toast.error("Failed to export Excel");
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    setShowExportMenu(false);
    try {
      const res = await api.post(
        "/admin/players/export-pdf",
        {
          playerPublicIds: getFilteredPublicIds(),
          filterLabel: getFilterLabel(),
        },
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = `players-${new Date().toISOString().slice(0, 10)}.pdf`;
      link.click();
      window.URL.revokeObjectURL(url);
      toast.success("PDF downloaded!");
    } catch {
      toast.error("Failed to export PDF");
    } finally {
      setExportingPdf(false);
    }
  };

  const handleBulkAttendanceDownload = async (
    scope: "all" | "selected",
    mode: "COMBINED" | "ZIP",
  ) => {
    setBulkReportDownloading(true);
    try {
      const ids =
        scope === "selected" ? [...selectedIds] : getFilteredPublicIds();
      const res = await api.post(
        "/admin/players/attendance/report/bulk",
        { playerPublicIds: ids, mode },
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download =
        mode === "ZIP" ? "attendance-reports.zip" : "attendance-reports.pdf";
      link.click();
      window.URL.revokeObjectURL(url);
      toast.success("Downloaded!");
      setBulkReportModal(false);
    } catch {
      toast.error("Failed to generate attendance reports");
    } finally {
      setBulkReportDownloading(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredPlayers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredPlayers.map((p) => p.publicId)));
    }
  };

  const toggleSelectPlayer = (publicId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(publicId)) next.delete(publicId);
      else next.add(publicId);
      return next;
    });
  };

  const hasActiveFilters =
    search ||
    statusFilter !== "all" ||
    professionFilter !== "all" ||
    ageGroupFilter !== "all" ||
    genderFilter !== "all" ||
    batchTimeFilter !== "all" ||
    contactFilter !== "all" ||
    bowlingStyleFilter !== "all" ||
    (isSuperAdmin && branchFilter !== "all");

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setProfessionFilter("all");
    setAgeGroupFilter("all");
    setBranchFilter("all");
    setGenderFilter("all");
    setBatchTimeFilter("all");
    setContactFilter("all");
    setBowlingStyleFilter("all");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3" />
          <p className="text-sm text-gray-500">Loading players…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50">
      <div className="max-w-7xl mx-auto px-4 py-4 md:py-6 space-y-4">
        {/* ── HEADER ── */}
        <div className="flex items-center gap-3">
          {/* Back + title */}
          <button
            onClick={() => navigate("/admin")}
            className="p-2 hover:bg-gray-100 rounded-full transition flex-shrink-0"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg md:text-2xl font-bold text-slate-900 truncate">
              Players
            </h1>
            <p className="text-xs text-slate-500">
              {filteredPlayers.length} player
              {filteredPlayers.length !== 1 ? "s" : ""}
            </p>
          </div>

          {/* Action buttons — icon-only on mobile, labeled on desktop */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* Register — prominent */}
            <button
              onClick={() => navigate("/admin/players/register")}
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition shadow-sm"
            >
              <UserPlus size={15} />
              <span className="hidden sm:inline">Register</span>
            </button>

            {/* Export */}
            <div className="relative">
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition shadow-sm"
              >
                <Download size={15} />
                <span className="hidden sm:inline">Export</span>
              </button>
              {showExportMenu && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setShowExportMenu(false)}
                  />
                  <div className="absolute right-0 mt-1 w-52 bg-white rounded-lg shadow-lg border border-slate-200 z-20 py-1">
                    <button
                      onClick={handleExportExcel}
                      disabled={exportingExcel}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                    >
                      <FileSpreadsheet size={15} className="text-green-600" />
                      {exportingExcel ? "Exporting..." : "Excel"}
                    </button>
                    <button
                      onClick={handleExportPdf}
                      disabled={exportingPdf}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                    >
                      <FileText size={15} className="text-red-600" />
                      {exportingPdf ? "Exporting..." : "PDF"}
                    </button>
                    <div className="border-t border-slate-100 my-1" />
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        setBulkReportModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
                    >
                      <FileArchive size={15} className="text-purple-600" />
                      Attendance Reports
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* WhatsApp → Send Squad to Coach */}
            <button
              onClick={() => setShowSquadModal(true)}
              title={
                selectedIds.size > 0
                  ? `Send ${selectedIds.size} selected player${selectedIds.size !== 1 ? "s" : ""} to coach`
                  : "Send squad to coach"
              }
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition shadow-sm"
            >
              <MessageCircle size={15} />
              {selectedIds.size > 0 ? (
                <>
                  <span className="hidden sm:inline">WA ({selectedIds.size})</span>
                  <span className="sm:hidden font-bold">{selectedIds.size}</span>
                </>
              ) : (
                <span className="hidden sm:inline">WhatsApp</span>
              )}
            </button>

            {/* Player list → Admin WhatsApp */}
            <button
              onClick={handleSendToAdminWA}
              disabled={sendingAdminWA}
              title="Send player list to admin WhatsApp number"
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition shadow-sm disabled:opacity-60"
            >
              <MessageCircle size={15} />
              <span className="hidden sm:inline">
                {sendingAdminWA ? "Sending…" : "WA List"}
              </span>
            </button>

            {/* Email */}
            <button
              onClick={() => setShareModal({ open: true, channel: "EMAIL" })}
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition shadow-sm"
            >
              <Mail size={15} />
              <span className="hidden sm:inline">Email</span>
            </button>
          </div>
        </div>

        {/* ── FILTERS ── */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 md:p-4 space-y-3">
          {/* Search */}
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <input
              className="w-full pl-9 pr-4 py-2.5 rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition text-sm"
              placeholder="Search by name, ID or phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Filters — 2-col on mobile, 4-col on desktop */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
            {/* Branch — super admin only, spans 2 cols on mobile */}
            {isSuperAdmin && branches.length > 0 && (
              <div className="col-span-2 md:col-span-1">
                <label className="text-[10px] font-semibold text-slate-500 uppercase mb-1 block">
                  Branch
                </label>
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs"
                >
                  <option value="all">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Status */}
            <div>
              <label className="text-[10px] font-semibold text-slate-500 uppercase mb-1 block">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs"
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            {/* Profession */}
            <div>
              <label className="text-[10px] font-semibold text-slate-500 uppercase mb-1 block">
                Type
              </label>
              <select
                value={professionFilter}
                onChange={(e) => setProfessionFilter(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs"
              >
                <option value="all">All Types</option>
                {professions.map((prof) => (
                  <option key={prof} value={prof}>
                    {prof}
                  </option>
                ))}
              </select>
            </div>

            {/* Age Group */}
            <div>
              <div className="flex items-center gap-1 mb-1">
                <label className="text-[10px] font-semibold text-slate-500 uppercase">
                  Eligible For
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowAgeGroupTooltip(!showAgeGroupTooltip)}
                    className="text-slate-400 hover:text-blue-600 transition"
                  >
                    <Info size={11} />
                  </button>
                  {showAgeGroupTooltip && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowAgeGroupTooltip(false)}
                      />
                      <div className="absolute left-0 bottom-full mb-2 w-64 bg-slate-800 text-white text-xs rounded-lg p-3 shadow-xl z-20">
                        <p className="font-bold mb-1.5">
                          🏏 Age Group Calculation
                        </p>
                        <p className="leading-relaxed mb-2">
                          Based on{" "}
                          <span className="font-semibold">BCCI/KSCA</span> rules
                          using{" "}
                          <span className="font-semibold">
                            September 1st cutoff
                          </span>
                          .
                        </p>
                        <p className="leading-relaxed mb-2">
                          Current season:{" "}
                          <span className="font-semibold text-blue-300">
                            {seasonYear ? `${seasonYear}-${seasonYear + 1}` : "…"}
                          </span>
                        </p>
                        <p className="leading-relaxed mb-2 text-slate-300">
                          Counts are cumulative — a U-12 player is eligible for every
                          older group, so totals overlap and will exceed the roster.
                        </p>
                        {/* Cutoffs come from the server, so this cannot drift from the
                            rule the filter applies. */}
                        <div className="space-y-1 border-t border-slate-600 pt-2 mt-2">
                          {ageGroups.map((g) => (
                            <p key={g.value} className="flex justify-between">
                              <span className="font-medium">{g.label}:</span>
                              <span className="text-slate-300">
                                Born on/after{" "}
                                {new Date(g.cutoff + "T00:00:00").toLocaleDateString(
                                  "en-IN",
                                  { day: "numeric", month: "short", year: "numeric" },
                                )}
                              </span>
                            </p>
                          ))}
                        </div>
                        <div className="w-2 h-2 bg-slate-800 rotate-45 absolute -bottom-1 left-3" />
                      </div>
                    </>
                  )}
                </div>
              </div>
              <select
                value={ageGroupFilter}
                onChange={(e) => setAgeGroupFilter(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs"
              >
                <option value="all">All Groups</option>
                {ageGroupCounts.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label} — {g.count} eligible · {g.bandCount} in band
                  </option>
                ))}
              </select>
            </div>

            {/* Contact info — tracks the "no email, no phone at all" gap so it's
                visible shrinking as data gets fixed, instead of a one-off query. */}
            <div>
              <label className="text-[10px] font-semibold text-slate-500 uppercase mb-1 block">
                Contact Info
              </label>
              <select
                value={contactFilter}
                onChange={(e) => setContactFilter(e.target.value as "all" | "missing")}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs"
              >
                <option value="all">All</option>
                <option value="missing">
                  Missing contact info ({players.filter(isMissingContactInfo).length})
                </option>
              </select>
            </div>

            {/* Bowling style — same canonical list PlayerForm.tsx offers, plus any
                legacy (Right/Left-arm Spin) value actually still on a record. */}
            <div>
              <label className="text-[10px] font-semibold text-slate-500 uppercase mb-1 block">
                Bowling Type
              </label>
              <select
                value={bowlingStyleFilter}
                onChange={(e) => setBowlingStyleFilter(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs"
              >
                <option value="all">All</option>
                {bowlingStyleFilterOptions.map((style) => (
                  <option key={style} value={style}>
                    {BOWLING_STYLE_LABELS[style] ?? style}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Reset */}
          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition"
            >
              ✕ Reset Filters
            </button>
          )}
        </div>

        {/* ── MOBILE CARDS ── */}
        <div className="md:hidden space-y-2">
          {paginatedPlayers.map((p) => {
            const ageGroup = getPlayerAgeGroup(p.dob, ageGroups);
            return (
              <div
                key={p.publicId}
                onClick={() => navigate(`/admin/players/${p.publicId}`)}
                className={`bg-white rounded-xl border border-slate-200 p-3 active:bg-slate-50 transition cursor-pointer ${!p.active ? "opacity-60" : ""}`}
              >
                <div className="flex gap-3 items-center">
                  {/* Checkbox */}
                  <input
                    type="checkbox"
                    checked={selectedIds.has(p.publicId)}
                    onChange={() => toggleSelectPlayer(p.publicId)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer flex-shrink-0"
                  />
                  {/* Avatar */}
                  <button
                    type="button"
                    className="flex-shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (p.photoUrl)
                        setLightboxUrl(getImageUrl(p.photoUrl) || null);
                    }}
                  >
                    {p.photoUrl && (
                      <img
                        src={getImageUrl(p.photoUrl) || undefined}
                        alt={p.displayName}
                        className="w-12 h-12 rounded-full object-cover border-2 border-slate-200 hover:ring-2 hover:ring-blue-400 transition"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          e.currentTarget.nextElementSibling?.classList.remove("hidden");
                        }}
                      />
                    )}
                    <div
                      className={`w-12 h-12 rounded-full bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center border-2 border-slate-200 ${p.photoUrl ? "hidden" : ""}`}
                    >
                      <span className="text-base font-bold text-blue-600">
                        {p.displayName.charAt(0)}
                      </span>
                    </div>
                  </button>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900 text-sm truncate">
                        {p.displayName}
                      </p>
                      <span
                        className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          p.active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {p.active ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <p className="text-[10px] text-slate-400 font-mono">
                        {p.publicId}
                      </p>
                      {ageGroup && ageGroup !== "Senior" && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700">
                          Eligible for {ageGroup} KSCA
                        </span>
                      )}
                      {p.excludeFromAttendance && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          <CalendarOff size={9} />
                          Attendance excluded
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                      <span>{p.profession}</span>
                      {(p.phone || p.parentsPhone) && (
                        <span>{displayPhone(p)}</span>
                      )}
                      {isSuperAdmin && p.branchId && (
                        <span className="flex items-center gap-0.5">
                          <Building2 size={10} />
                          {getBranchName(p.branchId)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Chevron hint */}
                  <div className="flex flex-col items-end justify-between gap-1 flex-shrink-0">
                    {isSuperAdmin && p.external && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirm({ open: true, player: p });
                        }}
                        className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete external player"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                    {isSuperAdmin && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setToggleConfirm({ open: true, player: p });
                          setToggleReason("");
                        }}
                        className={`p-1.5 rounded-lg transition ${
                          p.active
                            ? "text-amber-400 hover:text-amber-600 hover:bg-amber-50"
                            : "text-emerald-400 hover:text-emerald-600 hover:bg-emerald-50"
                        }`}
                      >
                        {p.active ? (
                          <UserMinus size={14} />
                        ) : (
                          <UserCheck size={14} />
                        )}
                      </button>
                    )}
                    {isSuperAdmin && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEmailReportModal(p);
                        }}
                        className="p-1.5 rounded-lg transition text-blue-400 hover:text-blue-600 hover:bg-blue-50"
                        title="Email analysis report to parent"
                      >
                        <Mail size={14} />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleAttendanceExclusion(p);
                      }}
                      className={`p-1.5 rounded-lg transition ${
                        p.excludeFromAttendance
                          ? "text-amber-500 hover:text-amber-700 hover:bg-amber-50"
                          : "text-slate-300 hover:text-slate-500 hover:bg-slate-100"
                      }`}
                      title={
                        p.excludeFromAttendance
                          ? "Re-include in attendance"
                          : "Exclude from attendance"
                      }
                    >
                      <CalendarOff size={14} />
                    </button>
                    <ChevronRight size={16} className="text-slate-300" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── DESKTOP TABLE — unchanged ── */}
        <div className="hidden md:block bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-4 py-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        filteredPlayers.length > 0 &&
                        selectedIds.size === filteredPlayers.length
                      }
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                      title="Select all filtered players"
                    />
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Photo
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Player ID
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Name
                  </th>
                  {isSuperAdmin && (
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Branch
                    </th>
                  )}
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Age Group
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Fee
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Phone
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Joined
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedPlayers.map((p) => {
                  const ageGroup = getPlayerAgeGroup(p.dob, ageGroups);
                  return (
                    <tr
                      key={p.publicId}
                      className={`hover:bg-slate-50 transition-colors ${!p.active ? "opacity-60" : ""}`}
                    >
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(p.publicId)}
                          onChange={() => toggleSelectPlayer(p.publicId)}
                          onClick={(e) => e.stopPropagation()}
                          className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => {
                            if (p.photoUrl)
                              setLightboxUrl(getImageUrl(p.photoUrl) || null);
                          }}
                        >
                          {p.photoUrl && (
                            <img
                              src={getImageUrl(p.photoUrl) || undefined}
                              alt={p.displayName}
                              className="w-10 h-10 rounded-full object-cover border-2 border-slate-200 cursor-pointer hover:ring-2 hover:ring-blue-400 transition"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                                e.currentTarget.nextElementSibling?.classList.remove("hidden");
                              }}
                            />
                          )}
                          <div
                            className={`w-10 h-10 rounded-full bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center border-2 border-slate-200 ${p.photoUrl ? "hidden" : ""}`}
                          >
                            <span className="text-xs font-bold text-blue-600">
                              {p.displayName.charAt(0)}
                            </span>
                          </div>
                        </button>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-sm text-slate-700">
                          {p.publicId}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-medium text-slate-900">
                          {p.displayName}
                        </span>
                        {p.excludeFromAttendance && (
                          <div className="mt-0.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <CalendarOff size={9} />
                              Attendance excluded
                            </span>
                          </div>
                        )}
                      </td>
                      {isSuperAdmin && (
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 text-sm text-slate-600">
                            <Building2 size={13} className="text-slate-400" />
                            {getBranchName(p.branchId)}
                          </div>
                        </td>
                      )}
                      <td className="px-6 py-4">
                        {ageGroup && ageGroup !== "Senior" ? (
                          <span className="inline-flex px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                            Eligible for {ageGroup} KSCA
                          </span>
                        ) : ageGroup === "Senior" ? (
                          <span className="text-xs text-slate-500">Senior</span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {p.feeType ? (
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold w-fit ${
                                p.feeType === "ANNUAL"
                                  ? "bg-indigo-100 text-indigo-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {p.feeType}
                            </span>
                            {p.feeStatus && (
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold w-fit ${
                                  p.feeStatus === "PAID"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : p.feeStatus === "OVERDUE"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {p.feeStatus}
                              </span>
                            )}
                            {p.nextDueOn && p.feeStatus !== "PAID" && (
                              <span className="text-[10px] text-slate-400">
                                Due:{" "}
                                {new Date(p.nextDueOn).toLocaleDateString(
                                  "en-GB",
                                  { day: "numeric", month: "short" },
                                )}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-600">
                          {p.profession}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-600">
                          {displayPhone(p)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-slate-600">
                          {p.joiningDate ? formatDate(p.joiningDate) : "-"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                            p.active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {p.active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isSuperAdmin && p.external && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteConfirm({ open: true, player: p });
                              }}
                              className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                              title="Delete external player"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setToggleConfirm({ open: true, player: p });
                                setToggleReason("");
                              }}
                              className={`p-2 rounded-lg transition ${
                                p.active
                                  ? "text-amber-500 hover:text-amber-700 hover:bg-amber-50"
                                  : "text-emerald-500 hover:text-emerald-700 hover:bg-emerald-50"
                              }`}
                              title={p.active ? "Mark Inactive" : "Mark Active"}
                            >
                              {p.active ? (
                                <UserMinus size={15} />
                              ) : (
                                <UserCheck size={15} />
                              )}
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openEmailReportModal(p);
                              }}
                              className="p-2 rounded-lg transition text-blue-500 hover:text-blue-700 hover:bg-blue-50"
                              title="Email analysis report to parent"
                            >
                              <Mail size={15} />
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleAttendanceExclusion(p);
                            }}
                            className={`p-2 rounded-lg transition ${
                              p.excludeFromAttendance
                                ? "text-amber-500 hover:text-amber-700 hover:bg-amber-50"
                                : "text-slate-300 hover:text-slate-500 hover:bg-slate-100"
                            }`}
                            title={
                              p.excludeFromAttendance
                                ? "Re-include in attendance"
                                : "Exclude from attendance"
                            }
                          >
                            <CalendarOff size={15} />
                          </button>
                          <button
                            onClick={() =>
                              navigate(`/admin/players/${p.publicId}`)
                            }
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition shadow-sm"
                          >
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── PAGINATION ── */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-4 py-3 gap-3">
            <p className="text-xs text-slate-500">
              {startIndex + 1}–
              {Math.min(startIndex + ITEMS_PER_PAGE, filteredPlayers.length)} of{" "}
              {filteredPlayers.length}
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) pageNum = i + 1;
                else if (currentPage <= 3) pageNum = i + 1;
                else if (currentPage >= totalPages - 2)
                  pageNum = totalPages - 4 + i;
                else pageNum = currentPage - 2 + i;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-8 h-8 rounded-lg text-xs font-medium transition ${
                      currentPage === pageNum
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              <button
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* ── EMPTY STATE ── */}
        {filteredPlayers.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            <Search size={40} className="mx-auto text-slate-300 mb-3" />
            <h3 className="text-base font-semibold text-slate-700 mb-1">
              No players found
            </h3>
            <p className="text-sm text-slate-400">
              Try adjusting your search or filters
            </p>
          </div>
        )}
      </div>

      {/* ── DELETE CONFIRM MODAL ── */}
      {deleteConfirm.open && deleteConfirm.player && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                  <Trash2 size={15} className="text-red-600" />
                </div>
                <h3 className="font-semibold text-slate-900">Delete Player</h3>
              </div>
              <button
                onClick={() => setDeleteConfirm({ open: false, player: null })}
                className="text-slate-400 hover:text-slate-600 transition p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              <div className="bg-red-50 border border-red-100 rounded-lg p-3">
                <p className="text-sm text-slate-700">
                  You are about to permanently delete{" "}
                  <span className="font-semibold text-slate-900">
                    {deleteConfirm.player.displayName}
                  </span>{" "}
                  <span className="font-mono text-xs text-slate-500">
                    ({deleteConfirm.player.publicId})
                  </span>
                  .
                </p>
              </div>

              {/* The dialog used to say "All associated records will also be deleted",
                  which was both frightening and wrong. Name what actually happens. */}
              <div className="space-y-2 text-xs">
                <div className="flex gap-2">
                  <span className="text-red-500 font-semibold shrink-0">Deleted</span>
                  <span className="text-slate-600">
                    Profile, batches, attendance, assessments, goals, practice days
                    and coaching records.
                  </span>
                </div>
                <div className="flex gap-2">
                  <span className="text-emerald-600 font-semibold shrink-0">Kept</span>
                  <span className="text-slate-600">
                    Fee payments, fee accounts and enquiries stay in the academy's
                    books under this player's name. Deleting someone must not change
                    last month's revenue.
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-400">
                This action cannot be undone.
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() =>
                    setDeleteConfirm({ open: false, player: null })
                  }
                  disabled={deleting}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteExt}
                  disabled={deleting}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {deleting ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── EMAIL ANALYSIS REPORT MODAL ──
          An email to a parent should not leave on one accidental click — this is the
          gate between the icon and the send, and it says exactly what goes and to whom. */}
      {emailReportConfirm.open && emailReportConfirm.player && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <Mail size={15} className="text-blue-600" />
                </div>
                <h3 className="font-semibold text-slate-900">
                  Email Analysis Report
                </h3>
              </div>
              <button
                onClick={() =>
                  setEmailReportConfirm({ open: false, player: null })
                }
                className="text-slate-400 hover:text-slate-600 transition p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700">
                Send{" "}
                <span className="font-semibold text-slate-900">
                  {emailReportConfirm.player.displayName}
                </span>
                's performance analysis report to:
              </p>

              <div>
                <input
                  type="email"
                  value={emailReportAddress}
                  onChange={(e) => setEmailReportAddress(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
                />
                {emailReportAddressChanged && (
                  <p className="text-xs text-amber-600 mt-1.5">
                    {emailReportConfirm.player.email?.trim()
                      ? "This is different from the email on file — sending will save it to the player's record."
                      : "This player has no email on file — sending will save this one to their record."}
                  </p>
                )}
              </div>

              <p className="text-xs text-slate-500">
                Includes every completed assessment on file for this player —
                ratings, coach summary and history. This cannot be recalled
                once sent.
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() =>
                    setEmailReportConfirm({ open: false, player: null })
                  }
                  disabled={sendingEmailReport}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendEmailReport}
                  disabled={sendingEmailReport || !emailReportAddress.trim()}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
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

      {/* ── TOGGLE STATUS MODAL ── */}
      {toggleConfirm.open && toggleConfirm.player && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    toggleConfirm.player.active
                      ? "bg-amber-100"
                      : "bg-emerald-100"
                  }`}
                >
                  {toggleConfirm.player.active ? (
                    <UserMinus size={15} className="text-amber-600" />
                  ) : (
                    <UserCheck size={15} className="text-emerald-600" />
                  )}
                </div>
                <h3 className="font-semibold text-slate-900">
                  {toggleConfirm.player.active
                    ? "Mark as Inactive"
                    : "Mark as Active"}
                </h3>
              </div>
              <button
                onClick={() => {
                  setToggleConfirm({ open: false, player: null });
                  setToggleReason("");
                }}
                className="text-slate-400 hover:text-slate-600 transition p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600">
                {toggleConfirm.player.active ? (
                  <>
                    <span className="font-semibold text-slate-900">
                      {toggleConfirm.player.displayName}
                    </span>{" "}
                    will be marked inactive but kept in the system. You can
                    reactivate them anytime.
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-slate-900">
                      {toggleConfirm.player.displayName}
                    </span>{" "}
                    will be marked active again.
                  </>
                )}
              </p>

              {toggleConfirm.player.active && (
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                    Reason <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={toggleReason}
                    onChange={(e) => setToggleReason(e.target.value)}
                    placeholder="e.g. Student stopped coming to academy"
                    rows={3}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                    autoFocus
                  />
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => {
                    setToggleConfirm({ open: false, player: null });
                    setToggleReason("");
                  }}
                  disabled={toggling}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleToggleStatus}
                  disabled={toggling}
                  className={`flex-1 py-2.5 text-sm font-medium text-white rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50 ${
                    toggleConfirm.player.active
                      ? "bg-amber-500 hover:bg-amber-600"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {toggling ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : toggleConfirm.player.active ? (
                    <UserMinus size={14} />
                  ) : (
                    <UserCheck size={14} />
                  )}
                  {toggling
                    ? "Updating..."
                    : toggleConfirm.player.active
                      ? "Mark Inactive"
                      : "Mark Active"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SEND SQUAD MODAL ── */}
      {showSquadModal && (
        <SendSquadModal
          players={
            selectedIds.size > 0
              ? filteredPlayers.filter((p) => selectedIds.has(p.publicId))
              : filteredPlayers
          }
          selectionMode={selectedIds.size > 0 ? "checkbox" : "filter"}
          filterLabel={selectedIds.size === 0 ? getFilterLabel() : ""}
          onClose={() => setShowSquadModal(false)}
        />
      )}

      {/* ── SHARE MODAL (Email only) ── */}
      <ShareModal
        isOpen={shareModal.open}
        onClose={() => setShareModal({ ...shareModal, open: false })}
        channel={shareModal.channel}
        playerCount={filteredPlayers.length}
        filterLabel={getFilterLabel()}
        playerPublicIds={getFilteredPublicIds()}
      />

      {/* ── BULK ATTENDANCE REPORT MODAL ── */}
      <BulkReportModal
        isOpen={bulkReportModal}
        onClose={() => setBulkReportModal(false)}
        selectedCount={selectedIds.size}
        allCount={filteredPlayers.length}
        onDownload={handleBulkAttendanceDownload}
        downloading={bulkReportDownloading}
      />
      {/* ── LIGHTBOX ── */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"
            onClick={() => setLightboxUrl(null)}
          >
            <X size={20} className="text-white" />
          </button>
          <img
            src={lightboxUrl}
            alt="Player photo"
            className="max-w-full max-h-[90vh] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

export default PlayersListPage;
