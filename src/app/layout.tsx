import type { Metadata, Viewport } from "next";
import { Inter, Kalam } from "next/font/google";
import { ViewTransition } from "react";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const kalam = Kalam({ variable: "--font-kalam", subsets: ["latin"], weight: ["400", "700"], preload: false });

export const metadata: Metadata = {
  title: "Baithak",
  description:
    "An audio story that only moves when your work does. Say your attempts aloud, and the next choice in the story is yours.",
};

export const viewport: Viewport = {
  themeColor: "#0a0c12",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${kalam.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <ViewTransition>{children}</ViewTransition>
      </body>
    </html>
  );
}
