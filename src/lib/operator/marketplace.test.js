import { describe, it, expect } from "vitest";
import { canOffer, driverText, inMarketplace, parsePay, payText } from "./marketplace";

const job = { status: "Unassigned", driverId: null, source: "operator" };
const offer = { status: "open", driverPay: 55 };

describe("marketplace display rules", () => {
  it("only an unassigned, accepted, unfinished job can be offered", () => {
    expect(canOffer(job)).toBe(true);
    expect(canOffer({ ...job, status: "Dispatched" })).toBe(true); // accepted from the email link, no driver yet
    expect(canOffer({ ...job, driverId: "d1" })).toBe(false);
    expect(canOffer({ ...job, source: "website", operatorResponse: null })).toBe(false);
    for (const status of ["Completed", "Cancelled", "No Show", "En Route"]) expect(canOffer({ ...job, status })).toBe(false);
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
