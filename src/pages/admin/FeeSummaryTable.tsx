import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Calendar, X } from "lucide-react";
import api from "../../api/axios";
import { toast } from "react-hot-toast";
import PlayerAvatar from "../../components/player/PlayerAvatar";

export type FeeCollectionSummaryRow = {
  playerPublicId: string;
  feeAccountPublicId: string;
  playerName: string;
  phone: string | null;
  parentsPhone: string | null;
  feePlanName: string;
  feeType: "MONTHLY" | "ANNUAL" | "OTHER";
  feeStatus: "PAID" | "DUE" | "OVERDUE";
  planAmount: number;
  lastPaidOn: string | null;
  nextDueOn: string | null;
  hasInstallmentPlan: boolean;
  installmentTotal: number | null;
  installmentPaid: number | null;
  installmentBalance: number | null;
  overdueInstallments: number;
  pendingInstallments: number;
  /**
   * The next unpaid installment, earliest due date first. Null for a monthly account
   * with no plan, and for a plan whose installments are all settled.
   *
   * "Next unpaid", never "upcoming": every unpaid installment in production is already
   * past its due date, so a forward-looking label would be wrong on every row.
   */
  nextInstallment: {
    number: number;
    dueDate: string;
    balance: number;
    status: "PENDING" | "PARTIAL" | "OVERDUE";
  } | null;
  photoUrl?: string | null;
  gender?: string | null;

  // ── Reminder tracking (V64) ──
  /** When the most recent tracked reminder was sent. Null until one exists. */
  lastReminderAt: string | null;
  lastReminderLeg: "PRE_DUE" | "POST_DUE" | "MONTHLY" | "INSTALLMENT_OVERDUE" | null;
  lastReminderStatus:
    | "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED" | "UNDELIVERED" | null;
  lastReminderError: string | null;
  reminderCount: number;
  /**
   * Null unless an inbound arrived AFTER the reminder above. Deliberately never `false`:
   * "no reply" would claim we asked and were ignored, and before the first tracked
   * reminder there is nothing to have replied to. A dash is the honest render.
   */
  replied: {
    at: string;
    threadPublicId: string;
    preview: string | null;
    /** Other players reachable on the same number. Non-empty means shared. */
    sharedWith: string[];
  } | null;
};

/**
 * Whole days between an instant and now, both resolved in Asia/Kolkata.
 *
 * en-CA gives YYYY-MM-DD, and both sides are rebuilt with Date.UTC from those parts, so
 * this is a pure calendar-day count with no timezone shift. Never toISOString(): between
 * 00:00 and 05:29 IST that reports yesterday.
 */
const daysAgoIST = (iso: string): number => {
  const parts = (d: Date) =>
    d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).split("-").map(Number);
  const [ay, am, ad] = parts(new Date(iso));
  const [by, bm, bd] = parts(new Date());
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
};

const agoLabel = (iso: string) => {
  const d = daysAgoIST(iso);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  return `${d} days ago`;
};

const LEG_LABEL: Record<string, string> = {
  PRE_DUE: "pre-due",
  POST_DUE: "overdue",
  MONTHLY: "monthly",
  INSTALLMENT_OVERDUE: "overdue",
};

/**
 * Delivery state as WhatsApp itself presents it. SENT is not delivery — it means Twilio
 * accepted the message — so it stays grey and single-ticked.
 */
const DELIVERY: Record<string, { label: string; cls: string; tick: string }> = {
  QUEUED: { label: "Queued", cls: "text-slate-400", tick: "○" },
  SENT: { label: "Sent", cls: "text-slate-500", tick: "✓" },
  DELIVERED: { label: "Delivered", cls: "text-slate-600", tick: "✓✓" },
  READ: { label: "Read", cls: "text-blue-600", tick: "✓✓" },
  FAILED: { label: "Failed", cls: "text-red-600", tick: "!" },
  UNDELIVERED: { label: "Undelivered", cls: "text-red-600", tick: "!" },
};

/**
 * "Never paid" — the real content of a DUE status, which the status badge did not convey.
 *
 * refreshStatus pins any account with a null lastPaidOn to DUE regardless of its due
 * date, so DUE conflated two unrelated things: "due soon" and "has never paid us". 9 of
 * 13 DUE rows have never been paid, one of them due June 2027 — a date-proximity badge
 * said nothing useful about any of them.
 *
 * Deliberately NOT styled as a status pill. It is a fact about the account's history, not
 * a third value in the PAID/DUE/OVERDUE vocabulary those pills belonged to, and making it
 * look like one would just rename the problem.
 */
