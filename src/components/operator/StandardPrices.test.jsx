// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within, act } from "@testing-library/react";
import StandardPrices from "./StandardPrices";

afterEach(cleanup);
const airports = [{ name: "Manchester Airport" }, { name: "Liverpool Airport" }];
const type = (el, value) => fireEvent.change(el, { target: { value } });
const setup = (props = {}) => {
  const onSave = vi.fn(async (s) => s), toast = vi.fn();
  render(<StandardPrices stored={null} airports={airports} canEdit onSave={onSave} toast={toast} {...props} />);
  return { onSave, toast };
};
const save = () => act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save Standard" })); });

describe("StandardPrices", () => {
  it("starts empty and off: no price is suggested", () => {
    setup();
    expect(screen.getByRole("checkbox", { name: /Offer Standard/ }).checked).toBe(false);
    expect(screen.getAllByRole("spinbutton").every((i) => i.value === "")).toBe(true);
  });
  it("will not switch on without a size and a price", async () => {
    const { onSave, toast } = setup();
    fireEvent.click(screen.getByRole("checkbox", { name: /Offer Standard/ }));
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(toast.mock.calls[0][0].type).toBe("error");
  });
  it("saves only what was entered", async () => {
    const { onSave } = setup();
    fireEvent.click(screen.getByRole("checkbox", { name: /Offer Standard/ }));
    type(screen.getByLabelText("Standard car: passengers"), "4");
    type(screen.getByLabelText("Standard car: suitcases"), "3");
    type(within(screen.getByRole("group", { name: /Manchester/ })).getByLabelText("One way"), "61.50");
    await save();
    expect(onSave).toHaveBeenCalledWith({ enabled: true, car: { passengers: 4, bags: 3 }, airports: [{ name: "Manchester Airport", one_way: 61.5 }, { name: "Liverpool Airport" }] });
  });
  it("is read-only for staff who are not admins", () => {
    setup({ canEdit: false });
    expect(screen.queryByRole("button", { name: "Save Standard" })).toBeNull();
    expect(screen.getAllByRole("spinbutton").every((i) => i.disabled)).toBe(true);
  });
});
