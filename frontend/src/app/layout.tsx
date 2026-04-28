import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IndNetGlobal | B2B Business Ecosystem Platform",
  description:
    "Research-grade B2B marketplace, procurement workspace, supplier discovery, and geo-commerce platform.",
  keywords:
    "B2B marketplace, procurement, supplier discovery, BOM, RFQ, manufacturing, industrial parts",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full">
      <body
        className="min-h-full flex flex-col"
        style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}
      >
        {children}
      </body>
    </html>
  );
}
