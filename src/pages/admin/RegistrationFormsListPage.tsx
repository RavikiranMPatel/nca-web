import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ArrowLeft, Plus, Copy, Pencil, Users, Power, MessageCircle, Trash2, AlertTriangle, Download, X } from "lucide-react";
import {
  registrationFormsAdminApi,
  type RegistrationForm,
  type RegistrationFormInput,
} from "../../api/registrationApi";

const emptyInput: RegistrationFormInput = {
  title: "",
  subject: "",
  body: "",
  feeAmountInternal: null,
  feeAmountExternal: null,
  audience: "BOTH",
  intentionallyFree: false,
  openDate: null,
  closeDate: null,
  active: true,
};

function needsInternalFee(audience: RegistrationFormInput["audience"]): boolean {
  return audience !== "NEW_ONLY";
}

function needsExternalFee(audience: RegistrationFormInput["audience"]): boolean {
  return audience !== "EXISTING_ONLY";
}

function feeSummary(f: RegistrationForm): string {
  if (!f.feeAmountInternal && !f.feeAmountExternal) return "Announcement only";
  const parts: string[] = [];
  if (f.feeAmountInternal) parts.push(`Existing ₹${f.feeAmountInternal}`);
  if (f.feeAmountExternal) parts.push(`New ₹${f.feeAmountExternal}`);
  return parts.join(" · ");
}

