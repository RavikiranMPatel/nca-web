import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useFlag } from "../components/FeatureFlagContext";
import {
  Activity,
  Calendar,
  ClipboardList,
  Power,
  Settings,
  TrendingUp,
  Send,
  Dumbbell,
} from "lucide-react";
import {
  Users,
  UserCheck,
  UserX,
  Sun,
  Moon,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  AlertCircle,
  Image,
  UserPlus,
  List,
  Trophy,
  BarChart,
  MessageCircle,
  Shirt,
  History,
  CalendarDays,
  X,
  FileText,
} from "lucide-react";
import StatCard from "../components/StatCard";
import CyclesBehindCard from "../components/CyclesBehindCard";
import BroadcastModal from "../components/BroadcastModal";
import api from "../api/axios";

type DashboardSummary = {
  totalPlayers: number;
  activePlayers: number;
  inactivePlayers: number;
  malePlayers: number;
  femalePlayers: number;
  otherGenderPlayers: number;
  batchEnrollment: {
    batchId: string;
    batchName: string;
    startTime: string;
    playerCount: number;
  }[];
  todayPresent: number;
  todayAbsent: number;
  feesDueToday: number;
  overdueFees: number;
  monthlyFeeStudents: number;
  yearlyFeeStudents: number;
  otherFeePlanStudents: number;
  noFeePlanStudents: number;
  cyclesBehindCount: number;
  cyclesBehindPlayers: number;
  cyclesBehindAmount: number;
  cyclesBehindInactiveCount: number;
  cyclesBehindInactivePlayers: number;
  cyclesBehindInactiveAmount: number;
  cyclesBehindExcusedCount: number;
  cyclesBehindExcusedAmount: number;
  pendingStatReviews: number;
};

// ─── Action card — full-color on mobile, same on desktop ───────
function ActionCard({
  icon: Icon,
  title,
  description,
  onClick,
  gradient,
  textLight,
}: {
  icon: any;
  title: string;
  description: string;
  onClick: () => void;
  gradient: string;
  textLight: string;
}) {
  return (
    <div
      onClick={onClick}
      className={`${gradient} p-4 md:p-6 rounded-xl cursor-pointer active:scale-95 md:hover:scale-105 transition-transform shadow-sm md:shadow-lg`}
    >
      <div className="flex items-center gap-3 mb-1.5 md:mb-3">
        <Icon size={22} className="text-white flex-shrink-0" />
        <h3 className="text-sm md:text-base font-semibold text-white leading-tight">
          {title}
        </h3>
      </div>
      <p className={`text-xs ${textLight} leading-relaxed hidden md:block`}>
        {description}
      </p>
      {/* Mobile: show shorter description inline */}
      <p className={`text-xs ${textLight} leading-relaxed md:hidden`}>
        {description.length > 48 ? description.slice(0, 48) + "…" : description}
      </p>
    </div>
  );
}

// ─── Plain card (white bg, used in Other Management) ───────────
function PlainCard({
  icon: Icon,
  title,
  description,
  onClick,
  iconColor = "text-blue-600",
}: {
  icon: any;
  title: string;
  description: string;
  onClick: () => void;
  iconColor?: string;
}) {
  return (
    <div
      onClick={onClick}
      className="bg-white p-4 md:p-6 rounded-xl shadow-sm hover:shadow-md cursor-pointer active:scale-95 transition-all border border-gray-100"
    >
      <div className="flex items-center gap-3 mb-1">
        <Icon size={20} className={`${iconColor} flex-shrink-0`} />
        <h3 className="text-sm md:text-base font-semibold text-gray-800">
          {title}
        </h3>
      </div>
      <p className="text-xs text-gray-500 leading-relaxed ml-8">
        {description}
      </p>
    </div>
  );
}

// ─── Section header ─────────────────────────────────────────────
function SectionHeader({
  icon: Icon,
  title,
  iconColor = "text-blue-600",
}: {
  icon?: any;
  title: string;
  iconColor?: string;
}) {
  return (
    <div className="flex items-center gap-2 mb-3">
      {Icon && <Icon size={18} className={iconColor} />}
      <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
        {title}
      </h2>
    </div>
  );
}

