import type { Metadata, Viewport } from "next";
import { Geologica, Handjet, Tiny5 } from "next/font/google";
import "./globals.css";

// Headings: Handjet, a modular font whose letters are built from elements.
// The ELSH axis changes the element shape (squares → circles → diamonds…),
// and the page drives it from the current digging depth.
const display = Handjet({
  subsets: ["latin", "cyrillic"],
  axes: ["ELSH", "ELGR"],
  variable: "--font-display",
});

// Small pixel details: Y labels, chat, counters.
const pixel = Tiny5({
  weight: "400",
  subsets: ["latin", "cyrillic"],
  variable: "--font-pixel",
});

// Body text.
const body = Geologica({
  subsets: ["latin", "cyrillic"],
  axes: ["SHRP"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "UNISONMC | Minecraft-сервер NIS Костанай",
  description:
    "Ванильный Minecraft-сервер учеников NIS Костанай. Java 26.2, 30 слотов, вход по заявке. IP: unisonmc.online",
  metadataBase: new URL("https://unisonmc.online"),
  openGraph: {
    title: "UNISONMC",
    description: "Ванильный сервер учеников NIS Костанай. IP: unisonmc.online",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#0b1020" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={`${display.variable} ${pixel.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
