"use client";

import Link from "next/link";
import { CalendarDays, CircleCheck, Clock, DollarSign, FileText, Mail, MessageSquare, Sparkles } from "lucide-react";
import { usePortal, usePortalData } from "@/portals/client/components/PortalProvider";
import { ASSISTANT_PROMPTS, useAssistant } from "@/portals/client/components/Assistant";
import EngagementCard from "@/portals/client/components/EngagementCard";
import { Avatar, Empty, IconTile, PageHead, Panel, Pill, StatCard } from "@/portals/client/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, money, moneyShort } from "@/lib/format";
import { buildDocuments, isOpenQuote, lockState, nextPayment, quoteBadge, projectTitle } from "@/portals/client/lib/portal";
import { cn } from "@/lib/utils";

const PROMPT_ICONS = [CircleCheck, FileText, MessageSquare];

export default function DashboardPage() {
  const { unread, unreadTotal } = usePortal();
  const { profile, stats, engagements, quotes } = usePortalData();
  const { openAssistant } = useAssistant();

  const current = engagements.filter(e => e.status !== "completed" && e.status !== "cancelled");
  const shown = (current.length ? current : engagements).slice(0, 3);
  const matching = current.filter(e => lockState(e) === "matching").length;
  const lead = [...current, ...engagements].find(e => e.consultant);
  const openQuotes = quotes.filter(isOpenQuote);
  const toDecide = quotes.filter(q => q.status === "sent_to_client").length;
  const unreadThreads = Object.values(unread).filter(Boolean).length;
  const payment = nextPayment(engagements);
  const firstName = profile.contact_name?.split(" ")[0] || profile.organization_name;

  return (
    <>
      <PageHead title={`Welcome back, ${firstName} 👋`} sub="Here's the status of your engagements and open items." />

      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <StatCard href="/client/engagements" label="Active Engagements" value={stats.active_engagements} icon={CalendarDays} tone="brass"
          foot={matching ? `${matching} being matched` : `${engagements.length} in total`} />
        <StatCard href="/client/quotes" label="Open Quotes" value={openQuotes.length} icon={DollarSign} tone="amber"
          foot={toDecide ? `${toDecide} awaiting your decision` : openQuotes.length ? "Under review" : "Nothing to review"} footTone={toDecide ? "warn" : undefined} />
        <StatCard href="/client/messages" label="Unread Messages" value={unreadTotal} icon={MessageSquare} tone="steel"
          foot={unreadTotal ? `In ${unreadThreads} conversation${unreadThreads > 1 ? "s" : ""}` : "You're all caught up"} />
        <StatCard href="/client/billing" label="Next Payment" value={payment ? moneyShort(payment.amount) : "—"} icon={Clock} tone="green"
          foot={payment ? payment.note : `${moneyShort(stats.total_spend_usd)} paid to date`} />
      </div>

      {/* Two independent columns; the last panel in each grows so both end on the same line */}
      <div className="grid gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          <Panel title="My Engagements" link={{ href: "/client/engagements", label: "View all" }}>
            {shown.length ? (
              <div className="flex flex-col gap-3">{shown.map(e => <EngagementCard key={e.id} engagement={e} />)}</div>
            ) : (
              <Empty icon={CalendarDays} title="No engagements yet">They begin once a quote is accepted and a consultant is assigned.</Empty>
            )}
          </Panel>

          <Panel title="Recent Documents" link={{ href: "/client/docs", label: "View all" }} className="flex-1">
            <div className="divide-y divide-border/60">
              {buildDocuments(engagements).slice(0, 3).map(d => (
                <div key={d.id} className="flex items-center gap-3 py-[11px] first:pt-0 last:pb-0">
                  <IconTile icon={FileText} tone="ink" size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.8px] font-bold">{d.title}</div>
                    <div className="truncate text-[11px] text-muted-foreground">{d.meta}</div>
                  </div>
                  <Link href={`/client/docs?d=${d.id}`} aria-label={`Open ${d.title}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Open</Link>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="grid min-w-0 gap-[22px] md:grid-cols-2 xl:flex xl:flex-col">
          <section className="rounded-2xl bg-linear-160 from-deep-2 to-deep p-[18px] text-white">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="size-4" />
              <h2 className="text-[13.5px]">CONSSOR AI Assistant</h2>
              <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[9.5px] font-extrabold tracking-[.5px]">BETA</span>
            </div>
            <p className="mb-3 text-[12.5px] text-white/90">Ask about your engagements, quotes, or milestones anytime.</p>
            <div className="flex flex-col gap-1.5">
              {ASSISTANT_PROMPTS.map((prompt, i) => {
                const Icon = PROMPT_ICONS[i];
                return (
                  <button key={prompt} onClick={() => openAssistant(prompt)} className="flex cursor-pointer items-center gap-2.5 rounded-[9px] bg-white/12 px-2.5 py-2 text-left text-xs font-semibold hover:bg-white/20">
                    <Icon className="size-[13px] shrink-0" />{prompt}
                  </button>
                );
              })}
            </div>
          </section>

          <Panel title="Your Consultant">
            {lead?.consultant ? (
              <>
                <div className="flex items-center gap-3">
                  <Avatar name={lead.consultant.full_name} />
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-extrabold">{lead.consultant.full_name}</div>
                    <div className="text-[11.5px] text-muted-foreground">Lead, {projectTitle(lead)}</div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <Link href={`/client/messages?e=${lead.id}`} className={cn(buttonVariants(), "flex-1")}><MessageSquare />Message</Link>
                  <a href={`mailto:${lead.consultant.email}`} className={cn(buttonVariants({ variant: "outline" }), "flex-1")}><Mail />Email</a>
                </div>
              </>
            ) : (
              <p className="text-[12.5px] text-muted-foreground">We&apos;re matching the right expert to your project. They&apos;ll appear here once assigned.</p>
            )}
          </Panel>

          <Panel title="Open Quotes" link={{ href: "/client/quotes", label: "View all" }} className="flex-1 md:col-span-2 xl:col-span-1">
            {openQuotes.length ? (
              <div className="divide-y divide-border/60">
                {openQuotes.slice(0, 3).map(q => (
                  <Link key={q.id} href={`/client/quotes#${q.id}`} className="block py-[11px] first:pt-0 last:pb-0 hover:text-primary-hover">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[12.5px] font-bold">{projectTitle(q)}</span>
                      <span className="text-sm font-extrabold">{money(q.final_price)}</span>
                    </span>
                    <span className="mt-1 flex items-center justify-between gap-3">
                      <span className="truncate text-[11px] text-muted-foreground">Created {formatDate(q.created_at)}</span>
                      <Pill tone={quoteBadge(q.status).tone}>{quoteBadge(q.status).label}</Pill>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-[12.5px] text-muted-foreground">Nothing open. New quotes appear here once they&apos;re prepared.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
