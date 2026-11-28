import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ANIME WATCHER — Stream & Explore Sub/Dub Anime",
  description:
    "Modern Next.js anime discovery and episode player with Sub/Dub mode switching powered by built-in Jikan API routes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-orange-500/30 selection:text-orange-200">
        {children}
      </body>
    </html>
  );
}
