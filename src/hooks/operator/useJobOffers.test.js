// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

const { answer, rpc } = vi.hoisted(() => ({ answer: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => {
  const chain = { select: () => chain, in: () => chain, order: () => chain, limit: () => answer() };
  return { isConfigured: true, supabase: { from: () => chain, rpc } };
});

import { useJobOffers } from "./useJobOffers";

const bookings = [{ id: "EVX-1", dbId: "b1" }, { id: "EVX-2", dbId: "b2" }];
const row = { id: "o1", booking_id: "b1", status: "open", driver_pay: "55.50", note: null, offered_at: "2026-12-27T10:00:00Z", claimed_by: null, notified: 2 };

beforeEach(() => {
  answer.mockReset().mockResolvedValue({ data: [row], error: null });
  rpc.mockReset();
});

describe("useJobOffers", () => {
  it("adds each offer to its booking and leaves the others alone", async () => {
    const { result } = renderHook(() => useJobOffers(bookings));
    await waitFor(() => expect(result.current.marketplaceReady).toBe(true));
    expect(result.current.bookings[0].offer).toMatchObject({ status: "open", driverPay: 55.5, note: "", notified: 2 });
    expect(result.current.bookings[1]).toBe(bookings[1]);
  });

  it("stays hidden, and bookings still load, when the database has no marketplace", async () => {
    answer.mockResolvedValue({ data: null, error: { code: "PGRST205", message: "no table" } });
    const { result } = renderHook(() => useJobOffers(bookings));
    await act(async () => {});
    expect(result.current.marketplaceReady).toBe(false);
    expect(result.current.bookings).toBe(bookings);
  });

  it("offers a job and says how many drivers it suits", async () => {
    rpc.mockResolvedValue({ data: { offer_id: "o1", drivers: 3 }, error: null });
    const { result } = renderHook(() => useJobOffers(bookings));
    let count;
    await act(async () => { count = await result.current.offerJob("b1", 55.5, ""); });
    expect(count).toBe(3);
    expect(rpc).toHaveBeenCalledWith("offer_job", { p_booking_id: "b1", p_driver_pay: 55.5, p_note: null });
  });

  it("shows the database's refusal, but never a raw error", async () => {
    const { result } = renderHook(() => useJobOffers(bookings));
    await act(async () => {});
    rpc.mockResolvedValueOnce({ data: null, error: { code: "22023", message: "The pickup time has passed." } });
    await expect(result.current.offerJob("b1", 55, "")).rejects.toThrow("The pickup time has passed.");
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "internal detail" } });
    await expect(result.current.offerJob("b1", 55, "")).rejects.toThrow(/Check your connection/);
  });

  it("taking back says when a driver got there first", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { result } = renderHook(() => useJobOffers(bookings));
    await act(async () => { expect(await result.current.withdrawOffer("b1")).toBe(false); });
  });
});
