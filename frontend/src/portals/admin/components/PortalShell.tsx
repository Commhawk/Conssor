"use client";

import { Suspense, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import {
  Bell, CalendarDays, ChartColumn, LayoutDashboard, LogOut, Menu, MessageSquare, Settings, ShieldCheck,
  Sparkles, TriangleAlert, UserRoundCheck, Users, Wallet, X, Zap, type LucideIcon,
} from "lucide-react";
import { usePortal } from "@/portals/admin/components/PortalProvider";
import { AssistantProvider, useAssistant } from "@/portals/admin/components/Assistant";
import PortalSearch from "@/portals/admin/components/PortalSearch";
import ShowTarget from "@/portals/admin/components/ShowTarget";
import { Avatar } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { signOut } from "@/portals/admin/lib/api";
import { needsConsultant, waitingKyc } from "@/portals/admin/lib/portal";
import { messageTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface NavItem { href: string; label: string; icon: LucideIcon; badge?: number }

export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[9px] bg-linear-to-br from-deep-2 to-deep">
        <Image src="/assets/logo-bird.png" alt="" width={20} height={18} className="brightness-0 invert" />
      </span>
      <span>
        <span className="block text-[14.5px] leading-tight font-extrabold tracking-[.2px]">CONSSOR</span>
        <span className="block text-[9.5px] font-bold tracking-[1.5px] text-muted-foreground">INTELLIGENCE</span>
      </span>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data } = usePortal();
  const { openAssistant } = useAssistant();

  const groups: { label?: string; items: NavItem[] }[] = [
    {
      items: [
        { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
        { href: "/admin/leads", label: "Leads", icon: Zap, badge: data?.leads.filter(l => l.pipeline_stage === "submitted").length },
        { href: "/admin/clients", label: "Clients", icon: Users },
        { href: "/admin/consultants", label: "Consultants", icon: UserRoundCheck },
        { href: "/admin/engagements", label: "Engagements", icon: CalendarDays, badge: data?.engagements.filter(needsConsultant).length },
      ],
    },
    {
      label: "Compliance",
      items: [
        { href: "/admin/kyc", label: "KYC Review", icon: ShieldCheck, badge: data ? waitingKyc(data.consultants).length : 0 },
        { href: "/admin/payments", label: "Payments & Payouts", icon: Wallet },
        { href: "/admin/disputes", label: "Disputes & Support", icon: TriangleAlert, badge: data?.tickets.filter(t => t.status === "escalated").length },
      ],
    },
    {
      label: "Platform",
      items: [
        { href: "/admin/reports", label: "Reports & Analytics", icon: ChartColumn },
        { href: "/admin/settings", label: "Settings", icon: Settings },
      ],
    },
  ];
  const account = { label: "Account", items: [] };

  const itemClass = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted";

  const renderGroup = (group: { label?: string; items: NavItem[] }) => (
    <nav key={group.label ?? "Main"} aria-label={group.label ?? "Main"} className="flex flex-col gap-0.5">
      {group.label && <div className="px-2.5 pt-1 pb-1 text-[10px] font-extrabold tracking-[1px] text-muted-foreground uppercase">{group.label}</div>}
      {group.items.map(({ href, label, icon: Icon, badge }) => {
        const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn(itemClass, active && "bg-accent text-primary-hover hover:bg-accent")}>
            <Icon className="size-4 shrink-0" />
            {label}
            {!!badge && <span className="ml-auto rounded-full bg-rose-100 px-1.5 py-px text-[10.5px] font-extrabold text-rose-700">{badge}</span>}
          </Link>
        );
      })}
      {group.label === "Account" && (
        <button onClick={signOut} className={cn(itemClass, "cursor-pointer")}><LogOut className="size-4 shrink-0" />Log out</button>
      )}
    </nav>
  );

  return (
    <div className="flex min-h-full flex-col gap-[18px] px-3.5 py-5">
      <div>
        <Link href="/admin" onClick={onNavigate} className="block w-fit px-2 pt-1 pb-3.5"><Brand /></Link>
        <div className="rounded-[9px] border border-accent-line bg-accent px-3 py-2 text-xs font-bold text-primary-hover">Admin Workspace</div>
      </div>

      {groups.map(renderGroup)}

      <div className="mt-auto rounded-xl bg-linear-160 from-deep-2 to-deep p-[13px] text-white">
        <strong className="block text-[12.5px]">Ops Copilot</strong>
        <span className="mt-0.5 block text-[11px] text-white/90">Summaries, risk checks and drafts for the admin team.</span>
        <button onClick={() => { onNavigate?.(); openAssistant(); }} className="mt-2.5 w-full cursor-pointer rounded-lg bg-white/20 px-2.5 py-1.5 text-[11.5px] font-bold hover:bg-white/30">Ask a question</button>
      </div>

      {renderGroup(account)}
    </div>
  );
}

const iconButton = "relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[9px] border bg-background text-muted-foreground hover:bg-muted";

function CountDot({ count }: { count: number }) {
  if (!count) return null;
  return <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-white bg-rose-700 px-0.5 text-[9px] font-extrabold text-white">{count}</span>;
}

