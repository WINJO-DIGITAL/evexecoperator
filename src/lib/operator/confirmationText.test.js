import { describe, it, expect, vi, afterEach } from "vitest";
import { confirmationMessage, confirmationHref, bookingPageUrl, displayPhone } from "./confirmationText";

// The shape the operator app's booking drawer gets (see shapedBooking).
const booking = {
  id: "EVX-5ZULZM339P8V", dbId: "6f1c2b7e-9a3d-4e5f-8a1b-2c3d4e5f6a7b",
  customer: "Johno Horrocks", phone: "07359949370",
  route: "Admiral Heights → Manchester Airport", travelDate: "2026-12-06", time: "12:00",
  paymentStatus: "Unpaid", createdAt: "2026-12-01T09:00:00Z", tenantId: "00000000-0000-0000-0000-000000000001",
  termsVersion: null, notes: null, returnJourney: false, source: "operator", operatorResponse: "accepted",
};

afterEach(() => vi.useRealTimers());

describe("confirmationMessage", () => {
  it("uses the booking reference, not 'undefined'", () => {
    const text = confirmationMessage(booking, { businessName: "EV Exec" });
    expect(text).toMatch(/^Hi Johno, your EV Exec booking EVX-5ZULZM339P8V is confirmed\./);
    expect(text).not.toContain("undefined");
  });

  it("writes the route with 'to' and the date and time in house style", () => {
    const text = confirmationMessage(booking, { businessName: "EV Exec" });
    expect(text).toContain("Admiral Heights to Manchester Airport");
    expect(text).toContain("06/12/2026 at 12:00");
    expect(text).not.toContain("→");
  });

  it("confirms the return as well as the outbound", () => {
    const text = confirmationMessage({ ...booking, returnJourney: true, returnDate: "2026-12-20", returnTime: "23:30:00" }, { businessName: "EV Exec" });
    expect(text).toMatch(/06\/12\/2026 at 12:00\nReturn: 20\/12\/2026 at 23:30\n\nPay by card/);
    expect(confirmationMessage({ ...booking, returnJourney: true }, {})).toContain("Return: date to be confirmed");
    expect(confirmationMessage(booking, {})).not.toContain("Return");
  });

  it("links to the booking page by database ID, not the reference", () => {
    const text = confirmationMessage(booking, { businessName: "EV Exec" });
    expect(text).toContain(bookingPageUrl(booking.dbId));
    expect(text).not.toContain("id=EVX-");
  });

  it("gives the free-cancellation deadline from the booking's own policy", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T09:00:00Z"));
    const text = confirmationMessage(booking, { businessName: "EV Exec" });
    // 48 hours before a 12:00 pickup on 06/12/2026
    expect(text).toContain("Free cancellation until 12:00 on 04/12/2026.");
  });

  it("leaves out the payment line once the booking is paid", () => {
    const text = confirmationMessage({ ...booking, paymentStatus: "Paid" }, { businessName: "EV Exec" });
    expect(text).not.toContain("Pay by card");
  });

  it("puts a blank line between each paragraph", () => {
    const text = confirmationMessage(booking, { businessName: "EV Exec", contactPhone: "07721070370" });
    expect(text).not.toMatch(/\n\n\n/);
    expect(text).toMatch(/is confirmed\.\n\n[^\n]+\n[^\n]+\n\nPay by card or choose cash:\nhttps:\/\/[^\n]+\n\n/);
    expect(text).toMatch(/\n\nQuestions\? 07721 070370$/);
  });

  it("writes the contact number the way the website does", () => {
    expect(confirmationMessage(booking, { contactPhone: "07721070370" })).toContain("Questions? 07721 070370");
  });
});

describe("displayPhone", () => {
  it("splits a UK mobile after the area code", () => {
    expect(displayPhone("07721070370")).toBe("07721 070370");
    expect(displayPhone("07721 070370")).toBe("07721 070370");
    expect(displayPhone("+44 7721 070370")).toBe("+44 7721 070370");
  });
});

describe("confirmationHref", () => {
  it("builds an sms link to the customer's number with the text in it", () => {
    const href = confirmationHref(booking, { businessName: "EV Exec" });
    expect(href.startsWith("sms:07359949370?&body=")).toBe(true);
    expect(decodeURIComponent(href)).toContain("is confirmed.");
  });

  it("returns null when there is no phone number", () => {
    expect(confirmationHref({ ...booking, phone: "" })).toBeNull();
  });
});
