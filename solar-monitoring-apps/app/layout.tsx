import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PV Monitor",
  description: "Solar panel monitoring dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="antialiased" suppressHydrationWarning>
      {/* Browser extensions (e.g. password managers) inject attributes on <body> before hydrate — not a bug in our markup. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
