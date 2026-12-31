"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { clearClient, errorMessage, getJSON, getStoredClient, postJSON } from "@/portals/client/lib/api";
import { unreadCount } from "@/portals/client/lib/portal";
import type { ChatMessage, ClientProfile, Engagement, Notification, Payment, Quote, Stats, StoredClient } from "@/portals/client/lib/types";

const readKey = (clientId: string) => `conssor_client_read_${clientId}`;

export interface PortalData {
  profile: ClientProfile;
  stats: Stats;
  quotes: Quote[];
  engagements: Engagement[];
  payments: Payment[];
}

interface PortalContextValue {
  client: StoredClient | null;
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
  logout: () => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

/** Loads the signed-in client's data once and shares it with the shell and every page. */
export function PortalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublic = pathname === "/client/login" || pathname === "/client";

  const [client, setClient] = useState<StoredClient | null>(null);
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState("");
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({});
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [readAt, setReadAt] = useState<Record<string, string>>({});

  const clientId = client?.client_id;

  useEffect(() => {
    if (isPublic) return;
    const stored = getStoredClient();
    if (!stored) { router.replace("/client/login"); return; }
    setClient(prev => (prev?.client_id === stored.client_id ? prev : stored));
  }, [isPublic, pathname, router]);

  const fetchData = useCallback(async (id: string): Promise<PortalData> => {
    const base = `/client/${id}`;
    const [overview, quotes, engagements, payments] = await Promise.all([
      getJSON<{ client: ClientProfile; stats: Stats }>(`${base}/overview/`),
      getJSON<{ client: Partial<ClientProfile>; quotes: Quote[] }>(`${base}/quotes/`),
      getJSON<{ engagements: Engagement[] }>(`${base}/engagements/`),
      getJSON<{ payments: Payment[] }>(`${base}/payments/`),
    ]);
    return {
      // The quotes endpoint adds the phone number and project summary
      profile: { ...overview.client, ...quotes.client },
      stats: overview.stats,
      quotes: quotes.quotes,
      engagements: engagements.engagements,
      payments: payments.payments,
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!clientId) return;
    setError("");
    try {
      setData(await fetchData(clientId));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [clientId, fetchData]);

  useEffect(() => {
    if (!clientId) return;
    let stale = false;
    setData(null);
    setThreads({});
    setNotifications([]);
    setError("");
    try {
      setReadAt(JSON.parse(localStorage.getItem(readKey(clientId)) || "{}"));
    } catch {
      setReadAt({});
    }
    fetchData(clientId)
      .then(d => { if (!stale) setData(d); })
      .catch(err => { if (!stale) setError(errorMessage(err)); });
    return () => { stale = true; };
  }, [clientId, fetchData]);

  const loadThread = useCallback(async (engagementId: string) => {
    const d = await getJSON<{ messages: ChatMessage[] }>(`/engagements/${engagementId}/messages/`);
    setThreads(prev => ({ ...prev, [engagementId]: d.messages }));
  }, []);

  useEffect(() => {
    if (!clientId || isPublic) return;
    let stale = false;
    const load = () => getJSON<{ notifications: Notification[] }>(`/client/${clientId}/notifications/`)
      .then(d => { if (!stale) setNotifications(d.notifications); })
      .catch(() => {});
    load();
    const timer = setInterval(load, 15_000);
    return () => { stale = true; clearInterval(timer); };
  }, [clientId, isPublic]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: true } : n)));
    postJSON(`/notifications/${id}/read/`, {}).catch(() => {});
  }, []);

  const engagements = data?.engagements;
  useEffect(() => {
    if (!engagements || isPublic) return;
    const poll = () => engagements
      .filter(e => e.consultant)
      .forEach(e => { loadThread(e.id).catch(() => {}); });
    poll();
    const timer = setInterval(poll, 20_000);
    return () => clearInterval(timer);
  }, [engagements, isPublic, loadThread]);

  const markRead = useCallback((engagementId: string) => {
    if (!clientId) return;
    setReadAt(prev => {
      const next = { ...prev, [engagementId]: new Date().toISOString() };
      localStorage.setItem(readKey(clientId), JSON.stringify(next));
      return next;
    });
  }, [clientId]);

  const logout = useCallback(() => {
    clearClient();
    window.location.href = "/";
  }, []);

  const unread = useMemo(
    () => Object.fromEntries(Object.entries(threads).map(([id, msgs]) => [id, unreadCount(msgs, readAt[id])])),
    [threads, readAt],
  );
  const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0);

  return (
    <PortalContext.Provider value={{ client, data, error, refresh, threads, loadThread, markRead, unread, unreadTotal, notifications, markNotificationRead, logout }}>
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
  if (!data) throw new Error("usePortalData must be used inside a loaded portal page");
  return data;
}
