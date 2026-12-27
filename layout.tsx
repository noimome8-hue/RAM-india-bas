import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter-tight";
import "@fontsource/noto-sans-devanagari/600.css";
import "./globals.css";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: SITE.name, description: SITE.tagline, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#a8e61d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
