/** Oyuncu profili: form, istatistik, rozetler, karşılaşma geçmişi (head-to-head) ve son maçlar (CLAUDE.md 7.4). */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { BadgeGrid, FormChips, StatBox } from '@/components/Stats';
import { Badge, Body, Card, Loading, Screen, Title, theme } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDate, formatSets } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { earnedBadges, playerStats, recentForm } from '@/lib/stats';
import { supabase } from '@/lib/supabase';
import type { Challenge, RankHistory } from '@/lib/types';

export default function PlayerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useAuth();
  const { byId } = useLeague();
  const p = byId.get(id);
  const [matches, setMatches] = useState<Challenge[] | null>(null);
  const [history, setHistory] = useState<RankHistory[]>([]);

  useEffect(() => {
    if (!id) return;
    supabase
      .from('challenges')
      .select('*')
      .or(`challenger_id.eq.${id},defender_id.eq.${id}`)
      .eq('status', 'tamamlandi')
      .order('resolved_at', { ascending: false })
      .limit(500)
      .then(({ data }) => setMatches(data ?? []));
    supabase
      .from('rank_history')
      .select('*')
      .eq('player_id', id)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => setHistory(data ?? []));
  }, [id]);

  const stats = useMemo(() => (matches && p ? playerStats(matches, p.id) : null), [matches, p]);
  const form = useMemo(() => (matches && p ? recentForm(matches, p.id) : []), [matches, p]);
  const badges = useMemo(() => (matches && p ? earnedBadges(matches, history, p.id) : new Set<string>()), [matches, history, p]);
  const best = useMemo(() => {
    const ranks = history.filter((h) => h.new_rank !== null).map((h) => h.new_rank as number);
    if (p?.rank != null) ranks.push(p.rank);
    return ranks.length ? Math.min(...ranks) : null;
  }, [history, p]);

  if (!p || matches === null || !stats) return <Loading />;

  const isMe = me?.id === p.id;
  const h2h = me && !isMe ? matches.filter((m) => m.challenger_id === me.id || m.defender_id === me.id) : [];
  const h2hWins = h2h.filter((m) => m.winner_id === me?.id).length;
  const streak =
    stats.currentStreak > 1 ? `${stats.currentStreak} maçtır kazanıyor 🔥` : stats.currentStreak < -1 ? `Son ${-stats.currentStreak} maçı kaybetti` : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: isMe ? 'İstatistiklerim' : p.full_name }} />
      <Card>
        <Title>{p.full_name}</Title>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {p.rank !== null && <Badge text={`${p.rank}. sıra`} color={theme.primary} />}
          {p.status === 'tatilde' && <Badge text="Tatilde" color={theme.info} />}
          {p.status === 'kirmizi' && <Badge text="Kırmızı" color={theme.red} />}
        </View>
        <Body muted>Son maçlar (en yeni solda)</Body>
        <FormChips form={form} />
        {streak && <Body>{streak}</Body>}
      </Card>

      <Card>
        <Title>İstatistik</Title>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <StatBox value={stats.played} label="Maç" />
          <StatBox value={`${stats.wins}-${stats.losses}`} label="Galibiyet-Mağlubiyet" />
          <StatBox value={stats.winPct === null ? '—' : `%${stats.winPct}`} label="Galibiyet oranı" />
          <StatBox value={`${stats.setsWon}-${stats.setsLost}`} label="Set" />
          <StatBox value={`${stats.gamesWon}-${stats.gamesLost}`} label="Oyun" />
          <StatBox value={best === null ? '—' : `${best}.`} label="En iyi sıra" />
        </View>
        {stats.longestWinStreak > 1 && <Body muted>En uzun galibiyet serisi: {stats.longestWinStreak} maç</Body>}
        <Body muted>Set ve oyun sayıları skoru girilen maçlardan hesaplanır; hükmen sonuçlar yalnızca galibiyet-mağlubiyete sayılır.</Body>
      </Card>

      <Card>
        <Title>Rozetler ({badges.size})</Title>
        <BadgeGrid earned={badges} showLocked={isMe} />
      </Card>

      {me && !isMe && (
        <Card>
          <Title>Aranızdaki maçlar</Title>
          {h2h.length === 0 ? (
            <Body muted>Henüz karşılaşmadınız.</Body>
          ) : (
            <Body>
              Siz {h2hWins} – {h2h.length - h2hWins} {p.full_name}
            </Body>
          )}
        </Card>
      )}

      <Title>Son maçlar</Title>
      {matches.length === 0 && <Body muted>Henüz tamamlanmış maçı yok.</Body>}
      {matches.slice(0, 15).map((m) => {
        const opp = byId.get(m.challenger_id === p.id ? m.defender_id : m.challenger_id);
        const won = m.winner_id === p.id;
        return (
          <Card key={m.id} style={{ paddingVertical: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Badge
                text={m.result_type === 'cifte_hukmen' ? 'Çifte hükmen' : won ? 'Galibiyet' : 'Mağlubiyet'}
                color={won ? theme.primary : theme.danger}
              />
              <Body muted>{formatDate(m.resolved_at)}</Body>
            </View>
            <Body>
              {m.challenger_id === p.id ? '→ ' : '← '}
              {opp?.full_name}
              {m.sets ? `   ${formatSets(m.sets)}` : m.result_type?.startsWith('hukmen') ? '   (hükmen)' : ''}
            </Body>
          </Card>
        );
      })}
    </Screen>
  );
}
