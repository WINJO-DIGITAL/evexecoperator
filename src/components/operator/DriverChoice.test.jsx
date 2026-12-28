// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/hooks/operator/useDaysOff", () => ({ useDaysOff: () => new Set(["d2"]) }));
import DriverChoice, { AssignSheet } from "./DriverChoice";

afterEach(cleanup);
const tomorrow = new Date(Date.now() + 864e5).toISOString();
const job = { id: "EVX-1", customer: "Sample", route: "A → B", time: "10:00", status: "Unassigned", source: "operator", driverId: null, driver: "Unassigned", pickupTime: tomorrow, travelDate: tomorrow.slice(0, 10), passengers: 2 };
const drivers = [
  { id: "d1", name: "Ann", kind: "driver", status: "Available", vehicle: "Tesla" },
  { id: "d2", name: "Bob", kind: "driver", status: "Available", vehicle: "Enyaq" },
];
const offer = { status: "open", driverPay: 55, note: "", offeredAt: tomorrow, notified: 1, claimedBy: null };
const show = (booking = job, props = {}, Component = DriverChoice) => {
  const fns = { onAssign: vi.fn(async () => {}), onOffer: vi.fn(async () => {}), onWithdraw: vi.fn(async () => {}), onDone: vi.fn(), onClose: vi.fn() };
  const view = render(<Component booking={booking} drivers={drivers} marketplaceReady list {...fns} {...props} />);
  return { ...fns, view };
};
const mode = (name) => screen.getByRole("radio", { name });
const click = (role, name) => fireEvent.click(screen.getByRole(role, { name }));

describe("DriverChoice", () => {
  it("starts on Choose a Driver, and picking one assigns and finishes", async () => {
    const { onAssign, onDone } = show();
    expect(mode("Choose a Driver").getAttribute("aria-checked")).toBe("true");
    click("option", /Ann/);
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onAssign).toHaveBeenCalledWith("d1");
  });

  it("the other side sends the job to the marketplace", async () => {
    const { onOffer, onDone } = show();
    click("radio", "Send to Marketplace");
    expect(screen.queryByRole("option")).toBeNull();
    fireEvent.change(screen.getByLabelText("Driver's Pay (£)"), { target: { value: "55" } });
    click("button", "Send to Drivers");
    await waitFor(() => expect(onOffer).toHaveBeenCalledWith(55, ""));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("a refused driver stays on screen with the reason", async () => {
    const { onDone } = show(job, { onAssign: async () => { throw new Error("Ann already has EVX-9 at 09:30."); } });
    click("option", /Ann/);
    await screen.findByText("Ann already has EVX-9 at 09:30.");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("warns about a day off", () => {
    show();
    expect(screen.getByRole("option", { name: /Bob/ }).textContent).toContain("Not available that day");
    expect(screen.getByRole("option", { name: /Ann/ }).textContent).not.toContain("Not available");
  });

  it("a job on offer opens on the marketplace side; the driver side says picking takes it out", () => {
    show({ ...job, offer });
    screen.getByText("In the Marketplace at £55");
    click("radio", "Choose a Driver");
    screen.getByText(/Picking a driver takes it out/);
  });

  it("with a driver on it: the marketplace explains, and taking them off asks first", async () => {
    const { onAssign, onDone } = show({ ...job, status: "Dispatched", driverId: "d1", driver: "Ann" });
    click("radio", "Send to Marketplace");
    screen.getByText(/This job is with Ann/);
    click("button", "Take Ann Off This Job");
    expect(onAssign).not.toHaveBeenCalled();
    click("button", "Yes, Take Off");
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith(null));
    expect(onDone).not.toHaveBeenCalled(); // so the job can be sent out next
  });

  it("shows the pay a driver accepted", () => {
    show({ ...job, status: "Dispatched", driverId: "d1", driver: "Ann", offer: { ...offer, status: "taken", claimedBy: "d1" } });
    screen.getByText(/Accepted in the marketplace. Driver's pay: £55/);
  });

  it("no switch without the marketplace, or once the job is under way or finished", () => {
    show(job, { marketplaceReady: false });
    expect(screen.queryByRole("radio")).toBeNull();
    screen.getByRole("option", { name: /Ann/ });
    for (const status of ["En Route", "Completed"]) {
      cleanup();
      show({ ...job, status });
      expect(screen.queryByRole("radio")).toBeNull();
    }
  });

  it("the drawer's dropdown opens, assigns and closes", async () => {
    const { onAssign } = show(job, { list: false });
    expect(screen.queryByRole("option")).toBeNull();
    click("button", "Pick a Driver…");
    click("option", /Ann/);
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith("d1"));
    expect(screen.queryByRole("option")).toBeNull();
  });
});

describe("AssignSheet", () => {
  it("closes after a pick, on Escape and on Close; a refresh behind it keeps the cursor in the pay box", async () => {
    const { onClose, view } = show(job, {}, AssignSheet);
    click("radio", "Send to Marketplace");
    const pay = screen.getByLabelText("Driver's Pay (£)");
    pay.focus();
    view.rerender(<AssignSheet booking={{ ...job }} drivers={drivers} marketplaceReady onAssign={async () => {}} onClose={onClose} />);
    expect(document.activeElement).toBe(screen.getByLabelText("Driver's Pay (£)"));
    click("radio", "Choose a Driver");
    click("option", /Ann/);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(document, { key: "Escape" });
    click("button", "Close");
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
