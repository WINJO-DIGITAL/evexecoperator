"use client";

import { useState } from "react";
import { Loader2, Megaphone } from "lucide-react";
import { canOffer, inMarketplace, parsePay, payText } from "@/lib/operator/marketplace";
import { fmtDateTime } from "@/lib/dates";

const NOTE_MAX = 300;
const plain = "flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60";
const gold = "flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 text-sm font-semibold text-[#0F1B33] transition hover:bg-amber-400 disabled:opacity-60";

// Under the driver picker in the booking drawer: offer the job to drivers, see
// where it stands, change the pay or take it back. Choosing a driver above
// always overrides the marketplace.
export default function MarketplacePanel({ booking, onOffer, onWithdraw }) {
  const { offer } = booking;
  const [editing, setEditing] = useState(false);
  const [pay, setPay] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (booking.driverId) {
    return offer?.status === "taken" && offer.claimedBy === booking.driverId
      ? <p className="mt-2 px-1 text-xs text-teal-800">Accepted in the marketplace. Driver&apos;s pay: {payText(offer.driverPay)}.</p>
      : null;
  }
  if (!canOffer(booking)) return null;

  const start = () => {
    setPay(offer ? String(offer.driverPay) : "");
    setNote(offer?.note ?? "");
    setError(null);
    setEditing(true);
  };
  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const send = (e) => {
    e.preventDefault();
    const amount = parsePay(pay);
    if (amount == null) { setError("Enter what the driver will be paid, like 55 or 55.50."); return; }
    run(() => onOffer(amount, note.trim()));
  };

  if (editing) {
    return (
      <form onSubmit={send} className="mt-3 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div>
          <label htmlFor="mkt-pay" className="text-xs font-medium text-slate-600">Driver&apos;s Pay (£)</label>
          <input id="mkt-pay" value={pay} onChange={(e) => setPay(e.target.value)} inputMode="decimal" autoFocus placeholder="0.00" className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-[#0F1B33]" />
        </div>
        <div>
          <label htmlFor="mkt-note" className="text-xs font-medium text-slate-600">Note for Drivers (optional)</label>
          <textarea id="mkt-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} rows={2} placeholder="Such as: child seat needed" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-[#0F1B33]" />
        </div>
        <p className="text-xs text-slate-600">
          Drivers see the date, time, areas, passengers, suitcases, vehicle, pay and this note, and any cash to collect. They see the customer&apos;s name, phone and full address only after they accept, so keep those out of the note.
          {booking.returnJourney && " This offers the outbound journey only: offer the return from its own booking."}
        </p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => setEditing(false)} disabled={busy} className={plain}>Cancel</button>
          <button type="submit" disabled={busy} className={gold}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{inMarketplace(booking) ? "Save and Send Again" : "Send to Drivers"}</button>
        </div>
      </form>
    );
  }

  if (!inMarketplace(booking)) {
    return (
      <button type="button" onClick={start} className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 text-sm font-semibold text-[#0F1B33] transition hover:bg-slate-50">
        <Megaphone className="h-4 w-4 text-[#A07D32]" /> Send to Marketplace
      </button>
    );
  }

  const reached = offer.notified == null ? "Sending notifications…" : offer.notified === 0 ? "No phones were notified. Drivers still see it in their app." : `${offer.notified} phone${offer.notified === 1 ? "" : "s"} notified.`;
  return (
    <div className="mt-3 rounded-2xl border border-teal-200 bg-teal-50 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-teal-900"><Megaphone className="h-4 w-4" /> In the Marketplace at {payText(offer.driverPay)}</p>
      <p className="mt-1 text-xs text-teal-900">Sent {fmtDateTime(offer.offeredAt)}. {reached} It stays until a driver accepts, or you choose a driver above.</p>
      {offer.note && <p className="mt-1 text-xs text-teal-900">Note: {offer.note}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => run(onWithdraw)} disabled={busy} className={`${plain} bg-white`}>Take Back</button>
        <button type="button" onClick={start} disabled={busy} className={`${plain} bg-white`}>Change Pay</button>
      </div>
    </div>
  );
}
