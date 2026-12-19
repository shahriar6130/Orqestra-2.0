import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/outfit"; // the public jobs site
import "@fontsource/instrument-serif/400.css";
import "@fontsource/noto-sans-bengali/bengali-400.css";
import "@fontsource/noto-sans-bengali/bengali-600.css";
import "@fontsource/noto-sans-bengali/bengali-700.css";
import "./globals.css";
import { AlertToaster } from "@/components/layout/AlertToaster";
import { HoverSwap } from "@/components/layout/HoverSwap";

export const metadata: Metadata = {
  title: process.env.DEMO_SITE === "1" ? "Orqestra (demo)" : "Orqestra",
  description: "HR and hiring workspace for small firms",
  manifest: undefined,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="flex min-h-full flex-col">{children}
        <AlertToaster />
        <HoverSwap />
      </body>
    </html>
  );
}
