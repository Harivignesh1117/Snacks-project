import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import "./cinema.css";

/** District's typeface */
const vietnam = Be_Vietnam_Pro({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Seat Snacks", template: "%s · Seat Snacks" },
  description: "Order popcorn, drinks and snacks from your theater seat — delivered right to you.",
  applicationName: "Seat Snacks",
  appleWebApp: { capable: true, title: "Seat Snacks", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full ${vietnam.className}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
