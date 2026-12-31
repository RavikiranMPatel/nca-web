import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2, Clock, MessageCircle, XCircle } from "lucide-react";
import publicApi from "../api/publicApi";
import { getImageUrl } from "../utils/imageUrl";
import {
  publicRegistrationApi,
  buildPaymentWhatsAppLink,
  type PublicRegistrationFormView,
} from "../api/registrationApi";

// No "existing student" acknowledgement here deliberately: the submit response no
// longer carries a roster-match flag (it was a free lookup oracle — see the security
// audit), so all this page can know is whether the submission itself succeeded.

// Mobile Safari zooms the viewport when a focused input's font is under 16px —
// text-base (16px) on every field below is deliberate, not a style default.
const fieldClass =
  "border border-gray-300 px-4 py-3 w-full rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent";
const labelClass = "block text-sm font-medium text-gray-700 mb-1.5";

function PublicRegistrationPage() {
  const { publicId } = useParams<{ publicId: string }>();
  const [form, setForm] = useState<PublicRegistrationFormView | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [academyName, setAcademyName] = useState("Cricket Academy");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [claimedInternal, setClaimedInternal] = useState<boolean | null>(null);
  const [website, setWebsite] = useState(""); // honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!publicId) return;
    publicRegistrationApi
      .getForm(publicId)
      .then(setForm)
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));

    publicApi
      .get("/settings/public")
      .then((res) => {
        setLogoUrl(res.data?.LOGO_URL || null);
        setAcademyName(res.data?.ACADEMY_NAME || "Cricket Academy");
      })
      .catch(() => {});
  }, [publicId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!publicId || !form) return;
    setError("");

    if (!name.trim() || !phone.trim()) {
      setError("Name and phone are required");
      return;
    }
    if (claimedInternal === null) {
      setError("Please tell us whether you're an existing student");
      return;
    }
    // Existing students aren't asked for an email — the academy already has it on file.
    if (claimedInternal === false && !email.trim()) {
      setError("Name, phone and email are required");
      return;
    }

    setSubmitting(true);
    try {
      await publicRegistrationApi.submit(publicId, {
        name: name.trim(),
        phone: phone.trim(),
        // Existing students never typed these — don't carry over a stale value from
        // before the radio was toggled.
        age: claimedInternal ? null : age ? Number(age) : null,
        email: claimedInternal ? undefined : email.trim(),
        address: claimedInternal ? undefined : address.trim() || undefined,
        claimedInternal,
        website,
      });
      setSubmitted(true);
    } catch (err: any) {
      if (err?.response?.status === 429) {
        setError("Too many submissions from this network. Please try again later.");
      } else {
        setError(err?.response?.data?.message || "Submission failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function Branding() {
    return (
      <div className="flex flex-col items-center gap-2 mb-6">
        {logoUrl ? (
          <img
            src={getImageUrl(logoUrl) || ""}
            alt={academyName}
            className="h-14 object-contain"
          />
        ) : null}
        <p className="text-sm font-semibold tracking-wide text-blue-900/70 uppercase">
          {academyName}
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500 bg-gradient-to-b from-blue-50 to-white">
        Loading...
      </div>
    );
  }

  if (notFound || !form) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-blue-50 to-white">
        <div className="text-center space-y-2">
          <XCircle className="mx-auto text-gray-400" size={48} />
          <p className="text-lg font-semibold">This link isn't available</p>
          <p className="text-gray-500 text-sm">
            Please check with the academy for an updated link.
          </p>
        </div>
      </div>
    );
  }

  // The fee depends on the radio choice, which the backend doesn't know at GET-form
  // time — both amounts come down and the frontend picks once claimedInternal is set.
  const chosenFee =
    claimedInternal === null
      ? null
      : claimedInternal
        ? form.feeAmountInternal
        : form.feeAmountExternal;
  const showPaymentSection = !form.announcementOnly && chosenFee != null && chosenFee > 0;

  const whatsappLink =
    showPaymentSection && form.whatsappNumber
      ? buildPaymentWhatsAppLink(form.whatsappNumber, form.title, name, phone)
      : null;

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-blue-50 to-white">
        <div className="text-center space-y-4 max-w-sm bg-white rounded-2xl shadow-xl p-8">
          <CheckCircle2 className="mx-auto text-green-600" size={52} />
          <p className="text-xl font-bold text-gray-900">Thank you!</p>
          {/* Deliberately the same copy whether or not a confirmation email actually goes
              out (it doesn't for an existing student with no match, or no email on file) —
              see RegistrationEntryService.submit(). A different message here would leak
              the match. */}
          <p className="text-gray-600 text-[15px] leading-relaxed">
            Your registration has been received for <strong>{form.title}</strong>.
          </p>
          {whatsappLink && (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 bg-green-600 active:bg-green-700 text-white px-4 py-3.5 rounded-xl font-semibold text-base shadow-md"
            >
              <MessageCircle size={20} />
              Send payment screenshot on WhatsApp
            </a>
          )}
        </div>
      </div>
    );
  }

  if (form.status !== "OPEN") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-blue-50 to-white">
        <div className="text-center space-y-3 max-w-sm bg-white rounded-2xl shadow-xl p-8">
          <Clock className="mx-auto text-gray-400" size={48} />
          <p className="text-lg font-bold text-gray-900">{form.title}</p>
          <p className="text-gray-600 text-[15px]">{form.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white py-8 px-4">
      <div className="max-w-md mx-auto space-y-5">
        <Branding />

        {form.bannerHorizontalUrl && (
          <img
            src={form.bannerHorizontalUrl}
            alt=""
            className="hidden md:block w-full rounded-2xl shadow-lg object-cover"
          />
        )}
        {form.bannerVerticalUrl && (
          <img
            src={form.bannerVerticalUrl}
            alt=""
            className="md:hidden w-full rounded-2xl shadow-lg object-cover"
          />
        )}

        <div className="bg-white rounded-2xl shadow-lg p-6 space-y-3 border border-blue-900/5">
          <h1 className="text-2xl font-bold text-gray-900 leading-tight">{form.title}</h1>
          {form.subject && (
            <p className="text-blue-800 font-medium text-[15px]">{form.subject}</p>
          )}
          <p className="text-gray-600 text-[15px] leading-relaxed whitespace-pre-wrap">
            {form.body}
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-5 space-y-3 border border-blue-900/5">
          <p className="text-sm font-semibold text-gray-900">Are you already a student here?</p>
          <div className="space-y-2">
            <label className="flex items-center gap-3 border border-gray-300 rounded-xl px-4 py-3 cursor-pointer has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50">
              <input
                type="radio"
                name="claimedInternal"
                form="registration-form"
                checked={claimedInternal === true}
                onChange={() => setClaimedInternal(true)}
                required
                className="w-4 h-4 text-blue-600"
              />
              <span className="text-[15px] text-gray-800">I am an existing student</span>
            </label>
            <label className="flex items-center gap-3 border border-gray-300 rounded-xl px-4 py-3 cursor-pointer has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50">
              <input
                type="radio"
                name="claimedInternal"
                form="registration-form"
                checked={claimedInternal === false}
                onChange={() => setClaimedInternal(false)}
                required
                className="w-4 h-4 text-blue-600"
              />
              <span className="text-[15px] text-gray-800">I am new to the academy</span>
            </label>
          </div>
        </div>

        {showPaymentSection && (
          <div className="bg-white rounded-2xl shadow-lg p-6 space-y-4 border border-blue-900/5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-gray-500">Registration fee</span>
              <span className="text-2xl font-bold text-blue-900">₹{chosenFee}</span>
            </div>
            {form.qrImageUrl && (
              <img
                src={form.qrImageUrl}
                alt="UPI QR code"
                className="mx-auto w-44 h-44 object-contain border border-gray-200 rounded-xl p-2"
              />
            )}
            <p className="text-sm text-gray-600 text-center leading-relaxed">
              Scan the QR code to pay, then send us a screenshot on WhatsApp — there's no
              need to upload anything here.
            </p>
            {whatsappLink && (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 bg-green-600 active:bg-green-700 text-white px-4 py-3.5 rounded-xl font-semibold text-base shadow-md"
              >
                <MessageCircle size={20} />
                Send payment screenshot on WhatsApp
              </a>
            )}
          </div>
        )}

        <form
          id="registration-form"
          onSubmit={submit}
          className="bg-white rounded-2xl shadow-lg p-6 space-y-5 border border-blue-900/5"
        >
          <h2 className="text-lg font-bold text-gray-900">Your details</h2>

          <div>
            <label className={labelClass}>Name</label>
            <input
              className={fieldClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>

          {/* The academy already has age/email/address on file for an existing student —
              the radio choice alone decides what's asked, never whether the phone turns
              out to match anything. Showing fewer fields only for a match would make the
              form a roster-lookup oracle; see PublicRegistrationPage.tsx header comment
              and RegistrationEntryService.submit(). */}
          {claimedInternal === false ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Age</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  className={fieldClass}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                />
              </div>
              <div>
                <label className={labelClass}>Phone</label>
                <input
                  type="tel"
                  inputMode="tel"
                  className={fieldClass}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  required
                />
              </div>
            </div>
          ) : (
            <div>
              <label className={labelClass}>Phone</label>
              <input
                type="tel"
                inputMode="tel"
                className={fieldClass}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                required
              />
            </div>
          )}

          {claimedInternal === false && (
            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                inputMode="email"
                className={fieldClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
          )}

          {claimedInternal === false && (
            <div>
              <label className={labelClass}>Address</label>
              <textarea
                className={`${fieldClass} resize-y min-h-[88px]`}
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          )}

          {/* Honeypot — real users never see or fill this. Visually and from assistive
              tech it is removed from the flow; a filled value means a bot. */}
          <div className="absolute -left-[9999px] w-px h-px overflow-hidden" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input
              id="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          {error && (
            <p className="text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-sm">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 bg-blue-800 active:bg-blue-900 text-white rounded-xl font-semibold text-base shadow-md disabled:opacity-50 transition-colors"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default PublicRegistrationPage;
