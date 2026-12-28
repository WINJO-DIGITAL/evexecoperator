// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import MarketplacePanel from "./MarketplacePanel";

afterEach(cleanup);
const tomorrow = new Date(Date.now() + 864e5).toISOString();
const job = { id: "EVX-1", status: "Unassigned", source: "operator", driverId: null, pickupTime: tomorrow, priceValue: 90 };
const offer = { status: "open", driverPay: 55, note: "Child seat", offeredAt: "2026-12-27T10:05:00Z", notified: 2, claimedBy: null };
const show = (booking, props = {}) => {
  const onOffer = vi.fn(async () => {});
  const onWithdraw = vi.fn(async () => {});
  render(<MarketplacePanel booking={booking} onOffer={onOffer} onWithdraw={onWithdraw} {...props} />);
  return { onOffer, onWithdraw };
};
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("MarketplacePanel", () => {
  it("sends the job with the driver's pay and a note, showing what is left of the fare", async () => {
    const { onOffer } = show(job);
    screen.getByText("Customer pays £90.");
    type("Driver's Pay (£)", "£55.50");
    screen.getByText("Customer pays £90. You keep £34.50.");
    type("Note for Drivers (optional)", " Child seat ");
    click("Send to Drivers");
    await waitFor(() => expect(onOffer).toHaveBeenCalledWith(55.5, "Child seat"));
  });

  it("needs a pay amount", () => {
    const { onOffer } = show(job);
    click("Send to Drivers");
    screen.getByText(/Enter what the driver will be paid/);
    expect(onOffer).not.toHaveBeenCalled();
  });

  it("shows why it was refused and keeps what was typed", async () => {
    show(job, { onOffer: async () => { throw new Error("The pickup time has passed."); } });
    type("Driver's Pay (£)", "55");
    click("Send to Drivers");
    await screen.findByText("The pickup time has passed.");
    expect(screen.getByLabelText("Driver's Pay (£)").value).toBe("55");
  });

  it("an open job can be taken back or have its pay changed", async () => {
    const { onWithdraw, onOffer } = show({ ...job, offer });
    screen.getByText("In the Marketplace at £55");
    screen.getByText(/27\/12\/2026.*2 phones notified/);
    click("Take Back");
    await waitFor(() => expect(onWithdraw).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Change Pay" }).disabled).toBe(false));
    click("Change Pay");
    expect(screen.getByLabelText("Driver's Pay (£)").value).toBe("55");
    expect(screen.getByLabelText("Note for Drivers (optional)").value).toBe("Child seat");
    type("Driver's Pay (£)", "60");
    click("Save and Send Again");
    await waitFor(() => expect(onOffer).toHaveBeenCalledWith(60, "Child seat"));
  });

  it("gives the reason instead of a form when a job can't be sent yet", () => {
    show({ ...job, source: "website", operatorResponse: null });
    screen.getByText("Accept this booking for the customer first.");
    expect(screen.queryByRole("button", { name: "Send to Drivers" })).toBeNull();
  });
});
