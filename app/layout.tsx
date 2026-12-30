import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Launchpad | Get your app ready to go live",
  description: "A preview of a beginner-friendly guide to getting your app online.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
