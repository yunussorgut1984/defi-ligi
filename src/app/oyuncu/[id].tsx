/** Oyuncu profili: istatistik, en iyi sıra, karşılaşma geçmişi (head-to-head) ve son maçlar (CLAUDE.md 7.4). */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Badge, Body, Card, Loading, Screen, Title, theme } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDate, formatSets } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import type { Challenge } from '@/lib/types';

export default function PlayerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useAuth();
  const { byId } = useLeague();
  const p = byId.get(id);
  const [matches, setMatches] = useState<Challenge[] | null>(null);
  const [best, setBest] = useState<number | null>(null);

  useEffect(() => {
    if (!id) return;
    supabase
      .from('challenges')
      .select('*')
      .or(`challenger_id.eq.${id},defender_id.eq.${id}`)
      .eq('status', 'tamamlandi')
      .order('resolved_at', { ascending: false })
      .limit(200)
      .then(({ data }) => setMatches(data ?? []));
    supabase
      .from('rank_history')
      .select('new_rank')
      .eq('player_id', id)
      .not('new_rank', 'is', null)
      .order('new_rank', { ascending: true })
      .limit(1)
      .then(({ data }) => setBest(data?.[0]?.new_rank ?? null));
  }, [id]);

  if (!p || matches === null) return <Loading />;

  const wins = matches.filter((m) => m.winner_id === p.id).length;
  const losses = matches.length - wins;
  const pct = matches.length ? Math.round((wins / matches.length) * 100) : null;
  const h2h = me && me.id !== p.id ? matches.filter((m) => m.challenger_id === me.id || m.defender_id === me.id) : [];
  const h2hWins = h2h.filter((m) => m.winner_id === me?.id).length;

  return (
    <Screen>
      <Stack.Screen options={{ title: p.full_name }} />
      <Card>
        <Title>{p.full_name}</Title>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {p.rank !== null && <Badge text={`${p.rank}. sıra`} color={theme.primary} />}
          {p.status === 'tatilde' && <Badge text="Tatilde" color={theme.info} />}
          {p.status === 'kirmizi' && <Badge text="Kırmızı" color={theme.red} />}
        </View>
        <Body>
          Galibiyet: {wins} · Mağlubiyet: {losses}
          {pct !== null ? ` · %${pct}` : ''}
        </Body>
        {(best ?? p.rank) !== null && <Body muted>En iyi sıra: {Math.min(best ?? Infinity, p.rank ?? Infinity)}.</Body>}
      </Card>

      {me && me.id !== p.id && (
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
