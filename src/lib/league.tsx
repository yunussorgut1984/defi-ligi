/**
 * Lig verisi: sıralama, açık teklifler, tatil/kırmızı kayıtları ve ayarlar.
 * Realtime ile herhangi bir değişiklikte yeniden yüklenir (100 oyuncu için tüm veriyi çekmek hızlıdır).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, type LeagueSettings, type PlayerState } from '@/rules';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { OPEN_CHALLENGE, type Absence, type Challenge, type Player, type Settings } from './types';

interface LeagueState {
  players: Player[];
  /** Sıralamadakiler, sıraya göre */
  ladder: Player[];
  byId: Map<string, Player>;
  openChallenges: Challenge[];
  /** player_id → açık teklif id */
  locks: Map<string, string>;
  absences: Absence[];
  settings: Settings | null;
  loading: boolean;
  reload: () => Promise<void>;
}

const LeagueContext = createContext<LeagueState | null>(null);

export function LeagueProvider({ children }: { children: ReactNode }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [openChallenges, setOpen] = useState<Challenge[]>([]);
  const [locks, setLocks] = useState<Map<string, string>>(new Map());
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    const [p, c, l, a, s] = await Promise.all([
      supabase.from('players').select('*'),
      supabase.from('challenges').select('*').in('status', OPEN_CHALLENGE),
      supabase.from('open_challenge_locks').select('*'),
      supabase.from('absences').select('*').is('ended_at', null).is('cancelled_at', null),
      supabase.from('league_settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    if (p.data) setPlayers(p.data);
    if (c.data) setOpen(c.data);
    if (l.data) setLocks(new Map(l.data.map((x) => [x.player_id, x.challenge_id])));
    if (a.data) setAbsences(a.data);
    if (s.data) setSettings(s.data);
    setLoading(false);
  }, []);

  // Veriler yalnızca giriş yapmış kullanıcıya açık (RLS): oturum değişince baştan yükle ve aboneliği yenile.
  const userId = useAuth().session?.user.id ?? null;

  useEffect(() => {
    if (!userId) {
      setPlayers([]);
      setOpen([]);
      setLocks(new Map());
      setAbsences([]);
      return;
    }
    reload();
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(reload, 300);
    };
    const ch = supabase
      .channel('league')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'challenges' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'open_challenge_locks' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absences' }, schedule)
      .subscribe();
    // Realtime kopsa bile süre dolumlarını kaçırmamak için dakikada bir yenile.
    const interval = setInterval(reload, 60000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(interval);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [reload, userId]);

  const value = useMemo<LeagueState>(() => {
    const ladder = players.filter((p) => p.rank !== null).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
    return {
      players,
      ladder,
      byId: new Map(players.map((p) => [p.id, p])),
      openChallenges,
      locks,
      absences,
      settings,
      loading,
      reload,
    };
  }, [players, openChallenges, locks, absences, settings, loading, reload]);

  return <LeagueContext.Provider value={value}>{children}</LeagueContext.Provider>;
}

export function useLeague() {
  const ctx = useContext(LeagueContext);
  if (!ctx) throw new Error('useLeague, LeagueProvider içinde kullanılmalı');
  return ctx;
}

/** Kural motoruna (src/rules) verilecek oyuncu durumu. */
export function toPlayerState(p: Player, locks: Map<string, string>): PlayerState {
  return {
    id: p.id,
    status: p.status as PlayerState['status'],
    rank: p.rank,
    hasOpenChallenge: locks.has(p.id),
    waitingUntil: p.waiting_until ? new Date(p.waiting_until) : null,
    vacationDelayed: p.vacation_delayed,
  };
}

/** Sunucudaki league_settings → kural motoru ayarları */
export function toRuleSettings(s: Settings | null): LeagueSettings {
  if (!s) return DEFAULT_SETTINGS;
  return {
    challengeRange: s.challenge_range,
    responseHour: s.response_hour,
    playDays: s.play_days,
    noShowPenalty: s.no_show_penalty,
    vacationsPerSeason: s.vacations_per_season,
    vacationDays: s.vacation_days,
    redInitialDrop: s.red_initial_drop,
    redWeeklyDrop: s.red_weekly_drop,
    seasonStartMonth: s.season_start_month,
    seasonEndMonth: s.season_end_month,
    endOfSeasonBlackoutDays: s.end_of_season_blackout_days,
  };
}
