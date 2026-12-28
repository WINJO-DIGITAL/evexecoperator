// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// A fake database: each table answers from `db`, and writes are recorded.
type Row = Record<string, unknown>;
const db: { roles: Row[]; booking: Row | null; tenants: Row[]; saveFails: boolean; writes: Array<{ table: string; op: string; values: Row }> } =
  { roles: [], booking: null, tenants: [], saveFails: false, writes: [] };
function table(name: string) {
  let op = "select"; let values: Row = {}; let id: unknown;
  const answer = () => {
    if (op !== "select") {
      db.writes.push({ table: name, op, values });
      if (name === "bookings" && db.saveFails) return { data: null, error: { message: "down" } };
      if (name === "bookings") Object.assign(db.booking!, values);
      return { data: [{ id: "b1" }], error: null };
    }
    if (name === "tenant_users") return { data: db.roles, error: null };
    if (name === "tenants") return { data: db.tenants.find((t) => t.id === id) ?? null, error: null };
    return { data: db.booking ? { ...db.booking } : null, error: null };
  };
  const q: Record<string, unknown> = {};
  for (const m of ["select", "in", "limit", "order"]) q[m] = () => q;
  q.eq = (c: string, v: unknown) => { if (c === "id") id = v; return q; };
  q.update = (v: Row) => { op = "update"; values = v; return q; };
  q.insert = (v: Row) => { op = "insert"; values = v; return q; };
  q.single = q.maybeSingle = async () => answer();
  q.then = (res: (v: unknown) => unknown) => res(answer());
  return q;
}
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1", email: "office@example.com" } }, error: null }) }, from: table }),
}));

const EV = "00000000-0000-0000-0000-000000000001";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.RESEND_API_KEY = "re_x";
delete process.env.STRIPE_SECRET_KEY; // the app must not need one

