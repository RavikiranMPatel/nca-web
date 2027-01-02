import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ArrowLeft, Download, Check, X, AlertTriangle } from "lucide-react";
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

/**
 * Claimed internal with no phone match: this entry has only a name and a phone number —
 * no age, email or address was ever collected for that claim — so a phone call is the
 * only way an admin can follow up. That makes it the one combination worth a distinct,
 * louder treatment rather than the generic "claim and match disagree" flag below.
 */
function isUnmatchedInternalClaim(e: RegistrationEntry): boolean {
  return e.claimedInternal && !e.internal;
}

/**
 * Claimed and actual phone-match shown together, so a wrong claim is visible at
 * verification time rather than discovered later. All four combinations are labeled — a
 * claimed-external entry whose phone DID match is also worth flagging, not just the
 * internal-claim case.
 */
function matchLabel(e: RegistrationEntry): string {
  if (isUnmatchedInternalClaim(e)) return "No match — chase by phone";
  const claim = e.claimedInternal ? "Claimed internal" : "Claimed external";
  const match = e.internal ? "phone matched" : "no match found";
  return `${claim}, ${match}`;
}

function matchBadgeClass(e: RegistrationEntry): string {
  if (isUnmatchedInternalClaim(e)) return "bg-red-600 text-white ring-2 ring-red-300";
  if (e.claimedInternal === e.internal) {
    return e.internal ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600";
  }
  // Claimed external but the phone matched anyway — worth a look, but not urgent: this
  // entry still has an email and address on it, unlike the case above.
  return "bg-orange-100 text-orange-700";
}

/**
 * A matched entry's email/age/address come from the player record (see
 * RegistrationEntryResponse on the backend) — so a still-null email here means the player
 * record itself has none on file, not that it was never asked for. That distinction is the
 * admin's cue that no confirmation email could be sent, so it gets its own text instead of
 * the generic "-" used for fields that genuinely weren't collected.
 */
function emailDisplay(e: RegistrationEntry): string {
  if (e.email) return e.email;
  return e.internal ? "No email on file" : "-";
}

function RegistrationFormEntriesPage() {
  const { publicId } = useParams<{ publicId: string }>();
  const navigate = useNavigate();
  const [form, setForm] = useState<RegistrationForm | null>(null);
  const [entries, setEntries] = useState<RegistrationEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const hasFee = !!(form?.feeAmountInternal || form?.feeAmountExternal);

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
        <div className="flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-bold break-words">{form?.title ?? "Entries"}</h1>
          <button
            onClick={exportCsv}
            className="flex items-center justify-center gap-2 bg-gray-700 text-white px-4 py-2.5 rounded-lg hover:bg-gray-800 transition min-h-[44px]"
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

      {/* MOBILE — cards, not a squeezed table: a table forces horizontal scroll on a
          phone no matter how many columns are hidden; cards reflow instead. */}
      <div className="md:hidden space-y-3">
        {entries.map((e) => (
          <div
            key={e.publicId}
            className={`bg-white rounded-lg shadow p-4 space-y-3 ${
              isUnmatchedInternalClaim(e) ? "border-l-4 border-red-600" : ""
            }`}
          >
            <div className="flex justify-between items-start gap-3">
              <div className="min-w-0 flex-1">
                {e.name ? (
                  <>
                    <p className="font-semibold break-words">{e.name}</p>
                    <p className="text-sm text-gray-600 break-words">{e.phone}</p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold break-words">{e.phone}</p>
                    <p className="text-sm text-gray-500 italic">No name given</p>
                  </>
                )}
                {(e.email || e.internal) && (
                  <p className={`text-sm break-all ${e.email ? "text-gray-600" : "text-gray-400 italic"}`}>
                    {emailDisplay(e)}
                  </p>
                )}
              </div>
              {e.age != null && (
                <span className="shrink-0 text-sm text-gray-500">Age {e.age}</span>
              )}
            </div>

            {e.address && <p className="text-sm text-gray-600 break-words">{e.address}</p>}

            <div className="flex flex-wrap gap-2">
              <span
                className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${matchBadgeClass(e)}`}
              >
                {isUnmatchedInternalClaim(e) && <AlertTriangle size={13} />}
                {matchLabel(e)}
              </span>
              {e.duplicatePhone && (
                <span className="px-2 py-1 rounded text-xs font-medium flex items-center gap-1 bg-amber-100 text-amber-800 ring-1 ring-amber-300">
                  <AlertTriangle size={13} />
                  Duplicate phone
                </span>
              )}
              {hasFee && (
                <span className={`px-2 py-1 rounded text-xs font-medium ${statusBadgeClass(e.paymentStatus)}`}>
                  {e.paymentStatus}
                </span>
              )}
            </div>

            {hasFee && e.paymentStatus === "UNVERIFIED" && (
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => markStatus(e, "VERIFIED")}
                  className="flex-1 min-h-[44px] bg-green-600 text-white rounded text-sm font-medium flex items-center justify-center gap-1 active:bg-green-700"
                >
                  <Check size={16} /> Verify
                </button>
                <button
                  onClick={() => markStatus(e, "REJECTED")}
                  className="flex-1 min-h-[44px] bg-red-600 text-white rounded text-sm font-medium flex items-center justify-center gap-1 active:bg-red-700"
                >
                  <X size={16} /> Reject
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
              <th className="p-3 text-left">Claimed / Matched</th>
              {hasFee && <th className="p-3 text-left">Payment</th>}
              {hasFee && <th className="p-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr
                key={e.publicId}
                className={`border-t hover:bg-gray-50 ${
                  isUnmatchedInternalClaim(e) ? "border-l-4 border-l-red-600" : ""
                }`}
              >
                <td className="p-3 font-medium">
                  {e.name ?? <span className="text-gray-500 italic font-normal">No name given</span>}
                </td>
                <td className="p-3">{e.age ?? "-"}</td>
                <td className={`p-3 ${!e.name ? "font-semibold" : ""}`}>
                  <div className="flex items-center gap-1.5">
                    {e.phone}
                    {e.duplicatePhone && (
                      <span title="Duplicate phone on this form">
                        <AlertTriangle size={14} className="text-amber-600 flex-shrink-0" />
                      </span>
                    )}
                  </div>
                </td>
                <td className={`p-3 ${!e.email ? "text-gray-400 italic" : ""}`}>{emailDisplay(e)}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-1 rounded text-xs font-medium inline-flex items-center gap-1 ${matchBadgeClass(e)}`}
                  >
                    {isUnmatchedInternalClaim(e) && <AlertTriangle size={13} />}
                    {matchLabel(e)}
                  </span>
                </td>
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
