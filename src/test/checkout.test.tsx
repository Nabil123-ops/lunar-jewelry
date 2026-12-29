import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PieceImage } from "@/components/site/PieceImage";
import { contactSchema, orderSchema, inquiryLink, replyLink } from "@/lib/checkout";
import { illustrationFor, photoChoices } from "@/lib/product-images";

const customer = { name: "Amal & Élie", phone: "+961 76 000 001", notes: "Size 54 · نقش" };
const order = {
  ...customer,
  requestId: crypto.randomUUID(),
  lines: [{ slug: "union-bands", qty: 2 }],
};
describe("WhatsApp inquiries", () => {
  it("accepts international and local inquiries without collecting an address", () => {
    expect(orderSchema.parse(order)).toEqual(order);
    expect(contactSchema.safeParse({ ...customer, phone: "+33 6 12 34 56 78" }).success).toBe(true);
  });
  it("requires contact details, valid quantities and a retry key", () => {
    for (const invalid of [
      { name: " " },
      { phone: "oops" },
      { phone: "" },
      { requestId: "" },
      { lines: [] },
      { lines: [{ slug: "x", qty: 21 }] },
    ])
      expect(orderSchema.safeParse({ ...order, ...invalid }).success).toBe(false);
  });
  it("strips prices and payment choices provided by clients", () => {
    expect(
      orderSchema.parse({
        ...order,
        payment: "cash_on_delivery",
        total: 50,
        lines: [{ ...order.lines[0], price: 100 }],
      }),
    ).toEqual(order);
  });
  it("uses the correct WhatsApp number, quantity, name, reference and notes", () => {
    for (const lang of ["en", "ar", "fr"] as const) {
      const url = new URL(
        inquiryLink(lang, "LJ-1234", [{ name: "Céleste Drops", qty: 2 }], customer),
      );
      expect(url.origin + url.pathname).toBe("https://wa.me/96176417909");
      const text = url.searchParams.get("text");
      for (const part of [
        "LJ-1234",
        customer.name,
        customer.notes,
        "2 × Céleste Drops",
        customer.phone,
      ])
        expect(text).toContain(part);
      expect(text).not.toContain("$0");
    }
  });
  it("lets the owner contact local or international customers", () => {
    expect(replyLink("03 123 456", "LJ-A")).toContain("wa.me/9613123456?");
    expect(replyLink("+33 6 12 34 56 78", "LJ-A")).toContain("wa.me/33612345678?");
  });
});
describe("Product photos", () => {
  it("maps all seven presets to distinct previews, including newly created listings", () => {
    const previews = photoChoices.map(([url, slug]) => {
      const src = illustrationFor("new-listing", url);
      expect(src).toBe(`/products/${slug}.webp`);
      return src;
    });
    expect(new Set(previews).size).toBe(7);
    expect(illustrationFor("unknown", "")).toBeUndefined();
  });
  it("prefers the product photo, then labels its illustration if the photo fails", () => {
    render(<PieceImage piece={{ slug: "union-bands", name: "Bands", image_url: "/photo.jpg" }} />);
    const photo = screen.getByAltText("Bands");
    expect(photo).toHaveAttribute("src", "/photo.jpg");
    fireEvent.error(photo);
    expect(screen.getByText("Illustrative preview")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAttribute("src", "/products/union-bands.webp");
  });
});
