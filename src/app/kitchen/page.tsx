import type { Metadata } from "next";
import KitchenBoard from "@/components/staff/KitchenBoard";

export const metadata: Metadata = { title: "Kitchen board" };

export default function Page() {
  return <KitchenBoard />;
}
