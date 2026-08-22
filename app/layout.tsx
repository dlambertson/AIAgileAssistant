import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Agile Assistant",
  description: "Turn messy ideas into agile user stories and acceptance criteria."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

