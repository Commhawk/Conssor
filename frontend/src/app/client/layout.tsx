import type { Metadata } from "next";
import PortalShell from "@/portals/client/components/PortalShell";
import { PortalProvider } from "@/portals/client/components/PortalProvider";

export const metadata: Metadata = {
  title: "CONSSOR Advisory",
  description: "Manage your strategic engagements, review AI-generated quotes, and collaborate with world-class experts on the CONSSOR platform.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <PortalProvider>
      <PortalShell>{children}</PortalShell>
    </PortalProvider>
  );
}