function RegistrationFormsListPage() {
  const navigate = useNavigate();
  const [forms, setForms] = useState<RegistrationForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [input, setInput] = useState<RegistrationFormInput>(emptyInput);
  const [bannerHorizontal, setBannerHorizontal] = useState<File | null>(null);
  const [bannerVertical, setBannerVertical] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const role = localStorage.getItem("userRole");
  const isSuperAdmin = role === "ROLE_SUPER_ADMIN";

  // Distinct from the ordinary delete/deactivate button — only offered once a form is
  // already deactivated (i.e. it has entries and an admin already took the first step),
  // and only to a Super Admin.
  const [forceDeleteTarget, setForceDeleteTarget] = useState<RegistrationForm | null>(null);
  const [forceDeleteConfirmText, setForceDeleteConfirmText] = useState("");
  const [forceDeleting, setForceDeleting] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const data = await registrationFormsAdminApi.getAll();
      setForms(data);
    } catch {
      toast.error("Failed to load registration forms");
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setInput(emptyInput);
    setBannerHorizontal(null);
    setBannerVertical(null);
    setShowEditor(true);
  }

  function openEdit(form: RegistrationForm) {
    setEditingId(form.publicId);
    setInput({
      title: form.title,
      subject: form.subject ?? "",
      body: form.body,
      feeAmountInternal: form.feeAmountInternal ?? null,
      feeAmountExternal: form.feeAmountExternal ?? null,
      audience: form.audience,
      intentionallyFree: form.intentionallyFree,
      openDate: form.openDate ?? null,
      closeDate: form.closeDate ?? null,
      active: form.active,
    });
    setBannerHorizontal(null);
    setBannerVertical(null);
    setShowEditor(true);
  }

  async function save() {
    if (!input.title.trim() || !input.body.trim()) {
      toast.error("Title and body are required");
      return;
    }
    const hasRequiredFee =
      (needsInternalFee(input.audience) && !!input.feeAmountInternal) ||
      (needsExternalFee(input.audience) && !!input.feeAmountExternal);
    if (!hasRequiredFee && !input.intentionallyFree) {
      toast.error('Set a fee for this audience, or check "This form is free".');
      return;
    }
    setSaving(true);
    try {
      let saved: RegistrationForm;
      if (editingId) {
        saved = await registrationFormsAdminApi.update(editingId, input, bannerHorizontal, bannerVertical);
        toast.success("Form updated");
      } else {
        saved = await registrationFormsAdminApi.create(input, bannerHorizontal, bannerVertical);
        toast.success("Form created");
      }
      // Non-blocking — the banner is already saved and in use; this just flags that it
      // won't render sharp at every size, so the admin can swap it for a bigger one later.
      if (saved.bannerHorizontalWarning) toast(saved.bannerHorizontalWarning, { icon: "⚠️", duration: 8000 });
      if (saved.bannerVerticalWarning) toast(saved.bannerVerticalWarning, { icon: "⚠️", duration: 8000 });
      setShowEditor(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save form");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(form: RegistrationForm) {
    try {
      await registrationFormsAdminApi.setActive(form.publicId, !form.active);
      load();
    } catch {
      toast.error("Failed to update form");
    }
  }

  // entryCount tells us up front whether this will actually delete or just deactivate —
  // same thing RegistrationFormService.deleteOrDeactivate decides server-side.
  async function removeForm(form: RegistrationForm) {
    const message =
      form.entryCount > 0
        ? `"${form.title}" has ${form.entryCount} ${form.entryCount === 1 ? "entry" : "entries"} — it will be deactivated instead of deleted. Continue?`
        : `Delete "${form.title}" permanently? This cannot be undone.`;
    if (!confirm(message)) return;

    try {
      await registrationFormsAdminApi.remove(form.publicId);
      toast.success(form.entryCount > 0 ? "Form deactivated" : "Form deleted");
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete form");
    }
  }

  function openForceDelete(form: RegistrationForm) {
    setForceDeleteTarget(form);
    setForceDeleteConfirmText("");
  }

  function closeForceDelete() {
    setForceDeleteTarget(null);
    setForceDeleteConfirmText("");
  }

  async function confirmForceDelete() {
    if (!forceDeleteTarget) return;
    setForceDeleting(true);
    try {
      await registrationFormsAdminApi.forceDelete(forceDeleteTarget.publicId);
      toast.success(`"${forceDeleteTarget.title}" and its entries were permanently deleted`);
      closeForceDelete();
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete form");
    } finally {
      setForceDeleting(false);
    }
  }

  function copyLink(link: string) {
    navigator.clipboard.writeText(link);
    toast.success("Link copied");
  }

  // Same wa.me pattern used elsewhere in the app (MatchListPage, PublicScorecardPage):
  // no destination number, so the admin's own WhatsApp lets them pick who to send it to.
  function shareOnWhatsApp(form: RegistrationForm) {
    const text = `${form.title}\n${form.shareLink}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  if (loading) {
    return <div className="text-center py-10 text-gray-500">Loading forms...</div>;
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate("/admin")} className="p-2 hover:bg-gray-100 rounded-full transition">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <h1 className="text-2xl font-bold">Registration Forms</h1>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
          >
            <Plus size={18} />
            New Form
          </button>
        </div>
      </div>

      {/* MOBILE */}
      <div className="md:hidden space-y-3">
        {forms.map((f) => (
          <div key={f.publicId} className="bg-white rounded-lg shadow p-4 space-y-3">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <p className="font-semibold truncate">{f.title}</p>
                <p className="text-sm text-gray-600">{feeSummary(f)}</p>
              </div>
              <span
                className={`shrink-0 px-2 py-1 rounded text-xs ${f.active ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}
              >
                {f.active ? "Active" : "Inactive"}
              </span>
            </div>
            <p className="text-sm text-gray-600">{f.entryCount} entries</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => navigate(`/admin/registration-forms/${f.publicId}/entries`)}
                className="flex-1 py-2 bg-blue-600 text-white rounded text-sm flex items-center justify-center gap-1"
              >
                <Users size={14} /> Entries
              </button>
              <button
                onClick={() => openEdit(f)}
                className="flex-1 py-2 bg-yellow-500 text-white rounded text-sm flex items-center justify-center gap-1"
              >
                <Pencil size={14} /> Edit
              </button>
              <button
                onClick={() => copyLink(f.shareLink)}
                className="flex-1 py-2 bg-gray-600 text-white rounded text-sm flex items-center justify-center gap-1"
              >
                <Copy size={14} /> Copy Link
              </button>
              <button
                onClick={() => shareOnWhatsApp(f)}
                className="flex-1 py-2 bg-green-600 text-white rounded text-sm flex items-center justify-center gap-1"
              >
                <MessageCircle size={14} /> Share
              </button>
              <button
                onClick={() => toggleActive(f)}
                className="flex-1 py-2 bg-gray-200 text-gray-800 rounded text-sm flex items-center justify-center gap-1"
              >
                <Power size={14} /> {f.active ? "Deactivate" : "Activate"}
              </button>
              <button
                onClick={() => removeForm(f)}
                className="flex-1 py-2 bg-red-600 text-white rounded text-sm flex items-center justify-center gap-1"
              >
                <Trash2 size={14} /> Delete
              </button>
              {isSuperAdmin && !f.active && f.entryCount > 0 && (
                <button
                  onClick={() => openForceDelete(f)}
                  title="Permanently delete this form and its entries"
                  className="flex-1 py-2 bg-red-900 text-white rounded text-sm flex items-center justify-center gap-1"
                >
                  <AlertTriangle size={14} /> Delete Permanently
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* DESKTOP */}
      <div className="hidden md:block bg-white rounded shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-3 text-left">Title</th>
              <th className="p-3 text-left">Fee</th>
              <th className="p-3 text-left">Entries</th>
              <th className="p-3 text-left">Status</th>
              <th className="p-3 text-left">Link</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {forms.map((f) => (
              <tr key={f.publicId} className="border-t hover:bg-gray-50">
                <td className="p-3 font-medium">{f.title}</td>
                <td className="p-3">{feeSummary(f)}</td>
                <td className="p-3">{f.entryCount}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-1 rounded text-xs ${f.active ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}
                  >
                    {f.active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <button onClick={() => copyLink(f.shareLink)} className="text-blue-600 hover:underline flex items-center gap-1">
                      <Copy size={14} /> Copy
                    </button>
                    <button onClick={() => shareOnWhatsApp(f)} className="text-green-600 hover:underline flex items-center gap-1">
                      <MessageCircle size={14} /> Share
                    </button>
                  </div>
                </td>
                <td className="p-3 text-right space-x-2">
                  <button
                    onClick={() => navigate(`/admin/registration-forms/${f.publicId}/entries`)}
                    className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    Entries
                  </button>
                  <button
                    onClick={() => openEdit(f)}
                    className="px-3 py-1 bg-yellow-500 text-white rounded hover:bg-yellow-600"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => toggleActive(f)}
                    className="px-3 py-1 bg-gray-200 text-gray-800 rounded hover:bg-gray-300"
                  >
                    {f.active ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    onClick={() => removeForm(f)}
                    className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                  >
                    Delete
                  </button>
                  {isSuperAdmin && !f.active && f.entryCount > 0 && (
                    <button
                      onClick={() => openForceDelete(f)}
                      title="Permanently delete this form and its entries"
                      className="px-3 py-1 bg-red-900 text-white rounded hover:bg-red-950"
                    >
                      Delete Permanently
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {forms.length === 0 && (
        <div className="text-center text-gray-500 py-10">No registration forms yet</div>
      )}

      {showEditor && (
        <div
          // z-[60]: AppLayout's mobile bottom tab bar is a fixed z-50 sibling rendered
          // after <main>, so at equal z-index it paints over this modal's sticky footer
          // on phones — measured covering the Save/Cancel row entirely.
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center z-[60] sm:p-4"
          onClick={() => setShowEditor(false)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
              <h2 className="text-lg font-bold">{editingId ? "Edit Form" : "New Form"}</h2>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input
                  className="border p-2 w-full rounded-md"
                  value={input.title}
                  onChange={(e) => setInput({ ...input, title: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Subject</label>
                <input
                  className="border p-2 w-full rounded-md"
                  value={input.subject}
                  onChange={(e) => setInput({ ...input, subject: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Body</label>
                <textarea
                  className="border p-2 w-full rounded-md"
                  rows={4}
                  value={input.body}
                  onChange={(e) => setInput({ ...input, body: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Audience</label>
                <select
                  className="border p-2 w-full rounded-md"
                  value={input.audience}
                  onChange={(e) => {
                    const audience = e.target.value as RegistrationFormInput["audience"];
                    setInput({
                      ...input,
                      audience,
                      feeAmountInternal: needsInternalFee(audience) ? input.feeAmountInternal : null,
                      feeAmountExternal: needsExternalFee(audience) ? input.feeAmountExternal : null,
                    });
                  }}
                >
                  <option value="BOTH">Both — visitor picks existing or new</option>
                  <option value="EXISTING_ONLY">Existing students only</option>
                  <option value="NEW_ONLY">New students only</option>
                </select>
              </div>

              <div className={`grid gap-3 ${input.audience === "BOTH" ? "grid-cols-2" : "grid-cols-1"}`}>
                {needsInternalFee(input.audience) && (
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Fee for existing students (blank = none)
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="border p-2 w-full rounded-md"
                      value={input.feeAmountInternal ?? ""}
                      onChange={(e) =>
                        setInput({
                          ...input,
                          feeAmountInternal: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </div>
                )}
                {needsExternalFee(input.audience) && (
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Fee for new students (blank = none)
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="border p-2 w-full rounded-md"
                      value={input.feeAmountExternal ?? ""}
                      onChange={(e) =>
                        setInput({
                          ...input,
                          feeAmountExternal: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </div>
                )}
              </div>
              {(input.feeAmountInternal || input.feeAmountExternal) && (
                <p className="text-xs text-gray-500 -mt-2">
                  Payment uses the UPI QR and WhatsApp number from Academy Settings → General /
                  Contact Info. Saving will fail if either isn't set there.
                </p>
              )}
              {!(
                (needsInternalFee(input.audience) && input.feeAmountInternal) ||
                (needsExternalFee(input.audience) && input.feeAmountExternal)
              ) && (
                <label className="flex items-center gap-2 text-sm -mt-2">
                  <input
                    type="checkbox"
                    checked={input.intentionallyFree}
                    onChange={(e) => setInput({ ...input, intentionallyFree: e.target.checked })}
                  />
                  This form is free — no fee for {input.audience === "BOTH" ? "either audience" : "this audience"}
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Banner — wide screens (optional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    className="w-full max-w-full text-sm"
                    onChange={(e) => setBannerHorizontal(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Banner — phones (optional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    className="w-full max-w-full text-sm"
                    onChange={(e) => setBannerVertical(e.target.files?.[0] ?? null)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Opens on</label>
                  <input
                    type="date"
                    className="border p-2 w-full rounded-md"
                    value={input.openDate ?? ""}
                    onChange={(e) => setInput({ ...input, openDate: e.target.value || null })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Closes on</label>
                  <input
                    type="date"
                    className="border p-2 w-full rounded-md"
                    value={input.closeDate ?? ""}
                    onChange={(e) => setInput({ ...input, closeDate: e.target.value || null })}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={input.active}
                  onChange={(e) => setInput({ ...input, active: e.target.checked })}
                />
                Active
              </label>
            </div>

            <div className="flex gap-3 px-5 py-4 border-t border-slate-100 sticky bottom-0 bg-white">
              <button
                onClick={() => setShowEditor(false)}
                className="flex-1 min-h-11 border rounded-md"
              >
                Cancel
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 min-h-11 bg-blue-600 text-white rounded-md disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {forceDeleteTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-red-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                  <AlertTriangle size={15} className="text-red-700" />
                </div>
                <h3 className="font-semibold text-slate-900">Delete Form Permanently</h3>
              </div>
              <button
                onClick={closeForceDelete}
                disabled={forceDeleting}
                className="text-slate-400 hover:text-slate-600 transition p-1 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-red-700 font-medium">
                This will permanently delete "{forceDeleteTarget.title}" and destroy all{" "}
                {forceDeleteTarget.entryCount}{" "}
                {forceDeleteTarget.entryCount === 1 ? "entry" : "entries"} submitted to it.
                This cannot be undone.
              </p>

              <button
                onClick={() =>
                  registrationFormsAdminApi.downloadEntriesCsv(
                    forceDeleteTarget.publicId,
                    forceDeleteTarget.title,
                  )
                }
                className="w-full flex items-center justify-center gap-1.5 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition"
              >
                <Download size={15} /> Download entries as CSV first
              </button>

              <div>
                <label className="text-xs font-medium text-gray-500 block mb-1">
                  Type the form title to confirm:{" "}
                  <span className="font-semibold text-gray-700">{forceDeleteTarget.title}</span>
                </label>
                <input
                  value={forceDeleteConfirmText}
                  onChange={(e) => setForceDeleteConfirmText(e.target.value)}
                  placeholder="Type the form title exactly"
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-100 focus:border-red-400"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={closeForceDelete}
                  disabled={forceDeleting}
                  className="flex-1 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmForceDelete}
                  disabled={forceDeleting || forceDeleteConfirmText.trim() !== forceDeleteTarget.title.trim()}
                  className="flex-1 py-2.5 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {forceDeleting ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  {forceDeleting ? "Deleting..." : "Delete Permanently"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RegistrationFormsListPage;
