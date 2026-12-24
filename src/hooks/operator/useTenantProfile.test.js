// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const { reads, answers } = vi.hoisted(() => ({ reads: [], answers: { tenants: () => ({}) } }));
vi.mock("@/lib/supabase", () => {
  const roles = { data: [{ tenant_id: "t1", role: "operator_admin" }], error: null };
  const from = (table) => {
    let columns = "";
    const q = {
      select: (c) => { columns = c; return q; },
      eq: () => (table === "tenant_users" ? Promise.resolve(roles) : q),
      order: () => q, limit: () => q,
      maybeSingle: async () => { reads.push(columns); return answers.tenants(columns); },
    };
    return q;
  };
  return { isConfigured: true, supabase: { from, auth: { getUser: async () => ({ data: { user: { id: "u1", email: "a@b.test" } } }) } } };
});
import { useTenantProfile } from "./useTenantProfile";

const ROW = { id: "t1", name: "EV Exec", pricing: { airports: [] } };
beforeEach(() => { reads.length = 0; });
const load = async () => {
  const { result } = renderHook(() => useTenantProfile());
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result.current;
};

describe("useTenantProfile and the Standard fields", () => {
  it("loads the business as before when the database does not have them yet", async () => {
    answers.tenants = (c) => (c.includes("standard_pricing")
      ? { data: null, status: 400, error: { code: "42703", message: "column tenants.standard_pricing does not exist" } }
      : { data: ROW, status: 200, error: null });
    const r = await load();
    expect(r.error).toBeNull();
    expect(r.tenant).toEqual(ROW);
    expect(r.canEdit).toBe(true);
    expect("standard_pricing" in r.tenant).toBe(false); // which keeps every Standard control hidden
    expect(reads).toHaveLength(2);
  });
  it("reads them in one go once they are there", async () => {
    answers.tenants = () => ({ data: { ...ROW, standard_pricing: null }, status: 200, error: null });
    expect("standard_pricing" in (await load()).tenant).toBe(true);
    expect(reads).toHaveLength(1);
  });
  it("still reports a real failure", async () => {
    answers.tenants = () => ({ data: null, status: 500, error: { code: "XX000", message: "down" } });
    expect((await load()).error).toBe("down");
  });
});
