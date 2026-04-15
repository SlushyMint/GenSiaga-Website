import type { Metadata } from "next";
import { Space_Grotesk, Inter } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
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
    <html lang="id" className={`${spaceGrotesk.variable} ${inter.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
