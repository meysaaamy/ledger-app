import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "استایار — دفتر حساب کارگاه",
  description:
    "سامانه دقیق حسابداری کارگاه ساختمانی، حضور و غیاب، تسهیم سود اوستاها و مدیریت دستمزد شاگردان",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Vazirmatn:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
