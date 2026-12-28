import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aria — Aura Skincare AI Voice Agent",
  description:
    "Browser-based real-time AI voice support agent with a live voice control panel and call quality scoring.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#faf9f7] text-[#1c1917] antialiased">
        {children}
      </body>
    </html>
  );
}
