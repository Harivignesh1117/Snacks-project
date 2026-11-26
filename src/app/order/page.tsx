import { Suspense } from "react";
import type { Metadata } from "next";
import OrderApp, { MenuSkeleton } from "@/components/customer/OrderApp";

export const metadata: Metadata = { title: "Order to your seat" };

export default function OrderPage() {
  return (
    <Suspense fallback={<MenuSkeleton />}>
      <OrderApp />
    </Suspense>
  );
}
