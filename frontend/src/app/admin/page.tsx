"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, ChartLine, CircleCheck, FileText, ShieldCheck, Sparkles, TriangleAlert, Wallet, Zap } from "lucide-react";
import { ASSISTANT_PROMPTS, useAssistant } from "@/portals/admin/components/Assistant";
import KycReviewDialog from "@/portals/admin/components/KycReviewDialog";
import { usePortal, usePortalData } from "@/portals/admin/components/PortalProvider";
import { Empty, IconTile, PageHead, Panel, Person, Pill, StatCard, Table } from "@/portals/admin/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { daysUntil, money, moneyShort, plural } from "@/lib/format";
import { buildTasks, daysAgo, kycType, leadBadge, monthlyTotals, needsConsultant, sumPaid, waitingKyc } from "@/portals/admin/lib/portal";
import { cn } from "@/lib/utils";

const PROMPT_ICONS = [CircleCheck, ChartLine, TriangleAlert];

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** This month's fees against last month's, or just this month's when there is nothing to compare with. */
function feeTrend(months: { fee: number }[]): { foot: string; footTone?: "up" } {
  const [last, current] = months.slice(-2).map(m => m.fee);
  if (!last || !current) return { foot: `${money(current)} this month` };
  const change = Math.round(((current - last) / last) * 100);
  return { foot: `${change >= 0 ? "+" : ""}${change}% vs last month`, footTone: change > 0 ? "up" : undefined };
}

