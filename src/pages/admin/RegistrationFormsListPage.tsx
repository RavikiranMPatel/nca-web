import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ArrowLeft, Plus, Copy, Pencil, Users, Power, MessageCircle, Trash2 } from "lucide-react";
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
      if (editingId) {
        await registrationFormsAdminApi.update(editingId, input, bannerHorizontal, bannerVertical);
        toast.success("Form updated");
      } else {
        await registrationFormsAdminApi.create(input, bannerHorizontal, bannerVertical);
        toast.success("Form created");
      }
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
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-lg p-6 space-y-4 my-8">
            <h2 className="text-xl font-bold">{editingId ? "Edit Form" : "New Form"}</h2>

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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">
                  Banner — wide screens (optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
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

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setShowEditor(false)}
                className="flex-1 py-2 border rounded-md"
              >
                Cancel
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 py-2 bg-blue-600 text-white rounded-md disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RegistrationFormsListPage;
