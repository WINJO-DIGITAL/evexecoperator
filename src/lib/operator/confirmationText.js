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

/** The text for a booking (`b` is the operator app's booking shape). */
export function confirmationMessage(b, { businessName = "", contactPhone = null } = {}) {
  const first = (b.customer || "").trim().split(/\s+/)[0] || "there";
  const named = businessName ? `${businessName} ` : "";
  const cancel = freeCancellationLine({ travel_date: b.travelDate, travel_time: b.time, tenant_id: b.tenantId, return_journey: false, source: b.source, operator_response: "accepted" });
  const lines = [
    `Hi ${first}, your ${named}booking ${b.ref} is confirmed.`,
    b.route && b.route !== "—" ? b.route : null,
    b.travelDate && b.time ? `${fmtDate(b.travelDate)} at ${b.time}` : null,
    "",
    b.id && b.paymentStatus !== "Paid" ? `Pay by card or choose cash: ${bookingPageUrl(b.id)}` : null,
    "",
    cancel || null,
    contactPhone ? `Questions? ${contactPhone}` : null,
  ].filter((l) => l !== null);
  return lines.join("\n");
}

/** Two-tap sms: link for the confirmation, or null when the booking has no phone number. */
export function confirmationHref(b, opts) {
  if (!b?.phone) return null;
  return smsHref(b.phone, confirmationMessage(b, opts));
}
