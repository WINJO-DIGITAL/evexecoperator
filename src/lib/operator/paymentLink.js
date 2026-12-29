// "Send Payment Link": when a booking can be paid online, and the words of the
// text. The link is the customer's own booking page on the website, which takes
// the card payment and marks the booking Paid. It never expires and always shows
// the current price (a Stripe checkout link dies after 24 hours).
import { ON_ROAD_STATUSES } from "./bookingBuckets";
import { textSections } from "@/lib/textSections";

export const LINK_METHOD = "Payment link";

const LEG = /^Return leg created automatically/i;

/**
 * Why this booking can't be paid online yet, or null when it can. `b` is
 * { status, source, operatorResponse, paymentStatus, price, notes }, so the
 * screen and the server ask the same question. Mirrors the website's
 * lib/payable.js: change both together.
 */
export function payLinkBlock(b) {
  if (String(b.paymentStatus ?? "").toLowerCase() === "paid") return "This booking is already paid.";
  if (LEG.test(String(b.notes ?? ""))) return "This return journey is paid with its outbound booking.";
  if (b.status === "Cancelled" || b.operatorResponse === "rejected") return "This booking was cancelled, so its fare can't be paid online.";
  if (b.status === "No Show") return "This was a no-show, so its fare can't be paid online. Send an invoice instead.";
  const confirmed = b.operatorResponse === "accepted" || b.source === "operator"
    || b.status === "Dispatched" || b.status === "Completed" || ON_ROAD_STATUSES.includes(b.status);
  if (!confirmed) return "Accept this booking for the customer first.";
  if (!(Number(b.price) > 0)) return "Add a price to this booking first.";
  return null;
}

/** What was done last, for the line under the button. Values are what the server records. */
export const SENT_WORDS = { Email: "Emailed", Text: "Text opened", Copy: "Link copied" };

/** The text the office sends from its own phone. */
export function payLinkText({ first, amount, url, when = "", done = false, ref, brand = {} }) {
  const trip = `${brand.name ? `${brand.name} ` : ""}transfer${when ? ` on ${when}` : ""}`;
  return textSections([
    [`Hi ${first || "there"}, you can pay ${amount} by card for your ${trip} here:`, url],
    `Booking reference: ${ref}`,
    brand.phone ? `Any questions, call ${brand.phone}.` : null,
    `Thank you${done ? " for travelling with us" : ""}${brand.name ? `, ${brand.name}` : ""}`,
  ]);
}
