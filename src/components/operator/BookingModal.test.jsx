// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("@/hooks/operator/useDrivers", () => ({ useDrivers: () => ({ drivers: [] }) }));
// One stable object, as the real provider gives: a new object on every render
// would re-run the price effect forever.
const { profile } = vi.hoisted(() => ({
  profile: {
    pricing: {
      airports: [
        { name: "Manchester Airport", code: "MAN", oneWay: 90, ret: 160 },
        { name: "Liverpool Airport", code: "LPL", oneWay: 95, ret: 170 },
      ],
      extraStop: 5,
    },
  },
}));
vi.mock("./OperatorContext", () => ({ useOperator: () => ({ profile }) }));

import BookingModal from "./BookingModal";

afterEach(cleanup);

const PICKUP = "Manchester Airport (MAN), or a full address";
const DROPOFF = "18 Lowther Rd, Fleetwood — or an airport";

function setup(props = {}) {
  const view = render(<BookingModal open onClose={() => {}} onSubmit={async () => {}} {...props} />);
  return {
    view,
    pickup: () => screen.getByPlaceholderText(PICKUP),
    dropoff: () => screen.getByPlaceholderText(DROPOFF),
    price: () => screen.getByPlaceholderText("0"),
  };
}

// The fixed price follows the route until the operator types a price of their own.
describe("BookingModal — suggested price", () => {
  it("suggests the one-way price when a listed place is typed", () => {
    const m = setup();
    fireEvent.change(m.pickup(), { target: { value: "Manchester Airport" } });
    expect(m.price().value).toBe("90");
  });

  it("uses the drop-off when only that end is a listed place", () => {
    const m = setup();
    fireEvent.change(m.dropoff(), { target: { value: "Liverpool Airport" } });
    expect(m.price().value).toBe("95");
  });

  it("follows the route when it changes", () => {
    const m = setup();
    fireEvent.change(m.pickup(), { target: { value: "Manchester Airport" } });
    fireEvent.change(m.pickup(), { target: { value: "Liverpool Airport" } });
    expect(m.price().value).toBe("95");
  });

  it("drops the suggestion when the route no longer names a listed place", () => {
    const m = setup();
    fireEvent.change(m.pickup(), { target: { value: "Manchester Airport" } });
    fireEvent.change(m.pickup(), { target: { value: "Blackpool" } });
    expect(m.price().value).toBe("");
  });

  it("switches to the whole return fare when the return journey is ticked", () => {
    const m = setup();
    fireEvent.change(m.pickup(), { target: { value: "Manchester Airport" } });
    fireEvent.click(screen.getByRole("checkbox"));
    expect(m.price().value).toBe("160");
  });

  it("never overrides a price the operator typed", () => {
    const m = setup();
    fireEvent.change(m.pickup(), { target: { value: "Manchester Airport" } });
    fireEvent.change(m.price(), { target: { value: "75" } });
    fireEvent.change(m.pickup(), { target: { value: "Liverpool Airport" } });
    expect(m.price().value).toBe("75");
  });

  it("keeps a typed price when the route is cleared", () => {
    const m = setup();
    fireEvent.change(m.price(), { target: { value: "120" } });
    fireEvent.change(m.pickup(), { target: { value: "Blackpool" } });
    expect(m.price().value).toBe("120");
  });

  it("keeps a price that arrives pre-filled", () => {
    const m = setup({ initialValues: { pickup: "Manchester Airport", price: "55" } });
    expect(m.pickup().value).toBe("Manchester Airport");
    expect(m.price().value).toBe("55");
  });

  it("pre-fills from initial values and suggests a price when none is given", () => {
    const m = setup({ initialValues: { pickup: "Manchester Airport", customer: "Ann" } });
    expect(m.pickup().value).toBe("Manchester Airport");
    expect(m.price().value).toBe("90");
  });
});

describe("BookingModal — opening and closing", () => {
  it("starts empty again after being closed and reopened", () => {
    const m = setup();
    fireEvent.change(m.pickup(), { target: { value: "Manchester Airport" } });
    m.view.rerender(<BookingModal open={false} onClose={() => {}} onSubmit={async () => {}} />);
    m.view.rerender(<BookingModal open onClose={() => {}} onSubmit={async () => {}} />);
    expect(m.pickup().value).toBe("");
    expect(m.price().value).toBe("");
  });

  it("a reopened form suggests prices again", () => {
    const m = setup();
    fireEvent.change(m.pickup(), { target: { value: "Manchester Airport" } });
    m.view.rerender(<BookingModal open={false} onClose={() => {}} onSubmit={async () => {}} />);
    m.view.rerender(<BookingModal open onClose={() => {}} onSubmit={async () => {}} />);
    fireEvent.change(m.dropoff(), { target: { value: "Liverpool Airport" } });
    expect(m.price().value).toBe("95");
  });
});