function Notifications() {
  const { notifications, markNotificationRead } = usePortal();
  const [open, setOpen] = useState(false);
  const count = notifications.filter(n => !n.is_read).length;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={iconButton} aria-label={`Notifications, ${count} unread`}>
        <Bell className="size-4" /><CountDot count={count} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" className="z-50">
          <Popover.Popup className="max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border bg-popover p-2 shadow-lg outline-none">
            <Popover.Title className="px-2 py-1.5 text-[13.5px] font-extrabold">Notifications</Popover.Title>
            {notifications.length === 0 && <p className="px-2 pb-2 text-[12.5px] text-muted-foreground">No notifications. You&apos;ll hear here when a client asks for a different consultant.</p>}
            {notifications.map(n => (
              <Link key={n.id} href={n.engagement_id ? `/admin/engagements/${n.engagement_id}` : "/admin"} onClick={() => { markNotificationRead(n.id); setOpen(false); }} className="flex gap-2.5 rounded-lg p-2 hover:bg-muted">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.is_read ? "bg-border" : "bg-primary")} />
                <span className="min-w-0">
                  <span className={cn("block text-[12.5px]", !n.is_read && "font-bold")}>{n.message}</span>
                  <span className="block text-[11px] text-muted-foreground">{messageTime(n.created_at)}</span>
                </span>
              </Link>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Topbar() {
  const { user, data } = usePortal();
  const { openAssistant } = useAssistant();
  const [menuOpen, setMenuOpen] = useState(false);
  const name = user?.name || "Admin";
  const waiting = data?.tickets.filter(t => t.status === "escalated").length ?? 0;

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b bg-card px-4 md:gap-4 md:px-6 print:hidden">
      <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Dialog.Trigger className={cn(iconButton, "md:hidden")} aria-label="Open menu"><Menu className="size-4" /></Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-deep/40" />
          <Dialog.Popup className="fixed inset-y-0 left-0 z-50 w-[270px] overflow-y-auto bg-card shadow-xl outline-none">
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <Dialog.Close className={cn(iconButton, "absolute top-5 right-3")} aria-label="Close menu"><X className="size-4" /></Dialog.Close>
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <PortalSearch />
      <button onClick={() => openAssistant()} className="hidden h-9 shrink-0 cursor-pointer items-center gap-[7px] rounded-[9px] border border-accent-line bg-accent px-3 text-[12.5px] font-extrabold text-primary-hover hover:bg-accent-line/60 lg:flex">
        <Sparkles className="size-3.5" />Ask CONSSOR AI
      </button>

      <div className="ml-auto flex items-center gap-2 md:gap-3.5">
        <button onClick={() => openAssistant()} className={cn(iconButton, "lg:hidden")} aria-label="Ask CONSSOR AI"><Sparkles className="size-4" /></button>
        <Notifications />
        <Link href="/admin/disputes" className={cn(iconButton, "max-sm:hidden")} aria-label={`Disputes, ${waiting} waiting for you`}>
          <MessageSquare className="size-4" /><CountDot count={waiting} />
        </Link>
        <Link href="/admin/settings" className="flex items-center gap-2.5 rounded-[9px] p-1 hover:bg-muted" aria-label="Your account">
          <Avatar name={name} tone="ink" className="size-8 text-xs" />
          <span className="hidden max-w-44 lg:block">
            <span className="block truncate text-[12.5px] leading-tight font-bold">{name}</span>
            <span className="block truncate text-[10.5px] text-muted-foreground">Platform Admin</span>
          </span>
        </Link>
      </div>
    </header>
  );
}

export default function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data, error, refresh } = usePortal();

  if (pathname === "/admin/login") return <>{children}</>;

  return (
    <AssistantProvider>
      <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] md:grid-cols-[240px_minmax(0,1fr)] print:block">
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r bg-card md:block print:hidden"><SidebarContent /></aside>
        <div className="flex min-w-0 flex-col">
          <Topbar />
          <main className="flex flex-1 flex-col gap-[22px] px-4 pt-6 pb-10 md:px-7 print:p-0">
            {data ? <Suspense><ShowTarget>{children}</ShowTarget></Suspense> : error ? (
              <div className="m-auto max-w-sm text-center">
                <h1 className="mb-1 text-lg">We couldn&apos;t load the platform data</h1>
                <p className="mb-4 text-[13.5px] text-muted-foreground">{error}</p>
                <div className="flex justify-center gap-2">
                  <Button onClick={refresh}>Try again</Button>
                  <Button variant="outline" onClick={signOut}>Log out</Button>
                </div>
              </div>
            ) : (
              <div role="status" aria-label="Loading the platform data" className="flex animate-pulse flex-col gap-[22px]">
                <div className="h-12 w-72 max-w-full rounded-lg bg-border/70" />
                <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-5">
                  {[0, 1, 2, 3, 4].map(i => <div key={i} className="h-[118px] rounded-[14px] bg-border/70" />)}
                </div>
                <div className="h-72 rounded-2xl bg-border/70" />
              </div>
            )}
          </main>
        </div>
      </div>
    </AssistantProvider>
  );
}
