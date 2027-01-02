import api from "./axios";
import publicApi from "./publicApi";

/** Who a form is open to. BOTH shows the radio; EXISTING_ONLY/NEW_ONLY skip it entirely. */
export type RegistrationAudience = "BOTH" | "EXISTING_ONLY" | "NEW_ONLY";

export interface RegistrationForm {
  publicId: string;
  title: string;
  subject?: string;
  body: string;
  feeAmountInternal?: number | null;
  feeAmountExternal?: number | null;
  audience: RegistrationAudience;
  intentionallyFree: boolean;
  bannerHorizontalUrl?: string | null;
  bannerVerticalUrl?: string | null;
  openDate?: string | null;
  closeDate?: string | null;
  active: boolean;
  createdAt: string;
  shareLink: string;
  entryCount: number;
  /** Only set on the response to a create/update that just uploaded a too-small banner — never on a plain GET. */
  bannerHorizontalWarning?: string | null;
  bannerVerticalWarning?: string | null;
}

export interface RegistrationFormInput {
  title: string;
  subject?: string;
  body: string;
  feeAmountInternal?: number | null;
  feeAmountExternal?: number | null;
  audience: RegistrationAudience;
  intentionallyFree: boolean;
  openDate?: string | null;
  closeDate?: string | null;
  active: boolean;
}

export interface RegistrationEntry {
  publicId: string;
  /**
   * Null for an existing-student claim whose phone didn't match — that path asks for
   * phone only up front, then offers a follow-up name+email field. Still null if the
   * entrant skipped that step.
   */
  name?: string | null;
  /** For a matched entry, backfilled from the player's date of birth if the entry has none of its own. */
  age?: number | null;
  phone: string;
  /**
   * For a matched entry, backfilled from the player record if the entry has none of its
   * own — still null if the player record itself has no email on file, which is the cue
   * that no confirmation could be sent.
   */
  email?: string | null;
  /** For a matched entry, backfilled from the player record if the entry has none of its own. */
  address?: string | null;
  /** What the entrant self-declared on the required radio. */
  claimedInternal: boolean;
  /** Whether the phone silently matched an existing player record. */
  internal: boolean;
  /** Two or more entries on this form share a phone number — flagged for review, never blocked. */
  duplicatePhone: boolean;
  paymentStatus: "UNVERIFIED" | "VERIFIED" | "REJECTED";
  submittedAt: string;
}

/**
 * What the public submit (and the follow-up name step) return — deliberately not
 * RegistrationEntry. That type carries `internal`, which must never reach the
 * submitter directly as a field. `name` itself is the only signal here: present when
 * the existing-student phone matched (taken from the player record), null when it
 * didn't — the frontend uses that to decide whether to show the "we couldn't find your
 * details" name step. Admin pages use RegistrationEntry.
 */
export interface PublicRegistrationSubmitResult {
  publicId: string;
  name?: string | null;
}

export interface PublicRegistrationFormView {
  publicId: string;
  status: "OPEN" | "NOT_YET_OPEN" | "CLOSED";
  message?: string | null;
  title: string;
  subject?: string | null;
  body?: string | null;
  feeAmountInternal?: number | null;
  feeAmountExternal?: number | null;
  audience: RegistrationAudience;
  bannerHorizontalUrl?: string | null;
  bannerVerticalUrl?: string | null;
  announcementOnly: boolean;
  /** Academy-wide UPI QR (AcademySettings → General), present on a fee form. */
  qrImageUrl?: string | null;
  /** Digits only (e.g. "919141884793"), present on a fee form — build a wa.me link from it. */
  whatsappNumber?: string | null;
}

function formToFormData(
  form: RegistrationFormInput,
  bannerHorizontal?: File | null,
  bannerVertical?: File | null,
): FormData {
  const fd = new FormData();
  fd.append("form", new Blob([JSON.stringify(form)], { type: "application/json" }));
  if (bannerHorizontal) fd.append("bannerHorizontal", bannerHorizontal);
  if (bannerVertical) fd.append("bannerVertical", bannerVertical);
  return fd;
}

