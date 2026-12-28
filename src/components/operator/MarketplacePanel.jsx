"use client";

import { useId, useState } from "react";
import { Loader2, Megaphone } from "lucide-react";
import { fareHint, inMarketplace, offerBlock, parsePay, payText } from "@/lib/operator/marketplace";
import { fmtDateTime } from "@/lib/dates";

const NOTE_MAX = 300;
export const PAY_NEEDED = "Enter what the driver will be paid, like 55 or 55.50.";
const input = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-[#0F1B33]";
const plain = "flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60";
const gold = "flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 text-sm font-semibold text-[#0F1B33] transition hover:bg-amber-400 disabled:opacity-60";

export function PayField({ label = "Driver's Pay (£)", value, onChange, hint, error }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-slate-600">{label}</label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" autoComplete="off" placeholder="0.00" className={`${input} h-11`} />
      {hint && <p className="mt-1 text-xs text-slate-600">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function NoteField({ value, onChange }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-slate-600">Note for Drivers (optional)</label>
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} maxLength={NOTE_MAX} rows={2} placeholder="Such as: child seat needed" className={`${input} py-2`} />
      <p className="mt-1 text-xs text-slate-600">
        Every suitable driver is offered the job, and the first to accept gets it. They can&apos;t see the customer&apos;s name, phone or full address until then, so keep those out of the note.
      </p>
    </div>
  );
}

// The marketplace side of the driver switch, for a job with no driver: send it,
// see where it stands, change the pay or take it back.
export default function MarketplacePanel({ booking, onOffer, onWithdraw }) {
  const { offer } = booking;
  const offered = inMarketplace(booking);
  const [editing, setEditing] = useState(false);
  const [pay, setPay] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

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

  if (offered && !editing) {
    const reached = offer.notified == null ? "Sending notifications…" : offer.notified === 0 ? "No phones were notified. Drivers still see it in their app." : `${offer.notified} phone${offer.notified === 1 ? "" : "s"} notified.`;
    const change = () => { setPay(String(offer.driverPay)); setNote(offer.note); setError(null); setEditing(true); };
    return (
      <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-teal-900"><Megaphone className="h-4 w-4" /> In the Marketplace at {payText(offer.driverPay)}</p>
        <p className="mt-1 text-xs text-teal-900">Sent {fmtDateTime(offer.offeredAt)}. {reached} It stays until a driver accepts, or you choose one yourself.</p>
        {offer.note && <p className="mt-1 text-xs text-teal-900">Note: {offer.note}</p>}
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => run(async () => { await onWithdraw(); setPay(""); setNote(""); })} disabled={busy} className={plain}>Take Back</button>
          <button type="button" onClick={change} disabled={busy} className={plain}>Change Pay</button>
        </div>
      </div>
    );
  }

  const blocked = offerBlock(booking);
  if (blocked) return <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{blocked}</p>;

  const amount = parsePay(pay);
  const send = (e) => {
    e.preventDefault();
    if (amount == null) { setError(PAY_NEEDED); return; }
    run(() => onOffer(amount, note.trim()));
  };
  return (
    <form onSubmit={send} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <PayField value={pay} onChange={setPay} hint={fareHint(booking, amount)} />
      <NoteField value={note} onChange={setNote} />
      {booking.returnJourney && <p className="text-xs text-slate-600">This sends the outbound journey only. Send the return from its own booking.</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        {editing && <button type="button" onClick={() => setEditing(false)} disabled={busy} className={plain}>Cancel</button>}
        <button type="submit" disabled={busy} className={gold}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{editing ? "Save and Send Again" : "Send to Drivers"}</button>
      </div>
    </form>
  );
}
