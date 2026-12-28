// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
vi.mock("@/lib/supabase", () => ({ supabase: null }));
import PaymentLinkSender from "./PaymentLinkSender";

afterEach(cleanup);
const booking = { id: "EVX-1", dbId: "b1", status: "Dispatched", source: "operator", operatorResponse: "accepted", paymentStatus: "Unpaid", price: "£80", priceValue: 80, email: "c@example.com", phone: "07700 900000", notes: "" };
const AT = "2026-12-28T14:25:00Z";
const start = (over, onSend = vi.fn(async (method) => ({ method, sentAt: AT, url: "https://x/booking?id=b1", emailTo: "c@example.com" }))) => {
  render(<PaymentLinkSender booking={{ ...booking, ...over }} onSend={onSend} />);
  fireEvent.click(screen.getByRole("button", { name: "Send Payment Link" }));
  return onSend;
};

describe("PaymentLinkSender", () => {
  it("asks how to send it first: nothing goes until a way is chosen", () => {
    const onSend = start();
    expect(screen.getByText("How do you want to send it?")).toBeTruthy();
    for (const name of ["Send Email", "Send Text", "Copy Link"]) expect(screen.getByRole("button", { name })).toBeTruthy();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("emails, then says where it went and when", async () => {
    const onSend = start();
    fireEvent.click(screen.getByRole("button", { name: "Send Email" }));
    expect(await screen.findByText("Emailed to c@example.com.")).toBeTruthy();
    expect(onSend).toHaveBeenCalledWith("email", undefined);
    expect(screen.getByText("Last payment link: emailed, 28/12/2026 14:25")).toBeTruthy();
  });

  it("no email on the booking: type one and send", async () => {
    const onSend = start({ email: null });
    const box = screen.getByLabelText("Customer's email address");
    fireEvent.change(box, { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Send Email" }));
    expect(screen.getByRole("alert").textContent).toMatch(/doesn't look right/);
    fireEvent.change(box, { target: { value: "new@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send Email" }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith("email", { email: "new@example.com" }));
  });

  it("no phone number: says so and offers no text button", () => {
    start({ phone: null });
    expect(screen.getByText("No phone number on this booking.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send Text" })).toBeNull();
  });

  it("copy still shows the link when the browser won't copy it", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => { throw new Error("blocked"); }) } });
    start();
    fireEvent.click(screen.getByRole("button", { name: "Copy Link" }));
    expect((await screen.findByLabelText("Payment link")).value).toBe("https://x/booking?id=b1");
    expect(screen.getByText("Here is the link:")).toBeTruthy();
  });

  it("a failure stays on screen with its reason, and the other ways still work", async () => {
    start({}, vi.fn(async () => { throw new Error("The email didn't go: Domain not verified."); }));
    fireEvent.click(screen.getByRole("button", { name: "Send Email" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Domain not verified");
    expect(screen.getByRole("button", { name: "Send Text" }).disabled).toBe(false);
  });

  it("shows the reason instead of the button when a link can't be sent; nothing when paid", () => {
    const { rerender, container } = render(<PaymentLinkSender booking={{ ...booking, source: "website", operatorResponse: null, status: "Unassigned" }} onSend={vi.fn()} />);
    expect(container.textContent).toContain("Accept this booking for the customer first.");
    rerender(<PaymentLinkSender booking={{ ...booking, paymentStatus: "Paid" }} onSend={vi.fn()} />);
    expect(container.textContent).toBe("");
  });
});