describe("vehicle choice", () => {
  const standard = { enabled: true, car: { passengers: 4, bags: 3 }, large: null, airports: [{ name: "Manchester Airport", oneWay: 61, ret: 111, largeOneWay: null, largeRet: null }] };
  const start = { customer: "Sam", phone: "07700900123", pickup: "1 High St", dropoff: "Manchester Airport", date: "2099-01-01", time: "09:00" };
  afterEach(() => { delete profile.standard; });
  const price = () => screen.getByPlaceholderText("0").value;

  it("is not asked, or sent, unless Standard is on offer", () => {
    profile.standard = { ...standard, enabled: false };
    const onSubmit = vi.fn();
    render(<BookingModal open onClose={() => {}} onSubmit={onSubmit} initialValues={start} />);
    expect(screen.queryByRole("radiogroup", { name: "Vehicle" })).toBeNull();
    fireEvent.submit(document.querySelector("form"));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("vehicleClass");
  });

  it("follows the vehicle's own price, and asks for one when there is none", () => {
    profile.standard = standard;
    const onSubmit = vi.fn();
    render(<BookingModal open onClose={() => {}} onSubmit={onSubmit} initialValues={start} />);
    expect(price()).toBe("90");
    fireEvent.click(screen.getByRole("radio", { name: "Standard" }));
    expect(price()).toBe("61");
    fireEvent.submit(document.querySelector("form"));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ vehicleClass: "standard", price: 61 });
  });

  it("clears the suggestion for a party Standard cannot take, and says so", () => {
    profile.standard = standard;
    render(<BookingModal open onClose={() => {}} initialValues={{ ...start, passengers: "6", vehicleClass: "standard" }} />);
    expect(price()).toBe("");
    expect(screen.getByText(/No Standard price is set/)).toBeTruthy();
  });

  it("never changes a typed price", () => {
    profile.standard = standard;
    render(<BookingModal open onClose={() => {}} initialValues={{ ...start, price: "75" }} />);
    fireEvent.click(screen.getByRole("radio", { name: "Standard" }));
    expect(price()).toBe("75");
  });
});

describe("BookingModal — who does the job", () => {
  const label = (text, value) => fireEvent.change(screen.getByLabelText(text), { target: { value } });
  const start = (props) => {
    const onSubmit = vi.fn(async () => {});
    const m = setup({ onSubmit, marketplaceReady: true, initialValues: { customer: "Sample", phone: "07700900123", pickup: "Blackpool", dropoff: "Manchester Airport", date: "2027-01-10", time: "10:00" }, ...props });
    return { ...m, onSubmit };
  };

  it("sends a new booking straight to the marketplace", async () => {
    const { onSubmit } = start();
    fireEvent.click(screen.getByRole("radio", { name: "Send to Marketplace" }));
    fireEvent.click(screen.getByRole("button", { name: /Create and Send to Drivers/ }));
    screen.getByText(/Enter what the driver will be paid/);
    expect(onSubmit).not.toHaveBeenCalled();
    label("Driver's Pay (£)", "55");
    screen.getByText("Customer pays £90. You keep £35.");
    label("Note for Drivers (optional)", "Child seat");
    fireEvent.click(screen.getByRole("button", { name: /Create and Send to Drivers/ }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const sent = onSubmit.mock.calls[0][0];
    expect(sent.offer).toEqual({ pay: 55, note: "Child seat", returnPay: null });
    expect(sent.driver).toBe("");
    for (const key of ["allocate", "driverPay", "returnDriverPay", "offerNote"]) expect(sent).not.toHaveProperty(key);
  });

  it("a return has its own pay, which can be left for later", async () => {
    const { onSubmit } = start({ initialValues: { customer: "Sample", phone: "07700900123", pickup: "Blackpool", dropoff: "Manchester Airport", date: "2027-01-10", time: "10:00", returnJourney: true, returnDate: "2027-01-17", returnTime: "12:00" } });
    fireEvent.click(screen.getByRole("radio", { name: "Send to Marketplace" }));
    label("Driver's Pay, Outbound (£)", "55");
    label("Driver's Pay, Return (£, optional)", "x");
    fireEvent.click(screen.getByRole("button", { name: /Create and Send/ }));
    expect(onSubmit).not.toHaveBeenCalled();
    label("Driver's Pay, Return (£, optional)", "60");
    fireEvent.click(screen.getByRole("button", { name: /Create and Send/ }));
    await vi.waitFor(() => expect(onSubmit.mock.calls[0][0].offer).toEqual({ pay: 55, note: "", returnPay: 60 }));
  });

  it("choosing a driver, or no marketplace, sends no offer", async () => {
    const { onSubmit } = start();
    fireEvent.click(screen.getByRole("button", { name: /Create Booking/ }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("offer");
    cleanup();
    start({ marketplaceReady: false });
    expect(screen.queryByRole("radio", { name: "Send to Marketplace" })).toBeNull();
  });
});