const mails = () => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(([url, o]) => ({ url: String(url), ...JSON.parse((o as RequestInit).body as string) }));
async function send(body: Row, headers: Record<string, string> = { authorization: "Bearer tok" }) {
  const { POST } = await import("./route");
  const res = await POST(new Request("http://x/api/payment-link", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
}
const PAGE = "https://www.evexec.co.uk/booking?id=b1";

beforeEach(() => {
  db.roles = [{ tenant_id: EV, role: "operator_admin" }];
  db.tenants = [{ id: EV, name: "EV Exec", contact_phone: "07721070370", brand: { site_url: "https://www.evexec.co.uk" } }];
  db.booking = {
    id: "b1", ref: "EVX-1", tenant_id: EV, status: "Dispatched", source: "operator", operator_response: "accepted", payment_status: "Unpaid", payment_method: null,
    quoted_price: 80, customer_name: "Test Customer", customer_email: "c@example.com", customer_phone: "07700 900 000", travel_date: "2026-12-29", travel_time: "10:00:00", notes: null,
  };
  db.saveFails = false; db.writes = [];
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
});

describe("payment link: who can send one", () => {
  it("refuses someone who isn't staff, and hides another business's booking", async () => {
    expect((await send({ ref: "EVX-1", method: "copy" }, {})).status).toBe(401);
    db.roles = [];
    expect((await send({ ref: "EVX-1", method: "copy" })).status).toBe(403);
    db.roles = [{ tenant_id: "t2", role: "dispatcher" }];
    expect((await send({ ref: "EVX-1", method: "copy" })).status).toBe(404);
    expect(db.writes).toEqual([]);
  });
});

describe("payment link: the three ways", () => {
  it("email: sends the booking page link, records it, and never calls Stripe", async () => {
    const out = await send({ ref: "EVX-1", method: "email" });
    expect(out).toMatchObject({ status: 200, body: { method: "email", emailTo: "c@example.com", url: PAGE, smsHref: null } });
    expect(mails()).toHaveLength(1);
    expect(mails()[0].url).toBe("https://api.resend.com/emails");
    expect(mails()[0].to).toEqual(["c@example.com"]);
    expect(mails()[0].subject).toContain("£80");
    expect(mails()[0].html).toContain(PAGE);
    expect(db.booking!.payment_method).toBe("Payment link");
    expect(db.writes.find((w) => w.table === "booking_audit_log")!.values).toMatchObject({ field: "payment_link", new_value: "Email", booking_ref: "EVX-1", changed_by_email: "office@example.com" });
  });

  it("text: Messages opens with the price, date and link written; nothing is emailed", async () => {
    const out = await send({ ref: "EVX-1", method: "text" });
    const [to, body] = String(out.body.smsHref).split("?&body=");
    expect(to).toBe("sms:07700900000");
    const text = decodeURIComponent(body);
    expect(text).toContain("Hi Test, you can pay £80 by card for your EV Exec transfer on Tuesday 29/12/2026 at 10:00 here:");
    expect(text).toContain(`\n${PAGE}\n`);
    expect(fetch).not.toHaveBeenCalled();
    expect(db.booking!.payment_method).toBe("Payment link");
  });

  it("copy: returns the link and sends nothing", async () => {
    expect((await send({ ref: "EVX-1", method: "copy" })).body.url).toBe(PAGE);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("an app left open from before the change is told to refresh", async () => {
    const out = await send({ ref: "EVX-1" });
    expect(out.status).toBe(400);
    expect(out.body.error).toMatch(/refresh the app/);
  });
});

describe("payment link: missing details", () => {
  it("an email typed on the spot is saved on the booking and used", async () => {
    db.booking!.customer_email = null;
    expect((await send({ ref: "EVX-1", method: "email", email: " new@example.com " })).body.emailTo).toBe("new@example.com");
    expect(db.booking!.customer_email).toBe("new@example.com");
    expect(mails()[0].to).toEqual(["new@example.com"]);
  });

  it("no email, a bad email or no phone gives a clear reason and changes nothing", async () => {
    db.booking!.customer_email = null; db.booking!.customer_phone = null;
    expect((await send({ ref: "EVX-1", method: "email" })).body.error).toMatch(/Add the customer's email/);
    expect((await send({ ref: "EVX-1", method: "email", email: "nope" })).body.error).toMatch(/doesn't look right/);
    expect((await send({ ref: "EVX-1", method: "text" })).body.error).toMatch(/no phone number/);
    expect(db.writes).toEqual([]);
  });
});

describe("payment link: when something fails", () => {
  it("a refused email says why, puts the payment method back and logs nothing", async () => {
    db.booking!.payment_method = "Cash";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "Domain not verified." }), { status: 403 })));
    const out = await send({ ref: "EVX-1", method: "email" });
    expect(out.status).toBe(502);
    expect(out.body.error).toContain("Domain not verified. You can still send it by text or copy the link.");
    expect(db.booking!.payment_method).toBe("Cash");
    await send({ ref: "EVX-1", method: "email", email: "typo@example.com" });
    expect(db.booking!.customer_email).toBe("c@example.com"); // a refused address is never saved
    expect(db.writes.some((w) => w.table === "booking_audit_log")).toBe(false);
  });

  it("nothing is sent if the booking can't be saved", async () => {
    db.saveFails = true;
    expect((await send({ ref: "EVX-1", method: "email" })).status).toBe(500);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("payment link: which bookings", () => {
  it.each([
    [{ payment_status: "Paid" }, /already paid/],
    [{ notes: "Return leg created automatically from return booking. Outbound ref: EVX-0" }, /paid with its outbound/],
    [{ source: "website", operator_response: null, status: "Unassigned" }, /Accept this booking/],
    [{ status: "Cancelled" }, /cancelled/],
    [{ status: "No Show" }, /no-show/],
    [{ quoted_price: null }, /Add a price/],
  ])("refuses %o with a reason, and changes nothing", async (over, reason) => {
    Object.assign(db.booking!, over);
    const out = await send({ ref: "EVX-1", method: "email" });
    expect(out.status).toBe(422);
    expect(out.body.error).toMatch(reason);
    expect(db.writes).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a completed or invoiced job can still be chased", async () => {
    Object.assign(db.booking!, { status: "Completed", payment_status: "Invoiced" });
    expect((await send({ ref: "EVX-1", method: "text" })).status).toBe(200);
  });

  it("another business only once its own Stripe account can take cards, and with its own website", async () => {
    db.roles = [{ tenant_id: "t2", role: "operator_admin" }];
    db.booking!.tenant_id = "t2";
    db.tenants = [{ id: "t2", name: "Other Cars", brand: { site_url: "https://other.example" }, stripe_connect_account_id: "acct_1", stripe_connect_charges_enabled: false }];
    expect((await send({ ref: "EVX-1", method: "copy" })).body.error).toMatch(/cannot take card payments online yet/);
    db.tenants[0].stripe_connect_charges_enabled = true;
    expect((await send({ ref: "EVX-1", method: "copy" })).body.url).toBe("https://other.example/booking?id=b1");
  });
});
