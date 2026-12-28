import { describe, it, expect } from "vitest";
import { driverText, fareHint, inMarketplace, offerBlock, parsePay, pastOffering, payText } from "./marketplace";

const job = { status: "Unassigned", driverId: null, source: "operator" };
const offer = { status: "open", driverPay: 55 };

describe("marketplace display rules", () => {
  it("says why a job can't be offered yet", () => {
    const now = Date.parse("2026-12-27T12:00:00Z");
    const soon = { ...job, pickupTime: "2026-12-28T10:00:00Z" };
    expect(offerBlock(soon, now)).toBeNull();
    expect(offerBlock({ ...soon, status: "Dispatched" }, now)).toBeNull(); // accepted from the email link, no driver yet
    expect(offerBlock({ ...soon, source: "website", operatorResponse: null }, now)).toMatch(/Accept this booking/);
    expect(offerBlock({ ...soon, pickupTime: null }, now)).toMatch(/Add the pickup date and time/);
    expect(offerBlock({ ...soon, pickupTime: "2026-12-27T12:00:00Z" }, now)).toMatch(/has passed/);
  });
  it("a job under way or finished is past offering", () => {
    expect(pastOffering(job)).toBe(false);
    for (const status of ["Completed", "Cancelled", "No Show", "En Route", "Arrived"]) expect(pastOffering({ ...job, status })).toBe(true);
  });
  it("compares the driver's pay with the customer's price", () => {
    expect(fareHint({ priceValue: 90 }, null)).toBe("Customer pays £90.");
    expect(fareHint({ priceValue: 90 }, 55.5)).toBe("Customer pays £90. You keep £34.50.");
    expect(fareHint({ priceValue: 90 }, 100)).toBe("Customer pays £90. That's £10 less than the driver's pay.");
    expect(fareHint({ priceValue: 170, returnJourney: true }, 55)).toBe("Customer pays £170 for both ways.");
    expect(fareHint({ priceValue: 0, notes: "Return leg created automatically from return booking." }, 55)).toMatch(/outbound booking/);
    expect(fareHint({ priceValue: null }, 55)).toBeNull();
  });
  it("driver text", () => {
    expect(driverText(job)).toBe("No driver");
    expect(driverText({ ...job, offer })).toBe("In Marketplace");
    expect(driverText({ ...job, offer, driverId: "d1", driver: "Ann" })).toBe("Ann");
    expect(inMarketplace({ ...job, offer: { ...offer, status: "taken" } })).toBe(false);
  });
  it("reads pay as typed", () => {
    expect(["55", " £55.50 ", "0.01", "10000"].map(parsePay)).toEqual([55, 55.5, 0.01, 10000]);
    for (const bad of ["", "0", "-5", "55.555", "10001", "1e3", "abc", null]) expect(parsePay(bad)).toBeNull();
    expect([55, 55.5].map(payText)).toEqual(["£55", "£55.50"]);
  });
});
