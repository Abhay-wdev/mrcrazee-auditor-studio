import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MR-Crazee AI Auditor Studio",
  description:
    "Cloud AI Director, Vision Quality Auditor, and Automated YouTube Shorts Uploader for Gemini Web workflows.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
