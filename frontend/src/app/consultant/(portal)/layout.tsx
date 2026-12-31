import type { Metadata } from "next";
import PortalShell from "@/portals/consultant/components/PortalShell";
import { PortalProvider } from "@/portals/consultant/components/PortalProvider";

export const metadata: Metadata = {
  title: "CONSSOR Advisory",
  description: "Manage your engagements, leads, quotes and earnings on the CONSSOR platform.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <PortalProvider>
      <PortalShell>{children}</PortalShell>
    </PortalProvider>
  );
}
