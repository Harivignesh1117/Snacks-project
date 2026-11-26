import { Suspense } from "react";
import type { Metadata } from "next";
import LoginForm from "@/components/staff/LoginForm";

export const metadata: Metadata = { title: "Staff login" };

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
