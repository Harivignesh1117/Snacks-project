import type { OrderStatus } from "@/db/schema";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export const money = (paise: number) => inr.format(Math.round(paise) / 100);

export const timeLabel = (d: Date | string | number | null | undefined) =>
  d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "";

export const minutesSince = (d: Date | string | number) =>
  Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000));

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Order placed",
  ACCEPTED: "Accepted by kitchen",
  PREPARING: "Preparing",
  READY: "Packed & ready",
  OUT_FOR_DELIVERY: "On the way to your seat",
  DELIVERED: "Delivered — enjoy the movie!",
  CANCELLED: "Cancelled",
};

export const CATEGORY_EMOJI: Record<string, string> = {
  Popcorn: "🍿",
  Beverages: "🥤",
  Combos: "🎁",
  Snacks: "🌮",
  Desserts: "🍨",
};

export const PAYMENT_LABEL = { UPI_AT_SEAT: "UPI at seat", CASH_AT_SEAT: "Cash at seat" } as const;
