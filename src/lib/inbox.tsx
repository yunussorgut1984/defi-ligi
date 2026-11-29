/** Uygulama içi bildirim listesi ve okunmamış sayısı (realtime). */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from './auth';
import type { Database } from './database.types';
import { supabase } from './supabase';

export type AppNotification = Database['public']['Tables']['notifications']['Row'];

interface InboxState {
  items: AppNotification[];
  unread: number;
  reload: () => Promise<void>;
  markAllRead: () => Promise<void>;
}

const InboxContext = createContext<InboxState | null>(null);

export function InboxProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const playerId = me?.id ?? null;

  const reload = useCallback(async () => {
    if (!playerId) return setItems([]);
    const { data } = await supabase.from('notifications').select('*').eq('player_id', playerId).order('id', { ascending: false }).limit(50);
    setItems(data ?? []);
  }, [playerId]);

  useEffect(() => {
    reload();
    if (!playerId) return;
    const ch = supabase
      .channel(`inbox-${playerId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `player_id=eq.${playerId}` }, reload)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [playerId, reload]);

  const value = useMemo<InboxState>(
    () => ({
      items,
      unread: items.filter((n) => !n.read_at).length,
      reload,
      markAllRead: async () => {
        await supabase.rpc('mark_notifications_read');
        await reload();
      },
    }),
    [items, reload],
  );

  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}

export function useInbox() {
  const ctx = useContext(InboxContext);
  if (!ctx) throw new Error('useInbox, InboxProvider içinde kullanılmalı');
  return ctx;
}
