import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Clock,
  CreditCard,
  ArrowRightLeft,
  History,
  Upload,
  X,
  Image as ImageIcon,
  FileText,
  Eye,
  Pencil,
  ChevronDown,
  Calendar,
  XCircle,
} from "lucide-react";
import api from "../../api/axios";
import { toast } from "react-hot-toast";
import { formatDateOrDash as formatDate } from "../../utils/date";

type FeePlan = {
  id: string;
  publicId: string;
  name: string;
  amount: number;
  discountAmount: number;
  durationDays: number;
  durationMonths?: number | null;
  durationLabel: string;
  campType: string;
  finalAmount?: number;
};

type FeeAccount = {
  publicId: string;
  feePlan: FeePlan;
  lastPaidOn: string | null;
  nextDueOn: string;
  status: "PAID" | "DUE" | "OVERDUE";
};

type FeePayment = {
  id: string;
  publicId: string;
  amount: number;
  paymentMode: string;
  paidOn: string;
  markedByPublicId: string;
  type: string;
  feePlan: FeePlan;
  referenceNumber: string | null;
  // Was receiptImageUrl, a /uploads/... path the browser fetched directly — and so could
  // anyone else. The bytes now come from an authenticated endpoint keyed on publicId.
  hasReceiptImage: boolean;
  player?: { phone?: string; parentsPhone?: string; displayName?: string };
  nextDueOn?: string;
  reversedPaymentPublicId?: string;
};

type InstPaymentSummary = {
  publicId: string;
  amount: number;
  paidOn: string;
  paymentMode: string;
  referenceNumber?: string | null;
};

type InstallmentSummary = {
  publicId: string;
  installmentNumber: number;
  dueDate: string;
  dueAmount: number;
  paidAmount: number;
  status: string;
  payments: InstPaymentSummary[];
};

type InstPlanSummary = {
  publicId: string;
  totalAmount: number;
  paidAmount: number;
  status: string;
  description?: string;
  installments: InstallmentSummary[];
};

// ── Cycle waiver — a deliberate, visible "excused" period on the fee account ──
type CycleWaiver = {
  publicId: string;
  periodStart: string;
  periodEnd: string;
  amountWaived: number;
  reason: string;
  waivedByPublicId?: string | null;
  createdAt: string;
};

// ── NEW: Registration Fee type ──
type RegFeeStatus = {
  playerPublicId: string;
  regFeePaid: boolean;
  regFeePaidOn: string | null;
  regFeePaymentMode: string | null;
  regFeeAmount: number;
};

const PAYMENT_MODES = [
  { value: "PHONE_PE", label: "PhonePe", refLabel: "PhonePe UTR / Txn ID" },
  { value: "GOOGLE_PAY", label: "Google Pay", refLabel: "GPay Transaction ID" },
  { value: "CASH", label: "Cash", refLabel: "Receipt Number" },
  {
    value: "ONLINE",
    label: "Online / Bank Transfer",
    refLabel: "NEFT / IMPS Ref No",
  },
  { value: "OTHER", label: "Other", refLabel: "Reference Number" },
];

