// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

const { answer, rpc, refs } = vi.hoisted(() => ({ answer: vi.fn(), rpc: vi.fn(), refs: vi.fn() }));
vi.mock("@/lib/supabase", () => {
  const chain = { select: () => chain, in: () => chain, order: () => chain, limit: () => answer() };
  return { isConfigured: true, supabase: { from: (table) => (table === "bookings" ? { select: () => ({ in: refs }) } : chain), rpc } };
});

import { useJobOffers } from "./useJobOffers";

const bookings = [{ id: "EVX-1", dbId: "b1" }, { id: "EVX-2", dbId: "b2" }];
const row = { id: "o1", booking_id: "b1", status: "open", driver_pay: "55.50", note: null, offered_at: "2026-12-27T10:00:00Z", claimed_by: null, notified: 2 };

beforeEach(() => {
  answer.mockReset().mockResolvedValue({ data: [row], error: null });
  rpc.mockReset();
  refs.mockReset().mockResolvedValue({ data: [{ id: "b2", ref: "EVX-2" }, { id: "b1", ref: "EVX-1" }], error: null });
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

  it("a change on one screen reaches the others, and again once the notifications are out", async () => {
    rpc.mockResolvedValue({ data: { drivers: 1 }, error: null });
    const list = renderHook(() => useJobOffers(bookings));
    const shell = renderHook(() => useJobOffers(bookings));
    await waitFor(() => expect(list.result.current.marketplaceReady).toBe(true));
    vi.useFakeTimers();
    try {
      answer.mockResolvedValue({ data: [{ ...row, notified: null }], error: null });
      await act(async () => { await shell.result.current.offerJob("b1", 55, ""); });
      expect(list.result.current.bookings[0].offer.notified).toBeNull();
      answer.mockResolvedValue({ data: [{ ...row, notified: 3 }], error: null });
      await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
      expect(list.result.current.bookings[0].offer.notified).toBe(3);
    } finally {
      vi.useRealTimers();
      list.unmount();
      shell.unmount();
    }
  });

  it("sends a booking just made, and its return when that has a pay", async () => {
    rpc.mockResolvedValue({ data: { drivers: 2 }, error: null });
    const { result } = renderHook(() => useJobOffers(bookings));
    let out;
    await act(async () => { out = await result.current.offerCreated({ ref: "EVX-1", returnRef: "EVX-2" }, { pay: 55, note: "Seat", returnPay: 60 }); });
    expect(out).toEqual({ drivers: 2, problem: null });
    expect(rpc.mock.calls.map(([, a]) => [a.p_booking_id, a.p_driver_pay])).toEqual([["b1", 55], ["b2", 60]]);
    rpc.mockClear();
    await act(async () => { await result.current.offerCreated({ ref: "EVX-1", returnRef: "EVX-2" }, { pay: 55, note: "", returnPay: null }); });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("never throws once the booking exists: it says which part was not sent", async () => {
    const { result } = renderHook(() => useJobOffers(bookings));
    await act(async () => {});
    const send = () => result.current.offerCreated({ ref: "EVX-1", returnRef: "EVX-2" }, { pay: 55, note: "", returnPay: 60 });
    const refuse = { data: null, error: { code: "22023", message: "The pickup time has passed." } };
    let out;
    rpc.mockResolvedValue(refuse);
    await act(async () => { out = await send(); });
    expect(out).toEqual({ drivers: null, problem: "It was not sent to the marketplace. The pickup time has passed." });
    rpc.mockReset().mockResolvedValueOnce({ data: { drivers: 0 }, error: null }).mockResolvedValue(refuse);
    await act(async () => { out = await send(); });
    expect(out).toEqual({ drivers: 0, problem: "The return was not sent to the marketplace. The pickup time has passed." });
  });
});
