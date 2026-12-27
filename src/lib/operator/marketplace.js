// Marketplace display rules shared by every screen that lists bookings.
import { DONE_STATUSES, ON_ROAD_STATUSES, awaitingReply, isReturnLeg } from "./bookingBuckets";

/** On offer to drivers, nobody has taken it yet. */
export const inMarketplace = (b) => b.offer?.status === "open" && !b.driverId;

/** Finished or under way: who does the job is settled, so there is nothing to send out. */
export const pastOffering = (b) => DONE_STATUSES.includes(b.status) || ON_ROAD_STATUSES.includes(b.status);

/** Why a job without a driver can't go to the marketplace yet, or null when it can (the database checks again). */
export function offerBlock(b, now = Date.now()) {
  if (awaitingReply(b)) return "Accept this booking for the customer first.";
  if (!b.pickupTime) return "Add the pickup date and time first.";
  if (new Date(b.pickupTime).getTime() <= now) return "The pickup time has passed.";
  return null;
}

/** What the customer pays, beside the driver's pay being typed. Null when there is no price to compare. */
export function fareHint(b, pay) {
  if (isReturnLeg(b)) return "The customer's price is on the outbound booking.";
  if (!b.priceValue) return null;
  const price = `Customer pays ${payText(b.priceValue)}`;
  if (b.returnJourney) return `${price} for both ways.`;
  if (pay == null) return `${price}.`;
  const left = Math.round((b.priceValue - pay) * 100) / 100;
  return left < 0 ? `${price}. That's ${payText(-left)} less than the driver's pay.` : `${price}. You keep ${payText(left)}.`;
}

/** Short driver text for cards and rows. */
export const driverText = (b) => (b.driverId ? b.driver : inMarketplace(b) ? "In Marketplace" : "No driver");
export const driverTextClass = (b) => (b.driverId ? "text-slate-600" : inMarketplace(b) ? "font-medium text-teal-800" : "font-medium text-red-600");

/** £55, or £55.50 when there are pence. */
export const payText = (n) => `£${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** "55", "£55.50" → a number; null when it isn't an amount from 1p to £10,000. */
export function parsePay(text) {
  const t = String(text ?? "").trim().replace(/^£\s*/, "");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= 10000 ? n : null;
}
