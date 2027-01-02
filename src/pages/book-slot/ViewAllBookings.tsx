import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Clock, ArrowLeft, Search, Download, Pencil, Trash2 } from "lucide-react";
import api from "../../api/axios";

type Booking = {
  bookingPublicId: string;
  status: string;
  cancelledAt: string | null;
  playerName: string;
  bookedByEmail: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  resourceType: string;
  amount: number;
  paymentStatus: string | null;
  paymentMode: string | null;
  notifyPhone: string | null;
  isGuest: boolean;
  ballCount: number | null;
  sessionsRemaining: number | null;
  excludedFromRevenue: boolean;
};

const formatSlotDate = (dateStr: string): string => {
  if (!dateStr) return "N/A";
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function ViewAllBookings() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("");
  const [marking, setMarking] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  type EditState = {
    booking: Booking;
    slotDate: string;
    startTime: string;
    amount: string;
    status: string;
    ballCount: string;
  };
  const [editModal, setEditModal] = useState<EditState | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const cancelBooking = async (publicId: string, playerName: string) => {
    if (
      !window.confirm(
        `Delete booking for "${playerName}"?\n\nThe row will be permanently removed from this list. Any subscription sessions used will be reversed.`,
      )
    )
      return;
    setCancelling(publicId);
    try {
      await api.delete(`/admin/bookings/${publicId}`);
      setBookings((prev) => prev.filter((b) => b.bookingPublicId !== publicId));
    } catch (e: any) {
      alert(e?.response?.data?.message || "Failed to delete booking");
    } finally {
      setCancelling(null);
    }
  };

  const toggleExcludeRevenue = async (booking: Booking) => {
    const next = !booking.excludedFromRevenue;
    const label = next ? "exclude" : "include";
    if (!window.confirm(`${next ? "Exclude" : "Re-include"} this booking from revenue? The row will remain visible.`)) return;
    setToggling(booking.bookingPublicId);
    try {
      const res = await api.patch(`/admin/bookings/${booking.bookingPublicId}/exclude-revenue`, { excluded: next });
      setBookings((prev) =>
        prev.map((b) =>
          b.bookingPublicId === booking.bookingPublicId ? { ...b, excludedFromRevenue: res.data.excludedFromRevenue } : b
        )
      );
    } catch (e: any) {
      alert(e?.response?.data?.message || `Failed to ${label} booking from revenue`);
    } finally {
      setToggling(null);
    }
  };

  const openEditModal = (booking: Booking) => {
    setEditError("");
    setEditModal({
      booking,
      slotDate: booking.slotDate || "",
      startTime: booking.startTime ? booking.startTime.substring(0, 5) : "",
      amount: booking.amount != null ? String(booking.amount) : "",
      status: booking.status,
      ballCount: booking.ballCount != null ? String(booking.ballCount) : "",
    });
  };

  const saveEdit = async () => {
    if (!editModal) return;
    setEditSaving(true);
    setEditError("");
    try {
      const res = await api.patch(
        `/admin/bookings/${editModal.booking.bookingPublicId}/edit`,
        {
          slotDate: editModal.slotDate || null,
          startTime: editModal.startTime ? editModal.startTime + ":00" : null,
          amount: editModal.amount ? parseFloat(editModal.amount) : null,
          status: editModal.status || null,
          ballCount: editModal.ballCount ? parseInt(editModal.ballCount) : null,
        },
      );
      setBookings((prev) =>
        prev.map((b) =>
          b.bookingPublicId === editModal.booking.bookingPublicId
            ? { ...b, ...res.data }
            : b,
        ),
      );
      setEditModal(null);
    } catch (e: any) {
      setEditError(e?.response?.data?.message || "Failed to save changes");
    } finally {
      setEditSaving(false);
    }
  };

  const markAsPaid = async (publicId: string) => {
    if (!window.confirm("Mark this booking as paid and confirm the slot?"))
      return;
    setMarking(publicId);
    try {
      await api.post(`/bookings/${publicId}/mark-paid`);
      setBookings((prev) =>
        prev.map((b) =>
          b.bookingPublicId === publicId
            ? { ...b, status: "CONFIRMED", paymentStatus: "PAID" }
            : b,
        ),
      );
    } catch (e: any) {
      alert(e?.response?.data?.message || "Failed to mark as paid");
    } finally {
      setMarking(null);
    }
  };

  const [playedModal, setPlayedModal] = useState<{
    publicId: string;
    playerName: string;
    bookedBallCount: number;
    sessionsRemaining: number | null;
  } | null>(null);
  const [actualBalls, setActualBalls] = useState<number>(60);

  const openPlayedModal = (booking: Booking) => {
    const booked = booking.ballCount ?? 60;
    setActualBalls(booked);
    setPlayedModal({
      publicId: booking.bookingPublicId,
      playerName: booking.playerName,
      bookedBallCount: booked,
      sessionsRemaining: booking.sessionsRemaining,
    });
  };

  // Add this hook near the top of the component, after useState declarations:
  const isSuperAdmin = useMemo(() => {
    try {
      const token = localStorage.getItem("accessToken");
      if (!token) return false;
      const payload = JSON.parse(atob(token.split(".")[1]));
      const roles: string[] = payload.roles || payload.authorities || [];
      const role: string = payload.role || "";
      return roles.includes("ROLE_SUPER_ADMIN") || role === "ROLE_SUPER_ADMIN";
    } catch {
      return false;
    }
  }, []);

  const confirmMarkAsPlayed = async () => {
    if (!playedModal) return;
    setMarking(playedModal.publicId);
    try {
      await api.post(`/bookings/${playedModal.publicId}/mark-played`, {
        actualBallCount: actualBalls,
      });
      setBookings((prev) =>
        prev.map((b) =>
          b.bookingPublicId === playedModal.publicId
            ? { ...b, status: "CONFIRMED" }
            : b,
        ),
      );
      setPlayedModal(null);
    } catch (e: any) {
      alert(e?.response?.data?.message || "Failed to mark as played");
    } finally {
      setMarking(null);
    }
  };

  const downloadReceipt = async (publicId: string) => {
    try {
      const response = await api.get(`/bookings/admin/${publicId}/receipt`, {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `receipt-${publicId}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (e: any) {
      alert(e?.response?.data?.message || "Failed to download receipt");
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const loadBookings = async () => {
    try {
      const response = await api.get("/admin/bookings");
      setBookings(response.data);
    } catch (error) {
      console.error("Failed to load bookings:", error);
      alert("Failed to load bookings");
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return (
          <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full font-medium">
            ✓ Confirmed
          </span>
        );
      case "PENDING_PAYMENT":
        return (
          <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded-full font-medium">
            ⏳ Pending
          </span>
        );
      case "CANCELLED":
        return (
          <span className="px-2 py-1 bg-red-100 text-red-800 text-xs rounded-full font-medium">
            ✕ Cancelled
          </span>
        );
      case "COMPLETED":
        return (
          <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full font-medium">
            ✓ Completed
          </span>
        );
      case "PENDING_CONFIRMATION":
        return (
          <span className="px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded-full font-medium">
            🏏 Pending Play
          </span>
        );
      default:
        return null;
    }
  };

  const getPaymentBadge = (status: string | null) => {
    if (!status) return <span className="text-xs text-gray-400">-</span>;
    switch (status) {
      case "COMPLETED":
        return (
          <span className="text-xs text-green-700 bg-green-50 px-2 py-1 rounded font-medium">
            💳 Paid
          </span>
        );
      case "PENDING":
        return (
          <span className="text-xs text-yellow-700 bg-yellow-50 px-2 py-1 rounded font-medium">
            ⏳ Pending
          </span>
        );
      case "FAILED":
        return (
          <span className="text-xs text-red-700 bg-red-50 px-2 py-1 rounded font-medium">
            ✕ Failed
          </span>
        );
      case "REFUNDED":
        return (
          <span className="text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded font-medium">
            ↩ Refunded
          </span>
        );
      default:
        return <span className="text-xs text-gray-400">-</span>;
    }
  };

  const filteredBookings = bookings.filter((booking) => {
    const playerName = booking.playerName || "";
    const email = booking.bookedByEmail || "";
    const resourceType = booking.resourceType || "";
    const matchesSearch =
      playerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      resourceType.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      statusFilter === "ALL" || booking.status === statusFilter;
    const matchesMonth = !monthFilter || (booking.slotDate || "").startsWith(monthFilter);
    return matchesSearch && matchesStatus && matchesMonth;
  });

  const paidRevenue = filteredBookings
    .filter((b) => b.paymentStatus === "PAID" && !b.excludedFromRevenue)
    .reduce((sum, b) => sum + (b.amount || 0), 0);

  const totalBmSessions = filteredBookings
    .filter((b) => b.resourceType === "BOWLING_MACHINE" && b.ballCount != null)
    .reduce((sum, b) => sum + Math.floor((b.ballCount ?? 0) / 60), 0);

  const exportToCSV = () => {
    const headers = [
      "Booking ID",
      "User Name",
      "Email",
      "Date",
      "Time",
      "Resource",
      "Balls",
      "Sessions",
      "Amount",
      "Status",
      "Payment Status",
      "Excluded from Revenue",
    ];
    const rows = filteredBookings.map((b) => [
      b.bookingPublicId,
      b.playerName,
      b.bookedByEmail,
      b.slotDate,
      `${b.startTime} - ${b.endTime}`,
      b.resourceType,
      b.ballCount != null ? String(b.ballCount) : "",
      b.resourceType === "BOWLING_MACHINE" && b.ballCount != null
        ? String(Math.floor(b.ballCount / 60))
        : "",
      b.amount,
      b.status,
      b.paymentStatus || "-",
      b.excludedFromRevenue ? "Yes" : "No",
    ]);
    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.join(",")),
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bookings-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  };

  const pendingCount = bookings.filter(
    (b) => b.status === "PENDING_PAYMENT",
  ).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* ── HEADER ── */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate("/admin")}
          className="p-2 hover:bg-gray-100 rounded-lg transition flex-shrink-0"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg md:text-2xl font-bold truncate">
            All Bookings
          </h1>
          <p className="text-xs text-gray-500">
            View and manage all user bookings
          </p>
        </div>
        {/* Action buttons — icon+label on desktop, icon-only on mobile */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {pendingCount > 0 && (
            <button
              onClick={() => setStatusFilter("PENDING_PAYMENT")}
              className="flex items-center gap-1.5 px-2.5 py-2 bg-orange-500 text-white rounded-lg text-xs font-semibold hover:bg-orange-600 transition"
            >
              <span>⏳</span>
              <span className="hidden sm:inline">Pending</span>
              <span className="bg-white/20 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                {pendingCount}
              </span>
            </button>
          )}
          <button
            onClick={() => navigate("/admin/bookings/manual")}
            className="flex items-center gap-1.5 px-2.5 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition"
          >
            <span>📞</span>
            <span className="hidden sm:inline">Manual Booking</span>
          </button>
          <button
            onClick={() => {
              setLoading(true);
              loadBookings();
            }}
            className="flex items-center gap-1.5 px-2.5 py-2 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-200 transition"
          >
            <span>🔄</span>
            <span className="hidden sm:inline">Refresh</span>
          </button>
          {isSuperAdmin && (
            <button
              onClick={exportToCSV}
              className="flex items-center gap-1.5 px-2.5 py-2 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 transition"
            >
              <Download size={14} />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* ── STATS — 2-col on mobile, up to 5-col on desktop ── */}
      <div
        className={`grid gap-3 ${isSuperAdmin ? "grid-cols-2 md:grid-cols-5" : "grid-cols-2 md:grid-cols-4"}`}
      >
        <div className="bg-white rounded-xl border border-gray-200 p-3 md:p-4">
          <p className="text-xs text-gray-500">Showing</p>
          <p className="text-xl md:text-2xl font-bold text-gray-900">
            {filteredBookings.length}
          </p>
          <p className="text-[10px] text-gray-400">of {bookings.length} total</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-3 md:p-4">
          <p className="text-xs text-gray-500">Confirmed</p>
          <p className="text-xl md:text-2xl font-bold text-green-600">
            {filteredBookings.filter((b) => b.status === "CONFIRMED").length}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-3 md:p-4">
          <p className="text-xs text-gray-500">Pending Payment</p>
          <p className="text-xl md:text-2xl font-bold text-yellow-600">
            {pendingCount}
          </p>
        </div>
        {/* BM Sessions — visible to Admin and Super Admin */}
        <div className="bg-white rounded-xl border border-gray-200 p-3 md:p-4">
          <p className="text-xs text-gray-500">BM Sessions</p>
          <p className="text-xl md:text-2xl font-bold text-purple-600">
            {totalBmSessions}
          </p>
          <p className="text-[10px] text-gray-400">bowling machine</p>
        </div>
        {/* Revenue — Super Admin only */}
        {isSuperAdmin && (
          <div className="bg-white rounded-xl border border-gray-200 p-3 md:p-4">
            <p className="text-xs text-gray-500">Revenue</p>
            <p className="text-xl md:text-2xl font-bold text-blue-600">
              ₹{paidRevenue.toLocaleString()}
            </p>
            <p className="text-[10px] text-gray-400">excl. excluded rows</p>
          </div>
        )}
      </div>

      {/* ── FILTERS ── */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 md:p-4 space-y-3">
        {/* Search */}
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            size={16}
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, email, or resource…"
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        {/* Status + Date filters — 2-col grid on mobile */}
        <div className="grid grid-cols-2 md:flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Status</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PENDING_PAYMENT">Pending</option>
            <option value="PENDING_CONFIRMATION">Pending Play</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="COMPLETED">Completed</option>
          </select>

          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
            placeholder="Filter by month"
          />

          {(searchTerm || statusFilter !== "ALL" || monthFilter) && (
            <button
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("ALL");
                setMonthFilter("");
              }}
              className="col-span-2 md:col-span-1 px-3 py-2 text-xs text-gray-600 hover:bg-gray-100 rounded-lg transition"
            >
              ✕ Clear
            </button>
          )}
        </div>

        <p className="text-xs text-gray-500">
          Showing {filteredBookings.length} of {bookings.length} bookings
        </p>
      </div>

      {/* ── TABLE — unchanged, desktop only ── */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {filteredBookings.length === 0 ? (
          <div className="text-center py-12">
            <Calendar className="mx-auto text-gray-300 mb-3" size={40} />
            <p className="text-gray-500 mb-1 text-sm">No bookings found</p>
            <p className="text-xs text-gray-400">
              {searchTerm || statusFilter !== "ALL" || monthFilter
                ? "Try adjusting your filters"
                : "Bookings will appear here when users make reservations"}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="text-left p-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                      User
                    </th>
                    <th className="text-left p-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                      Date & Time
                    </th>
                    <th className="text-left p-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                      Resource
                    </th>
                    {isSuperAdmin && (
                      <th className="text-left p-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                        Amount
                      </th>
                    )}
                    <th className="text-left p-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                      Status
                    </th>
                    <th className="text-left p-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                      Payment
                    </th>
                    <th className="text-left p-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredBookings.map((booking) => (
                    <tr
                      key={booking.bookingPublicId}
                      className="hover:bg-gray-50 transition"
                    >
                      <td className="p-4">
                        <p className="font-medium text-gray-900 text-sm">
                          {booking.playerName || "N/A"}
                        </p>
                        <p className="text-xs text-gray-500">
                          {booking.bookedByEmail || "N/A"}
                        </p>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <Calendar size={14} className="text-gray-400" />
                          <div>
                            <p className="font-medium text-gray-900 text-sm">
                              {formatSlotDate(booking.slotDate)}
                            </p>
                            <p className="text-xs text-gray-500 flex items-center gap-1">
                              <Clock size={11} /> {booking.startTime || "?"} -{" "}
                              {booking.endTime || "?"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <p className="font-medium text-gray-900 text-sm">
                          {booking.resourceType || "N/A"}
                        </p>
                        {booking.resourceType === "BOWLING_MACHINE" && booking.ballCount != null && (
                          <p className="text-xs text-gray-500 mt-0.5">
                            {Math.floor(booking.ballCount / 60)} sess.
                            {booking.ballCount % 60 !== 0 && (
                              <span title={`${booking.ballCount} balls — not a clean multiple of 60`} className="ml-1 text-amber-500 cursor-help">⚠</span>
                            )}
                          </p>
                        )}
                      </td>
                      {isSuperAdmin && (
                        <td className="p-4">
                          {booking.excludedFromRevenue ? (
                            <span className="text-xs text-gray-400 line-through">₹{booking.amount?.toLocaleString() || 0}</span>
                          ) : (
                            <p className="font-semibold text-gray-900 text-sm">
                              ₹{booking.amount?.toLocaleString() || 0}
                            </p>
                          )}
                        </td>
                      )}
                      <td className="p-4">
                        <div className="flex flex-col gap-1">
                          {getStatusBadge(booking.status)}
                          {booking.excludedFromRevenue && (
                            <span className="px-2 py-0.5 bg-gray-100 text-gray-500 text-[10px] rounded-full font-medium w-fit">
                              Excluded
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        {getPaymentBadge(booking.paymentStatus)}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col gap-1">
                          {booking.status === "PENDING_PAYMENT" && (
                            <>
                              <button
                                onClick={() =>
                                  markAsPaid(booking.bookingPublicId)
                                }
                                disabled={marking === booking.bookingPublicId}
                                className="flex items-center gap-1 bg-green-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-green-700 transition disabled:opacity-50"
                              >
                                {marking === booking.bookingPublicId
                                  ? "..."
                                  : "✓ Mark Paid"}
                              </button>
                              {booking.notifyPhone && (
                                <span className="text-xs text-gray-500">
                                  📱 {booking.notifyPhone}
                                </span>
                              )}
                            </>
                          )}
                          {booking.status === "PENDING_CONFIRMATION" && (
                            <button
                              onClick={() => openPlayedModal(booking)}
                              disabled={marking === booking.bookingPublicId}
                              className="flex items-center gap-1 bg-purple-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-purple-700 transition disabled:opacity-50"
                            >
                              {marking === booking.bookingPublicId
                                ? "..."
                                : "🏏 Mark as Played"}
                            </button>
                          )}
                          {booking.status === "CONFIRMED" && (
                            <button
                              onClick={() =>
                                downloadReceipt(booking.bookingPublicId)
                              }
                              className="flex items-center gap-1 border border-blue-300 text-blue-600 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-blue-50 transition"
                            >
                              <Download size={12} /> Receipt
                            </button>
                          )}
                          {booking.status !== "CANCELLED" &&
                            booking.status !== "COMPLETED" && (
                              <button
                                onClick={() => openEditModal(booking)}
                                className="flex items-center gap-1 border border-gray-300 text-gray-600 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-gray-50 transition"
                              >
                                <Pencil size={11} /> Edit
                              </button>
                            )}
                          {booking.status !== "CANCELLED" &&
                            booking.status !== "COMPLETED" && (
                              <button
                                onClick={() =>
                                  cancelBooking(
                                    booking.bookingPublicId,
                                    booking.playerName,
                                  )
                                }
                                disabled={cancelling === booking.bookingPublicId}
                                className="flex items-center gap-1 border border-red-200 text-red-600 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-red-50 transition disabled:opacity-50"
                              >
                                <Trash2 size={11} />
                                {cancelling === booking.bookingPublicId
                                  ? "..."
                                  : "Delete"}
                              </button>
                            )}
                          {isSuperAdmin && (
                            <button
                              onClick={() => toggleExcludeRevenue(booking)}
                              disabled={toggling === booking.bookingPublicId}
                              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${booking.excludedFromRevenue ? "border border-green-300 text-green-700 hover:bg-green-50" : "border border-gray-300 text-gray-500 hover:bg-gray-50"}`}
                            >
                              {toggling === booking.bookingPublicId ? "…" : booking.excludedFromRevenue ? "↩ Re-include" : "⊘ Exclude"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-gray-100">
              {filteredBookings.map((booking) => (
                <div key={booking.bookingPublicId} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-gray-900 text-sm">
                      {booking.playerName || "N/A"}
                    </p>
                    <div className="flex items-center gap-1">
                      {booking.excludedFromRevenue && (
                        <span className="px-1.5 py-0.5 bg-gray-100 text-gray-400 text-[10px] rounded-full font-medium">Excluded</span>
                      )}
                      {getStatusBadge(booking.status)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span>📅 {formatSlotDate(booking.slotDate)}</span>
                    <span>
                      🕐 {booking.startTime} – {booking.endTime}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-500">
                      {booking.resourceType}
                      {booking.resourceType === "BOWLING_MACHINE" && booking.ballCount != null && (
                        <span className="ml-1 text-gray-400">
                          · {Math.floor(booking.ballCount / 60)} sess.
                          {booking.ballCount % 60 !== 0 && <span className="text-amber-500 ml-0.5">⚠</span>}
                        </span>
                      )}
                    </span>
                    {isSuperAdmin && (
                      <span className={`font-bold ${booking.excludedFromRevenue ? "text-gray-400 line-through" : "text-gray-900"}`}>
                        ₹{booking.amount?.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {getPaymentBadge(booking.paymentStatus)}
                    <div className="ml-auto flex gap-2 flex-wrap justify-end">
                      {booking.status === "PENDING_PAYMENT" && (
                        <button
                          onClick={() => markAsPaid(booking.bookingPublicId)}
                          disabled={marking === booking.bookingPublicId}
                          className="bg-green-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-green-700 disabled:opacity-50 transition"
                        >
                          {marking === booking.bookingPublicId
                            ? "..."
                            : "✓ Mark Paid"}
                        </button>
                      )}
                      {booking.status === "PENDING_CONFIRMATION" && (
                        <button
                          onClick={() => openPlayedModal(booking)}
                          disabled={marking === booking.bookingPublicId}
                          className="bg-purple-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-purple-700 disabled:opacity-50 transition"
                        >
                          {marking === booking.bookingPublicId
                            ? "..."
                            : "🏏 Played"}
                        </button>
                      )}
                      {booking.status === "CONFIRMED" && (
                        <button
                          onClick={() =>
                            downloadReceipt(booking.bookingPublicId)
                          }
                          className="border border-blue-300 text-blue-600 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-blue-50 transition flex items-center gap-1"
                        >
                          <Download size={11} /> Receipt
                        </button>
                      )}
                      {booking.status !== "CANCELLED" &&
                        booking.status !== "COMPLETED" && (
                          <button
                            onClick={() => openEditModal(booking)}
                            className="border border-gray-300 text-gray-600 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-gray-50 transition flex items-center gap-1"
                          >
                            <Pencil size={11} /> Edit
                          </button>
                        )}
                      {booking.status !== "CANCELLED" &&
                        booking.status !== "COMPLETED" && (
                          <button
                            onClick={() =>
                              cancelBooking(
                                booking.bookingPublicId,
                                booking.playerName,
                              )
                            }
                            disabled={cancelling === booking.bookingPublicId}
                            className="border border-red-200 text-red-600 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-red-50 transition flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 size={11} />
                            {cancelling === booking.bookingPublicId
                              ? "..."
                              : "Delete"}
                          </button>
                        )}
                      {isSuperAdmin && (
                        <button
                          onClick={() => toggleExcludeRevenue(booking)}
                          disabled={toggling === booking.bookingPublicId}
                          className={`border px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1 disabled:opacity-50 ${
                            booking.excludedFromRevenue
                              ? "border-green-300 text-green-700 hover:bg-green-50"
                              : "border-gray-300 text-gray-500 hover:bg-gray-50"
                          }`}
                        >
                          {toggling === booking.bookingPublicId
                            ? "..."
                            : booking.excludedFromRevenue
                            ? "↩ Re-include"
                            : "⊘ Exclude"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ── EDIT MODAL ── */}
      {editModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[85dvh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-900 text-lg">Edit Booking</h3>
              <button
                onClick={() => setEditModal(null)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ✕
              </button>
            </div>

            <div className="bg-gray-50 rounded-xl p-3 text-sm space-y-1">
              <p>
                <span className="text-gray-500">Booker:</span>{" "}
                <strong>{editModal.booking.playerName}</strong>
              </p>
              <p>
                <span className="text-gray-500">Resource:</span>{" "}
                <strong>{editModal.booking.resourceType}</strong>
                {editModal.booking.ballCount && (
                  <span className="text-gray-500">
                    {" "}
                    · {editModal.booking.ballCount} balls
                  </span>
                )}
              </p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={editModal.slotDate}
                    onChange={(e) =>
                      setEditModal({ ...editModal, slotDate: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={editModal.startTime}
                    onChange={(e) =>
                      setEditModal({ ...editModal, startTime: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editModal.amount}
                    onChange={(e) =>
                      setEditModal({ ...editModal, amount: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g. 500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <select
                    value={editModal.status}
                    onChange={(e) =>
                      setEditModal({ ...editModal, status: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="PENDING_PAYMENT">Pending Payment</option>
                    <option value="PENDING_CONFIRMATION">Pending Play</option>
                  </select>
                </div>
              </div>

              {editModal.booking.resourceType === "BOWLING_MACHINE" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ball Count
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {([60, 120, 180, 240] as const).map((bc) => (
                      <button
                        key={bc}
                        type="button"
                        onClick={() => setEditModal({ ...editModal, ballCount: String(bc) })}
                        className={`py-2 rounded-lg text-sm font-bold border transition ${
                          editModal.ballCount === String(bc)
                            ? "bg-blue-600 text-white border-blue-600"
                            : "border-gray-300 text-gray-600 hover:bg-gray-50"
                        }`}
                      >
                        {bc}
                        <span className="block text-[10px] font-normal opacity-75">{bc / 60} sess.</span>
                      </button>
                    ))}
                  </div>
                  {editModal.ballCount && (
                    <p className="text-xs text-gray-400 mt-1">
                      {editModal.ballCount} balls = {Math.round(parseInt(editModal.ballCount) / 60)} session(s)
                    </p>
                  )}
                </div>
              )}

              <p className="text-xs text-gray-400">
                Changing date/time re-points the booking to the slot at that
                time. Amount update also syncs the linked payment record.
              </p>
            </div>

            {editError && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
                {editError}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                onClick={() => setEditModal(null)}
                className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                disabled={editSaving}
                className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50"
              >
                {editSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {playedModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm max-h-[85dvh] overflow-y-auto p-6 space-y-4">
            <h3 className="font-bold text-gray-900 text-lg">Mark as Played</h3>

            <div className="bg-gray-50 rounded-xl p-3 text-sm space-y-1">
              <p>
                <span className="text-gray-500">Player:</span>{" "}
                <strong>{playedModal.playerName}</strong>
              </p>
              <p>
                <span className="text-gray-500">Booked:</span>{" "}
                <strong>{playedModal.bookedBallCount} balls</strong>
              </p>
              {playedModal.sessionsRemaining !== null && (
                <p>
                  <span className="text-gray-500">Sessions remaining:</span>{" "}
                  <strong>{playedModal.sessionsRemaining}</strong>
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Actual balls played
              </label>
              <select
                value={actualBalls}
                onChange={(e) => setActualBalls(Number(e.target.value))}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500"
              >
                {[60, 120, 180, 240, 300].map((b) => (
                  <option key={b} value={b}>
                    {b} balls — {b / 60} session{b / 60 > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Sessions to deduct */}
            <div className="bg-purple-50 border border-purple-200 rounded-xl px-4 py-3 text-sm text-purple-800">
              Sessions to deduct: <strong>{actualBalls / 60}</strong>
              {actualBalls > playedModal.bookedBallCount && (
                <span className="text-purple-600 ml-2">
                  (booked {playedModal.bookedBallCount / 60}, extra +
                  {(actualBalls - playedModal.bookedBallCount) / 60})
                </span>
              )}
              {actualBalls < playedModal.bookedBallCount && (
                <span className="text-purple-600 ml-2">
                  (booked {playedModal.bookedBallCount / 60}, played less)
                </span>
              )}
            </div>

            {/* Warning if not enough sessions */}
            {playedModal.sessionsRemaining !== null &&
              actualBalls / 60 > playedModal.sessionsRemaining && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
                  ⚠️ Member only has{" "}
                  <strong>{playedModal.sessionsRemaining}</strong> session
                  {playedModal.sessionsRemaining !== 1 ? "s" : ""} remaining.
                  Confirming will make the balance negative.
                </div>
              )}

            <div className="flex gap-3 pt-1">
              <button
                onClick={() => setPlayedModal(null)}
                className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmMarkAsPlayed}
                disabled={!!marking}
                className="flex-1 bg-purple-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-purple-700 transition disabled:opacity-50"
              >
                {marking ? "..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ViewAllBookings;
