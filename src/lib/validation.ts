import { z } from "zod";

export const LIMITS = {
  maxQtyPerLine: 10,
  maxItemsPerOrder: 25,
  maxOpenOrdersPerPhonePerShow: 3,
  orderOpensMinsBeforeStart: 30,
  orderClosesMinsBeforeEnd: 15,
};

/** Row letters (1-2) + seat number (1-3 digits), e.g. H12, AA7 */
export const seatSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, "").toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{1,2}[0-9]{1,3}$/, "Seat number is missing or invalid. Scan the QR on your seat again."));

/** Indian mobile number; accepts +91 / spaces / dashes, stores 10 digits */
export const phoneSchema = z
  .string()
  .transform((s) => {
    let d = s.replace(/\D/g, "");
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    return d;
  })
  .pipe(z.string().regex(/^[6-9][0-9]{9}$/, "Enter a valid 10-digit mobile number."));

export const placeOrderSchema = z.object({
  screenId: z.string().min(1),
  seat: seatSchema,
  customerName: z.string().trim().max(80).optional().default(""),
  customerPhone: phoneSchema,
  deliveryPreference: z.enum(["ASAP", "INTERVAL"]).default("ASAP"),
  paymentMode: z.enum(["UPI_AT_SEAT", "CASH_AT_SEAT"]),
  instructions: z.string().trim().max(255).optional(),
  lines: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(LIMITS.maxQtyPerLine),
      }),
    )
    .min(1, "Your cart is empty.")
    .max(50),
});
export type PlaceOrderInput = z.input<typeof placeOrderSchema>;

export const statusChangeSchema = z.object({
  status: z.enum(["ACCEPTED", "PREPARING", "READY", "CANCELLED"]),
  reason: z.string().trim().max(255).optional(),
});

export const deliverSchema = z.object({
  otp: z.string().regex(/^[0-9]{4}$/, "Enter the 4-digit OTP"),
  paymentCollected: z.boolean().default(false),
});

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(40),
  pin: z.string().regex(/^[0-9]{4,6}$/, "PIN must be 4–6 digits"),
});