function AdminDashboard() {
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showBroadcast, setShowBroadcast] = useState(false);

  // Fee-plan drill-downs — Monthly/Yearly/Other/No-Plan all share one modal
  // and one fetch path, just pointed at a different endpoint, so the four
  // cards can't drift into four different list behaviors.
  type FeePlanDrillDownKind = "monthly" | "yearly" | "other" | "no-plan";
  const FEE_DRILL_DOWN: Record<
    FeePlanDrillDownKind,
    { endpoint: string; title: string; emptyMessage: string }
  > = {
    monthly: {
      endpoint: "/admin/dashboard/monthly-fee-players",
      title: "Monthly Fee Students",
      emptyMessage: "No active students on a monthly plan right now.",
    },
    yearly: {
      endpoint: "/admin/dashboard/yearly-fee-players",
      title: "Yearly Fee Students",
      emptyMessage: "No active students on a yearly plan right now.",
    },
    other: {
      endpoint: "/admin/dashboard/other-fee-plan-players",
      title: "Other Fee Plans",
      emptyMessage: "No active students on another plan type right now.",
    },
    "no-plan": {
      endpoint: "/admin/dashboard/no-fee-plan-players",
      title: "Players With No Fee Plan",
      emptyMessage: "Every real student is on a fee plan.",
    },
  };

  const [drillDownKind, setDrillDownKind] = useState<FeePlanDrillDownKind | null>(null);
  const [drillDownPlayers, setDrillDownPlayers] = useState<
    { publicId: string; displayName: string; batch: string; planName: string | null }[] | null
  >(null);
  const [loadingDrillDown, setLoadingDrillDown] = useState(false);

  const openDrillDown = (kind: FeePlanDrillDownKind) => {
    setDrillDownKind(kind);
    setDrillDownPlayers(null);
    setLoadingDrillDown(true);
    api
      .get(FEE_DRILL_DOWN[kind].endpoint)
      .then((res) => setDrillDownPlayers(res.data))
      .catch(() => setDrillDownPlayers([]))
      .finally(() => setLoadingDrillDown(false));
  };

  const role = localStorage.getItem("userRole");
  const isSuperAdmin = role === "ROLE_SUPER_ADMIN";

  const showPerformance = useFlag("MODULE_PERFORMANCE_ENABLED");
  const showCricketStats = useFlag("SECTION_CRICKET_STATS_ENABLED");
  const showBatches = useFlag("MODULE_BATCHES_ENABLED");
  const showEnquiries = useFlag("MODULE_ENQUIRIES_ENABLED");
  const showCoaching = useFlag("MODULE_COACHING_ENABLED");
  const showMatches = useFlag("MODULE_MATCHES_ENABLED");
  const showTournaments = useFlag("MODULE_TOURNAMENTS_ENABLED");
  const showSlotTemplates = useFlag("MODULE_SLOT_TEMPLATES_ENABLED");
  const showBookings = useFlag("MODULE_BOOKINGS_ENABLED");
  const showBmMembers = useFlag("MODULE_BM_MEMBERS_ENABLED");
  // useFlag defaults a missing key to true, so this tile is visible without any
  // setting being added — it can only be hidden by explicitly setting it false.
  const showWhatsAppInbox = useFlag("MODULE_WHATSAPP_INBOX_ENABLED");
  const showCalendar = useFlag("MODULE_CALENDAR_OVERRIDES_ENABLED");
  const showResources = useFlag("MODULE_RESOURCES_ENABLED");
  const showHomeSlider = useFlag("MODULE_HOME_SLIDER_ENABLED");
  const showCamps = useFlag("SUMMER_CAMP_ENABLED");
  const showRevenue = useFlag("MODULE_REVENUE_ENABLED");
  const showMerchandise = useFlag("MODULE_MERCHANDISE_ENABLED");

  useEffect(() => {
    setLoading(true);
    api
      .get("/admin/dashboard/summary")
      .then((res) => {
        setSummary(res.data);
        setError(null);
      })
      .catch((err) => {
        if (err.response?.status === 403) {
          setError("Access denied. Please log in as an admin.");
        } else {
          setError("Failed to load dashboard data");
        }
        setSummary(null);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-500">Loading dashboard…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] px-4">
        <div className="text-center max-w-sm w-full">
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 mb-4">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-red-900 mb-1">
              {error}
            </h2>
            <p className="text-xs text-red-600">
              Please check your login status and permissions.
            </p>
          </div>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition"
            >
              Retry
            </button>
            <button
              onClick={() => navigate("/login")}
              className="px-4 py-2 bg-slate-600 text-white rounded-lg text-sm hover:bg-slate-700 transition"
            >
              Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="text-center py-12 text-sm text-slate-500">
        No dashboard data available
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-4">
      {/* ── PAGE TITLE — mobile compact, desktop full ── */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">
          Admin Dashboard
        </h1>
      </div>

      {/* ═══════════════ OVERVIEW ═══════════════ */}
      <section>
        <SectionHeader title="Overview" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          <StatCard
            label="Total Players"
            value={summary.totalPlayers}
            icon={Users}
            onClick={() => navigate("/admin/players")}
          />
          <StatCard
            label="Active Players"
            value={summary.activePlayers}
            icon={UserCheck}
            color="green"
            onClick={() => navigate("/admin/players?status=active")}
          />
          <StatCard
            label="Inactive"
            value={summary.inactivePlayers}
            icon={UserX}
            color="red"
            onClick={() => navigate("/admin/players?status=inactive")}
          />
          <StatCard
            label="Boys"
            value={summary.malePlayers}
            icon={Users}
            onClick={() => navigate("/admin/players?gender=MALE")}
          />
          <StatCard
            label="Girls"
            value={summary.femalePlayers}
            icon={Users}
            onClick={() => navigate("/admin/players?gender=FEMALE")}
          />
          {/* One card per active REGULAR batch (actual headcount), not the old
              Morning/Evening/Both split — that bucketed every batch into two AM/PM
              groups, which stopped meaning anything once this academy ran more than
              one batch per half of the day. */}
          {summary.batchEnrollment.map((b) => (
            <StatCard
              key={b.batchId}
              label={b.batchName}
              value={b.playerCount}
              icon={parseInt(b.startTime.split(":")[0], 10) < 12 ? Sun : Moon}
              color={parseInt(b.startTime.split(":")[0], 10) < 12 ? "orange" : "blue"}
              onClick={() =>
                navigate(`/admin/players?batch=${encodeURIComponent(b.batchName.toLowerCase())}`)
              }
            />
          ))}
          <StatCard
            label="Present Today"
            value={summary.todayPresent}
            icon={CheckCircle}
            color="green"
            onClick={() => navigate("/admin/attendance")}
          />
          <StatCard
            label="Absent Today"
            value={summary.todayAbsent}
            icon={XCircle}
            color="red"
            onClick={() => navigate("/admin/attendance")}
          />
          <StatCard
            label="Due Soon"
            value={summary.feesDueToday}
            icon={Clock}
            color="orange"
            onClick={() => navigate("/admin/fees-due?status=DUE")}
          />
          <StatCard
            label="Overdue"
            value={summary.overdueFees}
            icon={AlertTriangle}
            color="red"
            onClick={() => navigate("/admin/fees-due?status=OVERDUE")}
          />
          <StatCard
            label="Monthly Fee Students"
            value={summary.monthlyFeeStudents}
            icon={Calendar}
            color="blue"
            onClick={() => openDrillDown("monthly")}
          />
          <StatCard
            label="Yearly Fee Students"
            value={summary.yearlyFeeStudents}
            icon={CalendarDays}
            color="green"
            onClick={() => openDrillDown("yearly")}
          />
          <StatCard
            label="Other Fee Plans"
            value={summary.otherFeePlanStudents}
            icon={Calendar}
            color="orange"
            onClick={() => openDrillDown("other")}
          />
          <StatCard
            label="No Fee Plan"
            value={summary.noFeePlanStudents}
            icon={AlertCircle}
            color={summary.noFeePlanStudents > 0 ? "red" : "green"}
            onClick={() => openDrillDown("no-plan")}
          />
          <CyclesBehindCard
            cycles={summary.cyclesBehindCount}
            players={summary.cyclesBehindPlayers}
            amount={summary.cyclesBehindAmount}
            inactiveCycles={summary.cyclesBehindInactiveCount}
            inactivePlayers={summary.cyclesBehindInactivePlayers}
            inactiveAmount={summary.cyclesBehindInactiveAmount}
            excusedCycles={summary.cyclesBehindExcusedCount}
            excusedAmount={summary.cyclesBehindExcusedAmount}
            onClick={() => navigate("/admin/cycles-behind")}
          />
          {showCricketStats && summary.pendingStatReviews > 0 && (
            <StatCard
              label="Stat Reviews"
              value={summary.pendingStatReviews}
              icon={BarChart}
              color="orange"
              onClick={() => navigate("/admin/cricket-stats/pending")}
            />
          )}
        </div>
      </section>

      {/* ═══════════════ CRICKET MANAGEMENT ═══════════════ */}
      <section>
        <SectionHeader
          icon={Trophy}
          title="Cricket Management"
          iconColor="text-blue-600"
        />
        {/* Mobile: 2-col compact grid | Desktop: 4-col */}
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <ActionCard
            icon={UserPlus}
            title="Register Player"
            description="Add a new player with complete profile and photo"
            onClick={() => navigate("/admin/players/register")}
            gradient="bg-gradient-to-br from-blue-500 to-blue-600"
            textLight="text-blue-100"
          />
          <ActionCard
            icon={List}
            title="View Players"
            description="Browse, search, and manage player profiles"
            onClick={() => navigate("/admin/players")}
            gradient="bg-gradient-to-br from-green-500 to-green-600"
            textLight="text-green-100"
          />
          <ActionCard
            icon={FileText}
            title="Registration Forms"
            description="Create shareable forms for camps, trials and announcements"
            onClick={() => navigate("/admin/registration-forms")}
            gradient="bg-gradient-to-br from-cyan-500 to-cyan-600"
            textLight="text-cyan-100"
          />
          {showPerformance && (
            <ActionCard
              icon={ClipboardList}
              title="Performance"
              description="Assess player skills, fitness, diet & mental performance"
              onClick={() => navigate("/admin/player-assessment")}
              gradient="bg-gradient-to-br from-teal-500 to-teal-600"
              textLight="text-teal-100"
            />
          )}
          {showCricketStats && (
            <ActionCard
              icon={BarChart}
              title="Cricket Stats"
              description="Record match performance for players"
              onClick={() => navigate("/admin/cricket-stats/add")}
              gradient="bg-gradient-to-br from-orange-500 to-orange-600"
              textLight="text-orange-100"
            />
          )}
          {isSuperAdmin && showBatches && (
            <ActionCard
              icon={Clock}
              title="Batches"
              description="Create and manage training batches with custom timings"
              onClick={() => navigate("/admin/batches")}
              gradient="bg-gradient-to-br from-purple-500 to-purple-600"
              textLight="text-purple-100"
            />
          )}
          {showEnquiries && (
            <ActionCard
              icon={MessageCircle}
              title="Enquiries"
              description="Track and manage player enquiries and follow-ups"
              onClick={() => navigate("/admin/enquiries")}
              gradient="bg-gradient-to-br from-pink-500 to-pink-600"
              textLight="text-pink-100"
            />
          )}
          {showCoaching && (
            <ActionCard
              icon={UserCheck}
              title="1-on-1 Coaching"
              description="Track practice, goals & match performance for individual players"
              onClick={() => navigate("/admin/coaching")}
              gradient="bg-gradient-to-br from-indigo-500 to-indigo-600"
              textLight="text-indigo-100"
            />
          )}
          {showMatches && (
            <ActionCard
              icon={Activity}
              title="Matches & Scoring"
              description="Score live matches, view scorecards and share with players"
              onClick={() => navigate("/admin/cricket/matches")}
              gradient="bg-gradient-to-br from-cyan-500 to-blue-600"
              textLight="text-cyan-100"
            />
          )}
          {isSuperAdmin && showTournaments && (
            <ActionCard
              icon={Trophy}
              title="Tournaments"
              description="Create and manage tournaments, fixtures and standings"
              onClick={() => navigate("/admin/cricket/tournaments")}
              gradient="bg-gradient-to-br from-yellow-500 to-orange-500"
              textLight="text-yellow-100"
            />
          )}
        </div>
      </section>

      {/* ═══════════════ SLOT & BOOKING ═══════════════ */}
      <section>
        <SectionHeader
          icon={Calendar}
          title="Slot & Booking Management"
          iconColor="text-purple-600"
        />
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {isSuperAdmin && showSlotTemplates && (
            <ActionCard
              icon={Clock}
              title="Slot Templates"
              description="Configure slot timings and pricing for different schedules"
              onClick={() => navigate("/admin/slot-templates")}
              gradient="bg-gradient-to-br from-purple-500 to-purple-600"
              textLight="text-purple-100"
            />
          )}
          {showBookings && (
            <ActionCard
              icon={List}
              title="All Bookings"
              description="See all user bookings and payments"
              onClick={() => navigate("/admin/bookings")}
              gradient="bg-gradient-to-br from-green-500 to-green-600"
              textLight="text-green-100"
            />
          )}
          {showWhatsAppInbox && (
            <ActionCard
              icon={MessageCircle}
              title="WhatsApp Inbox"
              description="Read replies from parents and reply back"
              onClick={() => navigate("/admin/whatsapp")}
              gradient="bg-gradient-to-br from-green-500 to-emerald-600"
              textLight="text-green-100"
            />
          )}
          {showBmMembers && (
            <ActionCard
              icon={UserCheck}
              title="BM Members"
              description="Manage bowling machine subscribers, logged-in users and guests"
              onClick={() => navigate("/admin/members")}
              gradient="bg-gradient-to-br from-teal-500 to-teal-600"
              textLight="text-teal-100"
            />
          )}
          {showCalendar && (
            <ActionCard
              icon={Calendar}
              title="Calendar View"
              description="Override specific dates for holidays and events"
              onClick={() => navigate("/admin/date-overrides")}
              gradient="bg-gradient-to-br from-orange-500 to-orange-600"
              textLight="text-orange-100"
            />
          )}
          {showResources && (
            <ActionCard
              icon={Power}
              title="Resources"
              description="Enable/disable wickets and courts"
              onClick={() => navigate("/admin/resources")}
              gradient="bg-gradient-to-br from-blue-500 to-blue-600"
              textLight="text-blue-100"
            />
          )}
        </div>
      </section>

      {/* ═══════════════ OTHER MANAGEMENT ═══════════════ */}
      <section>
        <SectionHeader title="Other Management" />
        {/* Plain white cards — 2-col on mobile */}
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {showHomeSlider && (
            <PlainCard
              icon={Image}
              title="Home Slider"
              description="Manage homepage banners and announcements"
              onClick={() => navigate("/admin/slider")}
              iconColor="text-blue-600"
            />
          )}
          {isSuperAdmin && (
            <PlainCard
              icon={Users}
              title="Users"
              description="Manage players, parents and admins"
              onClick={() => navigate("/admin/users")}
              iconColor="text-blue-600"
            />
          )}
          <PlainCard
            icon={History}
            title="Audit Log"
            description="Who did what — payments, fees, player and admin changes"
            onClick={() => navigate("/admin/audit-log")}
            iconColor="text-slate-600"
          />
          <PlainCard
            icon={CheckCircle}
            title="Attendance"
            description="Take and manage daily attendance"
            onClick={() => navigate("/admin/attendance")}
            iconColor="text-green-600"
          />
          <PlainCard
            icon={Dumbbell}
            title="Drills"
            description="Record practice and nets drill assessments by batch"
            onClick={() => navigate("/admin/drills")}
            iconColor="text-indigo-600"
          />
          {showCamps && (
            <ActionCard
              icon={Calendar}
              title="Camps"
              description="Manage camp programs and enrollments"
              onClick={() => navigate("/admin/summer-camps")}
              gradient="bg-gradient-to-br from-orange-500 to-orange-600"
              textLight="text-orange-100"
            />
          )}
          <ActionCard
            icon={Send}
            title="WA Broadcast"
            description="Send WhatsApp message to all players"
            onClick={() => setShowBroadcast(true)}
            gradient="bg-gradient-to-br from-green-500 to-emerald-600"
            textLight="text-green-100"
          />
          {isSuperAdmin && (
            <PlainCard
              icon={Settings}
              title="Academy Settings"
              description="Configure academy info, branding, and home page"
              onClick={() => navigate("/admin/settings")}
              iconColor="text-indigo-600"
            />
          )}
          {showMerchandise && (
            <ActionCard
              icon={Shirt}
              title="Merchandise"
              description="Track cap & t-shirt stock and what each player received"
              onClick={() => navigate("/admin/merchandise")}
              gradient="bg-gradient-to-br from-rose-500 to-rose-600"
              textLight="text-rose-100"
            />
          )}
          {isSuperAdmin && showRevenue && (
            <ActionCard
              icon={TrendingUp}
              title="Revenue"
              description="View combined fees & booking payments"
              onClick={() => navigate("/admin/revenue")}
              gradient="bg-gradient-to-br from-emerald-500 to-teal-600"
              textLight="text-emerald-100"
            />
          )}
        </div>
      </section>

      {showBroadcast && (
        <BroadcastModal onClose={() => setShowBroadcast(false)} />
      )}

      {/* ── FEE PLAN DRILL-DOWN ── shared by Monthly/Yearly/Other/No-Plan —
          Real students only in every one (GUEST/one-on-one placeholder records
          never carry a fee account by construction, so they're excluded the
          same way each card's own count excludes them). An empty list says so
          plainly instead of looking broken. */}
      {drillDownKind && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <h3 className="font-semibold text-gray-900">
                {FEE_DRILL_DOWN[drillDownKind].title}
              </h3>
              <button
                onClick={() => setDrillDownKind(null)}
                className="text-gray-400 hover:text-gray-600 transition p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              {loadingDrillDown && (
                <p className="text-sm text-gray-400 text-center py-6">Loading…</p>
              )}

              {!loadingDrillDown && drillDownPlayers?.length === 0 && (
                <div className="text-center py-8">
                  <CheckCircle className="mx-auto text-green-500 mb-2" size={32} />
                  <p className="text-sm font-medium text-gray-700">
                    {FEE_DRILL_DOWN[drillDownKind].emptyMessage}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Nothing to show here right now.
                  </p>
                </div>
              )}

              {!loadingDrillDown && drillDownPlayers && drillDownPlayers.length > 0 && (
                <div className="space-y-2">
                  {drillDownPlayers.map((p) => (
                    <div
                      key={p.publicId}
                      className="flex items-center justify-between gap-2 border border-gray-100 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">
                          {p.displayName}
                        </p>
                        <p className="text-xs text-gray-400 truncate">
                          {p.publicId}
                          {p.planName ? ` · ${p.planName}` : ""}
                          {p.batch ? ` · ${p.batch}` : ""}
                        </p>
                      </div>
                      <button
                        onClick={() => navigate(`/admin/players/${p.publicId}`)}
                        className="flex-shrink-0 text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        View
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
