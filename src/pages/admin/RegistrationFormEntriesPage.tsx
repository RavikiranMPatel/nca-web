import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ArrowLeft, Download, Check, X } from "lucide-react";
import {
  registrationFormsAdminApi,
  type RegistrationEntry,
  type RegistrationForm,
} from "../../api/registrationApi";

function statusBadgeClass(status: RegistrationEntry["paymentStatus"]) {
  if (status === "VERIFIED") return "bg-green-100 text-green-700";
  if (status === "REJECTED") return "bg-red-100 text-red-700";
  return "bg-yellow-100 text-yellow-700";
}

function RegistrationFormEntriesPage() {
  const { publicId } = useParams<{ publicId: string }>();
  const navigate = useNavigate();
  const [form, setForm] = useState<RegistrationForm | null>(null);
  const [entries, setEntries] = useState<RegistrationEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const hasFee = !!form?.feeAmount;

  useEffect(() => {
    if (publicId) load(publicId);
  }, [publicId]);

  async function load(id: string) {
    setLoading(true);
    try {
      const [f, e] = await Promise.all([
        registrationFormsAdminApi.getOne(id),
        registrationFormsAdminApi.getEntries(id),
      ]);
      setForm(f);
      setEntries(e);
    } catch {
      toast.error("Failed to load entries");
    } finally {
      setLoading(false);
    }
  }

  async function markStatus(entry: RegistrationEntry, status: "VERIFIED" | "REJECTED") {
    try {
      await registrationFormsAdminApi.markPaymentStatus(entry.publicId, status);
      toast.success(status === "VERIFIED" ? "Marked verified" : "Marked rejected");
      if (publicId) load(publicId);
    } catch {
      toast.error("Failed to update payment status");
    }
  }

  async function exportCsv() {
    if (!publicId || !form) return;
    try {
      await registrationFormsAdminApi.downloadEntriesCsv(publicId, form.title);
    } catch {
      toast.error("Failed to export CSV");
    }
  }

  if (loading) {
    return <div className="text-center py-10 text-gray-500">Loading entries...</div>;
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate("/admin/registration-forms")} className="p-2 hover:bg-gray-100 rounded-full transition">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <h1 className="text-2xl font-bold">{form?.title ?? "Entries"}</h1>
          <button
            onClick={exportCsv}
            className="flex items-center gap-2 bg-gray-700 text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition"
          >
            <Download size={18} />
            Export CSV
          </button>
        </div>
      </div>

      {hasFee && (
        <p className="text-sm text-gray-500 bg-blue-50 rounded-md p-3">
          Payment screenshots arrive on WhatsApp, not here — match them to an entry below by
          name and phone, then mark it Verified or Rejected.
        </p>
      )}

      {/* MOBILE */}
      <div className="md:hidden space-y-3">
        {entries.map((e) => (
          <div key={e.publicId} className="bg-white rounded-lg shadow p-4 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <p className="font-semibold truncate">{e.name}</p>
                <p className="text-sm text-gray-600">{e.phone} · {e.email}</p>
              </div>
              <span className={`shrink-0 px-2 py-1 rounded text-xs ${e.internal ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"}`}>
                {e.internal ? "Existing student" : "External"}
              </span>
            </div>
            {e.address && <p className="text-sm text-gray-600">{e.address}</p>}
            {hasFee && (
              <span className={`inline-block px-2 py-1 rounded text-xs ${statusBadgeClass(e.paymentStatus)}`}>
                {e.paymentStatus}
              </span>
            )}
            {hasFee && e.paymentStatus === "UNVERIFIED" && (
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => markStatus(e, "VERIFIED")}
                  className="flex-1 py-2 bg-green-600 text-white rounded text-sm flex items-center justify-center gap-1"
                >
                  <Check size={14} /> Verify
                </button>
                <button
                  onClick={() => markStatus(e, "REJECTED")}
                  className="flex-1 py-2 bg-red-600 text-white rounded text-sm flex items-center justify-center gap-1"
                >
                  <X size={14} /> Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* DESKTOP */}
      <div className="hidden md:block bg-white rounded shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-3 text-left">Name</th>
              <th className="p-3 text-left">Age</th>
              <th className="p-3 text-left">Phone</th>
              <th className="p-3 text-left">Email</th>
              <th className="p-3 text-left">Type</th>
              {hasFee && <th className="p-3 text-left">Payment</th>}
              {hasFee && <th className="p-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.publicId} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{e.name}</td>
                <td className="p-3">{e.age ?? "-"}</td>
                <td className="p-3">{e.phone}</td>
                <td className="p-3">{e.email}</td>
                <td className="p-3">{e.internal ? "Existing student" : "External"}</td>
                {hasFee && (
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded text-xs ${statusBadgeClass(e.paymentStatus)}`}>
                      {e.paymentStatus}
                    </span>
                  </td>
                )}
                {hasFee && (
                  <td className="p-3 text-right space-x-2">
                    {e.paymentStatus === "UNVERIFIED" && (
                      <>
                        <button
                          onClick={() => markStatus(e, "VERIFIED")}
                          className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700"
                        >
                          Verify
                        </button>
                        <button
                          onClick={() => markStatus(e, "REJECTED")}
                          className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {entries.length === 0 && (
        <div className="text-center text-gray-500 py-10">No entries yet</div>
      )}
    </div>
  );
}

export default RegistrationFormEntriesPage;
