import type { Metadata } from "next";
import { Montserrat, Noto_Serif } from "next/font/google";
import "./globals.css";

const serif = Noto_Serif({ variable: "--font-noto-serif", subsets: ["latin"], style: ["normal", "italic"] });
const sans = Montserrat({ variable: "--font-montserrat", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CONSSOR | Strategic Intelligence & Collaborative Advisory",
  description: "Connect with world-class domain experts through CONSSOR, the premium consulting marketplace powered by AI engagement pricing.",
  icons: { icon: "/assets/logo-bird.png", shortcut: "/assets/logo-bird.png", apple: "/assets/logo-bird.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full selection:bg-primary/20">{children}</body>
    </html>
  );
}
