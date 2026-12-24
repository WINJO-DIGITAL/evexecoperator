// The two vehicle classes: EV Executive (the electric cars) and Standard (a
// comfortable car at a lower price). Standard's sizes and prices are in
// tenants.standard_pricing (Settings → Prices); the website reads the same row
// with the same rules (evexec/lib/pricing.js): keep the two in step.
//
// Driver matching here only compares class, seats and suitcases, and only
// advises. Licences, insurance and permissions are the operator's own to check;
// nothing in this app checks them, and nothing here should suggest it does.

export const CLASS_LABELS = { executive: "EV Executive", standard: "Standard" };
export const classLabel = (c) => CLASS_LABELS[c] ?? null;

/** What to show as a booking's vehicle. bookings.vehicle_type says "Standard" on every old row, electric jobs included, so that value is ignored. */
export function vehicleLabel(row) {
  if (classLabel(row?.vehicle_class)) return classLabel(row.vehicle_class);
  const old = String(row?.vehicle_type ?? "").trim();
  return old && old.toLowerCase() !== "standard" ? old : null;
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** tenants.standard_pricing as stored → { enabled, car, large, airports }; null when nothing has been set up. */
export function standardFromTenant(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.airports)) return null;
  const size = (v) => (num(v?.passengers) >= 1 && num(v?.bags) != null ? { passengers: v.passengers, bags: v.bags } : null);
  const fare = (v) => (num(v) > 0 ? v : null);
  const car = size(raw.car);
  const large = size(raw.large);
  return {
    enabled: raw.enabled === true && Boolean(car), car, large,
    airports: raw.airports.map((a) => ({
      name: String(a?.name ?? "").trim(),
      oneWay: fare(a?.one_way), ret: fare(a?.return_fare),
      largeOneWay: large ? fare(a?.large_one_way) : null, largeRet: large ? fare(a?.large_return_fare) : null,
    })).filter((a) => a.name),
  };
}

/** The shape update_tenant_standard_pricing expects. */
export function standardForSave(s) {
  return {
    enabled: s.enabled,
    ...(s.car ? { car: s.car } : {}),
    ...(s.large ? { large: s.large } : {}),
    airports: s.airports.map((a) => ({
      name: a.name,
      ...(a.oneWay != null ? { one_way: a.oneWay } : {}),
      ...(a.ret != null ? { return_fare: a.ret } : {}),
      ...(s.large && a.largeOneWay != null ? { large_one_way: a.largeOneWay } : {}),
      ...(s.large && a.largeRet != null ? { large_return_fare: a.largeRet } : {}),
    })),
  };
}

/** What's wrong before saving (same rules as the database), or null. */
export function standardProblem(s) {
  const badSize = (v) => !Number.isInteger(v.passengers) || v.passengers < 1 || v.passengers > 16 || !Number.isInteger(v.bags) || v.bags < 0 || v.bags > 30;
  if (s.car && badSize(s.car)) return "The Standard car needs 1 to 16 passengers and 0 to 30 suitcases.";
  if (s.large && badSize(s.large)) return "The larger vehicle needs 1 to 16 passengers and 0 to 30 suitcases.";
  if (s.car && s.large && s.large.passengers <= s.car.passengers) return "The larger vehicle must seat more than the Standard car.";
  for (const a of s.airports) {
    for (const [v, max] of [[a.oneWay, 10000], [a.ret, 20000], [a.largeOneWay, 10000], [a.largeRet, 20000]]) {
      if (v != null && !(v > 0 && v <= max)) return `Check the prices for ${a.name}: up to £10,000 one way and £20,000 return.`;
    }
  }
  if (s.enabled && !s.car) return "Enter how many passengers and suitcases the Standard car takes before switching it on.";
  if (s.enabled && !s.airports.some((a) => a.oneWay != null || a.ret != null)) return "Enter at least one Standard price before switching it on.";
  return null;
}

/** Suitcases from "2", "2 bags" or "3 pieces"; 0 when not said. */
export const bagCount = (v) => parseInt(String(v ?? "").match(/\d+/)?.[0] ?? "0", 10);

/** Standard's fixed price for a trip naming a listed place, or null when the office has to price it. */
export function standardTripPrice(locations, isReturn, passengers, luggage, standard) {
  if (!standard?.car) return null;
  const pax = Math.max(1, parseInt(passengers, 10) || 1);
  const bags = bagCount(luggage);
  const fits = (s) => Boolean(s) && pax <= s.passengers && bags <= s.bags;
  const large = !fits(standard.car);
  if (large && !fits(standard.large)) return null;
  for (const loc of locations) {
    const text = String(loc ?? "").toLowerCase();
    const row = text && standard.airports.find((a) => {
      const base = a.name.toLowerCase().replace(/\s+airport\b/, "").trim();
      return base && text.includes(base);
    });
    if (row) return large ? (isReturn ? row.largeRet : row.largeOneWay) : (isReturn ? row.ret : row.oneWay);
  }
  return null;
}

/**
 * Why a driver's vehicle may not suit a booking: a short note, or null. Only
 * what has been entered is compared, so a driver with no vehicle details never
 * gets a note. Advice only: assigning is never blocked.
 */
export function fitNote(booking, driver) {
  if (!booking || !driver) return null;
  const out = [];
  // The other way round is an upgrade: an electric car suits a Standard job.
  if (booking.vehicleClass === "executive" && driver.vehicleClass === "standard") out.push("Standard car, job is EV Executive");
  const pax = Number(booking.passengers) || 0;
  if (driver.seats != null && pax > driver.seats) out.push(`seats ${driver.seats}, job has ${pax}`);
  const bags = bagCount(booking.luggage);
  if (driver.bags != null && bags > driver.bags) out.push(`takes ${driver.bags} suitcase${driver.bags === 1 ? "" : "s"}, job has ${bags}`);
  if (!out.length) return null;
  const s = out.join("; ");
  return s[0].toUpperCase() + s.slice(1);
}
