import type { Metadata } from "next";
import "vazirmatn/Vazirmatn-font-face.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "سِرّ | سامانه امن مدیریت پرونده بالینی تراپیست (نسخه دمو)",
  description:
    "مدیریت پرونده‌های بالینی با جداسازی هویت، رمزنگاری سمت کلاینت (AES-GCM) و قفل خودکار صفحه.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen antialiased selection:bg-teal-100 selection:text-teal-900">
        {children}
      </body>
    </html>
  );
}
