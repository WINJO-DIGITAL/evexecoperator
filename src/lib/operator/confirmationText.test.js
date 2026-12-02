import { describe, it, expect } from "vitest";
import { confirmationMessage, confirmationHref, bookingPageUrl } from "./confirmationText";

const booking = {
  id: "b-1", ref: "EVX-ABC123", customer: "Johno Horrocks", phone: "07359949370",
  route: "Blackpool to Manchester Airport", travelDate: "2026-12-06", time: "12:00",
  paymentStatus: "Unpaid",
};

describe("confirmationMessage", () => {
  it("says it is confirmed, with the route, date and time in house style", () => {
    const text = confirmationMessage(booking, { businessName: "EV Exec" });
    expect(text).toMatch(/^Hi Johno, your EV Exec booking EVX-ABC123 is confirmed\./);
    expect(text).toContain("Blackpool to Manchester Airport");
    expect(text).toContain("06/12/2026 at 12:00");
  });

  it("links to the booking page to pay, not a new checkout", () => {
    const text = confirmationMessage(booking, { businessName: "EV Exec" });
    expect(text).toContain(bookingPageUrl("b-1"));
    expect(text).toContain("Pay by card or choose cash:");
  });

  it("leaves out the payment line once the booking is paid", () => {
    const text = confirmationMessage({ ...booking, paymentStatus: "Paid" }, { businessName: "EV Exec" });
    expect(text).not.toContain("Pay by card");
  });

  it("adds the contact number when given", () => {
    expect(confirmationMessage(booking, { contactPhone: "07721 070370" })).toContain("Questions? 07721 070370");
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
