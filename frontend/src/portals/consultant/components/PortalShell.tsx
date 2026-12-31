"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import {
  Bell, CalendarDays, FileText, LayoutDashboard, LogOut, Menu, MessageSquare, ReceiptText,
  ShieldCheck, Sparkles, SquareCheckBig, TriangleAlert, User, Users, Wallet, X, Zap, type LucideIcon,
} from "lucide-react";
import { usePortal } from "@/portals/consultant/components/PortalProvider";
import { AssistantProvider, useAssistant } from "@/portals/consultant/components/Assistant";
import PortalSearch from "@/portals/consultant/components/PortalSearch";
import { Avatar } from "@/portals/consultant/components/portal-ui";
import { Button } from "@/components/ui/button";
import { signOut } from "@/portals/consultant/lib/api";
import { buildAssignments, buildNotices, missingKyc, needsAmendmentReview, needsQuote } from "@/portals/consultant/lib/portal";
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
  const { data, unreadTotal } = usePortal();
  const { openAssistant } = useAssistant();

  const groups: { label?: string; items: NavItem[] }[] = [
    {
      items: [
        { href: "/consultant/dashboard", label: "My Dashboard", icon: LayoutDashboard },
        { href: "/consultant/assignments", label: "My Assignments", icon: SquareCheckBig, badge: data ? buildAssignments(data.engagements).filter(a => a.due === "now").length : 0 },
        { href: "/consultant/engagements", label: "Engagements", icon: CalendarDays },
        { href: "/consultant/leads", label: "Leads", icon: Zap, badge: data?.leads.length },
      ],
    },
    {
      label: "Clients & Work",
      items: [
        { href: "/consultant/clients", label: "Clients", icon: Users },
        { href: "/consultant/quotes", label: "Quotes", icon: ReceiptText, badge: data?.engagements.filter(e => needsQuote(e) || needsAmendmentReview(e)).length },
        { href: "/consultant/messages", label: "Messages", icon: MessageSquare, badge: unreadTotal },
        { href: "/consultant/docs", label: "Documents", icon: FileText },
      ],
    },
    {
      label: "Business",
      items: [
        { href: "/consultant/earnings", label: "Earnings & Payouts", icon: Wallet },
        { href: "/consultant/kyc", label: "KYC & Compliance", icon: ShieldCheck, badge: data ? missingKyc(data.profile).length : 0 },
        { href: "/consultant/mediator", label: "Mediator / Support", icon: TriangleAlert },
      ],
    },
  ];
  const account = { label: "Account", items: [{ href: "/consultant/profile", label: "Profile", icon: User }] };

  const itemClass = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted";

  const renderGroup = (group: { label?: string; items: NavItem[] }) => (
    <nav key={group.label ?? "Main"} aria-label={group.label ?? "Main"} className="flex flex-col gap-0.5">
      {group.label && <div className="px-2.5 pt-1 pb-1 text-[10px] font-extrabold tracking-[1px] text-muted-foreground uppercase">{group.label}</div>}
      {group.items.map(({ href, label, icon: Icon, badge }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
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
        <Link href="/consultant/dashboard" onClick={onNavigate} className="block w-fit px-2 pt-1 pb-3.5"><Brand /></Link>
        <div className="rounded-[9px] border border-accent-line bg-accent px-3 py-2 text-xs font-bold text-primary-hover">Consultant Workspace</div>
      </div>

      {groups.map(renderGroup)}

      <div className="mt-auto rounded-xl bg-linear-160 from-deep-2 to-deep p-[13px] text-white">
        <strong className="block text-[12.5px]">AI Co-Pilot</strong>
        <span className="mt-0.5 block text-[11px] text-white/90">Summaries, drafts and answers about your work.</span>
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
  const { data, notifications, markNotificationRead } = usePortal();
  const [open, setOpen] = useState(false);
  const notices = data ? buildNotices(data.engagements, data.profile) : [];
  const count = notices.length + notifications.filter(n => !n.is_read).length;
  const dot = { amber: "bg-amber-500", brass: "bg-primary", rose: "bg-rose-600" } as Record<string, string>;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={iconButton} aria-label={`Notifications, ${count} open`}>
        <Bell className="size-4" /><CountDot count={count} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" className="z-50">
          <Popover.Popup className="max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border bg-popover p-2 shadow-lg outline-none">
            <Popover.Title className="px-2 py-1.5 text-[13.5px] font-extrabold">Notifications</Popover.Title>
            {notices.length + notifications.length === 0 && <p className="px-2 pb-2 text-[12.5px] text-muted-foreground">You&apos;re all caught up.</p>}
            {notices.map(n => (
              <Link key={n.id} href={n.href} onClick={() => setOpen(false)} className="flex gap-2.5 rounded-lg p-2 hover:bg-muted">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot[n.tone])} />
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-bold">{n.title}</span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">{n.detail}</span>
                </span>
              </Link>
            ))}
            {notices.length > 0 && notifications.length > 0 && <div className="mx-2 my-1.5 border-t" />}
            {notifications.map(n => (
              <Link key={n.id} href={!n.engagement_id ? "/consultant/dashboard" : data?.engagements.some(e => e.id === n.engagement_id) ? `/consultant/engagements/${n.engagement_id}` : "/consultant/leads"} onClick={() => { markNotificationRead(n.id); setOpen(false); }} className="flex gap-2.5 rounded-lg p-2 hover:bg-muted">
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
  const { user, data, unreadTotal } = usePortal();
  const { openAssistant } = useAssistant();
  const [menuOpen, setMenuOpen] = useState(false);
  const name = data?.profile.full_name || user?.name || "Consultant";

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
        <Link href="/consultant/messages" className={cn(iconButton, "max-sm:hidden")} aria-label={`Messages, ${unreadTotal} unread`}>
          <MessageSquare className="size-4" /><CountDot count={unreadTotal} />
        </Link>
        <Link href="/consultant/profile" className="flex items-center gap-2.5 rounded-[9px] p-1 hover:bg-muted" aria-label="Your profile">
          <Avatar name={name} tone="ink" className="size-8 text-xs" />
          <span className="hidden max-w-44 lg:block">
            <span className="block truncate text-[12.5px] leading-tight font-bold">{name}</span>
            <span className="block truncate text-[10.5px] text-muted-foreground">Consultant</span>
          </span>
        </Link>
      </div>
    </header>
  );
}

export default function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data, error, refresh } = usePortal();

  if (pathname === "/consultant/login" || pathname === "/consultant") return <>{children}</>;

  return (
    <AssistantProvider>
      <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] md:grid-cols-[240px_minmax(0,1fr)] print:block">
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r bg-card md:block print:hidden"><SidebarContent /></aside>
        <div className="flex min-w-0 flex-col">
          <Topbar />
          <main className="flex flex-1 flex-col gap-[22px] px-4 pt-6 pb-10 md:px-7 print:p-0">
            {data ? children : error ? (
              <div className="m-auto max-w-sm text-center">
                <h1 className="mb-1 text-lg">We couldn&apos;t load your account</h1>
                <p className="mb-4 text-[13.5px] text-muted-foreground">{error}</p>
                <div className="flex justify-center gap-2">
                  <Button onClick={refresh}>Try again</Button>
                  <Button variant="outline" onClick={signOut}>Log out</Button>
                </div>
              </div>
            ) : (
              <div role="status" aria-label="Loading your account" className="flex animate-pulse flex-col gap-[22px]">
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
