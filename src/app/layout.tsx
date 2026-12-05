import type { Metadata, Viewport } from "next";
import { Gloock, Hanken_Grotesk, JetBrains_Mono } from "next/font/google";
import { origin } from "@/lib/origin";
import site from "@/lib/site.json";
import "./globals.css";

// Display, text and chain values (D-007). All three are OFL, self-hosted by next/font.
const gloock = Gloock({ weight: "400", subsets: ["latin"], variable: "--font-gloock", display: "swap" });
const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });


export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${site.name} · ${site.thesis}`,
  description: site.thesis,
  openGraph: { title: site.short, description: site.thesis, type: "website" },
  twitter: { card: "summary_large_image", title: site.short, description: site.thesis },
};

export const viewport: Viewport = { themeColor: site.themeColor };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${gloock.variable} ${hanken.variable} ${jetbrains.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
