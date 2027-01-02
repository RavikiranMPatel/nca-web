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

// An existing-student claim asks for phone only — no name or email field — and the
// success screen's behavior deliberately differs by match outcome: a match shows the
// normal thank-you, no match asks for name AND email inline ("we couldn't find your
// details") — the only chance to collect a reachable contact for that entry. That
// differing behavior is a known, accepted tradeoff — it lets a submitter probe whether a
// given phone number is on the roster — not an oversight; see
// RegistrationEntryService.submit()/addName().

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

  // Set once the initial submit comes back for an existing-student claim with no phone
  // match — the entry already exists (entryPublicId) but has no name or email yet. Cleared
  // once the entrant supplies both or explicitly skips. Email is asked here too — this
  // claim collects phone only up front, so without it there's no way to reach this entrant.
  const [needsName, setNeedsName] = useState(false);
  const [entryPublicId, setEntryPublicId] = useState<string | null>(null);
  const [nameStepValue, setNameStepValue] = useState("");
  const [emailStepValue, setEmailStepValue] = useState("");
  const [nameStepSubmitting, setNameStepSubmitting] = useState(false);
  const [nameStepError, setNameStepError] = useState("");

  useEffect(() => {
    if (!publicId) return;
    publicRegistrationApi
      .getForm(publicId)
      .then((f) => {
        setForm(f);
        // EXISTING_ONLY/NEW_ONLY forms have no radio — audience fixes the path up front.
        if (f.audience === "EXISTING_ONLY") setClaimedInternal(true);
        else if (f.audience === "NEW_ONLY") setClaimedInternal(false);
      })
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

    if (!phone.trim()) {
      setError("Phone is required");
      return;
    }
    if (claimedInternal === null) {
      setError("Please tell us whether you're an existing student");
      return;
    }
    // An existing-student claim has no name field here — name comes back from the
    // match, or from the follow-up step. Only "new to the academy" collects it up front.
    if (claimedInternal === false && (!name.trim() || !email.trim())) {
      setError("Name, phone and email are required");
      return;
    }

    setSubmitting(true);
    try {
      const result = await publicRegistrationApi.submit(publicId, {
        phone: phone.trim(),
        name: claimedInternal ? undefined : name.trim(),
        age: claimedInternal ? null : age ? Number(age) : null,
        email: claimedInternal ? undefined : email.trim(),
        address: claimedInternal ? undefined : address.trim() || undefined,
        claimedInternal,
        website,
      });
      if (claimedInternal && result.name) {
        // Matched — carry the player's name forward for the WhatsApp payment link text.
        setName(result.name);
      } else if (claimedInternal && !result.name) {
        setEntryPublicId(result.publicId);
        setNeedsName(true);
      }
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

  async function submitNameStep() {
    if (!publicId || !entryPublicId || !nameStepValue.trim() || !emailStepValue.trim()) {
      setNameStepError("Please enter your name and email");
      return;
    }
    setNameStepSubmitting(true);
    setNameStepError("");
    try {
      await publicRegistrationApi.addEntryName(
        publicId,
        entryPublicId,
        nameStepValue.trim(),
        emailStepValue.trim(),
      );
      // Carry the name forward so the WhatsApp payment link text can identify this entry.
      setName(nameStepValue.trim());
      setNeedsName(false);
    } catch (err: any) {
      setNameStepError(err?.response?.data?.message || "Could not save your details. Please try again.");
    } finally {
      setNameStepSubmitting(false);
    }
  }

  function skipNameStep() {
    setNeedsName(false);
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
          <p className="text-gray-600 text-[15px] leading-relaxed">
            Your registration has been received for <strong>{form.title}</strong>.
          </p>

          {needsName && (
            <div className="text-left bg-blue-50 border border-blue-100 rounded-xl p-4 space-y-3">
              <p className="text-sm text-gray-700">
                We couldn't find your details on file — could you share your name and email?
              </p>
              <input
                className={fieldClass}
                value={nameStepValue}
                onChange={(e) => setNameStepValue(e.target.value)}
                autoComplete="name"
                placeholder="Your name"
              />
              <input
                className={fieldClass}
                type="email"
                value={emailStepValue}
                onChange={(e) => setEmailStepValue(e.target.value)}
                autoComplete="email"
                placeholder="Your email"
              />
              {nameStepError && (
                <p className="text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-sm">
                  {nameStepError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={skipNameStep}
                  className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium"
                >
                  Skip
                </button>
                <button
                  type="button"
                  onClick={submitNameStep}
                  disabled={nameStepSubmitting}
                  className="flex-1 py-2.5 bg-blue-800 active:bg-blue-900 text-white rounded-lg text-sm font-semibold disabled:opacity-50"
                >
                  {nameStepSubmitting ? "Saving..." : "Submit"}
                </button>
              </div>
            </div>
          )}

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

        {/* Each breakpoint falls back to whichever banner was uploaded, so a form with
            only one banner still shows it at every width instead of going blank. */}
        {(form.bannerHorizontalUrl || form.bannerVerticalUrl) && (
          <img
            src={form.bannerHorizontalUrl ?? form.bannerVerticalUrl ?? undefined}
            alt=""
            className="hidden md:block w-full rounded-2xl shadow-lg object-cover"
          />
        )}
        {(form.bannerVerticalUrl || form.bannerHorizontalUrl) && (
          <img
            src={form.bannerVerticalUrl ?? form.bannerHorizontalUrl ?? undefined}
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

        {form.audience === "BOTH" && (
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
        )}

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

          {/* An existing-student claim has no name field at all — just phone — so the
              form looks and behaves the same whether the number belongs to a student or
              to nobody. Name comes back from the match, or the follow-up step; see the
              header comment and RegistrationEntryService.submit()/addName(). */}
          {claimedInternal === false && (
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
          )}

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
