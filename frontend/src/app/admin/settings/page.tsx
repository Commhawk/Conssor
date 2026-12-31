"use client";

import { LogOut } from "lucide-react";
import { usePortal } from "@/portals/admin/components/PortalProvider";
import { Avatar, Field, PageHead, Panel } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { signOut } from "@/portals/admin/lib/api";

export default function SettingsPage() {
  const { user } = usePortal();
  const name = user?.name || "Admin";
  return (
    <>
      <PageHead title="Settings" sub="The account you're signed in with." />
      <Panel title="Your Account" className="w-full max-w-[640px]">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={name} tone="ink" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-extrabold">{name}</div>
            <div className="text-[12px] text-muted-foreground">Platform Admin</div>
          </div>
          <Button variant="outline" onClick={signOut}><LogOut />Log out</Button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2">
          <Field label="Email">{user?.email}</Field>
          <Field label="Access">Everything on the platform</Field>
        </div>
      </Panel>
    </>
  );
}
