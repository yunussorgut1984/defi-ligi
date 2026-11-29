import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { unregisterPush } from './notifications';
import { supabase } from './supabase';
import type { Player } from './types';

interface AuthState {
  session: Session | null;
  /** Giriş yapan kullanıcının oyuncu kaydı. */
  me: Player | null;
  loading: boolean;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async (s: Session | null) => {
    if (!s) {
      setMe(null);
      return;
    }
    const { data } = await supabase.from('players').select('*').eq('user_id', s.user.id).maybeSingle();
    setMe(data ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadMe(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Supabase önerisi: callback içinde doğrudan await etmeyin.
      setTimeout(() => loadMe(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadMe]);

  // Kendi kaydım değişince (onay, sıra, durum) güncelle.
  useEffect(() => {
    if (!me?.id) return;
    const ch = supabase
      .channel(`me-${me.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'players', filter: `id=eq.${me.id}` }, (p) =>
        setMe(p.new as Player),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [me?.id]);

  const value = useMemo<AuthState>(
    () => ({
      session,
      me,
      loading,
      refreshMe: () => loadMe(session),
      signOut: async () => {
        await unregisterPush();
        await supabase.auth.signOut();
      },
    }),
    [session, me, loading, loadMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return ctx;
}
