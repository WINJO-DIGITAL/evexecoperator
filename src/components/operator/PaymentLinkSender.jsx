"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Mail, MessageSquare, Send } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { fmtDateTime } from "@/lib/dates";
import { payLinkBlock, SENT_WORDS } from "@/lib/operator/paymentLink";

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const FIELD = "h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base text-[#0F1B33] outline-none placeholder:text-slate-400 focus:border-amber-500 sm:text-sm";
const ACTION = "inline-flex min-h-[44px] min-w-[108px] flex-shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-black transition hover:bg-amber-400 disabled:opacity-60";

function Way({ icon: Icon, title, detail, below, children }) {
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#8A6A1F]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0F1B33]">{title}</p>
            <p className="break-words text-xs text-slate-600">{detail}</p>
          </div>
        </div>
        {children}
      </div>
      {below}
    </li>
  );
}

/**
 * Sends the customer the link to pay: by email, by text from the office's own
 * phone, or copied. `onSend(method, { email })` resolves to the server's answer
 * and throws with the reason when nothing was sent.
 */
export default function PaymentLinkSender({ booking, onSend }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState("");
  const [last, setLast] = useState(null);

  const block = payLinkBlock({ ...booking, price: booking.priceValue });

  // What was sent before, so the office doesn't chase twice by accident.
  useEffect(() => {
    let live = true;
    if (!booking.dbId || !supabase) return undefined;
    supabase.from("booking_audit_log").select("new_value, created_at")
      .eq("booking_id", booking.dbId).eq("field", "payment_link")
      .order("created_at", { ascending: false }).limit(1)
      .then(({ data }) => { if (live && data?.[0]) setLast({ way: data[0].new_value, at: data[0].created_at }); }, () => {});
    return () => { live = false; };
  }, [booking.dbId]);

  const copy = async (url) => {
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
  };

  const send = async (method, extra) => {
    setBusy(method);
    setError(null);
    setResult(null);
    setCopied(false);
    try {
      const out = await onSend(method, extra);
      setResult(out);
      setLast({ way: { email: "Email", text: "Text", copy: "Copy" }[method], at: out.sentAt });
      if (method === "text" && out.smsHref) window.location.href = out.smsHref;
      if (method === "copy") await copy(out.url);
    } catch (err) {
      setError(err?.message ?? "That didn't work. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const lastLine = last && <p className="mt-2 text-xs text-slate-600">Last payment link: {(SENT_WORDS[last.way] ?? last.way).toLowerCase()}, {fmtDateTime(last.at)}</p>;
  if (block) {
    // Paid and return-leg bookings already say so beside the price.
    if (booking.paymentStatus === "Paid") return null;
    return <p className="mt-3 text-xs text-slate-600"><span className="font-semibold text-slate-700">Payment link:</span> {block}</p>;
  }

  if (!open) {
    return (
      <div className="mt-3">
        <button type="button" onClick={() => setOpen(true)} className={ACTION}>
          <Send className="h-4 w-4" aria-hidden="true" />Send Payment Link
        </button>
        {lastLine}
      </div>
    );
  }

  const spin = <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />;
  return (
    <section aria-label="Send payment link" className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-[#0F1B33]">How do you want to send it?</h3>
          <p className="text-xs text-slate-600">{booking.price}{booking.returnJourney ? ", both journeys" : ""}. The booking marks itself Paid when they pay.</p>
        </div>
        <button type="button" onClick={() => { setOpen(false); setError(null); setResult(null); }} className="-mr-2 min-h-[44px] px-2 text-xs font-semibold text-slate-600 hover:text-[#0F1B33]">Close</button>
      </div>

      {error && <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}
      {result && (
        <div role="status" className="border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {result.method === "email" && <p>Emailed to {result.emailTo}.</p>}
          {result.method === "text" && (
            <p>Now press Send in Messages. <a href={result.smsHref} className="font-semibold underline">Messages didn&apos;t open?</a></p>
          )}
          {result.method === "copy" && (
            <>
              <p>{copied ? "Link copied. Paste it wherever you like." : "Here is the link:"}</p>
              <div className="mt-2 flex gap-2">
                <input readOnly value={result.url} aria-label="Payment link" onFocus={(e) => e.target.select()} className={FIELD} />
                <button type="button" onClick={() => copy(result.url)} className={ACTION}>{copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}{copied ? "Copied" : "Copy"}</button>
              </div>
            </>
          )}
        </div>
      )}

      <ul className="divide-y divide-slate-200">
        {booking.email ? (
          <Way icon={Mail} title="Email" detail={booking.email}>
            <button type="button" disabled={busy !== null} onClick={() => send("email")} className={ACTION}>{busy === "email" && spin}Send Email</button>
          </Way>
        ) : (
          <Way icon={Mail} title="Email" detail="No email on this booking yet. Add one and it's saved." below={(
            <form className="mt-3 flex gap-2" noValidate onSubmit={(e) => {
              e.preventDefault();
              if (!isEmail(email.trim())) { setError("That email address doesn't look right."); return; }
              send("email", { email: email.trim() });
            }}>
              <input type="email" inputMode="email" autoCapitalize="none" autoComplete="off" placeholder="customer@example.com" aria-label="Customer's email address" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
              <button type="submit" disabled={busy !== null || !email.trim()} className={ACTION}>{busy === "email" && spin}Send Email</button>
            </form>
          )} />
        )}
        <Way icon={MessageSquare} title="Text Message" detail={booking.phone ? `${booking.phone}, from your own phone` : "No phone number on this booking."}>
          {booking.phone && <button type="button" disabled={busy !== null} onClick={() => send("text")} className={ACTION}>{busy === "text" && spin}Send Text</button>}
        </Way>
        <Way icon={Copy} title="Copy Link" detail="For WhatsApp or anywhere else.">
          <button type="button" disabled={busy !== null} onClick={() => send("copy")} className={ACTION}>{busy === "copy" && spin}Copy Link</button>
        </Way>
      </ul>
      {last && <div className="border-t border-slate-200 px-4 pb-3">{lastLine}</div>}
    </section>
  );
}
