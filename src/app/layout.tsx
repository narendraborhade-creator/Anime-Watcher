import type { Metadata } from "next";
import { JetBrains_Mono, Rajdhani } from "next/font/google";
import "./globals.css";

const rajdhani = Rajdhani({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-hud-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-hud-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ANIME // WATCHER — Cyber-HUD Sub & Dub Stream Deck",
  description:
    "Cyberpunk HUD anime discovery and episode streaming deck with Sub/Dub switching, Trace.moe optical frame scanner, and AniSkip telemetry.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${rajdhani.variable} ${jetbrainsMono.variable}`}
    >
      <body className="hud-grid-bg min-h-screen bg-[#05070f] font-sans text-[#e6f9ff] antialiased selection:bg-cyan-400/25 selection:text-cyan-200">
        {children}
      </body>
    </html>
  );
}
