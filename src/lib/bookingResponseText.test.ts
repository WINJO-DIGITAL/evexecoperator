import { describe, it, expect } from "vitest";
import { bookingResponseText, journeyLines, journeyWhen } from "./bookingResponseText";

const EV = { name: "EV Exec", phone: "07721 070370", site: "https://www.evexec.co.uk" };
const OTHER = { name: "Coastal Cars", phone: "07123 456789", site: "https://coastal.test" };
const NOTHING = { name: "", phone: "", site: "" };
const base = { first: "Jo", ref: "EVX-1", when: "14/03/2099 09:30", journey: ["Pickup: 14/03/2099 at 09:30"], payUrl: "https://www.evexec.co.uk/booking?id=abc" };

describe("journeyWhen", () => {
  const out = { travel_date: "2027-01-14", travel_time: "06:05" };
  it("one way: the pickup only", () => {
    expect(journeyWhen({ ...out, return_journey: false, return_date: "2027-01-28", return_time: "23:30" })).toBe("14/01/2027 06:05");
  });
  it("a return names both journeys", () => {
    expect(journeyWhen({ ...out, return_journey: true, return_date: "2027-01-28", return_time: "23:30:00" })).toBe("14/01/2027 06:05, return 28/01/2027 23:30");
    expect(journeyWhen({ ...out, return_journey: true, return_date: null, return_time: null })).toBe("14/01/2027 06:05, return date to be confirmed");
  });
});

describe("journeyLines", () => {
  const out = { travel_date: "2027-01-14", travel_time: "06:05" };
  it("one way: the pickup only", () => {
    expect(journeyLines({ ...out, return_journey: false, return_date: "2027-01-28" })).toEqual(["Pickup: 14/01/2027 at 06:05"]);
  });
  it("a return has a line for each journey", () => {
    expect(journeyLines({ ...out, return_journey: true, return_date: "2027-01-28", return_time: "23:30:00" })).toEqual(["Outbound: 14/01/2027 at 06:05", "Return: 28/01/2027 at 23:30"]);
  });
  it("says what is still to be confirmed", () => {
    expect(journeyLines({ travel_date: "2027-01-14", travel_time: null, return_journey: true })).toEqual(["Outbound: 14/01/2027, time to be confirmed", "Return: date to be confirmed"]);
  });
});

describe("bookingResponseText", () => {
  it("confirmed: one blank line between sections, the pay link on its own line", () => {
    expect(bookingResponseText({ ...base, accepted: true, brand: EV, needsPayment: true, freeCancellation: "Free cancellation until 09:30 on 12/03/2099." })).toBe(
`Hi Jo, your EV Exec booking EVX-1 is confirmed.

Pickup: 14/03/2099 at 09:30

Pay by card or choose cash:
https://www.evexec.co.uk/booking?id=abc

Free cancellation until 09:30 on 12/03/2099.
Terms: evexec.co.uk/terms#cancellation

Questions? 07721 070370`);
  });

  it("nothing to pay and no free cancellation: no gap where they would be", () => {
    expect(bookingResponseText({ ...base, accepted: true, brand: EV, needsPayment: false, freeCancellation: "" })).toBe(
`Hi Jo, your EV Exec booking EVX-1 is confirmed.

Pickup: 14/03/2099 at 09:30

Terms: evexec.co.uk/terms#cancellation

Questions? 07721 070370`);
  });

  it("not available: the news, the apology and the phone number are separate sections", () => {
    expect(bookingResponseText({ ...base, accepted: false, brand: EV, needsPayment: true, freeCancellation: "" })).toBe(
`Hi Jo, unfortunately EV Exec cannot accommodate your requested journey (14/03/2099 09:30, Ref EVX-1).

We apologise for the inconvenience. No payment has been taken.

Questions? 07721 070370`);
  });

  it("another business's texts carry its own name, number and website, never EV Exec's", () => {
    const yes = bookingResponseText({ ...base, accepted: true, brand: OTHER, needsPayment: true, freeCancellation: "" });
    const no = bookingResponseText({ ...base, accepted: false, brand: OTHER, needsPayment: true, freeCancellation: "" });
    expect(yes).toMatch(/^Hi Jo, your Coastal Cars booking EVX-1 is confirmed\./);
    expect(yes).toMatch(/Terms: coastal\.test\/terms#cancellation\n\nQuestions\? 07123 456789$/);
    expect(no).toMatch(/^Hi Jo, unfortunately Coastal Cars cannot accommodate/);
    for (const t of [yes, no]) expect(t).not.toMatch(/EV Exec|07721|070370/);
  });

  it("a business with no name, number or website leaves them out cleanly", () => {
    const yes = bookingResponseText({ ...base, accepted: true, brand: NOTHING, needsPayment: false, freeCancellation: "" });
    const no = bookingResponseText({ ...base, accepted: false, brand: NOTHING, needsPayment: false, freeCancellation: "" });
    expect(yes).toBe("Hi Jo, your booking EVX-1 is confirmed.\n\nPickup: 14/03/2099 at 09:30");
    expect(no).toBe("Hi Jo, unfortunately we cannot accommodate your requested journey (14/03/2099 09:30, Ref EVX-1).\n\nWe apologise for the inconvenience. No payment has been taken.");
  });
});
