import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Mekanlar", template: "%s | Mekanlar" },
  description: "Mekan tanıtım sayfaları.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-[#0f0f10] text-neutral-200 antialiased">
        {children}
      </body>
    </html>
  );
}
