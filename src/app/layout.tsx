import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#04020c",
};

export const metadata: Metadata = {
  title: "Энтропийный Улей",
  description:
    "Живой кристалл-питомец комьюнити. Его настроение зависит только от нас всех вместе.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Улей",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap"
          rel="stylesheet"
        />
        {/* Telegram WebApp SDK */}
        <script src="https://telegram.org/js/telegram-web-app.js" />
        <meta name="telegram-web-app" content="true" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