function NeverPaidMarker({ row }: { row: FeeCollectionSummaryRow }) {
  if (row.lastPaidOn !== null) return null;
  return (
    <span className="flex items-center gap-1 text-[11px] font-medium text-amber-700 whitespace-nowrap">
      <AlertTriangle size={11} className="shrink-0" />
      Never paid
    </span>
  );
}

/**
 * The next unpaid installment.
 *
 * Renders nothing at all when there is none — blank, not a dash. A monthly account has no
 * installments by design and its date already sits in Next Due, so a dash there would
 * imply missing data rather than an inapplicable column.
 *
 * This is the cell that surfaces an account whose own status disagrees with its plan: a
 * fee account can read PAID off a direct payment while an ACTIVE installment plan still
 * has money outstanding, because refreshStatus never consults installments.
 */
function NextInstallmentCell({ row }: { row: FeeCollectionSummaryRow }) {
  const n = row.nextInstallment;
  if (!n) return null;
  const overdue = n.status === "OVERDUE";
  return (
    <div className="space-y-0.5">
      <div className={`text-sm font-semibold ${overdue ? "text-red-600" : "text-slate-800"}`}>
        ₹{n.balance.toLocaleString("en-IN")}
      </div>
      <div className={`text-[11px] whitespace-nowrap ${overdue ? "text-red-500" : "text-slate-400"}`}>
        #{n.number} · {fmtDate(n.dueDate)}
        {overdue && " · overdue"}
      </div>
      {/* The plan's whole outstanding balance, shown ONLY when more than one installment
          is unpaid and it therefore differs from the figure above. Every plan in
          production currently has exactly one unpaid installment, so this stays hidden —
          but without it, replacing the old total-only cell would silently drop the total
          the first time a plan falls two behind. */}
      {row.overdueInstallments + row.pendingInstallments > 1 &&
        row.installmentBalance !== null && (
          <div className="text-[11px] text-slate-400 whitespace-nowrap">
            ₹{row.installmentBalance.toLocaleString("en-IN")} outstanding in total
          </div>
        )}
    </div>
  );
}

/**
 * The reminder cell: when it was sent, how it was delivered, and whether anything came
 * back. A dash when no reminder has been tracked for this account — which is every row
 * until the 09:00 job next runs, and is the intended state rather than a gap to fill.
 */
function ReminderCell({ row }: { row: FeeCollectionSummaryRow }) {
  if (!row.lastReminderAt) {
    return <span className="text-slate-300">—</span>;
  }
  const d = row.lastReminderStatus ? DELIVERY[row.lastReminderStatus] : null;
  const failed =
    row.lastReminderStatus === "FAILED" || row.lastReminderStatus === "UNDELIVERED";
  const shared = (row.replied?.sharedWith.length ?? 0) > 0;

  return (
    <div className="space-y-0.5">
      <div className="text-xs text-slate-700 whitespace-nowrap">
        {agoLabel(row.lastReminderAt)}
        {row.lastReminderLeg && (
          <span className="text-slate-400">
            {" "}· {LEG_LABEL[row.lastReminderLeg] ?? row.lastReminderLeg.toLowerCase()}
          </span>
        )}
        {row.reminderCount > 1 && (
          <span className="text-slate-400"> · {row.reminderCount} sent</span>
        )}
      </div>

      {d && (
        <div
          className={`text-[11px] ${d.cls} whitespace-nowrap`}
          title={failed && row.lastReminderError ? row.lastReminderError : undefined}
        >
          <span className="font-semibold">{d.tick}</span> {d.label}
        </div>
      )}

      {row.replied && (
        // Shared numbers are amber and name the other player. The reply is shown on BOTH
        // siblings' rows and attributed to neither: WhatsApp gives a number and the words,
        // and "Paid" identifies nobody. Guessing the overdue sibling would have been wrong
        // the one time this actually happened.
        <a
          href="/admin/whatsapp"
          className={`block text-[11px] hover:underline ${
            shared ? "text-amber-700" : "text-emerald-700"
          }`}
          title={row.replied.preview ?? undefined}
        >
          {shared ? "⚠ " : "💬 "}
          Replied {agoLabel(row.replied.at)}
          {shared && (
            <span className="text-amber-600">
              {" "}— shared number, also reaches {row.replied.sharedWith.join(", ")}
            </span>
          )}
        </a>
      )}
    </div>
  );
}

