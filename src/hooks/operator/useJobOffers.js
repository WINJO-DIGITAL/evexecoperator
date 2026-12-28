"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, isConfigured } from "@/lib/supabase";

// Live marketplace offers (a job on offer, or taken by a driver), by booking
// database id. The rules are in the database (evexec: driver_marketplace
// migration); this reads and calls them. `ready` stays false if the
// marketplace isn't in the database yet, and every screen then hides it.

const MAX_OFFERS = 1000;

// Several screens hold their own copy of the offers. Whichever one changes an
// offer tells the rest, and again a few seconds later, when the notifications
// have gone out and the number of phones reached is known.
const CHANGED = "job-offers-changed";
const NOTIFIED_AFTER_MS = 4000;
const announce = () => {
  const tell = () => window.dispatchEvent(new Event(CHANGED));
  tell();
  setTimeout(tell, NOTIFIED_AFTER_MS);
};

const shapedOffer = (r) => ({
  id: r.id, status: r.status, driverPay: Number(r.driver_pay), note: r.note ?? "", offeredAt: r.offered_at, claimedBy: r.claimed_by, notified: r.notified,
});

/** The database's own refusals are written for the office; anything else stays plain. */
const officeError = (err) =>
  new Error(["22023", "42501"].includes(err?.code) ? err.message : "That didn't go through. Check your connection and try again.");

export function useJobOffers(bookings) {
  const [offers, setOffers] = useState({});
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    if (!isConfigured) return;
    const { data, error } = await supabase
      .from("job_offers")
      .select("id, booking_id, status, driver_pay, note, offered_at, claimed_by, notified")
      .in("status", ["open", "taken"])
      .order("offered_at", { ascending: false })
      .limit(MAX_OFFERS);
    if (error) return;
    setOffers(Object.fromEntries(data.map((r) => [r.booking_id, shapedOffer(r)])));
    setReady(true);
  }, []);

  // Bookings reload on every change and once a minute; offers follow them.
  useEffect(() => { load(); }, [load, bookings]);
  useEffect(() => {
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [load]);

  /** Puts a job in the marketplace, or changes the pay and note of one there. Returns how many drivers it suits. */
  const offerJob = useCallback(async (bookingDbId, driverPay, note) => {
    const { data, error } = await supabase.rpc("offer_job", { p_booking_id: bookingDbId, p_driver_pay: driverPay, p_note: note || null });
    if (error) throw officeError(error);
    await load();
    announce();
    return data?.drivers ?? 0;
  }, [load]);

  /**
   * Sends a booking that was just made (and its return, when that has a pay
   * too). The booking already exists, so nothing here throws: `problem` says
   * what was not sent.
   */
  const offerCreated = useCallback(async ({ ref, returnRef }, { pay, note, returnPay }) => {
    let drivers = null;
    try {
      const { data, error } = await supabase.from("bookings").select("id, ref").in("ref", [ref, returnRef].filter(Boolean));
      if (error) throw officeError(error);
      const idOf = (r) => data.find((b) => b.ref === r)?.id;
      drivers = await offerJob(idOf(ref), pay, note);
      if (returnRef && returnPay) await offerJob(idOf(returnRef), returnPay, note);
      return { drivers, problem: null };
    } catch (err) {
      return { drivers, problem: `${drivers == null ? "It" : "The return"} was not sent to the marketplace. ${err.message}` };
    }
  }, [offerJob]);

  /** Takes a job back. False when a driver accepted it first. */
  const withdrawOffer = useCallback(async (bookingDbId) => {
    const { data, error } = await supabase.rpc("withdraw_job_offer", { p_booking_id: bookingDbId });
    if (error) throw officeError(error);
    await load();
    announce();
    return data === true;
  }, [load]);

  const withOffers = useMemo(
    () => (Object.keys(offers).length === 0 ? bookings : bookings.map((b) => (offers[b.dbId] ? { ...b, offer: offers[b.dbId] } : b))),
    [bookings, offers],
  );

  return { bookings: withOffers, marketplaceReady: ready, offerJob, offerCreated, withdrawOffer };
}
