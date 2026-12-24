import { describe, it, expect } from "vitest";
import { fitNote, standardForSave, standardFromTenant, standardProblem, standardTripPrice, vehicleLabel } from "./vehicleClass";
import { getPrice } from "../email/format";
import { bookingConfirmed } from "../email/content";

const STORED = {
  enabled: true, car: { passengers: 4, bags: 3 }, large: { passengers: 7, bags: 7 },
  airports: [{ name: "Manchester Airport", one_way: 61, return_fare: 111, large_one_way: 101 }, { name: "Leeds Bradford Airport" }],
};
const S = standardFromTenant(STORED);

describe("Standard prices", () => {
  it("reads and saves the same shape", () => {
    expect(standardForSave(S)).toEqual(STORED);
    expect(standardFromTenant(null)).toBeNull();
    expect(standardFromTenant({ ...STORED, car: null }).enabled).toBe(false);
  });
  it("prices by place, one way or return, and the size the party needs", () => {
    const f = (o = {}) => standardTripPrice(["1 High St", o.to ?? "Manchester Airport (MAN)"], o.ret ?? false, o.pax ?? "2", o.bags ?? "1", S);
    expect(f()).toBe(61);
    expect(f({ ret: true })).toBe(111);
    expect(f({ pax: "6" })).toBe(101);
    expect(f({ bags: "4 bags" })).toBe(101);
    expect(f({ pax: "6", ret: true })).toBeNull(); // no larger return price: never the smaller car's
    expect(f({ pax: "9" })).toBeNull();
    expect(f({ to: "Leeds Bradford Airport" })).toBeNull();
    expect(standardTripPrice(["Manchester Airport"], false, "1", "", null)).toBeNull();
  });
  it("says what is wrong before saving", () => {
    expect(standardProblem(S)).toBeNull();
    expect(standardProblem({ ...S, car: null })).toMatch(/passengers and suitcases/);
    expect(standardProblem({ ...S, large: { passengers: 4, bags: 9 } })).toMatch(/seat more/);
    expect(standardProblem({ ...S, airports: [] })).toMatch(/at least one/);
    expect(standardProblem({ ...S, enabled: false, airports: [], car: null, large: null })).toBeNull();
    expect(standardProblem({ ...S, airports: [{ name: "X", oneWay: 0 }] })).toMatch(/prices for X/);
    expect(standardProblem({ ...S, car: { passengers: 2.5, bags: 1 } })).toMatch(/1 to 16/);
  });
});

describe("fitNote", () => {
  const job = { vehicleClass: "executive", passengers: 4, luggage: "3 pieces" };
  it("points out a class, seats or suitcases that do not suit", () => {
    expect(fitNote(job, { vehicleClass: "standard" })).toBe("Standard car, job is EV Executive");
    expect(fitNote(job, { seats: 3, bags: 2 })).toBe("Seats 3, job has 4; takes 2 suitcases, job has 3");
  });
  it("says nothing when it suits, is an upgrade, or nothing has been entered", () => {
    expect(fitNote(job, { vehicleClass: "executive", seats: 4, bags: 5 })).toBeNull();
    expect(fitNote({ ...job, vehicleClass: "standard" }, { vehicleClass: "executive" })).toBeNull();
    expect(fitNote(job, { vehicleClass: null, seats: null, bags: null })).toBeNull();
    expect(fitNote({ ...job, vehicleClass: null }, { vehicleClass: "standard" })).toBeNull();
    expect(fitNote(job, undefined)).toBeNull();
  });
});

describe("what a booking's vehicle is called", () => {
  it("ignores the old column, which says Standard on electric jobs", () => {
    expect(vehicleLabel({ vehicle_type: "Standard" })).toBeNull();
    expect(vehicleLabel({ vehicle_type: "Standard", vehicle_class: "executive" })).toBe("EV Executive");
    expect(vehicleLabel({ vehicle_type: "Minibus" })).toBe("Minibus");
  });
  it("names it in the confirmation email and never shows the EV Executive price for a Standard job", () => {
    const b = { ref: "EVX-1", customer_name: "Sam", airport: "Manchester Airport", pickup_location: "1 High St", dropoff_address: "Manchester Airport", travel_date: "2099-01-01", travel_time: "09:00", vehicle_class: "standard" };
    expect(getPrice(b)).toBeNull();
    expect(getPrice({ ...b, quoted_price: 61 })).toBe(61);
    expect(getPrice({ ...b, vehicle_class: null })).toBe(90);
    expect(bookingConfirmed({ ...b, quoted_price: 61 }).text).toMatch(/Standard/);
    expect(bookingConfirmed({ ...b, vehicle_class: null }).text).not.toMatch(/Vehicle/);
  });
});
