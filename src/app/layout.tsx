import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import MotionProvider from "@/components/motion/MotionProvider";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

// Mono accent for HUD/stat/label numerals (the "circuit" identity cue),
// replacing the previously-loaded-but-unused Inter — net-neutral on font loads.
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "GenSiaga — Level Up Keamanan Digitalmu",
  description:
    "Platform edukasi keamanan digital berbasis gamifikasi untuk Gen Z. Pelajari cara melindungi diri dari ancaman siber dengan cara yang seru dan interaktif.",
  keywords: ["keamanan digital", "cybersecurity", "edukasi", "gamifikasi", "Gen Z", "phishing"],
  authors: [{ name: "GenSiaga" }],
  openGraph: {
    title: "GenSiaga — Level Up Keamanan Digitalmu",
    description: "Platform edukasi keamanan digital berbasis gamifikasi untuk Gen Z.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen antialiased">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
