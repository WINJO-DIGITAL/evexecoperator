import { greetingName } from "@/lib/greetingName";
import { paymentLink } from "@/lib/email/content.js";
import { brandFor } from "@/lib/email/brand.js";
import { when } from "@/lib/email/template.js";
import { loadBrand } from "@/lib/server/brands";
import { adminClient, isEmail, json, sendEmail, userFromToken } from "@/lib/server/staff";
import { stripeOwnerTenant } from "@/lib/server/stripeOwner";
import { LINK_METHOD, payLinkBlock, payLinkText } from "@/lib/operator/paymentLink";
import { smsHref } from "@/lib/operator/textTasks";

// Sends a customer the link to pay for their booking, the way the office chose:
//   email  Resend, in the shared email design (an address typed on the spot is
//          saved on the booking once the email has been accepted)
//   text   returns an sms: link with the message written; the office presses
//          Send on its own phone. No Twilio.
//   copy   returns the link to paste anywhere
//
// The link is the booking page on the business's website, the same one as in the
// Booking Confirmed email. The website takes the card payment and marks the
// booking Paid, so this app needs no Stripe key. (Until 28/12/2026 this route made
// its own Stripe checkout with a second copy of the key, which was failing, and
// those links stopped working after 24 hours.)
//
// Env: SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_URL, RESEND_API_KEY.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const METHODS = { email: "Email", text: "Text", copy: "Copy" } as const;
type Method = keyof typeof METHODS;

export async function POST(req: Request) {
  const admin = adminClient();
  if (!admin) return json({ error: "Payment links aren't set up yet (SUPABASE_SERVICE_ROLE_KEY is missing in Vercel)." }, 503);

  // Signed in isn't enough (website customers have logins on this project): the
  // caller must be staff, and staff of the business that owns the booking.
  const h = req.headers.get("authorization") ?? "";
  const token = h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
  const user = token ? await userFromToken(admin, token) : null;
  if (!user) return json({ error: "Not authorised." }, 401);
  const { data: roles } = await admin
    .from("tenant_users")
    .select("tenant_id, role")
    .eq("user_id", user.id)
    .in("role", ["super_admin", "operator_admin", "dispatcher"]);
  const isSuper = (roles ?? []).some((r) => r.role === "super_admin");
  const staffTenants = new Set((roles ?? []).map((r) => r.tenant_id).filter(Boolean));
  if (!isSuper && staffTenants.size === 0) return json({ error: "Not authorised." }, 403);

  const body = (await req.json().catch(() => ({}))) as { ref?: unknown; method?: unknown; email?: unknown };
  const ref = typeof body.ref === "string" ? body.ref.trim() : "";
  if (!ref) return json({ error: "Missing booking ref." }, 400);
  if (typeof body.method !== "string" || !Object.hasOwn(METHODS, body.method)) {
    return json({ error: "Choose email, text or copy link. If you don't see those choices, refresh the app." }, 400);
  }
  const method = body.method as Method;

  const { data: b, error: readErr } = await admin.from("bookings").select("*").eq("ref", ref).single();
  if (readErr || !b || (!isSuper && !staffTenants.has(b.tenant_id))) return json({ error: "Booking not found." }, 404);

  const amount = Number(b.quoted_price ?? 0);
  const block = payLinkBlock({
    status: b.status, source: b.source, operatorResponse: b.operator_response,
    paymentStatus: b.payment_status, price: amount, notes: b.notes,
  });
  if (block) return json({ error: block }, 422);

  // The website only takes a card payment into the business's own Stripe account
  // (evexec lib/stripeAccount.js), so don't send a link that would be refused there.
  await loadBrand(admin, b.tenant_id);
  const brand = brandFor(b.tenant_id);
  if (b.tenant_id && b.tenant_id !== stripeOwnerTenant()) {
    const { data: t } = await admin.from("tenants").select("stripe_connect_account_id, stripe_connect_charges_enabled").eq("id", b.tenant_id).maybeSingle();
    if (!t?.stripe_connect_account_id || t.stripe_connect_charges_enabled !== true) {
      return json({ error: `${brand.name || "This business"} cannot take card payments online yet. Ask the customer to pay by cash or bank transfer.` }, 422);
    }
  }
  const site = String(brand.site || "").replace(/\/+$/, "");
  if (!/^https:\/\//.test(site)) return json({ error: "Set this business's website address before sending payment links." }, 422);
  const url = `${site}/booking?id=${encodeURIComponent(b.id)}`;

  const phone = String(b.customer_phone ?? "").trim();
  const saved = String(b.customer_email ?? "").trim();
  const typed = typeof body.email === "string" ? body.email.trim() : "";
  const email = typed || saved;
  if (method === "email" && !isEmail(email)) return json({ error: email ? "That email address doesn't look right." : "Add the customer's email address first." }, 422);
  if (method === "text" && !phone) return json({ error: "This booking has no phone number." }, 422);

  // Saved before anything is sent: the method is what lets the booking page take a
  // payment for a finished or invoiced job, so the link works the moment it arrives.
  const { data: updated, error: saveErr } = await admin.from("bookings")
    .update({ payment_method: LINK_METHOD }).eq("id", b.id).select("id");
  if (saveErr || !updated?.length) return json({ error: "Couldn't save this booking, so nothing was sent. Try again." }, 500);

  if (method === "email") {
    try {
      await sendEmail(email, paymentLink({ ...b, customer_email: email }, { url, amount }), b.tenant_id);
    } catch (e) {
      console.error("Payment link email failed:", (e as Error)?.message);
      // Nothing was sent, so put the payment method back.
      await admin.from("bookings").update({ payment_method: b.payment_method ?? null }).eq("id", b.id);
      const why = ((e as Error)?.message || "the email service refused it").replace(/[.\s]+$/, "");
      return json({ error: `The email didn't go: ${why}. You can still send it by text or copy the link.` }, 502);
    }
    if (email !== saved) {
      const { error: emailErr } = await admin.from("bookings").update({ customer_email: email }).eq("id", b.id);
      if (emailErr) console.error("Customer email not saved:", emailErr.message);
    }
  }

  // Shown under the button and in Settings → Activity log. Never blocks the send.
  const sentAt = new Date().toISOString();
  const { error: logErr } = await admin.from("booking_audit_log").insert({
    booking_id: b.id, booking_ref: b.ref, field: "payment_link", old_value: null, new_value: METHODS[method], changed_by_email: user.email ?? null,
  });
  if (logErr) console.error("Payment link not logged:", logErr.message);

  const text = payLinkText({
    first: greetingName(b.customer_name),
    amount: `£${Number.isInteger(amount) ? amount : amount.toFixed(2)}`,
    url, when: when(b.travel_date, b.travel_time), done: b.status === "Completed", ref: b.ref, brand,
  });
  return json({ ok: true, method, url, sentAt, emailTo: method === "email" ? email : null, smsHref: method === "text" ? smsHref(phone, text) : null });
}
