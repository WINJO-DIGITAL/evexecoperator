// Marketplace display rules shared by every screen that lists bookings.
import { DONE_STATUSES, ON_ROAD_STATUSES, awaitingReply } from "./bookingBuckets";

/** On offer to drivers, nobody has taken it yet. */
export const inMarketplace = (b) => b.offer?.status === "open" && !b.driverId;

/** Whether the office can send this job to the marketplace (the database checks again). */
export const canOffer = (b) =>
  !b.driverId && !awaitingReply(b) && !DONE_STATUSES.includes(b.status) && !ON_ROAD_STATUSES.includes(b.status);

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