export const registrationFormsAdminApi = {
  async getAll(): Promise<RegistrationForm[]> {
    const res = await api.get<RegistrationForm[]>("/admin/registration-forms");
    return res.data;
  },

  async getOne(publicId: string): Promise<RegistrationForm> {
    const res = await api.get<RegistrationForm>(`/admin/registration-forms/${publicId}`);
    return res.data;
  },

  async create(
    form: RegistrationFormInput,
    bannerHorizontal?: File | null,
    bannerVertical?: File | null,
  ): Promise<RegistrationForm> {
    const res = await api.post<RegistrationForm>(
      "/admin/registration-forms",
      formToFormData(form, bannerHorizontal, bannerVertical),
    );
    return res.data;
  },

  async update(
    publicId: string,
    form: RegistrationFormInput,
    bannerHorizontal?: File | null,
    bannerVertical?: File | null,
  ): Promise<RegistrationForm> {
    const res = await api.put<RegistrationForm>(
      `/admin/registration-forms/${publicId}`,
      formToFormData(form, bannerHorizontal, bannerVertical),
    );
    return res.data;
  },

  async setActive(publicId: string, active: boolean): Promise<void> {
    await api.patch(`/admin/registration-forms/${publicId}/active`, null, {
      params: { active },
    });
  },

  /** Hard-deletes if the form has no entries, deactivates otherwise — see entryCount on the form. */
  async remove(publicId: string): Promise<void> {
    await api.delete(`/admin/registration-forms/${publicId}`);
  },

  /** Distinct from remove() — permanently deletes a form AND its entries. SUPER_ADMIN only. */
  async forceDelete(publicId: string): Promise<void> {
    await api.delete(`/admin/registration-forms/${publicId}/force-delete`);
  },

  async getEntries(publicId: string): Promise<RegistrationEntry[]> {
    const res = await api.get<RegistrationEntry[]>(
      `/admin/registration-forms/${publicId}/entries`,
    );
    return res.data;
  },

  async markPaymentStatus(
    entryPublicId: string,
    status: "VERIFIED" | "REJECTED",
  ): Promise<RegistrationEntry> {
    const res = await api.patch<RegistrationEntry>(
      `/admin/registration-forms/entries/${entryPublicId}/payment-status`,
      null,
      { params: { status } },
    );
    return res.data;
  },

  async downloadEntriesCsv(publicId: string, formTitle: string): Promise<void> {
    const res = await api.get(`/admin/registration-forms/${publicId}/entries/export`, {
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    const now = new Date();
    const datePart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const safeTitle = formTitle.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    link.href = url;
    link.download = `${safeTitle}-entries-${datePart}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  },
};

/** wa.me link to send the payment screenshot to, pre-filled so the admin can match it to an entry. */
export function buildPaymentWhatsAppLink(
  whatsappNumber: string,
  formTitle: string,
  name: string,
  phone: string,
): string {
  const who = name.trim() || phone.trim() ? `${name.trim() || "—"} (${phone.trim() || "—"})` : "";
  const text = `Payment screenshot for "${formTitle}"${who ? ` — ${who}` : ""}`;
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`;
}

export const publicRegistrationApi = {
  async getForm(publicId: string): Promise<PublicRegistrationFormView> {
    const res = await publicApi.get<PublicRegistrationFormView>(
      `/public/registration-forms/${publicId}`,
    );
    return res.data;
  },

  async submit(
    publicId: string,
    fields: {
      // Omitted for an existing-student claim — that path has no name field up front.
      name?: string;
      age?: number | null;
      phone: string;
      // Omitted for an existing-student claim — that path has no email field.
      email?: string;
      address?: string;
      claimedInternal: boolean;
      website?: string; // honeypot — always left blank by real users
    },
  ): Promise<PublicRegistrationSubmitResult> {
    const res = await publicApi.post<PublicRegistrationSubmitResult>(
      `/public/registration-forms/${publicId}/submit`,
      fields,
    );
    return res.data;
  },

  /** Follow-up for an existing-student claim with no phone match — adds the name and email it never collected. */
  async addEntryName(
    formPublicId: string,
    entryPublicId: string,
    name: string,
    email: string,
  ): Promise<PublicRegistrationSubmitResult> {
    const res = await publicApi.post<PublicRegistrationSubmitResult>(
      `/public/registration-forms/${formPublicId}/entries/${entryPublicId}/name`,
      { name, email },
    );
    return res.data;
  },
};
