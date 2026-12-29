import { describe, it, expect } from "vitest";
import { textSections } from "./textSections";
import { payLinkText } from "./operator/paymentLink";

describe("textSections", () => {
  it("puts exactly one blank line between sections and none inside one", () => {
    expect(textSections(["Hi", ["Pay:", "https://x.test"], "Bye"])).toBe("Hi\n\nPay:\nhttps://x.test\n\nBye");
  });
  it("leaves no gap for anything missing", () => {
    expect(textSections(["Hi", "", null, false, [null, ""], ["", "Terms"], undefined])).toBe("Hi\n\nTerms");
  });
});

describe("payment link text", () => {
  it("is laid out in sections", () => {
    expect(payLinkText({ first: "Jo", amount: "£90", url: "https://x.test/booking?id=1", when: "14/03/2099 at 09:30", ref: "EVX-1", brand: { name: "EV Exec", phone: "07721 070370" } })).toBe(
`Hi Jo, you can pay £90 by card for your EV Exec transfer on 14/03/2099 at 09:30 here:
https://x.test/booking?id=1

Booking reference: EVX-1

Any questions, call 07721 070370.

Thank you, EV Exec`);
  });
});
