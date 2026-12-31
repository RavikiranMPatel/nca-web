import api from "./axios";
import publicApi from "./publicApi";

export interface RegistrationForm {
  publicId: string;
  title: string;
  subject?: string;
  body: string;
  feeAmount?: number | null;
  qrImageUrl?: string | null;
  openDate?: string | null;
  closeDate?: string | null;
  active: boolean;
  createdAt: string;
  shareLink: string;
  entryCount: number;
}

export interface RegistrationFormInput {
  title: string;
  subject?: string;
  body: string;
  feeAmount?: number | null;
  openDate?: string | null;
  closeDate?: string | null;
  active: boolean;
}

export interface RegistrationEntry {
  publicId: string;
  name: string;
  age?: number | null;
  phone: string;
  email: string;
  address?: string | null;
  internal: boolean;
  paymentStatus: "UNVERIFIED" | "VERIFIED" | "REJECTED";
  submittedAt: string;
}

/**
 * What the public submit endpoint returns — deliberately not RegistrationEntry. That
 * type carries `internal` (whether the phone matched an existing player), which must
 * never reach the submitter: returning it would let anyone probe whether a phone number
 * is on the roster just by submitting junk data. Admin pages use RegistrationEntry;
 * only this page uses this.
 */
export interface PublicRegistrationSubmitResult {
  publicId: string;
  name: string;
}

export interface PublicRegistrationFormView {
  publicId: string;
  status: "OPEN" | "NOT_YET_OPEN" | "CLOSED";
  message?: string | null;
  title: string;
  subject?: string | null;
  body?: string | null;
  feeAmount?: number | null;
  qrImageUrl?: string | null;
  announcementOnly: boolean;
  /** Digits only (e.g. "919141884793"), present on a fee form — build a wa.me link from it. */
  whatsappNumber?: string | null;
}

function formToFormData(form: RegistrationFormInput, qrImage?: File | null): FormData {
  const fd = new FormData();
  fd.append("form", new Blob([JSON.stringify(form)], { type: "application/json" }));
  if (qrImage) fd.append("qrImage", qrImage);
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

  async create(form: RegistrationFormInput, qrImage?: File | null): Promise<RegistrationForm> {
    const res = await api.post<RegistrationForm>(
      "/admin/registration-forms",
      formToFormData(form, qrImage),
    );
    return res.data;
  },

  async update(
    publicId: string,
    form: RegistrationFormInput,
    qrImage?: File | null,
  ): Promise<RegistrationForm> {
    const res = await api.put<RegistrationForm>(
      `/admin/registration-forms/${publicId}`,
      formToFormData(form, qrImage),
    );
    return res.data;
  },

  async setActive(publicId: string, active: boolean): Promise<void> {
    await api.patch(`/admin/registration-forms/${publicId}/active`, null, {
      params: { active },
    });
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
      name: string;
      age?: number | null;
      phone: string;
      email: string;
      address?: string;
      website?: string; // honeypot — always left blank by real users
    },
  ): Promise<PublicRegistrationSubmitResult> {
    const res = await publicApi.post<PublicRegistrationSubmitResult>(
      `/public/registration-forms/${publicId}/submit`,
      fields,
    );
    return res.data;
  },
};
