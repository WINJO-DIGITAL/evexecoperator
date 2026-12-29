import { fmtDate } from "@/lib/dates";
import { textSections } from "@/lib/textSections";

type Brand = { name: string; phone: string; site: string };

const hhmm = (t: unknown) => {
  const m = String(t ?? "").trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "TBC";
};

/** "14/01/2027 06:05", with ", return 28/01/2027 23:30" for a return booking. */
export function journeyWhen(b: Record<string, unknown>): string {
  const at = (date: unknown, time: unknown) => `${fmtDate(String(date ?? "").trim() || null)} ${hhmm(time)}`.trim();
  if (!b.return_journey) return at(b.travel_date, b.travel_time);
  return `${at(b.travel_date, b.travel_time)}, return ${b.return_date ? at(b.return_date, b.return_time) : "date to be confirmed"}`;
}

/** The same journey as lines for a text: "Pickup: 14/01/2027 at 06:05", or an Outbound and a Return line. */
export function journeyLines(b: Record<string, unknown>): string[] {
  const at = (date: unknown, time: unknown) => {
    const d = String(date ?? "").trim();
    if (!d) return "date to be confirmed";
    const t = hhmm(time);
    return `${fmtDate(d)}${t === "TBC" ? ", time to be confirmed" : ` at ${t}`}`;
  };
  const out = at(b.travel_date, b.travel_time);
  return b.return_journey ? [`Outbound: ${out}`, `Return: ${at(b.return_date, b.return_time)}`] : [`Pickup: ${out}`];
}

/**
 * The two-tap text: the booking is confirmed, or the journey is not available.
 * It carries the business's own name, website and phone (whatever it does not
 * have is left out). One blank line between sections, links on their own line.
 */
export function bookingResponseText(p: {
  accepted: boolean;
  brand: Brand;
  first: string;
  ref: string;
  when: string; // one line, for "not available" (journeyWhen)
  journey: string[]; // one line per journey, for "confirmed" (journeyLines)
  payUrl: string;
  needsPayment: boolean;
  freeCancellation: string; // e.g. "Free cancellation until 12:00 on 01/01/2027." or ""
}): string {
  const { brand } = p;
  const questions = brand.phone ? `Questions? ${brand.phone}` : "";
  if (!p.accepted) {
    return textSections([
      `Hi ${p.first}, unfortunately ${brand.name || "we"} cannot accommodate your requested journey (${p.when}, Ref ${p.ref}).`,
      "We apologise for the inconvenience. No payment has been taken.",
      questions,
    ]);
  }
  const terms = brand.site ? `Terms: ${brand.site.replace(/^https?:\/\/(www\.)?/i, "")}/terms#cancellation` : "";
  return textSections([
    `Hi ${p.first}, your ${brand.name ? `${brand.name} ` : ""}booking ${p.ref} is confirmed.`,
    p.journey,
    p.needsPayment ? ["Pay by card or choose cash:", p.payUrl] : "",
    [p.freeCancellation, terms],
    questions,
  ]);
}
