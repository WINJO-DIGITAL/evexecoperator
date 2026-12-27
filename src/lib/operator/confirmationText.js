// The booking confirmation the office can text to a customer by hand: the same
// wording as the website's confirmation text (its two-tap "booking confirmed"
// text), with the booking page as the payment link. It sends nothing itself:
// the office opens Messages with it filled in and presses Send.
import { fmtDate } from "@/lib/dates";
import { smsHref } from "@/lib/operator/textTasks";
import { freeCancellationLine } from "@/lib/email/cancellation";

// Where the customer pays. Matches the "Pay now" link in the confirmation email.
export const SITE_URL = (process.env.NEXT_PUBLIC_EVEXEC_SITE_URL || "https://www.evexec.co.uk").replace(/\/$/, "");
export const bookingPageUrl = (id) => `${SITE_URL}/booking?id=${encodeURIComponent(id)}`;

// The cancellation deadline reads the booking's own policy fields, so map the
// operator app's booking shape back to the database names it expects.
function policyFields(b) {
  return {
    created_at: b.createdAt,
    tenant_id: b.tenantId,
    terms_version: b.termsVersion,
    notes: b.notes,
    travel_date: b.travelDate,
    travel_time: b.time && b.time !== "—" ? b.time : null,
    return_journey: b.returnJourney,
    source: b.source,
    operator_response: b.operatorResponse,
  };
}

// 07721070370 -> 07721 070370, the way it is written on the website.
export function displayPhone(p) {
  const d = String(p || "").replace(/\s+/g, "");
  return /^07\d{9}$/.test(d) ? `${d.slice(0, 5)} ${d.slice(5)}` : String(p || "");
}

const returnWhen = (b) =>
  !b.returnDate ? "date to be confirmed" : `${fmtDate(b.returnDate)}${b.returnTime ? ` at ${b.returnTime.slice(0, 5)}` : ", time to be confirmed"}`;

/** The text for a booking (`b` is the operator app's booking shape). */
export function confirmationMessage(b, { businessName = "", contactPhone = null } = {}) {
  const first = (b.customer || "").trim().split(/\s+/)[0] || "there";
  const named = businessName ? `${businessName} ` : "";
  const route = b.route && b.route !== "—" ? b.route.replace(/\s*→\s*/g, " to ") : null;
  const cancel = b.travelDate && b.time && b.time !== "—" ? freeCancellationLine(policyFields(b)) : "";
  const lines = [
    `Hi ${first}, your ${named}booking ${b.id} is confirmed.`,
    route,
    b.travelDate && b.time ? `${fmtDate(b.travelDate)} at ${b.time}` : null,
    b.returnJourney ? `Return: ${returnWhen(b)}` : null,
    "",
    b.dbId && b.paymentStatus !== "Paid" ? `Pay by card or choose cash: ${bookingPageUrl(b.dbId)}` : null,
    "",
    "",
    cancel || null,
    "",
    contactPhone ? `Questions? ${displayPhone(contactPhone)}` : null,
  ].filter((l) => l !== null);
  // Collapse repeated blank lines, so each paragraph has exactly one gap.
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Two-tap sms: link for the confirmation, or null when the booking has no phone number. */
export function confirmationHref(b, opts) {
  if (!b?.phone) return null;
  return smsHref(b.phone, confirmationMessage(b, opts));
}
