import type { Metadata } from "next";
import PortalShell from "@/portals/admin/components/PortalShell";
import { PortalProvider } from "@/portals/admin/components/PortalProvider";

export const metadata: Metadata = {
  title: "CONSSOR Admin",
  description: "Manage engagements, consultants and clients on the CONSSOR platform.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <PortalProvider>
      <PortalShell>{children}</PortalShell>
    </PortalProvider>
  );
}
