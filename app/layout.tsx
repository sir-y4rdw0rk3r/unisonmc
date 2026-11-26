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
  title: "UNISONMC — ванильный сервер NIS Костанай",
  description:
    "UNISONMC — ванильный Minecraft-сервер для учеников NIS Костанай. Гильдии, голосовой чат, скины, честная игра без доната. IP: unisonmc.online",
  metadataBase: new URL("https://unisonmc.online"),
  openGraph: {
    title: "UNISONMC",
    description: "Ванильное выживание для учеников NIS Костанай. IP: unisonmc.online",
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
