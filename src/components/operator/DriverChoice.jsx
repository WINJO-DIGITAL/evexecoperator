"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Car, Check, ChevronDown, Loader2, X } from "lucide-react";
import MarketplacePanel from "./MarketplacePanel";
import { useDaysOff } from "@/hooks/operator/useDaysOff";
import { fitNote } from "@/lib/operator/vehicleClass";
import { awaitingReply } from "@/lib/operator/bookingBuckets";
import { inMarketplace, pastOffering, payText } from "@/lib/operator/marketplace";

// Who does a job: one switch, "Choose a Driver" or "Send to Marketplace", used
// by the booking drawer, the bookings list, Today and the New Booking form, so
// it looks and works the same everywhere.

const MODES = [
  { key: "driver", label: "Choose a Driver" },
  { key: "marketplace", label: "Send to Marketplace" },
];

export function ModeSwitch({ mode, onChange }) {
  return (
    <div role="radiogroup" aria-label="Who does this job" className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
      {MODES.map((m) => (
        <button
          key={m.key}
          type="button"
          role="radio"
          aria-checked={mode === m.key}
          onClick={() => onChange(m.key)}
          className={`min-h-[44px] rounded-xl px-1 text-[13px] font-semibold transition ${mode === m.key ? "bg-white text-[#0F1B33] shadow-sm" : "text-slate-600 hover:text-[#0F1B33]"}`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

function driverDot(status) {
  if (status === "Available") return "bg-emerald-400";
  if (status === "On Trip") return "bg-amber-400";
  return "bg-slate-600";
}

function DriverOptions({ booking, drivers, daysOff, busy, onPick }) {
  if (drivers.length === 0) return <p className="px-4 py-3 text-sm text-slate-600">No drivers yet. Add one in Drivers.</p>;
  return drivers.map((d) => {
    const current = d.id === booking.driverId;
    const notes = [daysOff.has(d.id) ? "Not available that day" : null, fitNote(booking, d)].filter(Boolean);
    return (
      <button
        key={d.id}
        type="button"
        role="option"
        aria-selected={current}
        disabled={busy}
        onClick={() => onPick(d.id)}
        className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm transition hover:bg-slate-100 disabled:opacity-60 ${current ? "bg-amber-50 text-amber-800" : "text-slate-700"}`}
      >
        <span className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${driverDot(d.status)}`} />
        <span className="min-w-0 flex-1 text-left font-medium">
          {d.name}
          {d.kind === "partner" && <span className="ml-1.5 rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">Partner</span>}
          {notes.map((n) => <span key={n} className="mt-0.5 block text-xs font-normal text-amber-800">{n}</span>)}
        </span>
        <span className="max-w-[40%] truncate text-xs text-slate-600">{d.vehicle && d.vehicle !== "—" ? d.vehicle : d.status}</span>
        {current && <Check className="h-4 w-4 flex-shrink-0" />}
      </button>
    );
  });
}

// The drawer's version: closed, it is one line showing who has the job.
function DriverDropdown({ booking, drivers, daysOff, busy, onPick }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = drivers.find((d) => d.id === booking.driverId);
  const note = fitNote(booking, current);

  useEffect(() => {
    const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", h);
    return () => document.removeEventListener("pointerdown", h);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        disabled={busy}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex min-h-[48px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition disabled:opacity-60 ${
          booking.driverId ? "border-slate-200 bg-slate-50 text-[#0F1B33] hover:border-amber-300" : "border-dashed border-amber-400 bg-amber-50/50 text-amber-800 hover:bg-amber-50"
        }`}
      >
        {busy ? (
          <><Loader2 className="h-4 w-4 animate-spin text-[#A07D32]" /><span className="flex-1 text-left text-slate-600">Saving…</span></>
        ) : booking.driverId ? (
          <>
            <span className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${driverDot(current?.status)}`} />
            <span className="flex-1 text-left font-medium">{current?.name ?? booking.driver}</span>
            <span className="text-xs text-slate-600">{current?.vehicle}</span>
          </>
        ) : (
          <><Car className="h-4 w-4 flex-shrink-0" /><span className="flex-1 text-left font-medium">Pick a Driver…</span></>
        )}
        <ChevronDown className="h-4 w-4 flex-shrink-0 text-[#A07D32]" />
      </button>
      {note && !busy && <p className="mt-1.5 px-1 text-xs text-amber-800">Check the vehicle: {note}.</p>}
      {open && !busy && (
        <div role="listbox" aria-label="Drivers" className="absolute left-0 right-0 top-full z-[60] mt-1 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-2xl">
          <DriverOptions booking={booking} drivers={drivers} daysOff={daysOff} onPick={(id) => { setOpen(false); onPick(id); }} />
        </div>
      )}
    </div>
  );
}

// Asks once: the driver loses the job straight away.
function TakeOff({ name, busy, onConfirm }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} disabled={busy} className="mt-2 min-h-[44px] w-full rounded-2xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">
        Take {name} Off This Job
      </button>
    );
  }
  return (
    <div className="mt-2 flex gap-2">
      <button type="button" onClick={() => setAsking(false)} disabled={busy} className="min-h-[44px] flex-1 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">Keep Them On</button>
      <button type="button" onClick={onConfirm} disabled={busy} className="min-h-[44px] flex-1 rounded-2xl bg-red-600 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-60">Yes, Take Off</button>
    </div>
  );
}

/**
 * onAssign(driverId | null), onOffer(pay, note) and onWithdraw() save, and throw
 * when they can't; the reason is shown here. `list` shows every driver at once
 * (the sheet); without it they sit in a dropdown (the drawer). `onDone` runs
 * after a driver is picked or the job is sent.
 */
export default function DriverChoice({ booking, drivers = [], marketplaceReady = false, onAssign, onOffer, onWithdraw, list = false, onDone }) {
  const offered = inMarketplace(booking);
  const [mode, setMode] = useState(offered ? "marketplace" : "driver");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const daysOff = useDaysOff(booking.travelDate);
  // Nothing to send out once a job is under way or finished.
  const switchable = marketplaceReady && !pastOffering(booking);
  const showing = switchable ? mode : "driver";
  const driverName = drivers.find((d) => d.id === booking.driverId)?.name ?? booking.driver;

  const assign = async (driverId) => {
    if (driverId && driverId === booking.driverId) { onDone?.(); return; }
    setBusy(true);
    setError(null);
    try {
      await onAssign(driverId);
      if (driverId) onDone?.();
    } catch (err) {
      setError(err?.message ?? "That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const Drivers = list ? DriverOptions : DriverDropdown;
  const accepted = booking.driverId && booking.offer?.status === "taken" && booking.offer.claimedBy === booking.driverId;

  return (
    <div>
      {switchable && <div className="mb-3"><ModeSwitch mode={mode} onChange={(m) => { setMode(m); setError(null); }} /></div>}

      {/* Above the drivers, so it is seen however long the list is */}
      {error && <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {showing === "driver" ? (
        <>
          {awaitingReply(booking) && <p className="mb-2 px-1 text-xs text-amber-800">You haven&apos;t accepted this booking for the customer yet.</p>}
          {offered && <p className="mb-2 px-1 text-xs text-teal-800">In the marketplace at {payText(booking.offer.driverPay)}. Picking a driver takes it out.</p>}
          <Drivers booking={booking} drivers={drivers} daysOff={daysOff} busy={busy} onPick={assign} />
        </>
      ) : booking.driverId ? (
        <p className="px-1 text-sm text-slate-700">This job is with {driverName}. Take them off it first, then you can send it to the marketplace.</p>
      ) : (
        <MarketplacePanel booking={booking} onOffer={async (pay, note) => { await onOffer(pay, note); onDone?.(); }} onWithdraw={onWithdraw} />
      )}

      {accepted && <p className="mt-2 px-1 text-xs text-teal-800">Accepted in the marketplace. Driver&apos;s pay: {payText(booking.offer.driverPay)}.</p>}
      {booking.driverId && <TakeOff key={booking.driverId} name={driverName} busy={busy} onConfirm={() => assign(null)} />}
    </div>
  );
}

/** The same choice opened from a list: a bottom sheet on phones, a box in the middle on larger screens. */
export function AssignSheet({ booking, onClose, ...choice }) {
  const boxRef = useRef(null);
  // Once, on opening: the list behind refreshes, and that must not take the
  // cursor out of the pay box.
  useEffect(() => { boxRef.current?.focus(); }, []);
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-title"
        className="relative z-10 flex max-h-[88vh] w-full flex-col rounded-t-[28px] bg-white shadow-2xl outline-none sm:max-w-md sm:rounded-3xl"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id="assign-title" className="text-base font-semibold text-[#0F1B33]">Who Does This Job?</h2>
            <p className="mt-0.5 truncate text-sm text-slate-600">{booking.time} · {booking.customer}</p>
            <p className="truncate text-xs text-slate-600">{booking.route}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl border border-slate-200 text-slate-600 transition hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
          <DriverChoice booking={booking} list onDone={onClose} {...choice} />
        </div>
      </div>
    </div>,
    document.body
  );
}
