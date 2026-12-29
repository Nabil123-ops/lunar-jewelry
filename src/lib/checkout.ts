import { z } from "zod";
import { whatsapp } from "./jewellery";
import type { Lang } from "./i18n";

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^\+?[\d ().-]+$/)
    .refine((value) => /^\d{7,15}$/.test(value.replace(/\D/g, ""))),
});
export const orderSchema = contactSchema.extend({
  requestId: z.string().uuid(),
  notes: z.string().trim().max(500).default(""),
  lines: z
    .array(z.object({ slug: z.string().min(1).max(100), qty: z.number().int().min(1).max(20) }))
    .min(1)
    .max(30),
});
export type OrderInput = z.infer<typeof orderSchema>;

export function paymentLabel(payment: string) {
  if (payment === "whatsapp") return "WhatsApp inquiry";
  if (payment === "cash_on_delivery") return "Cash on Delivery";
  if (payment === "whish_money") return "Whish Money";
  return payment;
}
const greetings = {
  en: "Hello Lunaria Jewelry, could you confirm price and availability for these pieces?",
  fr: "Bonjour Lunaria Jewelry, pouvez-vous me confirmer le prix et la disponibilité de ces bijoux ?",
  ar: "مرحباً لوناريا، هل يمكنكم تأكيد سعر هذه القطع وتوفّرها؟",
};
export function inquiryLink(
  lang: Lang,
  ref: string,
  items: { name: string; qty: number }[],
  customer: Pick<OrderInput, "name" | "phone" | "notes">,
) {
  const lines = [
    greetings[lang],
    ref,
    customer.name,
    customer.phone,
    ...items.map((i) => i.qty + " × " + i.name),
    customer.notes,
  ].filter(Boolean);
  const url = whatsapp(lines.join("\n"));
  // Long Unicode notes or large bags can exceed WhatsApp deep link limits.
  // The studio can always look up the full selection by reference.
  return url.length <= 2000
    ? url
    : whatsapp(
        [
          greetings[lang],
          ref,
          customer.name,
          customer.phone,
          Array.from(items.map((i) => i.qty + " × " + i.name).join(", "))
            .slice(0, 100)
            .join("") + "…",
        ].join("\n"),
      );
}
export function replyLink(phone: string, reference: string) {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  const number =
    digits.length === 8 && !phone.startsWith("+") ? "961" + digits.replace(/^0/, "") : digits;
  if (!/^\d{7,15}$/.test(number)) return null;
  return (
    "https://wa.me/" +
    number +
    "?text=" +
    encodeURIComponent("Hello from Lunaria Jewelry. Thank you for your inquiry " + reference + ".")
  );
}
