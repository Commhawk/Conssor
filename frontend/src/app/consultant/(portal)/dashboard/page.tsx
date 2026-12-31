"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CalendarDays, CircleCheck, FileText, ListChecks, MessageSquare, ReceiptText, Sparkles, SquareCheckBig, UsersRound, Wallet } from "lucide-react";
import { ASSISTANT_PROMPTS, useAssistant } from "@/portals/consultant/components/Assistant";
import EngagementCard from "@/portals/consultant/components/EngagementCard";
import { usePortalData } from "@/portals/consultant/components/PortalProvider";
import { Empty, IconTile, PageHead, Panel, Pill, StatCard, Tabs } from "@/portals/consultant/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { money, moneyShort } from "@/lib/format";
import {
  buildAssignments, dueText, earningsByProject, isClosed, isThisMonth, milestoneBadge, needsAmendmentReview, needsNocReview,
  needsQuote, progress, projectTitle, sumNet, type Due, type Tone,
} from "@/portals/consultant/lib/portal";
import type { Engagement } from "@/portals/consultant/lib/types";

const PROMPT_ICONS = [CircleCheck, ListChecks, ReceiptText, MessageSquare];
const PROJECT_COLORS = ["bg-primary", "bg-steel", "bg-foreground", "bg-border"];

interface Task { id: string; title: string; sub: string; href: string; due: Due; label: string; tone: Tone }

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** Client requests waiting on the consultant come first, then milestones by due date. */
function buildTasks(engagements: Engagement[]): Task[] {
  const request = (e: Engagement, title: string, href: string): Task =>
    ({ id: `${title}-${e.id}`, title, sub: `${projectTitle(e)} · ${e.name}`, href, due: "now", label: "Action", tone: "amber" });
  return [
    ...engagements.filter(needsAmendmentReview).map(e => request(e, "Review quote change", `/consultant/messages?e=${e.id}&t=ai`)),
    ...engagements.filter(needsNocReview).map(e => request(e, "Review NOC request", `/consultant/messages?e=${e.id}&t=ai`)),
    ...engagements.filter(needsQuote).map(e => request(e, "Send the quote", `/consultant/quotes#${e.id}`)),
    ...buildAssignments(engagements).map(({ milestone: m, engagement: e, days, due }): Task => ({
      id: m.id, title: m.name, sub: `${projectTitle(e)} · ${dueText(m.due_date)}`, href: `/consultant/engagements/${e.id}`, due,
      label: days < 0 ? "Overdue" : due === "now" ? "Today" : due === "week" ? "This week" : "Later",
      tone: days < 0 ? "rose" : due === "later" ? "green" : "amber",
    })),
  ];
}

function Tasks({ engagements }: { engagements: Engagement[] }) {
  const [filter, setFilter] = useState<"all" | Due>("all");
  const tasks = buildTasks(engagements);
  const count = (due: Due) => tasks.filter(t => t.due === due).length;
  const shown = tasks.filter(t => filter === "all" || t.due === filter).slice(0, 5);

  return (
    <Panel title="My Tasks" link={{ href: "/consultant/assignments", label: "View all" }}>
      <div className="mb-2">
        <Tabs label="Filter tasks" value={filter} onChange={setFilter} options={[
          { value: "all", label: "All" },
          { value: "now", label: "Now", count: count("now") },
          { value: "week", label: "This week", count: count("week") },
          { value: "later", label: "Later", count: count("later") },
        ]} />
      </div>
      {shown.length ? (
        <div className="divide-y divide-border/60">
          {shown.map(t => (
            <Link key={t.id} href={t.href} className="flex items-start gap-3 py-2.5 last:pb-0 hover:text-primary-hover">
              <span className="min-w-0 flex-1">
                <span className="block text-[12.8px] leading-snug font-bold">{t.title}</span>
                <span className="block text-[11px] text-muted-foreground">{t.sub}</span>
              </span>
              <Pill tone={t.tone}>{t.label}</Pill>
            </Link>
          ))}
        </div>
      ) : <p className="py-2 text-[12.5px] text-muted-foreground">Nothing here right now.</p>}
    </Panel>
  );
}