function PlayerFeesTab() {
  const { playerPublicId } = useParams();
  const role = localStorage.getItem("userRole");
  const isSuperAdmin = role === "ROLE_SUPER_ADMIN";
  const [editDatePayment, setEditDatePayment] = useState<FeePayment | null>(
    null,
  );
  const [editDateValue, setEditDateValue] = useState("");
  const [savingDate, setSavingDate] = useState(false);

  const [showSendReceiptModal, setShowSendReceiptModal] =
    useState<FeePayment | null>(null);
  const [receiptPhone, setReceiptPhone] = useState("");
  const [sendingReceipt, setSendingReceipt] = useState(false);

  // ── Installment plan summary (for disabling Mark as Paid) ──
  const [instPlans, setInstPlans] = useState<InstPlanSummary[]>([]);
  const [syncingAccount, setSyncingAccount] = useState(false);

  // ── Cycle waivers ──
  const [waivers, setWaivers] = useState<CycleWaiver[]>([]);
  const [showWaiveCyclesModal, setShowWaiveCyclesModal] = useState(false);
  const [waivingCycles, setWaivingCycles] = useState(false);

  // ── Edit Due Date state ──
  const [showEditDueDate, setShowEditDueDate] = useState(false);
  const [editDueDateValue, setEditDueDateValue] = useState("");
  const [savingDueDate, setSavingDueDate] = useState(false);

  // ── Edit Last Paid state ──
  const [showEditLastPaid, setShowEditLastPaid] = useState(false);
  const [editLastPaidValue, setEditLastPaidValue] = useState("");
  const [savingLastPaid, setSavingLastPaid] = useState(false);

  // ── NEW: Registration Fee state ──
  const [regFee, setRegFee] = useState<RegFeeStatus | null>(null);
  const [showRegFeeModal, setShowRegFeeModal] = useState(false);
  const [regFeeMode, setRegFeeMode] = useState("PHONE_PE");
  const [regFeePaidOn, setRegFeePaidOn] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [savingRegFee, setSavingRegFee] = useState(false);

  const handleSendReceipt = async () => {
    if (!showSendReceiptModal) return;
    if (!receiptPhone.trim()) {
      toast.error("Enter a phone number");
      return;
    }
    setSendingReceipt(true);
    try {
      await api.post(
        `/admin/fees/payments/${showSendReceiptModal.publicId}/send-receipt?phone=${encodeURIComponent(receiptPhone.trim())}`,
      );
      toast.success("Receipt sent via WhatsApp!");
      setShowSendReceiptModal(null);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to send receipt");
    } finally {
      setSendingReceipt(false);
    }
  };

  const handleUpdateDate = async () => {
    if (!editDatePayment || !editDateValue) return;
    setSavingDate(true);
    try {
      await api.patch(
        `/admin/fees/payments/${editDatePayment.publicId}/date?paidOn=${editDateValue}`,
      );
      toast.success("Payment date updated!");
      setEditDatePayment(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update date");
    } finally {
      setSavingDate(false);
    }
  };

  // ── Edit Last Paid handler ──
  const handleUpdateLastPaid = async () => {
    if (!account || !editLastPaidValue) return;
    setSavingLastPaid(true);
    try {
      await api.patch(
        `/admin/fees/accounts/${account.publicId}/last-paid?lastPaidOn=${editLastPaidValue}`,
      );
      toast.success("Last paid date updated!");
      setShowEditLastPaid(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update last paid date");
    } finally {
      setSavingLastPaid(false);
    }
  };

  // ── Edit Due Date handler ──
  const handleUpdateDueDate = async () => {
    if (!account || !editDueDateValue) return;
    setSavingDueDate(true);
    try {
      await api.patch(
        `/admin/fees/accounts/${account.publicId}/due-date?dueDate=${editDueDateValue}`,
      );
      toast.success("Due date updated!");
      setShowEditDueDate(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update due date");
    } finally {
      setSavingDueDate(false);
    }
  };

  // ── NEW: Registration Fee handlers ──
  const handleMarkRegFeePaid = async () => {
    if (!playerPublicId) return;
    setSavingRegFee(true);
    try {
      await api.post(
        `/admin/fees/players/${playerPublicId}/registration-fee?paymentMode=${regFeeMode}&paidOn=${regFeePaidOn}`,
      );
      toast.success("Registration fee marked as paid!");
      setShowRegFeeModal(false);
      loadAll();
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || "Failed to mark registration fee",
      );
    } finally {
      setSavingRegFee(false);
    }
  };

  const handleUnmarkRegFee = async () => {
    if (!playerPublicId) return;
    if (!window.confirm("Unmark registration fee payment?")) return;
    try {
      await api.delete(
        `/admin/fees/players/${playerPublicId}/registration-fee`,
      );
      toast.success("Registration fee unmarked");
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to unmark");
    }
  };

  const [account, setAccount] = useState<FeeAccount | null>(null);
  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [plans, setPlans] = useState<FeePlan[]>([]);
  const [playerDisplayName, setPlayerDisplayName] = useState("");

  const playerSlug = useMemo(() => {
    const raw =
      playerDisplayName ||
      payments.find((p) => p.player?.displayName)?.player?.displayName ||
      playerPublicId ||
      "player";
    return raw.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  }, [playerDisplayName, payments, playerPublicId]);
  const [loading, setLoading] = useState(true);
  const [showPayModal, setShowPayModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showChangePlanModal, setShowChangePlanModal] = useState(false);
  // Set when Change Plan would clear a DUE/OVERDUE cycle — holds what the confirm
  // dialog needs to say. Null means no warning is showing.
  const [overdueClearWarning, setOverdueClearWarning] = useState<{
    daysOverdue: number;
    oldPlanName: string;
    oldPlanAmount: number;
    newPlanName: string;
    hasActiveInstallmentPlan: boolean;
  } | null>(null);
  // Holds the payment's publicId, not a URL. The image is fetched as a blob through the
  // authenticated endpoint — same pattern as AdminWhatsAppInbox.tsx:233, because an
  // <img src> cannot carry an Authorization header.
  const [showReceiptViewer, setShowReceiptViewer] = useState<string | null>(
    null,
  );
  const [receiptBlobUrl, setReceiptBlobUrl] = useState<string | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const receiptObjectUrl = useRef<string | null>(null);

  const revokeReceipt = () => {
    if (receiptObjectUrl.current) {
      URL.revokeObjectURL(receiptObjectUrl.current);
      receiptObjectUrl.current = null;
    }
  };

  const closeReceiptViewer = () => {
    revokeReceipt();
    setReceiptBlobUrl(null);
    setReceiptError(null);
    setShowReceiptViewer(null);
  };

  useEffect(() => {
    if (!showReceiptViewer) return;
    let cancelled = false;
    setReceiptLoading(true);
    setReceiptError(null);
    (async () => {
      try {
        const res = await api.get(
          `/admin/fees/payments/${showReceiptViewer}/receipt-image`,
          { responseType: "blob" },
        );
        if (cancelled) return;
        revokeReceipt();
        const url = URL.createObjectURL(res.data as Blob);
        receiptObjectUrl.current = url;
        setReceiptBlobUrl(url);
      } catch (e: any) {
        if (cancelled) return;
        // responseType blob means the error body is a Blob too, so the status is the
        // only thing reliably readable here.
        setReceiptError(
          e?.response?.status === 404
            ? "This receipt is no longer on file"
            : "Couldn't load this receipt",
        );
      } finally {
        if (!cancelled) setReceiptLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showReceiptViewer]);

  // Revoke on unmount so closing the tab mid-view does not leak the object URL.
  useEffect(() => revokeReceipt, []);

  const [paymentMode, setPaymentMode] = useState("PHONE_PE");
  const [otherModeText, setOtherModeText] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState("");
  const [markingPaid, setMarkingPaid] = useState(false);
  const [paidOnDate, setPaidOnDate] = useState(
    new Date().toISOString().split("T")[0],
  );

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    if (playerPublicId) loadAll();
  }, [playerPublicId]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [accountRes, paymentsRes, plansRes, regFeeRes, instPlansRes, playerRes] =
        await Promise.all([
          api.get(`/admin/fees/accounts/${playerPublicId}`).catch(() => null),
          api
            .get(`/admin/fees/payments?playerPublicId=${playerPublicId}`)
            .catch(() => ({ data: [] })),
          api.get("/admin/fees/plans/active"),
          api
            .get("/admin/fees/registration-fees")
            .catch(() => ({ data: [] })),
          api
            .get(`/admin/fee-installments/player/${playerPublicId}`)
            .catch(() => ({ data: [] })),
          api
            .get(`/admin/players/${playerPublicId}`)
            .catch(() => ({ data: {} })),
        ]);
      if (accountRes && accountRes.status === 200 && accountRes.data) {
        setAccount(accountRes.data);
      } else {
        setAccount(null);
      }
      setPayments(paymentsRes.data || []);
      setPlans(plansRes.data || []);
      setInstPlans(instPlansRes.data || []);
      setPlayerDisplayName(playerRes.data?.displayName || "");
      // ── NEW: find this player's reg fee ──
      const allRegFees: RegFeeStatus[] = regFeeRes.data || [];
      setRegFee(
        allRegFees.find((r) => r.playerPublicId === playerPublicId) || null,
      );
    } catch {
      toast.error("Failed to load fee data");
    } finally {
      setLoading(false);
    }
  };

  const handleReceiptSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be less than 5MB");
      return;
    }
    if (!file.type.match(/^image\/(jpeg|jpg|png|webp)$/)) {
      toast.error("Only JPG, PNG, and WebP images are supported");
      return;
    }
    setReceiptFile(file);
    setReceiptPreview(URL.createObjectURL(file));
  };

  const removeReceipt = () => {
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptFile(null);
    setReceiptPreview("");
  };

  const resetPayForm = () => {
    setPaymentMode("PHONE_PE");
    setOtherModeText("");
    setReferenceNumber("");
    setPaidOnDate(new Date().toISOString().split("T")[0]);
    removeReceipt();
  };

  const handleMarkPaid = async () => {
    if (!account) return;
    if (instPlans.some((p) => p.status === "ACTIVE")) {
      const proceed = window.confirm(
        "Warning: This player has an active installment plan.\n\nRecording a direct payment here may create a duplicate revenue entry if the same payment is also tracked as an installment.\n\nProceed anyway?",
      );
      if (!proceed) return;
    }
    setMarkingPaid(true);
    try {
      const formData = new FormData();
      formData.append("feeAccountPublicId", account.publicId);
      formData.append("paymentMode", paymentMode);
      formData.append("paidOn", paidOnDate);
      if (paymentMode === "OTHER" && otherModeText)
        formData.append("otherModeText", otherModeText);
      if (referenceNumber.trim())
        formData.append("referenceNumber", referenceNumber.trim());
      if (receiptFile) formData.append("receiptImage", receiptFile);
      await api.post("/admin/fees/pay", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Payment recorded successfully!");
      setShowPayModal(false);
      resetPayForm();
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to record payment");
    } finally {
      setMarkingPaid(false);
    }
  };

  const handleAssignPlan = async () => {
    if (!selectedPlanId) {
      toast.error("Select a fee plan");
      return;
    }
    setAssigning(true);
    try {
      await api.post(
        `/admin/fees/accounts/assign?playerPublicId=${playerPublicId}&feePlanPublicId=${selectedPlanId}`,
      );
      toast.success("Fee plan assigned!");
      setShowAssignModal(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to assign plan");
    } finally {
      setAssigning(false);
    }
  };

  const performChangePlan = async (confirmOverdueClear: boolean) => {
    if (!selectedPlanId || !account) return;
    setAssigning(true);
    try {
      await api.put(
        `/admin/fees/accounts/${account.publicId}/change-plan?newPlanPublicId=${selectedPlanId}` +
          (confirmOverdueClear ? "&confirmOverdueClear=true" : ""),
      );
      toast.success("Plan changed! Due date recalculated.");
      setShowChangePlanModal(false);
      setOverdueClearWarning(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to change plan");
    } finally {
      setAssigning(false);
    }
  };

  // DUE/OVERDUE means this change would clear an unpaid cycle — show what's being
  // cleared and let the admin confirm or cancel before it happens, instead of the
  // silent flip to PAID that changePlan used to do on its own.
  const handleChangePlan = () => {
    if (!selectedPlanId || !account) return;

    if (account.status === "DUE" || account.status === "OVERDUE") {
      const newPlan = plans.find((p) => p.publicId === selectedPlanId);
      setOverdueClearWarning({
        daysOverdue: Math.max(0, -getDaysUntilDue(account.nextDueOn)),
        oldPlanName: account.feePlan.name,
        oldPlanAmount: getFinalAmount(account.feePlan),
        newPlanName: newPlan?.name || "the new plan",
        hasActiveInstallmentPlan: instPlans.some((p) => p.status === "ACTIVE"),
      });
      setShowChangePlanModal(false);
      return;
    }

    performChangePlan(false);
  };

  // periodStart/periodEnd are "YYYY-MM" from <input type="month">; the backend wants whole
  // calendar-day bounds, so the first and last day of those months.
  const handleWaiveCycles = async (
    fromMonth: string,
    toMonth: string,
    reason: string,
  ) => {
    if (!account) return;
    setWaivingCycles(true);
    try {
      const periodStart = `${fromMonth}-01`;
      const [toYear, toMon] = toMonth.split("-").map(Number);
      const lastDay = new Date(toYear, toMon, 0).getDate();
      const periodEnd = `${toMonth}-${String(lastDay).padStart(2, "0")}`;

      await api.post(
        `/admin/fees/accounts/${account.publicId}/waive-cycles` +
          `?periodStart=${periodStart}&periodEnd=${periodEnd}&reason=${encodeURIComponent(reason)}`,
      );
      toast.success("Cycles marked as excused");
      setShowWaiveCyclesModal(false);
      loadAll();
      api
        .get(`/admin/fees/accounts/${account.publicId}/waivers`)
        .then((res) => setWaivers(res.data || []))
        .catch(() => {});
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to excuse cycles");
    } finally {
      setWaivingCycles(false);
    }
  };

  const handleDownloadReceipt = async (publicId: string, slug: string) => {
    try {
      const response = await api.get(
        `/admin/fees/payments/${publicId}/receipt-pdf`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}_receipt.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to download receipt");
    }
  };

  const handleDownloadInstallmentReceipt = async (
    paymentPublicId: string,
    slug: string,
    installmentNumber: number,
  ) => {
    try {
      const response = await api.get(
        `/admin/fee-installments/payments/${paymentPublicId}/receipt-pdf`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}_installment_${installmentNumber}_receipt.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to download receipt");
    }
  };

  const handleDeleteReversed = async (normalPaymentPublicId: string) => {
    const ok = window.confirm(
      "Permanently delete this payment and its reversal record? This cannot be undone.",
    );
    if (!ok) return;
    try {
      await api.delete(`/admin/fees/payments/${normalPaymentPublicId}`);
      toast.success("Payment pair deleted permanently");
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete payment");
    }
  };

  const handleReverse = async (paymentId: string) => {
    const reason = prompt("Reason for reversal:");
    if (!reason) return;
    try {
      await api.post(
        `/admin/fees/reverse?paymentId=${paymentId}&reason=${encodeURIComponent(reason)}`,
      );
      toast.success("Payment reversed");
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to reverse payment");
    }
  };

  const getFinalAmount = (plan: FeePlan) =>
    plan.amount - (plan.discountAmount || 0);
  const getRefLabel = () =>
    PAYMENT_MODES.find((m) => m.value === paymentMode)?.refLabel ||
    "Reference Number";

  const getStatusConfig = (status: string) => {
    switch (status) {
      case "PAID":
        return {
          color: "text-emerald-700",
          bg: "bg-emerald-50 border-emerald-200",
          badgeBg: "bg-emerald-100 text-emerald-700",
          icon: <CheckCircle2 size={20} className="text-emerald-600" />,
          label: "Paid",
        };
      case "OVERDUE":
        return {
          color: "text-red-700",
          bg: "bg-red-50 border-red-200",
          badgeBg: "bg-red-100 text-red-700",
          icon: <AlertCircle size={20} className="text-red-600" />,
          label: "Overdue",
        };
      default:
        return {
          color: "text-amber-700",
          bg: "bg-amber-50 border-amber-200",
          badgeBg: "bg-amber-100 text-amber-700",
          icon: <Clock size={20} className="text-amber-600" />,
          label: "Due",
        };
    }
  };

  const getDaysUntilDue = (dueDate: string) => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);
    return Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  };

  // ── Installment-completion guard — must be declared before ANY early return ──
  // Checks independently of account.status so stale accounts are caught even when
  // the server hasn't resynced yet. Null-safe: returns null when account is null.
  const blockingInstPlan = useMemo(
    () =>
      account
        ? (instPlans.find(
            (p) =>
              p.paidAmount > 0 &&
              (p.status === "COMPLETED" || p.status === "ACTIVE"),
          ) ?? null)
        : null,
    [instPlans, account],
  );

  // Auto-resync: when a COMPLETED blocking plan is detected and account isn't PAID yet,
  // call the backend to anchor lastPaidOn to the actual first installment date.
  // Not triggered for ACTIVE plans — those are in-progress and the account isn't
  // expected to be PAID until all installments are collected.
  // Shows a toast on failure so the admin knows to use "Edit Last Paid" manually.
  useEffect(() => {
    if (
      !blockingInstPlan ||
      !account ||
      account.status === "PAID" ||
      syncingAccount ||
      blockingInstPlan.status !== "COMPLETED"
    )
      return;
    setSyncingAccount(true);
    api
      .post(`/admin/fees/accounts/${account.publicId}/sync-from-installments`)
      .then(() => loadAll())
      .catch(() =>
        toast.error(
          "Auto-resync failed — use 'Edit Last Paid' to correct dates manually",
        ),
      )
      .finally(() => setSyncingAccount(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockingInstPlan?.publicId, account?.publicId, account?.status]);

  // Waivers key off the fee account's publicId, not the player's — fetched once the
  // account itself has loaded.
  useEffect(() => {
    if (!account?.publicId) {
      setWaivers([]);
      return;
    }
    api
      .get(`/admin/fees/accounts/${account.publicId}/waivers`)
      .then((res) => setWaivers(res.data || []))
      .catch(() => setWaivers([]));
  }, [account?.publicId]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
      </div>
    );
  }

  // ==================== NO ACCOUNT ====================
  if (!account) {
    return (
      <div className="space-y-6">
        {regFee && (
          <RegistrationFeeCard
            regFee={regFee}
            isSuperAdmin={isSuperAdmin}
            formatDate={formatDate}
            onMarkPaid={() => {
              setRegFeeMode("PHONE_PE");
              setRegFeePaidOn(new Date().toISOString().split("T")[0]);
              setShowRegFeeModal(true);
            }}
            onUnmark={handleUnmarkRegFee}
          />
        )}
        <div className="bg-white rounded-xl border-2 border-dashed border-slate-200 p-8 sm:p-12 text-center">
          <IndianRupee size={48} className="mx-auto text-slate-300 mb-4" />
          <h3 className="text-lg font-bold text-slate-700 mb-2">
            No Fee Plan Assigned
          </h3>
          <p className="text-sm text-slate-500 mb-6 max-w-md mx-auto">
            Assign a fee plan to start tracking payments and due dates for this
            player.
          </p>
          <button
            onClick={() => {
              setSelectedPlanId("");
              setShowAssignModal(true);
            }}
            className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition"
          >
            <CreditCard size={18} /> Assign Fee Plan
          </button>
        </div>
        {showAssignModal && (
          <PlanSelectorModal
            title="Assign Fee Plan"
            plans={plans}
            selectedPlanId={selectedPlanId}
            setSelectedPlanId={setSelectedPlanId}
            onConfirm={handleAssignPlan}
            onClose={() => setShowAssignModal(false)}
            loading={assigning}
            confirmLabel="Assign Plan"
            getFinalAmount={getFinalAmount}
          />
        )}
        {showRegFeeModal && (
          <RegFeeModal
            regFeeMode={regFeeMode}
            setRegFeeMode={setRegFeeMode}
            regFeePaidOn={regFeePaidOn}
            setRegFeePaidOn={setRegFeePaidOn}
            savingRegFee={savingRegFee}
            onConfirm={handleMarkRegFeePaid}
            onClose={() => setShowRegFeeModal(false)}
          />
        )}
      </div>
    );
  }

  // ==================== ACCOUNT EXISTS ====================
  const statusConfig = getStatusConfig(account.status);
  const daysUntilDue = getDaysUntilDue(account.nextDueOn);
  const plan = account.feePlan;

  return (
    <div className="space-y-4">
      {/* ── NEW: Registration Fee Card ── */}
      {regFee && (
        <RegistrationFeeCard
          regFee={regFee}
          isSuperAdmin={isSuperAdmin}
          formatDate={formatDate}
          onMarkPaid={() => {
            setRegFeeMode("PHONE_PE");
            setRegFeePaidOn(new Date().toISOString().split("T")[0]);
            setShowRegFeeModal(true);
          }}
          onUnmark={handleUnmarkRegFee}
        />
      )}

      {/* ── FEE STATUS CARD ── */}
      <div className={`rounded-xl border-2 p-4 sm:p-6 ${statusConfig.bg}`}>
        <div className="flex items-center gap-2 mb-3">
          {statusConfig.icon}
          <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
          <span
            className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${statusConfig.badgeBg}`}
          >
            {statusConfig.label}
          </span>
        </div>

        <div className="flex items-center gap-3 mb-3">
          {plan.discountAmount > 0 ? (
            <>
              <span className="text-sm text-slate-400 line-through">
                ₹{plan.amount.toLocaleString("en-IN")}
              </span>
              <span className="text-2xl font-bold text-slate-900">
                ₹{getFinalAmount(plan).toLocaleString("en-IN")}
              </span>
              <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
                ₹{plan.discountAmount.toLocaleString("en-IN")} off
              </span>
            </>
          ) : (
            <span className="text-2xl font-bold text-slate-900">
              ₹{plan.amount.toLocaleString("en-IN")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4">
          <div>
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
              Duration
            </p>
            <p className="text-xs font-medium text-slate-800 mt-0.5">
              {plan.durationLabel || `${plan.durationDays}d`}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
              Last Paid
            </p>
            <p className="text-xs font-medium text-slate-800 mt-0.5">
              {formatDate(account.lastPaidOn)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
              Next Due
            </p>
            <p
              className={`text-xs font-medium mt-0.5 ${account.status === "OVERDUE" ? "text-red-600" : "text-slate-800"}`}
            >
              {formatDate(account.nextDueOn)}
              {daysUntilDue > 0 && account.status !== "OVERDUE" && (
                <span className="text-[10px] text-slate-400 ml-1">
                  ({daysUntilDue}d)
                </span>
              )}
              {daysUntilDue < 0 && (
                <span className="text-[10px] text-red-500 ml-1">
                  ({Math.abs(daysUntilDue)}d overdue)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {blockingInstPlan ? (
            <div className="flex-1 space-y-1.5">
              <button
                disabled
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg font-medium text-sm cursor-not-allowed"
              >
                <CheckCircle2 size={16} /> Mark as Paid
              </button>
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2 text-center leading-relaxed">
                {blockingInstPlan.status === "COMPLETED"
                  ? `Fully paid via installment plan — ₹${blockingInstPlan.paidAmount.toLocaleString("en-IN")} collected across ${blockingInstPlan.installments.length} installment${blockingInstPlan.installments.length !== 1 ? "s" : ""}`
                  : `Installment plan in progress — ₹${blockingInstPlan.paidAmount.toLocaleString("en-IN")} of ₹${blockingInstPlan.totalAmount.toLocaleString("en-IN")} collected. Marking as paid would duplicate this revenue.`}
              </p>
            </div>
          ) : account.status !== "PAID" ? (
            <button
              onClick={() => {
                resetPayForm();
                setShowPayModal(true);
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition text-sm"
            >
              <CheckCircle2 size={16} /> Mark as Paid
            </button>
          ) : (
            <div className="flex-1 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 text-center">
              <p className="text-xs text-emerald-600 font-medium">
                Next payment opens
              </p>
              <p className="text-sm font-bold text-emerald-800">
                {formatDate(account.nextDueOn)}
              </p>
            </div>
          )}
          <button
            onClick={() => {
              setSelectedPlanId("");
              setShowChangePlanModal(true);
            }}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg font-medium hover:bg-slate-50 transition text-sm"
          >
            <ArrowRightLeft size={15} /> Change Plan
          </button>
          <button
            onClick={() => {
              setEditDueDateValue(account.nextDueOn.split("T")[0]);
              setShowEditDueDate(true);
            }}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg font-medium hover:bg-slate-50 transition text-sm"
          >
            <Calendar size={15} /> Edit Due Date
          </button>
          <button
            onClick={() => {
              setEditLastPaidValue(
                account.lastPaidOn ? account.lastPaidOn.split("T")[0] : ""
              );
              setShowEditLastPaid(true);
            }}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg font-medium hover:bg-slate-50 transition text-sm"
          >
            <Clock size={15} /> Edit Last Paid
          </button>
          {account.feePlan?.durationMonths != null && (
            <button
              onClick={() => setShowWaiveCyclesModal(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg font-medium hover:bg-slate-50 transition text-sm"
            >
              <XCircle size={15} /> Mark cycles as excused
            </button>
          )}
        </div>
      </div>

      {/* ── PAYMENT HISTORY ── */}
      {(() => {
        // Flatten installment payments into unified rows, sorted newest-first.
        type InstRow = {
          key: string;
          paymentPublicId: string;
          paidOn: string;
          label: string;
          installmentNumber: number;
          amount: number;
          paymentMode: string;
          referenceNumber?: string | null;
        };
        const instRows: InstRow[] = instPlans
          .flatMap((p) =>
            p.installments.flatMap((i) =>
              (i.payments ?? []).map((pmt) => ({
                key: `inst-${pmt.publicId}`,
                paymentPublicId: pmt.publicId,
                paidOn: pmt.paidOn,
                label: `Installment #${i.installmentNumber}`,
                installmentNumber: i.installmentNumber,
                amount: pmt.amount,
                paymentMode: pmt.paymentMode,
                referenceNumber: pmt.referenceNumber,
              })),
            ),
          )
          .sort((a, b) => (b.paidOn > a.paidOn ? 1 : -1));

        const directRows = payments
          .filter((p) => p.type !== "REVERSAL")
          .sort((a, b) => (b.paidOn > a.paidOn ? 1 : -1));

        // Sorted into the timeline by periodEnd — the end of the excused window reads
        // naturally alongside payments ordered by their own date.
        const waiverRows = [...waivers].sort((a, b) =>
          b.periodEnd > a.periodEnd ? 1 : -1,
        );

        const totalCount = payments.length + instRows.length + waiverRows.length;
        const hasAny = totalCount > 0;

        return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50">
          <History size={17} className="text-slate-500" />
          <h3 className="font-bold text-slate-800 text-sm">Payment History</h3>
          <span className="text-xs text-slate-400">({totalCount})</span>
        </div>

        {!hasAny ? (
          <div className="text-center py-10">
            <History size={32} className="mx-auto text-slate-200 mb-3" />
            <p className="text-sm text-slate-500">No payments recorded yet</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-xs text-slate-500 uppercase tracking-wide border-b bg-slate-50/50">
                    <th className="text-left px-5 py-3">Date</th>
                    <th className="text-left px-5 py-3">Plan / Instalment</th>
                    <th className="text-left px-5 py-3">Amount</th>
                    <th className="text-left px-5 py-3">Mode</th>
                    <th className="text-left px-5 py-3">Ref / Receipt</th>
                    <th className="text-left px-5 py-3">Send</th>
                    <th className="text-left px-5 py-3">Status</th>
                    {isSuperAdmin && (
                      <th className="text-right px-5 py-3">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {/* Merge and sort direct + instalment + waiver rows by date */}
                  {[
                    ...directRows.map((p) => ({ type: "direct" as const, p, paidOn: p.paidOn })),
                    ...instRows.map((r) => ({ type: "inst" as const, r, paidOn: r.paidOn })),
                    ...waiverRows.map((w) => ({ type: "waiver" as const, w, paidOn: w.periodEnd })),
                  ]
                    .sort((a, b) => (b.paidOn > a.paidOn ? 1 : -1))
                    .map((item) => {
                      if (item.type === "waiver") {
                        const w = item.w;
                        return (
                          <tr key={`waiver-${w.publicId}`} className="bg-amber-50/50">
                            <td colSpan={isSuperAdmin ? 8 : 7} className="px-5 py-3">
                              <div className="flex items-center gap-2 text-sm">
                                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 flex-shrink-0">
                                  Excused
                                </span>
                                <span className="text-slate-700">
                                  {formatDate(w.periodStart)} – {formatDate(w.periodEnd)}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="font-semibold text-slate-800">
                                  ₹{w.amountWaived.toLocaleString("en-IN")}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="italic text-slate-500">{w.reason}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      }
                      if (item.type === "inst") {
                        const r = item.r;
                        return (
                          <tr key={r.key} className="hover:bg-violet-50/30 transition">
                            <td className="px-5 py-3 text-sm text-slate-700">
                              {formatDate(r.paidOn)}
                            </td>
                            <td className="px-5 py-3 text-sm">
                              <span className="inline-flex items-center gap-1.5 text-violet-700 font-medium">
                                <span className="text-[10px] bg-violet-100 text-violet-600 px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide">
                                  Inst
                                </span>
                                {r.label}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-sm font-semibold text-slate-800">
                              ₹{r.amount?.toLocaleString("en-IN")}
                            </td>
                            <td className="px-5 py-3 text-sm text-slate-600">
                              {formatPaymentMode(r.paymentMode)}
                            </td>
                            <td className="px-5 py-3">
                              {r.referenceNumber ? (
                                <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                                  {r.referenceNumber}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-5 py-3">
                              <button
                                onClick={() =>
                                  handleDownloadInstallmentReceipt(
                                    r.paymentPublicId,
                                    playerSlug,
                                    r.installmentNumber,
                                  )
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-2.5 py-1.5 rounded-lg border border-blue-200 transition"
                              >
                                <FileText size={13} />
                                PDF
                              </button>
                            </td>
                            <td className="px-5 py-3">
                              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-violet-100 text-violet-700">
                                Paid
                              </span>
                            </td>
                            {isSuperAdmin && <td className="px-5 py-3" />}
                          </tr>
                        );
                      }

                      const p = item.p;
                      const reversal = payments.find(
                        (r) =>
                          r.type === "REVERSAL" &&
                          r.reversedPaymentPublicId === p.publicId,
                      );
                      return (
                        <React.Fragment key={p.publicId}>
                          <tr
                            className={`hover:bg-slate-50 transition ${reversal ? "opacity-60" : ""}`}
                          >
                            <td className="px-5 py-3 text-sm text-slate-700">
                              {formatDate(p.paidOn)}
                            </td>
                            <td
                              className={`px-5 py-3 text-sm ${reversal ? "text-slate-400 line-through" : "text-slate-600"}`}
                            >
                              {p.feePlan?.name || "—"}
                            </td>
                            <td
                              className={`px-5 py-3 text-sm font-semibold ${reversal ? "text-slate-400 line-through" : "text-slate-800"}`}
                            >
                              ₹{p.amount?.toLocaleString("en-IN")}
                            </td>
                            <td className="px-5 py-3 text-sm text-slate-600">
                              {formatPaymentMode(p.paymentMode)}
                            </td>
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2">
                                {p.referenceNumber && (
                                  <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                                    {p.referenceNumber}
                                  </span>
                                )}
                                {p.hasReceiptImage && (
                                  <button
                                    onClick={() =>
                                      setShowReceiptViewer(p.publicId)
                                    }
                                    className="text-blue-600 hover:text-blue-700 p-1 hover:bg-blue-50 rounded"
                                  >
                                    <Eye size={14} />
                                  </button>
                                )}
                                {!p.referenceNumber && !p.hasReceiptImage && (
                                  <span className="text-xs text-slate-400">
                                    —
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-3">
                              {!reversal && (
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => {
                                      setReceiptPhone(
                                        p.player?.parentsPhone ||
                                          p.player?.phone ||
                                          "",
                                      );
                                      setShowSendReceiptModal(p);
                                    }}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200 transition"
                                  >
                                    <svg
                                      viewBox="0 0 24 24"
                                      className="w-3.5 h-3.5 fill-current"
                                      xmlns="http://www.w3.org/2000/svg"
                                    >
                                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                                      <path d="M12 0C5.373 0 0 5.373 0 12c0 2.098.546 4.07 1.5 5.785L0 24l6.435-1.635A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.887 0-3.655-.487-5.194-1.344l-.372-.22-3.818.97.994-3.71-.242-.383A9.938 9.938 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
                                    </svg>
                                    Receipt
                                  </button>
                                  <button
                                    onClick={() =>
                                      handleDownloadReceipt(p.publicId, playerSlug)
                                    }
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-2.5 py-1.5 rounded-lg border border-blue-200 transition"
                                  >
                                    <FileText size={13} />
                                    PDF
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-3">
                              {reversal ? (
                                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-red-100 text-red-600">
                                  ⊘ Reversed
                                </span>
                              ) : (
                                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">
                                  Paid
                                </span>
                              )}
                            </td>
                            {isSuperAdmin && (
                              <td className="px-5 py-3 text-right">
                                {!reversal ? (
                                  <div className="flex items-center gap-2 justify-end">
                                    <button
                                      onClick={() => {
                                        setEditDatePayment(p);
                                        setEditDateValue(
                                          p.paidOn.split("T")[0],
                                        );
                                      }}
                                      className="text-xs text-blue-500 hover:text-blue-700 font-medium hover:underline"
                                    >
                                      Edit Date
                                    </button>
                                    <button
                                      onClick={() => handleReverse(p.publicId)}
                                      className="text-xs text-red-500 hover:text-red-700 font-medium hover:underline"
                                    >
                                      Reverse
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() =>
                                      handleDeleteReversed(p.publicId)
                                    }
                                    className="text-xs text-red-500 hover:text-red-700 font-medium hover:underline"
                                  >
                                    Delete
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                          {reversal && (
                            <tr className="bg-red-50/60">
                              <td
                                colSpan={isSuperAdmin ? 8 : 7}
                                className="px-5 py-2"
                              >
                                <div className="flex items-center gap-2 text-xs text-red-500">
                                  <span className="text-red-400">↳</span>
                                  <span className="font-semibold">
                                    Reversed
                                  </span>
                                  <span className="text-red-400">·</span>
                                  <span>{formatDate(reversal.paidOn)}</span>
                                  {reversal.referenceNumber && (
                                    <>
                                      <span className="text-red-400">·</span>
                                      <span className="italic text-red-400">
                                        Reason:{" "}
                                        {reversal.referenceNumber.replace(
                                          "REVERSAL: ",
                                          "",
                                        )}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="sm:hidden divide-y divide-slate-100">
              {[
                ...directRows.map((p) => ({ type: "direct" as const, p, paidOn: p.paidOn })),
                ...instRows.map((r) => ({ type: "inst" as const, r, paidOn: r.paidOn })),
                ...waiverRows.map((w) => ({ type: "waiver" as const, w, paidOn: w.periodEnd })),
              ]
                .sort((a, b) => (b.paidOn > a.paidOn ? 1 : -1))
                .map((item) => {
                  if (item.type === "waiver") {
                    const w = item.w;
                    return (
                      <div key={`waiver-${w.publicId}`} className="p-4 bg-amber-50/50">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                            Excused
                          </span>
                          <span className="font-bold text-slate-900">
                            ₹{w.amountWaived.toLocaleString("en-IN")}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {formatDate(w.periodStart)} – {formatDate(w.periodEnd)}
                        </p>
                        <p className="text-xs italic text-slate-500 mt-1">{w.reason}</p>
                      </div>
                    );
                  }
                  if (item.type === "inst") {
                    const r = item.r;
                    return (
                      <div key={r.key} className="p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-slate-700">
                            {formatDate(r.paidOn)}
                          </span>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-violet-100 text-violet-700">
                            Paid
                          </span>
                        </div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-lg font-bold text-slate-900">
                            ₹{r.amount?.toLocaleString("en-IN")}
                          </span>
                          <span className="text-xs text-slate-500">
                            {formatPaymentMode(r.paymentMode)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] bg-violet-100 text-violet-600 px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide">
                            Inst
                          </span>
                          <span className="text-xs text-violet-700 font-medium">
                            {r.label}
                          </span>
                        </div>
                        {r.referenceNumber && (
                          <span className="mt-1.5 inline-block text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            Ref: {r.referenceNumber}
                          </span>
                        )}
                        <div className="mt-2">
                          <button
                            onClick={() =>
                              handleDownloadInstallmentReceipt(
                                r.paymentPublicId,
                                playerSlug,
                                r.installmentNumber,
                              )
                            }
                            className="text-[11px] text-blue-600 font-medium flex items-center gap-1"
                          >
                            <FileText size={12} /> PDF
                          </button>
                        </div>
                      </div>
                    );
                  }

                  const p = item.p;
                  const reversal = payments.find(
                    (r) =>
                      r.type === "REVERSAL" &&
                      r.reversedPaymentPublicId === p.publicId,
                  );
                  return (
                    <div
                      key={p.publicId}
                      className={reversal ? "bg-red-50/30" : ""}
                    >
                      <div className="p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span
                            className={`text-sm font-medium ${reversal ? "text-slate-400" : "text-slate-700"}`}
                          >
                            {formatDate(p.paidOn)}
                          </span>
                          {reversal ? (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-600">
                              ⊘ Reversed
                            </span>
                          ) : (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                              Paid
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span
                            className={`text-lg font-bold ${reversal ? "text-slate-400 line-through" : "text-slate-900"}`}
                          >
                            ₹{p.amount?.toLocaleString("en-IN")}
                          </span>
                          <span className="text-xs text-slate-500">
                            {formatPaymentMode(p.paymentMode)}
                          </span>
                        </div>
                        <p
                          className={`text-xs mb-1.5 ${reversal ? "text-slate-400 line-through" : "text-slate-500"}`}
                        >
                          {p.feePlan?.name}
                        </p>
                        {(p.referenceNumber || p.hasReceiptImage) &&
                          !reversal && (
                            <div className="flex items-center gap-2 mb-1.5">
                              {p.referenceNumber && (
                                <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                  Ref: {p.referenceNumber}
                                </span>
                              )}
                              {p.hasReceiptImage && (
                                <button
                                  onClick={() =>
                                    setShowReceiptViewer(p.publicId)
                                  }
                                  className="text-[11px] text-blue-600 flex items-center gap-1"
                                >
                                  <ImageIcon size={12} /> Receipt
                                </button>
                              )}
                            </div>
                          )}
                        {!reversal && (
                          <div className="flex items-center justify-between mt-2">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  setReceiptPhone(
                                    p.player?.parentsPhone ||
                                      p.player?.phone ||
                                      "",
                                  );
                                  setShowSendReceiptModal(p);
                                }}
                                className="text-[11px] text-emerald-600 font-medium flex items-center gap-1"
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  className="w-3 h-3 fill-current"
                                  xmlns="http://www.w3.org/2000/svg"
                                >
                                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                                  <path d="M12 0C5.373 0 0 5.373 0 12c0 2.098.546 4.07 1.5 5.785L0 24l6.435-1.635A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.887 0-3.655-.487-5.194-1.344l-.372-.22-3.818.97.994-3.71-.242-.383A9.938 9.938 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
                                </svg>
                                Receipt
                              </button>
                              <button
                                onClick={() =>
                                  handleDownloadReceipt(p.publicId, playerSlug)
                                }
                                className="text-[11px] text-blue-600 font-medium flex items-center gap-1"
                              >
                                <FileText size={12} /> PDF
                              </button>
                            </div>
                            {isSuperAdmin && (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => {
                                    setEditDatePayment(p);
                                    setEditDateValue(p.paidOn.split("T")[0]);
                                  }}
                                  className="text-xs text-blue-500 font-medium"
                                >
                                  Edit Date
                                </button>
                                <button
                                  onClick={() => handleReverse(p.publicId)}
                                  className="text-xs text-red-500 font-medium"
                                >
                                  Reverse
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                        {reversal && isSuperAdmin && (
                          <div className="flex justify-end mt-2">
                            <button
                              onClick={() => handleDeleteReversed(p.publicId)}
                              className="text-xs text-red-500 font-medium"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                      {reversal && (
                        <div className="px-4 pb-3 flex items-center gap-1.5 text-xs text-red-400">
                          <span>↳</span>
                          <span className="font-semibold text-red-500">
                            Reversed
                          </span>
                          <span>·</span>
                          <span>{formatDate(reversal.paidOn)}</span>
                          {reversal.referenceNumber && (
                            <>
                              <span>·</span>
                              <span className="italic">
                                {reversal.referenceNumber.replace(
                                  "REVERSAL: ",
                                  "",
                                )}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </>
        )}
      </div>
        );
      })()}

      {/* ── INSTALLMENT PLANS ── */}
      <InstallmentSection playerPublicId={playerPublicId!} playerSlug={playerSlug} />

      {/* ── MARK AS PAID MODAL ── */}
      {showPayModal && account && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-md max-h-[85dvh] overflow-y-auto">
            <div className="px-5 py-4 border-b bg-gradient-to-r from-blue-600 to-blue-700 rounded-t-2xl sm:rounded-t-xl sticky top-0">
              <div className="flex items-center justify-between">
                <h3 className="text-white font-bold text-base">
                  Record Payment
                </h3>
                <button
                  onClick={() => {
                    setShowPayModal(false);
                    resetPayForm();
                  }}
                  className="text-white/70 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-blue-50 rounded-xl p-4 text-center">
                {plan.discountAmount > 0 && (
                  <p className="text-sm text-slate-400 line-through mb-0.5">
                    ₹{plan.amount.toLocaleString("en-IN")}
                  </p>
                )}
                <p className="text-3xl font-bold text-blue-700">
                  ₹{getFinalAmount(plan).toLocaleString("en-IN")}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {plan.name} •{" "}
                  {plan.durationLabel || `${plan.durationDays} days`}
                </p>
                {plan.discountAmount > 0 && (
                  <span className="inline-block mt-2 text-xs bg-green-100 text-green-700 px-2.5 py-0.5 rounded-full font-medium">
                    ₹{plan.discountAmount.toLocaleString("en-IN")} discount
                    applied
                  </span>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Payment Date
                </label>
                <input
                  type="date"
                  value={paidOnDate}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) => setPaidOnDate(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Payment Mode
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              {paymentMode === "OTHER" && (
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                    Specify Mode
                  </label>
                  <input
                    type="text"
                    value={otherModeText}
                    onChange={(e) => setOtherModeText(e.target.value)}
                    placeholder="e.g., Bank NEFT"
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <FileText size={12} /> {getRefLabel()}{" "}
                    <span className="text-slate-400 font-normal">
                      (optional)
                    </span>
                  </span>
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder={`Enter ${getRefLabel().toLowerCase()}`}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <ImageIcon size={12} /> Payment Screenshot{" "}
                    <span className="text-slate-400 font-normal">
                      (optional)
                    </span>
                  </span>
                </label>
                {receiptPreview ? (
                  <div className="relative border-2 border-blue-200 rounded-xl overflow-hidden bg-slate-50">
                    <img
                      src={receiptPreview}
                      alt="Receipt preview"
                      className="w-full max-h-48 object-contain"
                    />
                    <button
                      type="button"
                      onClick={removeReceipt}
                      className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full hover:bg-red-600 transition shadow-md"
                    >
                      <X size={14} />
                    </button>
                    <div className="px-3 py-1.5 bg-blue-50 text-xs text-blue-700 flex items-center gap-1.5">
                      <CheckCircle2 size={12} /> {receiptFile?.name}
                    </div>
                  </div>
                ) : (
                  <label className="cursor-pointer block border-2 border-dashed border-slate-200 rounded-xl p-4 text-center hover:border-blue-300 hover:bg-blue-50/30 transition">
                    <Upload
                      size={20}
                      className="mx-auto text-slate-400 mb-1.5"
                    />
                    <p className="text-xs text-slate-500">
                      Tap to upload PhonePe / GPay screenshot
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      JPG, PNG, WebP • Max 5MB
                    </p>
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={handleReceiptSelect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
              <div className="bg-slate-50 rounded-lg p-3 text-sm">
                <p className="text-slate-600">
                  Next due date:{" "}
                  <span className="font-semibold text-slate-800">
                    {formatDate(
                      new Date(
                        new Date(paidOnDate).getTime() +
                          plan.durationDays * 86400000,
                      ).toISOString(),
                    )}
                  </span>
                </p>
              </div>
              <div className="flex gap-2 pt-1 pb-8">
                <button
                  onClick={() => {
                    setShowPayModal(false);
                    resetPayForm();
                  }}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleMarkPaid}
                  disabled={markingPaid}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {markingPaid ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <CheckCircle2 size={14} />
                  )}
                  {markingPaid ? "Processing..." : "Confirm Payment"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── RECEIPT VIEWER ── */}
      {showReceiptViewer && (
        <div
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
          onClick={closeReceiptViewer}
        >
          <div
            className="relative bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[85dvh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b bg-slate-50">
              <h4 className="font-semibold text-sm text-slate-800 flex items-center gap-2">
                <ImageIcon size={16} /> Payment Receipt
              </h4>
              <button
                onClick={closeReceiptViewer}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-100 min-h-[200px]">
              {receiptLoading && (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <div className="w-6 h-6 border-2 border-slate-300 border-t-slate-500 rounded-full animate-spin" />
                  <span className="text-xs">Loading receipt…</span>
                </div>
              )}
              {!receiptLoading && receiptError && (
                <p className="text-xs text-slate-500 text-center px-4">
                  {receiptError}
                </p>
              )}
              {!receiptLoading && !receiptError && receiptBlobUrl && (
                <img
                  src={receiptBlobUrl}
                  alt="Payment receipt"
                  className="max-w-full max-h-[70vh] object-contain rounded"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── CHANGE PLAN MODAL ── */}
      {showChangePlanModal && (
        <PlanSelectorModal
          title="Change Fee Plan"
          plans={plans.filter((p) => p.publicId !== account?.feePlan?.publicId)}
          selectedPlanId={selectedPlanId}
          setSelectedPlanId={setSelectedPlanId}
          onConfirm={handleChangePlan}
          onClose={() => setShowChangePlanModal(false)}
          loading={assigning}
          confirmLabel="Change Plan"
          getFinalAmount={getFinalAmount}
          note="Next due date will be recalculated from today."
        />
      )}

      {/* ── CLEAR OVERDUE CONFIRM MODAL ── */}
      {overdueClearWarning && (
        <ClearOverdueConfirmModal
          {...overdueClearWarning}
          onConfirm={() => performChangePlan(true)}
          onClose={() => setOverdueClearWarning(null)}
          loading={assigning}
        />
      )}

      {/* ── MARK CYCLES AS EXCUSED MODAL ── */}
      {showWaiveCyclesModal && account && (
        <WaiveCyclesModal
          defaultMonth={account.nextDueOn.slice(0, 7)}
          onConfirm={handleWaiveCycles}
          onClose={() => setShowWaiveCyclesModal(false)}
          loading={waivingCycles}
        />
      )}

      {showAssignModal && (
        <PlanSelectorModal
          title="Assign Fee Plan"
          plans={plans}
          selectedPlanId={selectedPlanId}
          setSelectedPlanId={setSelectedPlanId}
          onConfirm={handleAssignPlan}
          onClose={() => setShowAssignModal(false)}
          loading={assigning}
          confirmLabel="Assign Plan"
          getFinalAmount={getFinalAmount}
        />
      )}

      {/* ── SEND WHATSAPP RECEIPT MODAL ── */}
      {showSendReceiptModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="px-5 py-4 bg-gradient-to-br from-blue-700 to-blue-900 rounded-t-2xl sm:rounded-t-xl text-white text-center relative">
              <button
                onClick={() => setShowSendReceiptModal(null)}
                className="absolute right-4 top-4 text-white/60 hover:text-white"
              >
                <X size={18} />
              </button>
              <img
                src="/apple-touch-icon.png"
                alt="NCA"
                className="w-14 h-14 rounded-full mx-auto mb-2 border-2 border-white/30 shadow-lg"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
              <p className="font-bold text-base">Send Fee Receipt</p>
              <p className="text-xs text-blue-200 mt-0.5">via WhatsApp</p>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-slate-50 rounded-xl p-3.5 space-y-1.5 border border-slate-100">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Plan</span>
                  <span className="font-medium text-slate-800">
                    {showSendReceiptModal.feePlan?.name}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-semibold text-emerald-700">
                    ₹{showSendReceiptModal.amount?.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Paid On</span>
                  <span className="font-medium text-slate-800">
                    {formatDate(showSendReceiptModal.paidOn)}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Mode</span>
                  <span className="font-medium text-slate-800">
                    {formatPaymentMode(showSendReceiptModal.paymentMode)}
                  </span>
                </div>
                {showSendReceiptModal.referenceNumber && (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Ref No.</span>
                    <span className="font-mono text-slate-700">
                      {showSendReceiptModal.referenceNumber}
                    </span>
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  WhatsApp Number
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-500">
                    🇮🇳 +91
                  </span>
                  <input
                    type="tel"
                    value={receiptPhone.replace(/^\+?91/, "")}
                    onChange={(e) =>
                      setReceiptPhone(
                        e.target.value.replace(/\D/g, "").slice(0, 10),
                      )
                    }
                    placeholder="10-digit mobile number"
                    className="w-full pl-16 pr-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono tracking-wide"
                    maxLength={10}
                  />
                </div>
                {receiptPhone && receiptPhone.length !== 10 && (
                  <p className="text-[11px] text-red-500 mt-1">
                    Enter a valid 10-digit number
                  </p>
                )}
              </div>
              <div className="flex gap-2 pt-1 pb-8">
                <button
                  onClick={() => setShowSendReceiptModal(null)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendReceipt}
                  disabled={sendingReceipt || receiptPhone.length !== 10}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {sendingReceipt ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      className="w-4 h-4 fill-current"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
                      <path d="M12 0C5.373 0 0 5.373 0 12c0 2.098.546 4.07 1.5 5.785L0 24l6.435-1.635A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.887 0-3.655-.487-5.194-1.344l-.372-.22-3.818.97.994-3.71-.242-.383A9.938 9.938 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
                    </svg>
                  )}
                  {sendingReceipt ? "Sending..." : "Send Receipt"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT DATE MODAL ── */}
      {editDatePayment && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <div>
                <h3 className="font-bold text-slate-800">Edit Payment Date</h3>
                <p className="text-xs text-slate-500">
                  ₹{editDatePayment.amount?.toLocaleString("en-IN")} ·{" "}
                  {editDatePayment.feePlan?.name}
                </p>
              </div>
              <button onClick={() => setEditDatePayment(null)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Payment Date *
                </label>
                <input
                  type="date"
                  value={editDateValue}
                  onChange={(e) => setEditDateValue(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setEditDatePayment(null)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateDate}
                  disabled={savingDate || !editDateValue}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingDate ? "Saving…" : "Save Date"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT DUE DATE MODAL ── */}
      {showEditDueDate && account && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <div>
                <h3 className="font-bold text-slate-800">Edit Due Date</h3>
                <p className="text-xs text-slate-500">{account.feePlan.name}</p>
              </div>
              <button onClick={() => setShowEditDueDate(false)}>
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
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setShowEditDueDate(false)}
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

      {/* ── EDIT LAST PAID MODAL ── */}
      {showEditLastPaid && account && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <div>
                <h3 className="font-bold text-slate-800">Edit Last Paid Date</h3>
                <p className="text-xs text-slate-500">{account.feePlan.name}</p>
              </div>
              <button onClick={() => setShowEditLastPaid(false)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Last Paid Date *
                </label>
                <input
                  type="date"
                  value={editLastPaidValue}
                  onChange={(e) => setEditLastPaidValue(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
                This corrects the recorded payment date only. Account status is re-derived from the next due date — if the account still shows as DUE or OVERDUE after saving, also update the due date using "Edit Due Date".
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setShowEditLastPaid(false)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateLastPaid}
                  disabled={savingLastPaid || !editLastPaidValue}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingLastPaid ? "Saving…" : "Save Last Paid"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── NEW: REGISTRATION FEE MODAL ── */}
      {showRegFeeModal && (
        <RegFeeModal
          regFeeMode={regFeeMode}
          setRegFeeMode={setRegFeeMode}
          regFeePaidOn={regFeePaidOn}
          setRegFeePaidOn={setRegFeePaidOn}
          savingRegFee={savingRegFee}
          onConfirm={handleMarkRegFeePaid}
          onClose={() => setShowRegFeeModal(false)}
        />
      )}
    </div>
  );
}

// ==================== NEW: Registration Fee Card ====================

function RegistrationFeeCard({
  regFee,
  isSuperAdmin,
  formatDate,
  onMarkPaid,
  onUnmark,
}: {
  regFee: RegFeeStatus;
  isSuperAdmin: boolean;
  formatDate: (d: string | null) => string;
  onMarkPaid: () => void;
  onUnmark: () => void;
}) {
  return (
    <div
      className={`rounded-xl border-2 p-4 ${regFee.regFeePaid ? "bg-emerald-50 border-emerald-200" : "bg-amber-50 border-amber-200"}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${regFee.regFeePaid ? "bg-emerald-100" : "bg-amber-100"}`}
          >
            <IndianRupee
              size={16}
              className={
                regFee.regFeePaid ? "text-emerald-600" : "text-amber-600"
              }
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-bold text-slate-800">
                Registration Fee
              </p>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full ${regFee.regFeePaid ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
              >
                {regFee.regFeePaid ? "✓ Paid" : "Not Paid"}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              ₹{regFee.regFeeAmount.toLocaleString("en-IN")} · One-time
              {regFee.regFeePaid && regFee.regFeePaidOn && (
                <span className="ml-1">
                  · {formatDate(regFee.regFeePaidOn)}
                  {regFee.regFeePaymentMode && (
                    <span className="ml-1">
                      ·{" "}
                      {regFee.regFeePaymentMode
                        .replace("_", " ")
                        .replace("PHONE PE", "PhonePe")}
                    </span>
                  )}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {!regFee.regFeePaid ? (
            <button
              onClick={onMarkPaid}
              className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition"
            >
              Mark as Paid
            </button>
          ) : isSuperAdmin ? (
            <button
              onClick={onUnmark}
              className="px-3 py-1.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-200 transition"
            >
              Unmark
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ==================== NEW: Registration Fee Modal ====================

function RegFeeModal({
  regFeeMode,
  setRegFeeMode,
  regFeePaidOn,
  setRegFeePaidOn,
  savingRegFee,
  onConfirm,
  onClose,
}: {
  regFeeMode: string;
  setRegFeeMode: (v: string) => void;
  regFeePaidOn: string;
  setRegFeePaidOn: (v: string) => void;
  savingRegFee: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
          <div>
            <h3 className="font-bold text-slate-800">
              Mark Registration Fee Paid
            </h3>
            <p className="text-xs text-slate-500">One-time · ₹1,500</p>
          </div>
          <button onClick={onClose}>
            <X size={18} className="text-slate-400" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div className="bg-emerald-50 rounded-xl p-3 text-center">
            <p className="text-xs text-slate-500">Amount</p>
            <p className="text-2xl font-bold text-emerald-700">₹1,500</p>
            <p className="text-xs text-slate-400 mt-0.5">
              One-time registration fee
            </p>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1.5">
              Payment Date
            </label>
            <input
              type="date"
              value={regFeePaidOn}
              max={new Date().toISOString().split("T")[0]}
              onChange={(e) => setRegFeePaidOn(e.target.value)}
              className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1.5">
              Payment Mode
            </label>
            <select
              value={regFeeMode}
              onChange={(e) => setRegFeeMode(e.target.value)}
              className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 pt-1 pb-4">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={savingRegFee}
              className="flex-1 py-2.5 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {savingRegFee ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              {savingRegFee ? "Saving…" : "Confirm Payment"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== INSTALLMENT SECTION ====================

type InstallmentPlan = {
  publicId: string;
  totalAmount: number;
  paidAmount: number;
  description: string | null;
  status: string;
  createdAt: string;
  installments: Installment[];
};
type InstallmentPayment = {
  publicId: string;
  amount: number;
  paidOn: string;
  paymentMode: string;
};

type Installment = {
  publicId: string;
  installmentNumber: number;
  dueDate: string;
  dueAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: string;
  notes: string | null;
  /** The backend already returns these nested under each installment — see FeeInstallment.payments. */
  payments: InstallmentPayment[];
};

function InstallmentSection({ playerPublicId, playerSlug }: { playerPublicId: string; playerSlug: string }) {
  const [plans, setPlans] = useState<InstallmentPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedPlan, setExpandedPlan] = useState<string | null>(null);
  const [showCreatePlan, setShowCreatePlan] = useState(false);
  const [planForm, setPlanForm] = useState({
    totalAmount: "",
    description: "",
    coversFullFee: false,
  });
  const [savingPlan, setSavingPlan] = useState(false);
  const [showAddInstallment, setShowAddInstallment] = useState<string | null>(
    null,
  );
  const [instForm, setInstForm] = useState({
    dueDate: "",
    dueAmount: "",
    notes: "",
  });
  const [savingInst, setSavingInst] = useState(false);
  const [showPayInstallment, setShowPayInstallment] =
    useState<Installment | null>(null);
  const [editAmountPlan, setEditAmountPlan] = useState<InstallmentPlan | null>(
    null,
  );
  const [editAmountValue, setEditAmountValue] = useState("");
  const [savingAmount, setSavingAmount] = useState(false);
  const [payInstForm, setPayInstForm] = useState({
    amount: "",
    paymentMode: "CASH",
    referenceNumber: "",
    paidOn: new Date().toISOString().split("T")[0],
  });
  const [savingPayInst, setSavingPayInst] = useState(false);

  const [editInst, setEditInst] = useState<Installment | null>(null);
  const [editInstForm, setEditInstForm] = useState({ dueDate: "", dueAmount: "", notes: "" });
  const [savingEditInst, setSavingEditInst] = useState(false);
  const [deletingInstId, setDeletingInstId] = useState<string | null>(null);
  // Set when a PAID installment has more than one payment — picker modal asks which one
  // to reverse rather than guessing. A single-payment installment skips straight to the
  // confirm() dialog instead.
  const [pickReverseInst, setPickReverseInst] = useState<Installment | null>(null);
  const [reversingPaymentId, setReversingPaymentId] = useState<string | null>(null);

  useEffect(() => {
    loadPlans();
  }, [playerPublicId]);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await api.get(
        `/admin/fee-installments/player/${playerPublicId}`,
      );
      setPlans(res.data || []);
    } catch {
      toast.error("Failed to load installment plans");
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePlan = async () => {
    if (!planForm.totalAmount) return;
    setSavingPlan(true);
    try {
      await api.post("/admin/fee-installments/plans", {
        playerPublicId,
        totalAmount: parseFloat(planForm.totalAmount),
        description: planForm.description || null,
        coversFullFee: planForm.coversFullFee,
      });
      toast.success("Installment plan created!");
      setShowCreatePlan(false);
      setPlanForm({ totalAmount: "", description: "", coversFullFee: false });
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create plan");
    } finally {
      setSavingPlan(false);
    }
  };

  const handleAddInstallment = async (planPublicId: string) => {
    if (!instForm.dueDate || !instForm.dueAmount) return;
    setSavingInst(true);
    try {
      await api.post(`/admin/fee-installments/installments`, {
        planPublicId,
        dueDate: instForm.dueDate,
        dueAmount: parseFloat(instForm.dueAmount),
        notes: instForm.notes || null,
      });
      toast.success("Installment added!");
      setShowAddInstallment(null);
      setInstForm({ dueDate: "", dueAmount: "", notes: "" });
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to add installment");
    } finally {
      setSavingInst(false);
    }
  };

  const handlePayInstallment = async () => {
    if (!showPayInstallment || !payInstForm.amount) return;
    setSavingPayInst(true);
    try {
      await api.post(`/admin/fee-installments/payments`, {
        installmentPublicId: showPayInstallment.publicId,
        amount: parseFloat(payInstForm.amount),
        paymentMode: payInstForm.paymentMode,
        referenceNumber: payInstForm.referenceNumber || null,
        paidOn: payInstForm.paidOn || null,
        notes: null,
      });
      toast.success("Payment recorded!");
      setShowPayInstallment(null);
      setPayInstForm({ amount: "", paymentMode: "CASH", referenceNumber: "", paidOn: new Date().toISOString().split("T")[0] });
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to record payment");
    } finally {
      setSavingPayInst(false);
    }
  };

  const handleEditInstallment = async () => {
    if (!editInst) return;
    setSavingEditInst(true);
    try {
      await api.patch(`/admin/fee-installments/installments/${editInst.publicId}`, {
        ...(editInstForm.dueDate && { dueDate: editInstForm.dueDate }),
        ...(editInstForm.dueAmount && { dueAmount: parseFloat(editInstForm.dueAmount) }),
        ...(editInstForm.notes !== "" && { notes: editInstForm.notes }),
      });
      toast.success("Installment updated!");
      setEditInst(null);
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update installment");
    } finally {
      setSavingEditInst(false);
    }
  };

  const handleDeleteInstallment = async (publicId: string) => {
    if (!confirm("Delete this installment? This cannot be undone.")) return;
    setDeletingInstId(publicId);
    try {
      await api.delete(`/admin/fee-installments/installments/${publicId}`);
      toast.success("Installment deleted");
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete installment");
    } finally {
      setDeletingInstId(null);
    }
  };

  // Reverse one specific payment — inst is only needed to know whether a single-payment
  // shortcut applies; the picker modal (for 2+ payments) calls this directly per row.
  const reversePayment = async (payment: InstallmentPayment) => {
    if (
      !confirm(
        `Reverse the ₹${payment.amount.toLocaleString("en-IN")} payment from ${formatDate(payment.paidOn)}? The installment balance will be restored.`,
      )
    )
      return;
    setReversingPaymentId(payment.publicId);
    try {
      await api.delete(`/admin/fee-installments/payments/${payment.publicId}`);
      toast.success("Payment reversed");
      setPickReverseInst(null);
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to reverse payment");
    } finally {
      setReversingPaymentId(null);
    }
  };

  // Entry point from the Reverse button: skip straight to the confirm() dialog when
  // there's only one payment to reverse; otherwise open the picker.
  const startReverse = (inst: Installment) => {
    if (inst.payments.length === 1) {
      reversePayment(inst.payments[0]);
    } else {
      setPickReverseInst(inst);
    }
  };

  const handleCancelPlan = async (planPublicId: string) => {
    const reason = prompt("Reason for cancellation (required):");
    if (!reason || !reason.trim()) return;
    try {
      await api.post(`/admin/fee-installments/plans/${planPublicId}/cancel`, {
        reason: reason.trim(),
      });
      toast.success("Plan cancelled");
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to cancel plan");
    }
  };

  const handleEditAmount = async () => {
    if (!editAmountPlan || !editAmountValue) return;
    setSavingAmount(true);
    try {
      await api.patch(
        `/admin/fee-installments/plans/${editAmountPlan.publicId}/amount`,
        {
          totalAmount: parseFloat(editAmountValue),
        },
      );
      toast.success("Plan amount updated!");
      setEditAmountPlan(null);
      setEditAmountValue("");
      loadPlans();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update amount");
    } finally {
      setSavingAmount(false);
    }
  };

  const handleDownloadInstallmentPlan = async (
    planPublicId: string,
    slug: string,
    status: string,
  ) => {
    try {
      const response = await api.get(
        `/admin/fee-installments/plans/${planPublicId}/receipt-pdf`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download =
        status === "COMPLETED"
          ? `${slug}_plan_receipt.pdf`
          : `${slug}_plan_statement.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message || "Failed to download plan document",
      );
    }
  };

  const getInstallmentStatusConfig = (status: string) => {
    switch (status) {
      case "PAID":
        return { bg: "bg-emerald-100 text-emerald-700", dot: "bg-emerald-500" };
      case "OVERDUE":
        return { bg: "bg-red-100 text-red-700", dot: "bg-red-500" };
      case "PARTIAL":
        return { bg: "bg-blue-100 text-blue-700", dot: "bg-blue-500" };
      default:
        return { bg: "bg-amber-100 text-amber-700", dot: "bg-amber-500" };
    }
  };

  const formatDate = (d: string | null) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
        <div className="flex items-center gap-2">
          <CreditCard size={17} className="text-slate-500" />
          <h3 className="font-bold text-slate-800 text-sm">
            Installment Plans
          </h3>
          <span className="text-xs text-slate-400">({plans.length})</span>
        </div>
        <button
          onClick={() => setShowCreatePlan(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition"
        >
          + New Plan
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <div className="w-6 h-6 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
        </div>
      ) : plans.length === 0 ? (
        <div className="text-center py-10">
          <CreditCard size={32} className="mx-auto text-slate-200 mb-3" />
          <p className="text-sm text-slate-500 mb-1">
            No installment plans yet
          </p>
          <p className="text-xs text-slate-400">
            Create a plan to split fees into multiple payments
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {plans.map((plan) => {
            const progress =
              plan.totalAmount > 0
                ? Math.min(100, (plan.paidAmount / plan.totalAmount) * 100)
                : 0;
            const balance = plan.totalAmount - plan.paidAmount;
            const isExpanded = expandedPlan === plan.publicId;
            return (
              <div key={plan.publicId}>
                <div
                  className="px-4 py-3.5 cursor-pointer hover:bg-slate-50 transition"
                  onClick={() =>
                    setExpandedPlan(isExpanded ? null : plan.publicId)
                  }
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full ${plan.status === "COMPLETED" ? "bg-emerald-100 text-emerald-700" : plan.status === "CANCELLED" ? "bg-slate-100 text-slate-500" : "bg-blue-100 text-blue-700"}`}
                        >
                          {plan.status}
                        </span>
                        {plan.description && (
                          <span className="text-xs text-slate-500 truncate">
                            {plan.description}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[10px] text-emerald-600 font-semibold">
                          ₹{plan.paidAmount.toLocaleString("en-IN")} paid
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {progress.toFixed(0)}%
                        </span>
                        <span className="text-[10px] text-red-500 font-semibold">
                          ₹{balance.toLocaleString("en-IN")} left
                        </span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="flex items-center gap-2 justify-end">
                        <p className="text-sm font-bold text-slate-800">
                          ₹{plan.totalAmount.toLocaleString("en-IN")}
                        </p>
                        {plan.status === "ACTIVE" && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditAmountPlan(plan);
                              setEditAmountValue(String(plan.totalAmount));
                            }}
                            className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                          >
                            <Pencil size={12} />
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {(plan.installments ?? []).length} installments
                      </p>
                      {plan.status !== "CANCELLED" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadInstallmentPlan(
                              plan.publicId,
                              playerSlug,
                              plan.status,
                            );
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-violet-600 hover:text-violet-800 hover:bg-violet-50 px-2 py-1 rounded border border-violet-200 transition mt-1"
                        >
                          <FileText size={11} />
                          {plan.status === "COMPLETED" ? "Receipt" : "Statement"}
                        </button>
                      )}
                      <ChevronDown
                        size={14}
                        className={`text-slate-400 mt-1 ml-auto transition-transform ${isExpanded ? "rotate-180" : ""}`}
                      />
                    </div>
                  </div>
                </div>
                {isExpanded && (
                  <div className="bg-slate-50 border-t border-slate-100 px-4 py-3 space-y-2">
                    {(plan.installments ?? []).length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-2">
                        No installments added yet
                      </p>
                    ) : (
                      (plan.installments ?? []).map((inst) => {
                        const sc = getInstallmentStatusConfig(inst.status);
                        return (
                          <div
                            key={inst.publicId}
                            className="bg-white rounded-lg border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-2 h-2 rounded-full flex-shrink-0 ${sc.dot}`}
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-700">
                                  #{inst.installmentNumber} ·{" "}
                                  {formatDate(inst.dueDate)}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  ₹{inst.paidAmount.toLocaleString("en-IN")}{" "}
                                  paid
                                  {inst.balanceAmount > 0 &&
                                    ` · ₹${inst.balanceAmount.toLocaleString("en-IN")} left`}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${sc.bg}`}
                              >
                                {inst.status}
                              </span>
                              <p className="text-xs font-bold text-slate-800">
                                ₹{inst.dueAmount.toLocaleString("en-IN")}
                              </p>
                              {inst.status !== "PAID" && (
                                <>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditInst(inst);
                                      setEditInstForm({
                                        dueDate: inst.dueDate,
                                        dueAmount: String(inst.dueAmount),
                                        notes: inst.notes ?? "",
                                      });
                                    }}
                                    className="px-2 py-1 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-lg hover:bg-slate-200 transition"
                                    title="Edit installment"
                                  >
                                    Edit
                                  </button>
                                  {inst.status === "PENDING" && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteInstallment(inst.publicId);
                                      }}
                                      disabled={deletingInstId === inst.publicId}
                                      className="px-2 py-1 bg-red-50 text-red-500 text-[10px] font-bold rounded-lg hover:bg-red-100 transition"
                                      title="Delete installment"
                                    >
                                      {deletingInstId === inst.publicId ? "…" : "Del"}
                                    </button>
                                  )}
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPayInstForm({
                                        amount: String(
                                          inst.balanceAmount ??
                                            inst.dueAmount ??
                                            "",
                                        ),
                                        paymentMode: "CASH",
                                        referenceNumber: "",
                                        paidOn: new Date().toISOString().split("T")[0],
                                      });
                                      setShowPayInstallment(inst);
                                    }}
                                    className="px-2 py-1 bg-emerald-500 text-white text-[10px] font-bold rounded-lg hover:bg-emerald-600 transition"
                                  >
                                    Pay
                                  </button>
                                </>
                              )}
                              {inst.status === "PAID" && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    startReverse(inst);
                                  }}
                                  disabled={inst.payments.some(
                                    (p) => p.publicId === reversingPaymentId,
                                  )}
                                  className="px-2 py-1 bg-amber-50 text-amber-700 text-[10px] font-bold rounded-lg hover:bg-amber-100 transition disabled:opacity-50"
                                  title="Reverse payment"
                                >
                                  {inst.payments.some((p) => p.publicId === reversingPaymentId)
                                    ? "…"
                                    : "Reverse"}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                    {plan.status === "ACTIVE" && (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setInstForm({
                              dueDate: "",
                              dueAmount: "",
                              notes: "",
                            });
                            setShowAddInstallment(plan.publicId);
                          }}
                          className="w-full py-2 border-2 border-dashed border-slate-300 text-slate-500 text-xs font-medium rounded-lg hover:border-blue-400 hover:text-blue-600 transition"
                        >
                          + Add Installment
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCancelPlan(plan.publicId);
                          }}
                          className="w-full py-2 border border-red-200 text-red-500 text-xs font-medium rounded-lg hover:bg-red-50 hover:border-red-400 transition"
                        >
                          Cancel Plan
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showCreatePlan && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <h3 className="font-bold text-slate-800">New Installment Plan</h3>
              <button onClick={() => setShowCreatePlan(false)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Total Amount (₹) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={planForm.totalAmount}
                  onChange={(e) =>
                    setPlanForm((f) => ({ ...f, totalAmount: e.target.value }))
                  }
                  placeholder="e.g. 19500"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={planForm.description}
                  onChange={(e) =>
                    setPlanForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="e.g. Annual fee split 3 installments"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={planForm.coversFullFee}
                  onChange={(e) =>
                    setPlanForm((f) => ({ ...f, coversFullFee: e.target.checked }))
                  }
                  className="mt-0.5"
                />
                <span>
                  <strong>This plan covers the player's full fee for this cycle.</strong>{" "}
                  Leave unchecked for a partial or side arrangement — unchecked is the
                  safer default. Only check this if you're certain: checking it means the
                  fee account gets marked Paid automatically once this plan is fully
                  collected, even if the academy's listed price for this fee plan has
                  since gone up.
                </span>
              </label>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setShowCreatePlan(false)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreatePlan}
                  disabled={savingPlan || !planForm.totalAmount}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingPlan ? "Creating…" : "Create Plan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAddInstallment && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <h3 className="font-bold text-slate-800">Add Installment</h3>
              <button onClick={() => setShowAddInstallment(null)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Due Date *
                </label>
                <input
                  type="date"
                  value={instForm.dueDate}
                  onChange={(e) =>
                    setInstForm((f) => ({ ...f, dueDate: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Amount (₹) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={instForm.dueAmount}
                  onChange={(e) =>
                    setInstForm((f) => ({ ...f, dueAmount: e.target.value }))
                  }
                  placeholder="e.g. 6500"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={instForm.notes}
                  onChange={(e) =>
                    setInstForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  placeholder="e.g. First installment"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setShowAddInstallment(null)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleAddInstallment(showAddInstallment)}
                  disabled={
                    savingInst || !instForm.dueDate || !instForm.dueAmount
                  }
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingInst ? "Adding…" : "Add Installment"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPayInstallment && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <div>
                <h3 className="font-bold text-slate-800">Record Payment</h3>
                <p className="text-xs text-slate-500">
                  Installment #{showPayInstallment.installmentNumber} · Due{" "}
                  {formatDate(showPayInstallment.dueDate)}
                </p>
              </div>
              <button onClick={() => setShowPayInstallment(null)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-blue-50 rounded-xl p-3 text-center">
                <p className="text-xs text-slate-500">Balance Due</p>
                <p className="text-2xl font-bold text-blue-700">
                  ₹
                  {(showPayInstallment.balanceAmount ?? 0).toLocaleString(
                    "en-IN",
                  )}
                </p>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Amount (₹) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={payInstForm.amount}
                  onChange={(e) =>
                    setPayInstForm((f) => ({ ...f, amount: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Payment Mode
                </label>
                <select
                  value={payInstForm.paymentMode}
                  onChange={(e) =>
                    setPayInstForm((f) => ({
                      ...f,
                      paymentMode: e.target.value,
                    }))
                  }
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Reference Number (optional)
                </label>
                <input
                  type="text"
                  value={payInstForm.referenceNumber}
                  onChange={(e) =>
                    setPayInstForm((f) => ({
                      ...f,
                      referenceNumber: e.target.value,
                    }))
                  }
                  placeholder="UTR / Transaction ID"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Paid On
                </label>
                <input
                  type="date"
                  value={payInstForm.paidOn}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) =>
                    setPayInstForm((f) => ({ ...f, paidOn: e.target.value }))
                  }
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-2 pt-1 pb-4">
                <button
                  onClick={() => setShowPayInstallment(null)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handlePayInstallment}
                  disabled={savingPayInst || !payInstForm.amount}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingPayInst ? "Processing…" : "Confirm Payment"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editAmountPlan && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl">
              <div>
                <h3 className="font-bold text-slate-800">Edit Plan Amount</h3>
                <p className="text-xs text-slate-500">
                  {editAmountPlan.description || "Installment Plan"}
                </p>
              </div>
              <button onClick={() => setEditAmountPlan(null)}>
                <X size={18} className="text-slate-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Total Amount (₹) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={editAmountValue}
                  onChange={(e) => setEditAmountValue(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
                This updates the total plan amount. Individual installment
                amounts are not affected.
              </p>
              <div className="flex gap-2 pt-1 pb-4">
                <button
                  onClick={() => setEditAmountPlan(null)}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleEditAmount}
                  disabled={savingAmount || !editAmountValue}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingAmount ? "Saving…" : "Save Amount"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT INSTALLMENT MODAL ── */}
      {editInst && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto p-5">
            <h3 className="font-bold text-slate-800 mb-4 text-sm">
              Edit Installment #{editInst.installmentNumber}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Due Date</label>
                <input
                  type="date"
                  value={editInstForm.dueDate}
                  onChange={(e) => setEditInstForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">
                  Due Amount (₹) — paid ₹{editInst.paidAmount.toLocaleString("en-IN")} so far
                </label>
                <input
                  type="number"
                  value={editInstForm.dueAmount}
                  onChange={(e) => setEditInstForm((f) => ({ ...f, dueAmount: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  min={editInst.paidAmount}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Notes</label>
                <input
                  type="text"
                  value={editInstForm.notes}
                  onChange={(e) => setEditInstForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  placeholder="Optional"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setEditInst(null)}
                className="flex-1 py-2 border border-slate-200 rounded-lg text-sm text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={handleEditInstallment}
                disabled={savingEditInst}
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50"
              >
                {savingEditInst ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {pickReverseInst && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto p-5">
            <h3 className="font-bold text-slate-800 mb-1 text-sm">
              Reverse which payment?
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Installment #{pickReverseInst.installmentNumber} has{" "}
              {pickReverseInst.payments.length} payments on it.
            </p>
            <div className="space-y-2">
              {pickReverseInst.payments.map((p) => (
                <button
                  key={p.publicId}
                  onClick={() => reversePayment(p)}
                  disabled={reversingPaymentId === p.publicId}
                  className="w-full flex items-center justify-between px-3 py-2.5 border border-slate-200 rounded-lg text-left hover:border-amber-300 hover:bg-amber-50 transition disabled:opacity-50"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      ₹{p.amount.toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(p.paidOn)} · {p.paymentMode}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-amber-700">
                    {reversingPaymentId === p.publicId ? "…" : "Reverse"}
                  </span>
                </button>
              ))}
            </div>
            <button
              onClick={() => setPickReverseInst(null)}
              className="w-full mt-4 py-2 border border-slate-200 rounded-lg text-sm text-slate-600"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PlanSelectorModal({
  title,
  plans,
  selectedPlanId,
  setSelectedPlanId,
  onConfirm,
  onClose,
  loading,
  confirmLabel,
  getFinalAmount,
  note,
}: {
  title: string;
  plans: FeePlan[];
  selectedPlanId: string;
  setSelectedPlanId: (id: string) => void;
  onConfirm: () => void;
  onClose: () => void;
  loading: boolean;
  confirmLabel: string;
  getFinalAmount: (plan: FeePlan) => number;
  note?: string;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-lg max-h-[85dvh] overflow-y-auto">
        <div className="px-5 py-4 border-b bg-slate-50 rounded-t-2xl sm:rounded-t-xl sticky top-0">
          <h3 className="font-bold text-base">{title}</h3>
        </div>
        <div className="p-4 space-y-3">
          {plans.map((plan) => (
            <button
              key={plan.publicId}
              onClick={() => setSelectedPlanId(plan.publicId)}
              className={`w-full text-left p-4 rounded-xl border-2 transition ${selectedPlanId === plan.publicId ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:border-blue-200"}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">{plan.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {plan.durationLabel || `${plan.durationDays} days`}
                    {plan.campType === "SUMMER_CAMP" && " • Summer Camp"}
                  </p>
                </div>
                <div className="text-right flex-shrink-0 ml-3">
                  {plan.discountAmount > 0 && (
                    <p className="text-xs text-slate-400 line-through">
                      ₹{plan.amount.toLocaleString("en-IN")}
                    </p>
                  )}
                  <p className="text-base font-bold text-blue-700">
                    ₹{getFinalAmount(plan).toLocaleString("en-IN")}
                  </p>
                  {plan.discountAmount > 0 && (
                    <p className="text-[10px] text-green-600 font-semibold">
                      ₹{plan.discountAmount.toLocaleString("en-IN")} off
                    </p>
                  )}
                </div>
              </div>
            </button>
          ))}
          {plans.length === 0 && (
            <p className="text-center py-6 text-slate-500 text-sm">
              No plans available
            </p>
          )}
          {note && (
            <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
              {note}
            </p>
          )}
          <div className="flex gap-2 pt-2 pb-2">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={loading || !selectedPlanId}
              className="flex-1 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
            >
              {loading ? "Processing..." : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ClearOverdueConfirmModal({
  daysOverdue,
  oldPlanName,
  oldPlanAmount,
  newPlanName,
  hasActiveInstallmentPlan,
  onConfirm,
  onClose,
  loading,
}: {
  daysOverdue: number;
  oldPlanName: string;
  oldPlanAmount: number;
  newPlanName: string;
  hasActiveInstallmentPlan: boolean;
  onConfirm: () => void;
  onClose: () => void;
  loading: boolean;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-md">
        <div className="px-5 py-4 border-b bg-amber-50 rounded-t-2xl sm:rounded-t-xl">
          <h3 className="font-bold text-base text-amber-900">
            Confirm plan change
          </h3>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            {hasActiveInstallmentPlan ? (
              <>
                This account has an active installment plan with unpaid
                installments. Changing to <strong>{newPlanName}</strong> will
                mark the account <strong>Paid</strong>. The installment plan
                itself is not affected.
              </>
            ) : daysOverdue > 0 ? (
              <>
                This account is <strong>{daysOverdue} days overdue</strong> on
                the <strong>{oldPlanName}</strong> plan (₹
                {oldPlanAmount.toLocaleString("en-IN")}). Changing to{" "}
                <strong>{newPlanName}</strong> will mark it{" "}
                <strong>Paid</strong> and clear this overdue cycle — the
                missed payment will not be recorded.
              </>
            ) : (
              <>
                This account's current <strong>{oldPlanName}</strong> cycle (₹
                {oldPlanAmount.toLocaleString("en-IN")}) hasn't been paid yet.
                Changing to <strong>{newPlanName}</strong> will mark it{" "}
                <strong>Paid</strong> without that payment being recorded.
              </>
            )}
          </p>
          <div className="flex gap-2 pt-1 pb-1">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={loading}
              className="flex-1 py-2.5 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition disabled:opacity-50"
            >
              {loading ? "Processing..." : "Clear and change plan"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// The deliberate, visible alternative to Change Plan's silent clearing — picking which
// months are forgiven and why, instead of a status flip nobody can later reconstruct.
function WaiveCyclesModal({
  defaultMonth,
  onConfirm,
  onClose,
  loading,
}: {
  defaultMonth: string;
  onConfirm: (fromMonth: string, toMonth: string, reason: string) => void;
  onClose: () => void;
  loading: boolean;
}) {
  const [fromMonth, setFromMonth] = useState(defaultMonth);
  const [toMonth, setToMonth] = useState(defaultMonth);
  const [reason, setReason] = useState("");

  const valid =
    !!fromMonth && !!toMonth && toMonth >= fromMonth && reason.trim().length > 0;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
      <div className="bg-white rounded-t-2xl sm:rounded-xl shadow-xl w-full sm:max-w-md">
        <div className="px-5 py-4 border-b bg-amber-50 rounded-t-2xl sm:rounded-t-xl">
          <h3 className="font-bold text-base text-amber-900">
            Mark cycles as excused
          </h3>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Pick the months being excused. This does not record a payment — it
            marks these cycles as forgiven, visibly, with a reason. They will
            no longer count toward Cycles Behind or trigger fee reminders.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-500">
              From
              <input
                type="month"
                value={fromMonth}
                onChange={(e) => setFromMonth(e.target.value)}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-500">
              To
              <input
                type="month"
                value={toMonth}
                onChange={(e) => setToMonth(e.target.value)}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-500">
            Reason (required)
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="e.g. Family hardship, approved by academy head"
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm resize-none"
            />
          </label>
          <div className="flex gap-2 pt-1 pb-1">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={() => onConfirm(fromMonth, toMonth, reason.trim())}
              disabled={loading || !valid}
              className="flex-1 py-2.5 text-sm font-medium text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition disabled:opacity-50"
            >
              {loading ? "Saving..." : "Mark as excused"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function formatPaymentMode(mode: string): string {
  const map: Record<string, string> = {
    PHONE_PE: "PhonePe",
    PHONEPE: "PhonePe",
    GOOGLE_PAY: "Google Pay",
    GPAY: "Google Pay",
    CASH: "Cash",
    ONLINE: "Online",
    OFFLINE: "Offline",
    OTHER: "Other",
  };
  return map[mode] || mode;
}

export default PlayerFeesTab;
