import type { Metadata } from "next";
import DeliveryDesk from "@/components/staff/DeliveryDesk";

export const metadata: Metadata = { title: "Delivery desk" };

export default function Page() {
  return <DeliveryDesk />;
}