type StatusFilter = "ALL" | "DUE" | "OVERDUE" | "PAID";
type TypeFilter = "ALL" | "MONTHLY" | "ANNUAL" | "OTHER";

const fmtDate = (d: string | null) => {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

type Props = {
  rows: FeeCollectionSummaryRow[];
  initialStatusFilter?: string | null;
  onRefresh: () => Promise<void>;
  upiId?: string;
  upiQrUrl?: string;
  academyName?: string;
  bookingPhone?: string;
};

export function FeeSummaryTable({
  rows,
  initialStatusFilter,
  onRefresh,
  upiId,
  upiQrUrl,
  academyName,
  bookingPhone,
}: Props) {
  const [feeStatusFilter, setFeeStatusFilter] = useState<StatusFilter>(() => {
    const s = (initialStatusFilter ?? "").toUpperCase();
    // ?status=OVERDUE isolates to the overdue-only tile (the dashboard's Overdue card
    // links here so it opens the actual call list, not Due+Overdue mixed together).
    // ?status=PAID selects the Paid tab. ?status=DUE and everything else default to
    // the combined Due/Overdue tab.
    if (s === "OVERDUE") return "OVERDUE";
    return s === "PAID" ? "PAID" : "DUE";
  });
  const [feeTypeFilter, setFeeTypeFilter] = useState<TypeFilter>("ALL");
  const [feeSummarySearch, setFeeSummarySearch] = useState("");
  const [editDueDateRow, setEditDueDateRow] =
    useState<FeeCollectionSummaryRow | null>(null);
  const [editDueDateValue, setEditDueDateValue] = useState("");
  const [savingDueDate, setSavingDueDate] = useState(false);

  const handleUpdateDueDate = async () => {
    if (!editDueDateRow || !editDueDateValue) return;
    setSavingDueDate(true);
    try {
      await api.patch(
        `/admin/fees/accounts/${editDueDateRow.feeAccountPublicId}/due-date?dueDate=${editDueDateValue}`,
      );
      toast.success(`Due date updated for ${editDueDateRow.playerName}`);
      setEditDueDateRow(null);
      await onRefresh();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update due date");
    } finally {
      setSavingDueDate(false);
    }
  };

  const monthly = rows.filter((r) => r.feeType === "MONTHLY");
  const annual = rows.filter((r) => r.feeType === "ANNUAL");
  const overdue = rows.filter((r) => r.feeStatus === "OVERDUE");
  const due = rows.filter((r) => r.feeStatus === "DUE");

  const filtered = rows.filter((r) => {
    const matchType = feeTypeFilter === "ALL" || r.feeType === feeTypeFilter;
    const matchStatus =
      feeStatusFilter === "ALL" ||
      r.feeStatus === feeStatusFilter ||
      (feeStatusFilter === "DUE" &&
        (r.feeStatus === "DUE" || r.feeStatus === "OVERDUE"));
    const matchSearch =
      !feeSummarySearch ||
      r.playerName.toLowerCase().includes(feeSummarySearch.toLowerCase());
    return matchType && matchStatus && matchSearch;
  });

  const whatsappHref = (row: FeeCollectionSummaryRow) => {
    const phone = (row.parentsPhone || row.phone || "").replace(/\D/g, "");
    const academy = academyName?.trim() || "NextGen Cricket Academy";

    const WAVE   = "\u{1F44B}"; // 👋
    const CAL    = "\u{1F4C5}"; // 📅
    const MONY   = "\u{1F4B0}"; // 💰
    const PRAY   = "\u{1F64F}"; // 🙏
    const CAMERA = "\u{1F4F8}"; // 📸
    const MOBILE = "\u{1F4F2}"; // 📲

    // Real pending balance: installmentBalance covers partial-payment cases;
    // planAmount is the fallback for non-installment accounts.
    const amount = row.hasInstallmentPlan && row.installmentBalance
      ? row.installmentBalance
      : row.planAmount;

    const dueLine   = `${CAL} Due date: *${fmtDate(row.nextDueOn)}*`;
    const amountLine = `${MONY} Amount due: *₹${Number(amount).toLocaleString("en-IN")}*`;

    const dueMonth = row.nextDueOn
      ? new Date(row.nextDueOn)
          .toLocaleString("en-US", { month: "short", year: "numeric" })
          .replace(" ", "")
      : "";
    const safePn = encodeURIComponent(academy);
    const tn = encodeURIComponent(
      `Fee-${row.playerName.replace(/[^\w\s]/g, "").trim()}-${dueMonth}`,
    );
    const upiDeepLink = upiId?.trim()
      ? `upi://pay?pa=${upiId.trim()}&pn=${safePn}&am=${amount}&cu=INR&tn=${tn}`
      : "";

    const closingLine = bookingPhone?.trim()
      ? `Just a friendly reminder. Questions? Call *${bookingPhone.trim()}*.`
      : "Just a friendly reminder.";

    const absQrUrl = upiQrUrl?.trim()
      ? upiQrUrl.startsWith("http")
        ? upiQrUrl.trim()
        : `${window.location.origin}${upiQrUrl.trim()}`
      : "";

    const msg = [
      `Hi ${row.playerName} ${WAVE}`,
      ``,
      `*${academy}* fee reminder:`,
      ``,
      dueLine,
      amountLine,
      ...(upiDeepLink ? [upiDeepLink] : []),
      ...(absQrUrl ? [`${MOBILE} Pay via UPI QR: ${absQrUrl}`] : []),
      `${CAMERA} Please share a screenshot/UPI ref after paying — helps us confirm faster!`,
      ``,
      closingLine,
      ``,
      `Thank you! ${PRAY}`,
      `- Team ${academy}`,
    ].join("\n");

    const encoded = encodeURIComponent(msg);
    return `https://api.whatsapp.com/send/?phone=91${phone}&text=${encoded}`;
  };

  const openEditDueDate = (row: FeeCollectionSummaryRow) => {
    setEditDueDateValue(row.nextDueOn ? row.nextDueOn.split("T")[0] : "");
    setEditDueDateRow(row);
  };

  return (
    <div className="space-y-4">
      {/* ── Stat cards — 2-col on mobile, 4-col on sm+ ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          onClick={() => setFeeTypeFilter("ALL")}
          className={`rounded-xl p-4 border-2 text-left transition ${
            feeTypeFilter === "ALL"
              ? "bg-slate-800 border-slate-800 text-white"
              : "bg-white border-slate-200 hover:border-slate-400"
          }`}
        >
          <p
            className={`text-xs font-semibold uppercase mb-1 ${
              feeTypeFilter === "ALL" ? "text-slate-300" : "text-slate-500"
            }`}
          >
            All Players
          </p>
          <p
            className={`text-2xl font-bold ${
              feeTypeFilter === "ALL" ? "text-white" : "text-slate-800"
            }`}
          >
            {rows.length}
          </p>
          <p className="text-xs mt-0.5 text-slate-400">
            {overdue.length + due.length} pending / overdue
          </p>
        </button>
        <button
          onClick={() =>
            setFeeTypeFilter(feeTypeFilter === "MONTHLY" ? "ALL" : "MONTHLY")
          }
          className={`rounded-xl p-4 border-2 text-left transition ${
            feeTypeFilter === "MONTHLY"
              ? "bg-blue-600 border-blue-600 text-white"
              : "bg-blue-50 border-blue-200 hover:border-blue-400"
          }`}
        >
          <p
            className={`text-xs font-semibold uppercase mb-1 ${
              feeTypeFilter === "MONTHLY" ? "text-blue-100" : "text-blue-500"
            }`}
          >
            Monthly
          </p>
          <p
            className={`text-2xl font-bold ${
              feeTypeFilter === "MONTHLY" ? "text-white" : "text-blue-700"
            }`}
          >
            {monthly.length}
          </p>
          <p
            className={`text-xs mt-0.5 ${
              feeTypeFilter === "MONTHLY" ? "text-blue-200" : "text-slate-400"
            }`}
          >
            {monthly.filter((r) => r.feeStatus !== "PAID").length} pending /
            overdue
          </p>
        </button>
        <button
          onClick={() =>
            setFeeTypeFilter(feeTypeFilter === "ANNUAL" ? "ALL" : "ANNUAL")
          }
          className={`rounded-xl p-4 border-2 text-left transition ${
            feeTypeFilter === "ANNUAL"
              ? "bg-indigo-600 border-indigo-600 text-white"
              : "bg-indigo-50 border-indigo-200 hover:border-indigo-400"
          }`}
        >
          <p
            className={`text-xs font-semibold uppercase mb-1 ${
              feeTypeFilter === "ANNUAL" ? "text-indigo-100" : "text-indigo-500"
            }`}
          >
            Annual
          </p>
          <p
            className={`text-2xl font-bold ${
              feeTypeFilter === "ANNUAL" ? "text-white" : "text-indigo-700"
            }`}
          >
            {annual.length}
          </p>
          <p
            className={`text-xs mt-0.5 ${
              feeTypeFilter === "ANNUAL" ? "text-indigo-200" : "text-slate-400"
            }`}
          >
            {annual.filter((r) => r.feeStatus !== "PAID").length} pending /
            overdue
          </p>
        </button>
        <button
          onClick={() =>
            setFeeStatusFilter(
              feeStatusFilter === "OVERDUE" ? "DUE" : "OVERDUE",
            )
          }
          className={`rounded-xl p-4 border-2 text-left transition ${
            feeStatusFilter === "OVERDUE"
              ? "bg-red-600 border-red-600 text-white"
              : "bg-red-50 border-red-200 hover:border-red-400"
          }`}
        >
          <p
            className={`text-xs font-semibold uppercase mb-1 ${
              feeStatusFilter === "OVERDUE" ? "text-red-100" : "text-red-500"
            }`}
          >
            ⚠ Overdue
          </p>
          <p
            className={`text-2xl font-bold ${
              feeStatusFilter === "OVERDUE" ? "text-white" : "text-red-700"
            }`}
          >
            {overdue.length}
          </p>
          <p
            className={`text-xs mt-0.5 ${
              feeStatusFilter === "OVERDUE" ? "text-red-200" : "text-slate-400"
            }`}
          >
            {due.length} due soon
          </p>
        </button>
      </div>

      {/* ── Table / card container ── */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Search + filter bar */}
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[160px]">
              <svg
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={feeSummarySearch}
                onChange={(e) => setFeeSummarySearch(e.target.value)}
                placeholder="Search player…"
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-400 focus:outline-none"
              />
            </div>
            <span className="text-xs text-slate-400 flex-shrink-0">
              {filtered.length} players
            </span>
          </div>
          {/* Filter chips — scrollable on narrow screens */}
          <div className="overflow-x-auto -mx-4 px-4" style={{ scrollbarWidth: "none" }}>
            <div className="flex gap-1 bg-slate-100 rounded-lg p-1 w-fit">
              {(
                [
                  [
                    "DUE",
                    `Due / Overdue (${
                      rows.filter(
                        (r) =>
                          (feeTypeFilter === "ALL" ||
                            r.feeType === feeTypeFilter) &&
                          (r.feeStatus === "DUE" || r.feeStatus === "OVERDUE"),
                      ).length
                    })`,
                  ],
                  [
                    "PAID",
                    `Paid (${
                      rows.filter(
                        (r) =>
                          (feeTypeFilter === "ALL" ||
                            r.feeType === feeTypeFilter) &&
                          r.feeStatus === "PAID",
                      ).length
                    })`,
                  ],
                ] as [StatusFilter, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setFeeStatusFilter(val)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition ${
                    feeStatusFilter === val
                      ? val === "PAID"
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "bg-red-500 text-white shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-400 text-sm">
              No players match the current filters
            </p>
          </div>
        ) : (
          <>
            {/* ── MOBILE — card-per-player, md breakpoint matches PlayersListPage ── */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((row) => (
                <div
                  key={row.playerPublicId}
                  className={`p-4 ${
                    row.feeStatus === "OVERDUE" ? "bg-red-50/40" : ""
                  }`}
                >
                  {/* Avatar + name + status badge */}
                  <div className="flex items-start gap-3 mb-2">
                    <PlayerAvatar
                      displayName={row.playerName}
                      photoUrl={row.photoUrl}
                      gender={row.gender}
                      size="md"
                    />
                    {/* The status pill is gone here too, for the same reason as the
                        table: OVERDUE is already carried by the red Next due date below,
                        and DUE told us nothing the never-paid marker does not say
                        better. */}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      {/* Straight to the player instead of leaving the page and
                          searching Players by name. Deliberately /info, not /fees: the
                          fees tab is ProtectedRoute["ROLE_SUPER_ADMIN"], and a role
                          mismatch there redirects to /home with no message — a ROLE_ADMIN
                          can see this page but would be silently thrown out of admin. */}
                      <Link
                        to={`/admin/players/${row.playerPublicId}/info`}
                        title={row.playerName}
                        className="block text-sm font-semibold text-slate-800 leading-snug truncate hover:text-blue-600 hover:underline transition-colors"
                      >
                        {row.playerName}
                      </Link>
                      {/* The number the WhatsApp button already dials, printed here too —
                          a call list needs the digits visible, not just a tap target. */}
                      {(row.parentsPhone || row.phone) && (
                        <p className="text-xs text-slate-400 truncate">
                          {row.parentsPhone || row.phone}
                        </p>
                      )}
                      <NeverPaidMarker row={row} />
                    </div>
                  </div>

                  {/* Info rows */}
                  <div className="space-y-1 mb-3">
                    {/* feeType badge dropped — the plan name already says Monthly or
                        Annual on 82 of 84 accounts. The field is untouched; it still
                        drives the summary tiles and the filter chips above. */}
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="text-slate-500 truncate" title={row.feePlanName}>
                        {row.feePlanName}
                      </span>
                      {row.planAmount != null && (
                        <span className="text-slate-400 shrink-0">
                          ₹{row.planAmount.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Next due</span>
                      <span
                        className={`font-medium ${
                          row.feeStatus === "OVERDUE"
                            ? "text-red-600"
                            : row.feeStatus === "DUE"
                              ? "text-amber-600"
                              : "text-slate-600"
                        }`}
                      >
                        {row.nextDueOn ? fmtDate(row.nextDueOn) : "—"}
                      </span>
                    </div>
                    {row.nextInstallment && (
                      <div className="flex items-start justify-between text-xs gap-3">
                        <span className="text-slate-400 shrink-0">Next unpaid</span>
                        <div className="text-right min-w-0">
                          <NextInstallmentCell row={row} />
                        </div>
                      </div>
                    )}
                    <div className="flex items-start justify-between text-xs gap-3">
                      <span className="text-slate-400 shrink-0">Reminder</span>
                      <div className="text-right min-w-0">
                        <ReminderCell row={row} />
                      </div>
                    </div>
                  </div>

                  {/* Action buttons — full-area, touch-friendly */}
                  {(row.feeStatus === "OVERDUE" ||
                    row.feeStatus === "DUE" ||
                    row.feeAccountPublicId) && (
                    <div className="flex gap-2">
                      {(row.feeStatus === "OVERDUE" ||
                        row.feeStatus === "DUE") && (
                        <a
                          href={whatsappHref(row)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 bg-green-500 text-white text-xs font-semibold rounded-lg hover:bg-green-600 active:bg-green-700 transition"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="w-3.5 h-3.5 fill-white flex-shrink-0"
                          >
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                            <path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.553 4.112 1.523 5.838L.057 23.6l5.916-1.447A11.944 11.944 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.894a9.888 9.888 0 01-5.032-1.372l-.361-.214-3.741.981.998-3.648-.235-.374A9.868 9.868 0 012.107 12C2.107 6.539 6.539 2.107 12 2.107S21.893 6.539 21.893 12 17.461 21.894 12 21.894z" />
                          </svg>
                          WhatsApp
                        </a>
                      )}
                      {row.feeAccountPublicId && (
                        <button
                          onClick={() => openEditDueDate(row)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-200 active:bg-slate-300 transition"
                        >
                          <Calendar size={13} />
                          Edit Due Date
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* ── DESKTOP TABLE ── */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-xs text-slate-500 uppercase tracking-wide border-b bg-slate-50/50">
                    {[
                      "Player",
                      "Plan",
                      "Next due",
                      "Next unpaid",
                      "Actions",
                    ].map((h) => (
                      <th
                        key={h}
                        className="text-left px-4 py-3 whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((row) => (
                    <tr
                      key={row.playerPublicId}
                      className={`hover:bg-slate-50 transition-colors ${
                        row.feeStatus === "OVERDUE" ? "bg-red-50/30" : ""
                      }`}
                    >
                      {/* Player absorbs the never-paid marker and the reminder. The
                          reminder had its own column and was the widest thing in the
                          table for three lines that are empty on most rows. */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="shrink-0 pt-0.5">
                            <PlayerAvatar
                              displayName={row.playerName}
                              photoUrl={row.photoUrl}
                              gender={row.gender}
                              size="sm"
                            />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            {/* /info, not /fees — see the note on the mobile card. */}
                            <Link
                              to={`/admin/players/${row.playerPublicId}/info`}
                              className="block text-sm font-semibold text-slate-800 truncate hover:text-blue-600 hover:underline transition-colors"
                            >
                              {row.playerName}
                            </Link>
                            {/* Same reasoning as the mobile card: the call list needs the
                                digits visible, not just the WhatsApp tap target. */}
                            {(row.parentsPhone || row.phone) && (
                              <p className="text-xs text-slate-400 truncate">
                                {row.parentsPhone || row.phone}
                              </p>
                            )}
                            <NeverPaidMarker row={row} />
                            {/* Only when there IS one. ReminderCell's em-dash is a
                                column placeholder, and there is no longer a Reminder
                                column for it to hold open. */}
                            {row.lastReminderAt && <ReminderCell row={row} />}
                          </div>
                        </div>
                      </td>
                      {/* Plan absorbs Fee Type. feeType is derived from the plan's own
                          durationDays and 82 of 84 accounts already say "Monthly" or
                          "Annual" in the plan name, so the badge restated the cell beside
                          it. The FIELD stays — it drives the summary tiles and the
                          Monthly/Annual filter chips. */}
                      <td className="px-4 py-3 text-sm align-top">
                        <p className="text-slate-700 truncate max-w-[220px]" title={row.feePlanName}>
                          {row.feePlanName}
                        </p>
                        {row.planAmount != null && (
                          <p className="text-[11px] text-slate-400">
                            ₹{row.planAmount.toLocaleString("en-IN")}
                          </p>
                        )}
                      </td>
                      {/* Next due absorbs the OVERDUE badge. All 17 OVERDUE rows have a
                          past date and this cell already renders red for exactly them, so
                          the badge was one fact twice. DUE is NOT collapsed into the
                          colour: 12 of 13 DUE rows have a FUTURE date and would be
                          indistinguishable from PAID — what marks them is the never-paid
                          marker in the Player cell, or amber for a real due window. */}
                      <td className="px-4 py-3 text-sm align-top whitespace-nowrap">
                        {row.nextDueOn ? (
                          <span
                            className={`font-medium ${
                              row.feeStatus === "OVERDUE"
                                ? "text-red-600"
                                : row.feeStatus === "DUE"
                                  ? "text-amber-600"
                                  : "text-slate-600"
                            }`}
                          >
                            {fmtDate(row.nextDueOn)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      {/* Blank, not a dash. A monthly account has no installments by
                          design and its date is already in Next due; a dash there would
                          read as missing data rather than an inapplicable column. */}
                      <td className="px-4 py-3 text-sm align-top">
                        <NextInstallmentCell row={row} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {(row.feeStatus === "OVERDUE" ||
                            row.feeStatus === "DUE") && (
                            <a
                              href={whatsappHref(row)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-500 text-white text-xs font-semibold rounded-lg hover:bg-green-600 transition"
                            >
                              <svg
                                viewBox="0 0 24 24"
                                className="w-3 h-3 fill-white"
                              >
                                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                                <path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.553 4.112 1.523 5.838L.057 23.6l5.916-1.447A11.944 11.944 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.894a9.888 9.888 0 01-5.032-1.372l-.361-.214-3.741.981.998-3.648-.235-.374A9.868 9.868 0 012.107 12C2.107 6.539 6.539 2.107 12 2.107S21.893 6.539 21.893 12 17.461 21.894 12 21.894z" />
                              </svg>
                              WhatsApp
                            </a>
                          )}
                          {row.feeAccountPublicId && (
                            <button
                              onClick={() => openEditDueDate(row)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-200 transition"
                            >
                              <Calendar size={11} />
                              Edit Due
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* ── Edit Due Date modal — slides up from bottom on mobile ── */}
      {editDueDateRow && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <div>
                <h3 className="font-bold text-slate-800">Edit Due Date</h3>
                <p className="text-xs text-slate-500">
                  {editDueDateRow.playerName} · {editDueDateRow.feePlanName}
                </p>
              </div>
              <button onClick={() => setEditDueDateRow(null)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  New Due Date *
                </label>
                <input
                  type="date"
                  value={editDueDateValue}
                  onChange={(e) => setEditDueDateValue(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
                This only changes the due date. It does not record a payment.
              </p>
              <div className="flex gap-2 pt-1 pb-4">
                <button
                  onClick={() => setEditDueDateRow(null)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateDueDate}
                  disabled={savingDueDate || !editDueDateValue}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingDueDate ? "Saving…" : "Save Due Date"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