export default function DashboardPage() {
  const { profile, engagements, leads, payments, payouts } = usePortalData();
  const { openAssistant } = useAssistant();

  const current = engagements.filter(e => !isClosed(e));
  const assignments = buildAssignments(engagements);
  const overdue = assignments.filter(a => a.days < 0).length;
  const dueSoon = assignments.filter(a => a.due !== "later").length;
  const reviews = engagements.filter(needsAmendmentReview).length + engagements.filter(needsNocReview).length;
  const steps = current.map(progress).reduce((a, p) => ({ done: a.done + p.done, total: a.total + p.total }), { done: 0, total: 0 });
  const completion = steps.total ? Math.round((steps.done / steps.total) * 100) : 0;
  // Work under way and just finished; what comes next is already under My Tasks
  const deliverables = ["in_progress", "completed", "overdue", "not_started"].flatMap(status =>
    current.flatMap(engagement => engagement.milestones
      .filter(m => m.status === status && m.owner !== "client")
      .map(milestone => ({ milestone, engagement })))).slice(0, 5);

  const monthly = payments.filter(p => p.status === "paid" && isThisMonth(p.paid_at));
  // A month without payments would leave the panel empty, so show the running total instead
  const snapshot = monthly.length ? monthly : payments;
  const total = sumNet(snapshot);
  const byProject = earningsByProject(snapshot);
  const top = byProject.length > 4 ? [...byProject.slice(0, 3), { id: "other", title: "Other projects", client: "", net: byProject.slice(3).reduce((s, p) => s + p.net, 0) }] : byProject;
  const awaiting = payouts.filter(p => p.status !== "paid").reduce((s, p) => s + p.total_due, 0);

  return (
    <>
      <PageHead title={`${greeting()}, ${profile.full_name.split(" ")[0]} 👋`} sub="Here's your consultant workspace for today." />

      <div className="grid grid-cols-2 gap-3.5 max-xl:[&>*:last-child]:col-span-2 xl:grid-cols-5">
        <StatCard href="/consultant/assignments" label="My Assignments" value={assignments.length} icon={SquareCheckBig} tone="ink"
          foot={overdue ? `${overdue} overdue` : "Open milestones"} footTone={overdue ? "warn" : undefined} />
        <StatCard href="/consultant/assignments" label="Deliverables Due" value={dueSoon} icon={CalendarClock} tone="amber" foot="Within 7 days, or late" />
        <StatCard href="/consultant/messages" label="Reviews Pending" value={reviews} icon={UsersRound} tone="steel" foot={reviews ? "Awaiting your review" : "Nothing to review"} footTone={reviews ? "warn" : undefined} />
        <StatCard href="/consultant/earnings" label="Earned This Month" value={moneyShort(sumNet(monthly))} icon={Wallet} tone="brass" foot={`${moneyShort(sumNet(payments))} to date`} />
        <StatCard href="/consultant/engagements" label="Completion" value={`${completion}%`} icon={ListChecks} tone="brass" ring={completion} foot={`${steps.done} of ${steps.total} milestones`} />
      </div>

      {/* Two independent columns; the last row in each grows so both end on the same line */}
      <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          <Panel title="My Active Engagements" link={{ href: "/consultant/engagements", label: "View all" }}>
            {current.length
              ? <div className="flex flex-col gap-3">{current.slice(0, 3).map(e => <EngagementCard key={e.id} engagement={e} />)}</div>
              : <Empty icon={CalendarDays} title="No active engagements">Projects appear here once you accept a lead.</Empty>}
          </Panel>

          <div className="grid flex-1 grid-cols-1 gap-[22px] lg:grid-cols-2">
            <Panel title="My Deliverables" link={{ href: "/consultant/assignments", label: "View all" }}>
              {deliverables.length ? (
                <div className="divide-y divide-border/60">
                  {deliverables.map(({ milestone: m, engagement: e }) => (
                    <Link key={m.id} href={`/consultant/engagements/${e.id}`} className="flex items-center gap-3 py-[11px] first:pt-0 last:pb-0 hover:text-primary-hover">
                      <IconTile icon={FileText} tone="steel" size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.8px] font-bold">{m.name}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{e.name}</span>
                      </span>
                      <Pill tone={milestoneBadge(m.status).tone}>{milestoneBadge(m.status).label}</Pill>
                    </Link>
                  ))}
                </div>
              ) : <p className="text-[12.5px] text-muted-foreground">Milestones you own appear here once a project has a roadmap.</p>}
            </Panel>

            <Panel title="Earnings Snapshot" link={{ href: "/consultant/earnings", label: "Full report" }}>
              {total > 0 ? (
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12.5px] font-semibold text-muted-foreground">{monthly.length ? "This month" : "To date"}</span>
                    <span className="text-sm font-extrabold">{money(total)}</span>
                  </div>
                  <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
                    {top.map((p, i) => <span key={p.id} className={PROJECT_COLORS[i]} style={{ width: `${(p.net / total) * 100}%` }} />)}
                  </div>
                  {top.map((p, i) => (
                    <div key={p.id} className="flex items-center gap-2">
                      <span className={`size-2 shrink-0 rounded-full ${PROJECT_COLORS[i]}`} />
                      <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-muted-foreground">{p.title}{p.client && ` · ${p.client}`}</span>
                      <span className="text-[13px] font-extrabold">{money(p.net)}</span>
                    </div>
                  ))}
                  {monthly.length > 0 && (
                    <div className="flex items-center justify-between gap-3 border-t pt-3">
                      <span className="text-[12.5px] font-semibold text-muted-foreground">Total to date</span>
                      <span className="text-sm font-extrabold">{money(sumNet(payments))}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3 border-t pt-3">
                    <span className="text-[12.5px] font-semibold text-muted-foreground">Payouts pending</span>
                    <span className="text-sm font-extrabold">{money(awaiting)}</span>
                  </div>
                </div>
              ) : <p className="text-[12.5px] text-muted-foreground">Your share appears here once a client pays.</p>}
            </Panel>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-[22px] md:grid-cols-2 xl:flex xl:flex-col">
          <section className="rounded-2xl bg-linear-160 from-deep-2 to-deep p-[18px] text-white">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="size-4" />
              <h2 className="text-[13.5px]">CONSSOR AI Assistant</h2>
              <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[9.5px] font-extrabold tracking-[.5px]">BETA</span>
            </div>
            <p className="mb-3 text-[12.5px] text-white/90">Hi {profile.full_name.split(" ")[0]}, how can I help you today?</p>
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

          <Tasks engagements={engagements} />

          <Panel title="New Leads" link={{ href: "/consultant/leads", label: "View all" }} className="flex-1 md:col-span-2 xl:col-span-1">
            {leads.length ? (
              <div className="divide-y divide-border/60">
                {leads.slice(0, 3).map(l => (
                  <div key={l.id} className="flex items-center gap-3 py-[11px] first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-bold">{projectTitle(l)}</div>
                      <div className="truncate text-[11px] text-muted-foreground">{l.client_name}{l.price_info && ` · ${money(l.price_info.final_price)}`}</div>
                    </div>
                    <Link href={`/consultant/leads#${l.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Review</Link>
                  </div>
                ))}
              </div>
            ) : <p className="text-[12.5px] text-muted-foreground">No new leads. We&apos;ll let you know when a project matches your expertise.</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
