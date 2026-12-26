import type { Metadata } from "next";
import { Montserrat, Noto_Serif } from "next/font/google";
import "./globals.css";
import PortalShell from "@/components/PortalShell";
import { PortalProvider } from "@/components/PortalProvider";

// The landing page's fonts
const serif = Noto_Serif({ variable: "--font-noto-serif", subsets: ["latin"], style: ["normal", "italic"] });
const sans = Montserrat({ variable: "--font-montserrat", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CONSSOR Advisory",
  description: "Manage your strategic engagements, review AI-generated quotes, and collaborate with world-class experts on the CONSSOR platform.",
  icons: {
    icon: "/assets/logo-bird.png",
    shortcut: "/assets/logo-bird.png",
    apple: "/assets/logo-bird.png",
  }
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full selection:bg-primary/20">
        <PortalProvider>
          <PortalShell>{children}</PortalShell>
        </PortalProvider>
      </body>
    </html>
  );
}
