import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ITACHI DGITAL | فروشگاه تخصصی موبایل",
  description: "خرید و بررسی گوشی‌های هوشمند، لوازم جانبی و محصولات دیجیتال.",
  applicationName: "ITACHI DGITAL"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}