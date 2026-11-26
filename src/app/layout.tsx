import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Seat Snacks", template: "%s · Seat Snacks" },
  description: "Order popcorn, drinks and snacks from your theater seat — delivered right to you.",
  applicationName: "Seat Snacks",
  appleWebApp: { capable: true, title: "Seat Snacks", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0b10",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
