"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { errorMessage, getJSON, getUser, postJSON, type StoredUser } from "@/portals/consultant/lib/api";
import { unreadCount } from "@/portals/consultant/lib/portal";
import type { ChatMessage, Engagement, Lead, Notification, Payment, Payout, Profile, Referral } from "@/portals/consultant/lib/types";

const readKey = (consultantId: string) => `conssor_consultant_read_${consultantId}`;

export interface PortalData {
  profile: Profile;
  engagements: Engagement[];
  leads: Lead[];
  referrals: Referral[];
  payments: Payment[];
  payouts: Payout[];
}

interface PortalContextValue {
  user: StoredUser | null;
  data: PortalData | null;
  error: string;
  refresh: () => Promise<void>;
  threads: Record<string, ChatMessage[]>;
  loadThread: (engagementId: string) => Promise<void>;
  markRead: (engagementId: string) => void;
  unread: Record<string, number>;
  unreadTotal: number;
  notifications: Notification[];
  markNotificationRead: (id: string) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

async function fetchData(id: string): Promise<PortalData> {
  const [profile, clients, leads, referrals, earnings] = await Promise.all([
    getJSON<{ profile: Profile }>(`/consultant/profile/${id}/`),
    getJSON<{ clients: (Omit<Engagement, "client_id"> & { engagement_id: string })[] }>(`/consultant/${id}/clients/`),
    getJSON<{ leads: Lead[] }>(`/consultant/${id}/assigned-leads/`),
    getJSON<{ referrals: Referral[] }>(`/consultant/${id}/referrals/`),
    getJSON<{ payments: Payment[]; payouts: Payout[] }>(`/consultant/${id}/earnings/`),
  ]);
  return {
    profile: profile.profile,
    // The API's "id" is the client's; pages work with projects
    engagements: clients.clients.map(({ engagement_id, ...c }) => ({ ...c, id: engagement_id, client_id: c.id })),
    leads: leads.leads,
    referrals: referrals.referrals,
    payments: earnings.payments,
    payouts: earnings.payouts,
  };
}

/** Loads the signed-in consultant's data once and shares it with the shell and every page. */
export function PortalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublic = pathname === "/consultant/login" || pathname === "/consultant";

  const [user, setUser] = useState<StoredUser | null>(null);
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState("");
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({});
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [readAt, setReadAt] = useState<Record<string, string>>({});

  const consultantId = user?.consultant_id;

  useEffect(() => {
    if (isPublic) return;
    const stored = getUser();
    if (!stored) { router.replace("/consultant/login"); return; }
    setUser(prev => (prev?.consultant_id === stored.consultant_id ? prev : stored));
  }, [isPublic, pathname, router]);

  const refresh = useCallback(async () => {
    if (!consultantId) return;
    setError("");
    try {
      setData(await fetchData(consultantId));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [consultantId]);

  useEffect(() => {
    if (!consultantId) return;
    let stale = false;
    setData(null);
    setThreads({});
    setNotifications([]);
    setError("");
    try {
      setReadAt(JSON.parse(localStorage.getItem(readKey(consultantId)) || "{}"));
    } catch {
      setReadAt({});
    }
    fetchData(consultantId)
      .then(d => { if (!stale) setData(d); })
      .catch(err => { if (!stale) setError(errorMessage(err)); });
    return () => { stale = true; };
  }, [consultantId]);

  const loadThread = useCallback(async (engagementId: string) => {
    const d = await getJSON<{ messages: ChatMessage[] }>(`/engagements/${engagementId}/messages/`);
    setThreads(prev => ({ ...prev, [engagementId]: d.messages }));
  }, []);

  useEffect(() => {
    if (!consultantId || isPublic) return;
    let stale = false;
    let newest: string | undefined;
    const load = () => getJSON<{ notifications: Notification[] }>(`/consultant/${consultantId}/notifications/`)
      .then(d => {
        if (stale) return;
        setNotifications(d.notifications);
        // A new notification means a lead, quote or certificate changed
        const id = d.notifications[0]?.id ?? "";
        if (newest !== undefined && newest !== id) refresh();
        newest = id;
      })
      .catch(() => {});
    load();
    const timer = setInterval(load, 10_000);
    return () => { stale = true; clearInterval(timer); };
  }, [consultantId, isPublic, refresh]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: true } : n)));
    postJSON(`/notifications/${id}/read/`, {}).catch(() => {});
  }, []);

  const engagements = data?.engagements;
  useEffect(() => {
    if (!engagements || isPublic) return;
    const poll = () => engagements.forEach(e => { loadThread(e.id).catch(() => {}); });
    poll();
    const timer = setInterval(poll, 20_000);
    return () => clearInterval(timer);
  }, [engagements, isPublic, loadThread]);

  const markRead = useCallback((engagementId: string) => {
    if (!consultantId) return;
    setReadAt(prev => {
      const next = { ...prev, [engagementId]: new Date().toISOString() };
      localStorage.setItem(readKey(consultantId), JSON.stringify(next));
      return next;
    });
  }, [consultantId]);

  const unread = useMemo(
    () => Object.fromEntries(Object.entries(threads).map(([id, msgs]) => [id, unreadCount(msgs, readAt[id])])),
    [threads, readAt],
  );
  const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0);

  return (
    <PortalContext.Provider value={{ user, data, error, refresh, threads, loadThread, markRead, unread, unreadTotal, notifications, markNotificationRead }}>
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
