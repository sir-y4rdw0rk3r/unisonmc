import type { Metadata, Viewport } from "next";
import { Press_Start_2P, Rubik } from "next/font/google";
import "./globals.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin", "cyrillic"],
  variable: "--font-pixel",
});

const body = Rubik({
  subsets: ["latin", "cyrillic"],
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
    <html lang="ru" className={`${pixel.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
