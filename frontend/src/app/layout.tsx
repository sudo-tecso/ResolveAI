import type { Metadata } from "next";
import { Instrument_Sans, Red_Hat_Text, Spline_Sans_Mono } from "next/font/google";
import "./globals.css";
import { DemoProvider } from "@/features/demo/DemoContext";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-instrument-sans",
});

const redHatText = Red_Hat_Text({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-red-hat-text",
});

const splineSansMono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-spline-sans-mono",
});

export const metadata: Metadata = {
  title: "ResolveAI — IT Incident Intelligence & Resolution Platform",
  description:
    "AI-powered IT incident intelligence, historical resolution retrieval, and collaborative investigation platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${redHatText.variable} ${splineSansMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-surface text-on-surface font-body antialiased selection:bg-secondary-container selection:text-on-secondary-container">
        <DemoProvider>{children}</DemoProvider>
      </body>
    </html>
  );
}
