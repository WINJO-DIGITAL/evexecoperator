// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import MarketplacePanel from "./MarketplacePanel";

afterEach(cleanup);
const job = { id: "EVX-1", status: "Unassigned", source: "operator", driverId: null };
const offer = { status: "open", driverPay: 55, note: "Child seat", offeredAt: "2026-12-27T10:05:00Z", notified: 2, claimedBy: null };
const show = (booking, props = {}) => {
  const onOffer = vi.fn(async () => {});
  const onWithdraw = vi.fn(async () => {});
  const view = render(<MarketplacePanel booking={booking} onOffer={onOffer} onWithdraw={onWithdraw} {...props} />);
  return { onOffer, onWithdraw, view };
};
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("MarketplacePanel", () => {
  it("sends the job with the driver's pay and a note", async () => {
    const { onOffer } = show(job);
    click("Send to Marketplace");
    type("Driver's Pay (£)", "£55.50");
    type("Note for Drivers (optional)", " Child seat ");
    click("Send to Drivers");
    await waitFor(() => expect(onOffer).toHaveBeenCalledWith(55.5, "Child seat"));
    await screen.findByRole("button", { name: "Send to Marketplace" });
  });

  it("needs a pay amount", () => {
    const { onOffer } = show(job);
    click("Send to Marketplace");
    click("Send to Drivers");
    screen.getByText(/Enter what the driver will be paid/);
    expect(onOffer).not.toHaveBeenCalled();
  });

  it("shows why it was refused and keeps what was typed", async () => {
    show(job, { onOffer: async () => { throw new Error("The pickup time has passed."); } });
    click("Send to Marketplace");
    type("Driver's Pay (£)", "55");
    click("Send to Drivers");
    await screen.findByText("The pickup time has passed.");
    expect(screen.getByLabelText("Driver's Pay (£)").value).toBe("55");
  });

  it("an open job can be taken back or have its pay changed", async () => {
    const { onWithdraw } = show({ ...job, offer });
    screen.getByText("In the Marketplace at £55");
    screen.getByText(/27\/12\/2026.*2 phones notified/);
    click("Take Back");
    await waitFor(() => expect(onWithdraw).toHaveBeenCalled());
    click("Change Pay");
    expect(screen.getByLabelText("Driver's Pay (£)").value).toBe("55");
    expect(screen.getByLabelText("Note for Drivers (optional)").value).toBe("Child seat");
  });

  it("after a driver accepts, shows their pay; a hand-assigned or unanswered job shows nothing", () => {
    show({ ...job, driverId: "d1", offer: { ...offer, status: "taken", claimedBy: "d1" } });
    screen.getByText(/Accepted in the marketplace. Driver's pay: £55/);
    cleanup();
    expect(show({ ...job, driverId: "d1" }).view.container.innerHTML).toBe("");
    expect(show({ ...job, source: "website", operatorResponse: null }).view.container.innerHTML).toBe("");
  });
});
