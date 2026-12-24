"use client";

import React, { useState } from "react";
import { standardForSave, standardFromTenant, standardProblem } from "@/lib/operator/vehicleClass";

// Settings → Prices → Standard: the lower-priced vehicle choice beside EV
// Executive. Its destinations are the same list as the EV Executive prices, so
// there is one place to add an airport. A blank price means "not available".

const text = (v) => (v == null ? "" : String(v));
const amount = (v) => (String(v).trim() === "" ? null : Number(v));

function toForm(stored, airports) {
  const s = standardFromTenant(stored);
  const saved = new Map((s?.airports ?? []).map((a) => [a.name.toLowerCase(), a]));
  return {
    enabled: Boolean(s?.enabled),
    carPax: text(s?.car?.passengers), carBags: text(s?.car?.bags),
    hasLarge: Boolean(s?.large), largePax: text(s?.large?.passengers), largeBags: text(s?.large?.bags),
    rows: airports.map((a) => {
      const p = saved.get(a.name.toLowerCase());
      return { name: a.name, oneWay: text(p?.oneWay), ret: text(p?.ret), largeOneWay: text(p?.largeOneWay), largeRet: text(p?.largeRet) };
    }),
  };
}

function fromForm(f) {
  const size = (pax, bags) => (pax === "" && bags === "" ? null : { passengers: pax === "" ? NaN : Number(pax), bags: bags === "" ? NaN : Number(bags) });
  return {
    enabled: f.enabled,
    car: size(f.carPax, f.carBags),
    large: f.hasLarge ? size(f.largePax, f.largeBags) ?? { passengers: NaN, bags: NaN } : null,
    airports: f.rows.map((r) => ({
      name: r.name, oneWay: amount(r.oneWay), ret: amount(r.ret),
      largeOneWay: f.hasLarge ? amount(r.largeOneWay) : null, largeRet: f.hasLarge ? amount(r.largeRet) : null,
    })),
  };
}

function Cell({ label, value, onChange, disabled, money = false }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-slate-500">{label}</span>
      <span className="flex items-center rounded-xl border border-slate-200 bg-white focus-within:border-amber-400 has-[:disabled]:bg-slate-50">
        {money && <span className="pl-3 text-sm text-slate-400">£</span>}
        <input
          type="number" inputMode={money ? "decimal" : "numeric"} min="0" step={money ? "0.01" : "1"}
          aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
          className="w-full min-w-0 bg-transparent px-3 py-2.5 text-right text-sm text-[#0F1B33] outline-none disabled:text-slate-600"
        />
      </span>
    </label>
  );
}

const TICK = "h-5 w-5 flex-shrink-0 accent-amber-500";

export default function StandardPrices({ stored, airports, canEdit, onSave, toast }) {
  // A destination added or removed above starts the list again from what is saved.
  const key = airports.map((a) => a.name).join("|");
  const [state, setState] = useState(() => ({ key, form: toForm(stored, airports) }));
  if (state.key !== key) setState({ key, form: toForm(stored, airports) });
  const form = state.form;
  const [busy, setBusy] = useState(false);
  const off = !canEdit || busy;
  const patch = (p) => setState((s) => ({ ...s, form: { ...s.form, ...p } }));
  const set = (k) => (v) => patch({ [k]: v });
  const setRow = (name, k) => (v) => patch({ rows: form.rows.map((r) => (r.name === name ? { ...r, [k]: v } : r)) });

  const save = async () => {
    const next = fromForm(form);
    const problem = standardProblem(next);
    if (problem) { toast({ message: problem, type: "error" }); return; }
    setBusy(true);
    try {
      const saved = await onSave(standardForSave(next));
      setState({ key, form: toForm(saved, airports) });
      toast({ message: next.enabled ? "Standard saved. Customers can choose it now." : "Standard saved. It is switched off, so customers do not see it.", type: "success" });
    } catch (e) {
      toast({ message: e?.message || "Could not save Standard prices", type: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Standard" className="mt-10 space-y-5 border-t border-slate-200 pt-8">
      <div>
        <h3 className="text-lg font-semibold text-[#0F1B33]">Standard</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          A second, lower-priced choice in your booking form, beside EV Executive (the prices above). Enter your own
          prices: nothing is worked out for you. Leave a price blank where Standard is not available and customers are
          offered EV Executive instead. Extra stops cost the same as above.
        </p>
      </div>

      <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
        <input type="checkbox" className={TICK} checked={form.enabled} disabled={off} onChange={(e) => set("enabled")(e.target.checked)} />
        <span className="text-sm text-[#0F1B33]"><span className="font-medium">Offer Standard to customers</span>
          <span className="mt-0.5 block text-xs text-slate-500">Switch it off at any time, for example when no Standard car is free. Bookings already made are kept.</span></span>
      </label>

      <div>
        <p className="mb-2 text-sm font-medium text-[#0F1B33]">What each vehicle takes</p>
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Cell label="Standard car: passengers" value={form.carPax} onChange={set("carPax")} disabled={off} />
          <Cell label="Standard car: suitcases" value={form.carBags} onChange={set("carBags")} disabled={off} />
        </div>
        <label className="mt-3 flex items-center gap-3 text-sm text-[#0F1B33]">
          <input type="checkbox" className={TICK} checked={form.hasLarge} disabled={off} onChange={(e) => set("hasLarge")(e.target.checked)} />
          I also have a larger vehicle (MPV or bigger), with its own prices
        </label>
        {form.hasLarge && (
          <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
            <Cell label="Larger vehicle: passengers" value={form.largePax} onChange={set("largePax")} disabled={off} />
            <Cell label="Larger vehicle: suitcases" value={form.largeBags} onChange={set("largeBags")} disabled={off} />
          </div>
        )}
      </div>

      <ul className="space-y-3">
        {form.rows.map((r) => (
          <li key={r.name} role="group" aria-label={`Standard prices: ${r.name}`} className="rounded-2xl border border-slate-200 p-3">
            <p className="mb-2 text-sm font-medium text-[#0F1B33]">{r.name}</p>
            <div className={`grid grid-cols-2 gap-3 ${form.hasLarge ? "sm:grid-cols-4" : "max-w-md"}`}>
              <Cell money label="One way" value={r.oneWay} onChange={setRow(r.name, "oneWay")} disabled={off} />
              <Cell money label="Return" value={r.ret} onChange={setRow(r.name, "ret")} disabled={off} />
              {form.hasLarge && <>
                <Cell money label="Larger, one way" value={r.largeOneWay} onChange={setRow(r.name, "largeOneWay")} disabled={off} />
                <Cell money label="Larger, return" value={r.largeRet} onChange={setRow(r.name, "largeRet")} disabled={off} />
              </>}
            </div>
          </li>
        ))}
      </ul>

      <p className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        Before you switch it on: you are responsible for making sure every Standard vehicle and driver is licensed,
        insured and permitted for private hire. This app does not check any of these.
      </p>

      {canEdit && (
        <div className="flex justify-end">
          <button type="button" onClick={save} disabled={busy} className="rounded-2xl bg-amber-500 px-6 py-3 text-sm font-semibold text-black transition hover:bg-amber-400 disabled:opacity-50">
            {busy ? "Saving…" : "Save Standard"}
          </button>
        </div>
      )}
    </section>
  );
}