function PlatformStatus() {
  const { connection } = usePortal();
  const { consultants, engagements, payouts, loadedAt } = usePortalData();
  const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const kyc = waitingKyc(consultants).length;
  const unassigned = engagements.filter(needsConsultant).length;
  const owed = payouts.filter(p => p.status !== "paid").length;
  const offline = connection?.ok === false;

  const rows = [
    { label: "Demo data", value: offline ? "Not available" : "Loaded", tone: offline ? "bg-rose-600" : "bg-emerald-500" },
    { label: "Last update", value: time(connection?.ok ? connection.at : loadedAt), tone: offline ? "bg-amber-500" : "bg-emerald-500" },
    { label: "Document review queue", value: kyc ? `${kyc} waiting` : "Clear", tone: kyc ? "bg-amber-500" : "bg-emerald-500" },
    { label: "Consultant matching", value: unassigned ? `${unassigned} unassigned` : "Clear", tone: unassigned ? "bg-amber-500" : "bg-emerald-500" },
    { label: "Payouts", value: owed ? `${owed} outstanding` : "Clear", tone: owed ? "bg-amber-500" : "bg-emerald-500" },
  ];

  return (
    <Panel title="Platform Status">
      <dl className="divide-y divide-border/60">
        {rows.map(r => (
          <div key={r.label} className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", r.tone)} />
            <dt className="flex-1 text-[12.8px] font-semibold text-muted-foreground">{r.label}</dt>
            <dd className="text-[12.5px] font-extrabold">{r.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export default function DashboardPage() {
  const { user } = usePortal();
  const data = usePortalData();
  const { leads, consultants, engagements, payments, tickets } = data;
  const { openAssistant } = useAssistant();

  const fresh = leads.filter(l => l.pipeline_stage === "submitted");
  const thisWeek = leads.filter(l => daysUntil(l.submitted_at) > -7).length;
  const kyc = waitingKyc(consultants);
  const active = engagements.filter(e => e.status === "active");
  const cases = tickets.filter(t => t.status !== "resolved");
  const escalated = cases.filter(t => t.status === "escalated").length;
  const tasks = buildTasks(data);

  return (
    <>
      <PageHead title={`${greeting()}, ${(user?.name || "Admin").split(" ")[0]} 👋`} sub="Here's what needs your attention across the platform today." />

      <div className="grid grid-cols-2 gap-3.5 max-xl:[&>*:last-child]:col-span-2 xl:grid-cols-5">
        <StatCard href="/admin/leads" label="New Leads" value={fresh.length} icon={Zap} tone="steel" foot={thisWeek ? `+${thisWeek} this week` : "None this week"} footTone={thisWeek ? "up" : undefined} />
        <StatCard href="/admin/kyc" label="Pending KYC" value={kyc.length} icon={ShieldCheck} tone="ink" foot={kyc.length ? `Oldest from ${daysAgo(kyc[0].days)}` : "Nothing to review"} footTone={kyc.length ? "warn" : undefined} />
        <StatCard href="/admin/engagements" label="Active Engagements" value={active.length} icon={CalendarDays} tone="brass" foot={`Across ${plural(new Set(active.map(e => e.client_id)).size, "client")}`} />
        <StatCard href="/admin/disputes" label="Open Disputes" value={cases.length} icon={TriangleAlert} tone="rose" foot={escalated ? `${escalated} need${escalated === 1 ? "s" : ""} your reply` : "None escalated"} footTone={escalated ? "warn" : undefined} />
        <StatCard href="/admin/payments" label="Platform Revenue" value={moneyShort(sumPaid(payments, "fee"))} icon={Wallet} tone="green" {...feeTrend(monthlyTotals(payments, 2))} />
      </div>

      {/* Two independent columns; the last row in each grows so both end on the same line */}
      <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          <Panel title="Recent Leads" link={{ href: "/admin/leads", label: "View all leads" }}>
            {leads.length ? (
              <Table min="min-w-[620px]" head={<><th>Lead</th><th>Interest</th><th>Value</th><th>Status</th><th><span className="sr-only">Actions</span></th></>}>
                {leads.slice(0, 5).map(l => (
                  <tr key={l.id}>
                    <td><Person name={l.organization_name} sub={l.contact_email} /></td>
                    <td className="text-muted-foreground">{l.domain}</td>
                    <td className="font-bold">{money(l.estimated_value)}</td>
                    <td><Pill tone={leadBadge(l.pipeline_stage).tone}>{leadBadge(l.pipeline_stage).label}</Pill></td>
                    <td className="text-right"><Link href={`/admin/leads?show=${l.id}`} aria-label={`Open ${l.organization_name}`} className={buttonVariants({ variant: "outline", size: "icon" })}><ArrowRight /></Link></td>
                  </tr>
                ))}
              </Table>
            ) : <Empty icon={Zap} title="No leads yet">Clients referred by consultants appear here.</Empty>}
          </Panel>

          <div className="grid flex-1 grid-cols-1 gap-[22px] lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Panel title="Pending KYC Review" link={{ href: "/admin/kyc", label: "Open queue" }}>
              {kyc.length ? (
                <ul className="divide-y divide-border/60">
                  {kyc.slice(0, 5).map(item => (
                    <li key={item.doc.id} className="flex items-center gap-3 py-[11px] first:pt-0 last:pb-0">
                      <IconTile icon={FileText} tone="ink" size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.8px] font-bold">{item.consultant.full_name} — {kycType(item.doc.type)}</div>
                        <div className="text-[11px] text-muted-foreground">Submitted {daysAgo(item.days)}</div>
                      </div>
                      <KycReviewDialog item={item} />
                    </li>
                  ))}
                </ul>
              ) : <Empty icon={ShieldCheck} title="The queue is empty">New documents appear here when a consultant uploads them.</Empty>}
            </Panel>
            <PlatformStatus />
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-[22px] md:grid-cols-2 xl:flex xl:flex-col xl:[&>*:last-child]:flex-1">
          <section className="rounded-2xl bg-linear-160 from-deep-2 to-deep p-[18px] text-white">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="size-4" />
              <h2 className="text-[13.5px]">CONSSOR AI Assistant</h2>
              <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[9.5px] font-extrabold tracking-[.5px]">BETA</span>
            </div>
            <p className="mb-3 text-[12.5px] text-white/90">Ops copilot for the admin team. Ask for summaries, flag risk, or draft responses.</p>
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

          <Panel title="Ops Tasks">
            {tasks.length ? (
              <div className="divide-y divide-border/60">
                {tasks.slice(0, 6).map(t => (
                  <Link key={t.id} href={t.href} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0 hover:text-primary-hover">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.8px] leading-snug font-bold">{t.title}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{t.sub}</span>
                    </span>
                    <Pill tone={t.tone}>{t.priority}</Pill>
                  </Link>
                ))}
              </div>
            ) : <p className="text-[12.5px] text-muted-foreground">Nothing needs you right now.</p>}
            {tasks.length > 6 && <p className="mt-2 border-t pt-2.5 text-[11.5px] font-semibold text-muted-foreground">And {tasks.length - 6} more</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
