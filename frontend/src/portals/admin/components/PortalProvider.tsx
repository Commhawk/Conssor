"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { errorMessage, getJSON, getUser, parseLogin, postJSON, storedLogin, type StoredUser } from "@/portals/admin/lib/api";
import type { Client, Consultant, Engagement, Lead, Notification, Payment, Payout, Ticket } from "@/portals/admin/lib/types";

export interface PortalData {
  leads: Lead[];
  clients: Client[];
  consultants: Consultant[];
  engagements: Engagement[];
  payments: Payment[];
  payouts: Payout[];
  tickets: Ticket[];
  loadedAt: number;
}

interface PortalContextValue {
  user: StoredUser | null;
  data: PortalData | null;
  error: string;
  refresh: () => Promise<void>;
  notifications: Notification[];
  markNotificationRead: (id: string) => void;
  /** Whether the last background check reached the server, and when that was. */
  connection: { ok: boolean; at: number } | null;
}

const PortalContext = createContext<PortalContextValue | null>(null);

const getTickets = () => getJSON<{ tickets: Ticket[] }>("/admin/disputes/").then(d => d.tickets);

async function fetchData(): Promise<PortalData> {
  const [leads, clients, consultants, engagements, money, tickets] = await Promise.all([
    getJSON<{ leads: Lead[] }>("/admin/leads/"),
    getJSON<{ clients: Client[] }>("/admin/clients/"),
    getJSON<{ consultants: Consultant[] }>("/admin/consultants/"),
    getJSON<{ engagements: Engagement[] }>("/admin/projects/all/"),
    getJSON<{ payments: Payment[]; payouts: Payout[] }>("/admin/payments/"),
    getTickets(),
  ]);
  return { ...leads, ...clients, ...consultants, ...engagements, ...money, tickets, loadedAt: Date.now() };
}

const noSubscription = () => () => {};

/** Loads the platform's data once and shares it with the shell and every page. */
export function PortalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublic = pathname === "/admin/login";

  // Signing in or out always changes the page, so the login is read again then
  const login = useSyncExternalStore(noSubscription, storedLogin, () => null);
  const user = useMemo(() => parseLogin(login), [login]);
  const token = user?.token;

  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState("");
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [connection, setConnection] = useState<PortalContextValue["connection"]>(null);

  useEffect(() => {
    if (!isPublic && !getUser()) router.replace("/admin/login");
  }, [isPublic, router]);

  const refresh = useCallback(() => fetchData()
    .then(d => { setData(d); setError(""); })
    .catch(err => setError(errorMessage(err))), []);

  useEffect(() => {
    if (token && !isPublic) refresh();
  }, [token, isPublic, refresh]);

  useEffect(() => {
    if (!token || isPublic) return;
    let stale = false;
    let newest: string | undefined;
    const load = () => Promise.all([getJSON<{ notifications: Notification[] }>("/admin/notifications/"), getTickets()])
      .then(([d, tickets]) => {
        if (stale) return;
        setConnection({ ok: true, at: Date.now() });
        setNotifications(d.notifications);
        setData(prev => prev && { ...prev, tickets });
        // A new notification means a project changed
        const id = d.notifications[0]?.id ?? "";
        if (newest !== undefined && newest !== id) refresh();
        newest = id;
      })
      .catch(() => { if (!stale) setConnection({ ok: false, at: Date.now() }); });
    load();
    const timer = setInterval(load, 10_000);
    return () => { stale = true; clearInterval(timer); };
  }, [token, isPublic, refresh]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: true } : n)));
    postJSON(`/notifications/${id}/read/`, {}).catch(() => {});
  }, []);

  return (
    <PortalContext.Provider value={{ user, data, error, refresh, notifications, markNotificationRead, connection }}>
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside PortalProvider");
  return ctx;
}

/** For pages: the shell only renders them once data is loaded. */
export function usePortalData() {
  const { data } = usePortal();
  if (!data) throw new Error("usePortalData must be used inside a loaded page");
  return data;
}
