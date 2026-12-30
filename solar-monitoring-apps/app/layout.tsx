import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";

import { THEME_BAR, THEME_SCRIPT } from "@/lib/theme";

import "./globals.css";

const grotesk = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });

export const metadata: Metadata = {
  title: { default: "PV Monitor", template: "%s | PV Monitor" },
  description: "Live readings from the solar panel, battery and inverter",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_BAR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_BAR.dark },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${grotesk.variable} font-sans antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/* Browser extensions (e.g. password managers) inject attributes on <body> before hydrate — not a bug in our markup. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
