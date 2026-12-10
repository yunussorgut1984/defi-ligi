/** Lig akışı: son maçlar, lige katılanlar ve bu ayın yükselenleri. */
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Body, Card, ErrorText, Loading, Title, theme } from '@/components/ui';
import { formatDateTime, formatSets } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { buildFeed, monthStart, rankMovers, type FeedItem } from '@/lib/stats';
import { supabase } from '@/lib/supabase';
import type { Challenge, Player, RankHistory } from '@/lib/types';

const FEED_SIZE = 50;

export default function FeedScreen() {
  const { ladder, byId, openChallenges } = useLeague();
  const [matches, setMatches] = useState<Challenge[] | null>(null);
  const [history, setHistory] = useState<RankHistory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const since = monthStart(new Date()).toISOString();
    const m = await supabase.from('challenges').select('*').eq('status', 'tamamlandi').order('resolved_at', { ascending: false }).limit(FEED_SIZE);
    if (m.error) {
      setError('Akış yüklenemedi. Aşağı çekerek yenileyin.');
      return;
    }
    const ids = (m.data ?? []).map((c) => c.id);
    const [climbs, joins, month] = await Promise.all([
      ids.length
        ? supabase.from('rank_history').select('*').eq('reason', 'defi_galibiyet').in('challenge_id', ids)
        : Promise.resolve({ data: [] as RankHistory[], error: null }),
      supabase.from('rank_history').select('*').in('reason', ['yonetici_onay', 'yonetici_ekle']).is('old_rank', null).order('created_at', { ascending: false }).limit(20),
      supabase.from('rank_history').select('*').gte('created_at', since).order('created_at', { ascending: true }).limit(5000),
    ]);
    setError(climbs.error || joins.error || month.error ? 'Akışın bir kısmı yüklenemedi.' : null);
    setMatches(m.data ?? []);
    // Aynı kayıt birden çok sorgudan gelebilir: id ile tekilleştir
    const all = new Map<number, RankHistory>();
    for (const h of [...(climbs.data ?? []), ...(joins.data ?? []), ...(month.data ?? [])]) all.set(h.id, h);
    setHistory([...all.values()]);
  }, []);

  // Bir defi sonuçlanınca açık defiler değişir → akışı tazele
  useEffect(() => {
    load();
  }, [load, openChallenges]);

  const feed = useMemo(() => (matches ? buildFeed(matches, history, FEED_SIZE) : []), [matches, history]);
  const movers = useMemo(() => {
    const since = monthStart(new Date());
    return rankMovers(history.filter((h) => new Date(h.created_at) >= since), ladder, since);
  }, [history, ladder]);
  const risers = movers.filter((m) => m.gain > 0).slice(0, 3);

  if (matches === null) return error ? <ErrorText message={error} /> : <Loading />;

  const name = (id: string) => byId.get(id)?.full_name ?? 'Silinmiş oyuncu';

  return (
    <FlatList
      data={feed}
      keyExtractor={(f) => (f.kind === 'mac' ? `m-${f.match.id}` : `k-${f.playerId}-${f.at}`)}
      contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 32 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      ListHeaderComponent={
        <View style={{ gap: 8 }}>
          <ErrorText message={error} />
          {risers.length > 0 && (
            <Card>
              <Title>Bu ayın yükselenleri</Title>
              {risers.map((r, i) => (
                <Pressable
                  key={r.playerId}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/oyuncu/[id]', params: { id: r.playerId } })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
                >
                  <Text style={{ fontSize: 20, width: 28 }}>{['🥇', '🥈', '🥉'][i]}</Text>
                  <Text style={{ flex: 1, fontWeight: '600', color: theme.text }} numberOfLines={1}>
                    {name(r.playerId)}
                  </Text>
                  <Text style={{ color: theme.primary, fontWeight: '800' }}>
                    ↑{r.gain} ({r.from}. → {r.to}.)
                  </Text>
                </Pressable>
              ))}
            </Card>
          )}
          <Title>Son olaylar</Title>
        </View>
      }
      ListEmptyComponent={<Body muted center>Henüz tamamlanmış maç yok.</Body>}
      renderItem={({ item }) => <FeedRow item={item} name={name} byId={byId} />}
    />
  );
}

function FeedRow({ item, name, byId }: { item: FeedItem; name: (id: string) => string; byId: Map<string, Player> }) {
  if (item.kind === 'katildi') {
    return (
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/oyuncu/[id]', params: { id: item.playerId } })}>
        <Card style={{ paddingVertical: 10 }}>
          <Body>
            👋 <Text style={{ fontWeight: '700' }}>{name(item.playerId)}</Text> lige katıldı, {item.rank}. sıradan başladı.
          </Body>
          <Body muted>{formatDateTime(item.at)}</Body>
        </Card>
      </Pressable>
    );
  }

  const m = item.match;
  const c = name(m.challenger_id);
  const d = name(m.defender_id);
  const challengerWon = m.winner_id === m.challenger_id;
  let icon = '🎾';
  let text: string;
  switch (m.result_type) {
    case 'hukmen_red':
      icon = '🏳️';
      text = `${d} defiyi reddetti; ${c} hükmen kazandı${item.newRank ? ` ve ${item.newRank}. sıraya yükseldi` : ''}.`;
      break;
    case 'hukmen_cevapsiz':
      icon = '⏰';
      text = `${d} defiye süresinde cevap vermedi; ${c} hükmen kazandı${item.newRank ? ` ve ${item.newRank}. sıraya yükseldi` : ''}.`;
      break;
    case 'cifte_hukmen':
      icon = '⚠️';
      text = `${c} – ${d} maçı süresinde oynanmadı; iki oyuncu da hükmen mağlup sayıldı.`;
      break;
    default:
      if (challengerWon) {
        icon = '🚀';
        text = `Defiyi ${c} kazandı${item.newRank ? ` ve ${item.newRank}. sıraya yükseldi` : ''}.`;
      } else {
        icon = '🛡️';
        text = `${d} defiyi geri çevirdi, sırasını korudu.`;
      }
      if (m.result_type === 'yonetici') text += ' (Yönetici kararı)';
  }

  const target = m.winner_id && byId.has(m.winner_id) ? m.winner_id : m.challenger_id;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/oyuncu/[id]', params: { id: target } })}>
      <Card style={{ paddingVertical: 10 }}>
        <Text style={{ fontWeight: '700', color: theme.text }}>
          {icon} {c} › {d}
          {m.sets ? `   ${formatSets(m.sets)}` : ''}
        </Text>
        <Body>{text}</Body>
        <Body muted>{formatDateTime(m.resolved_at)}</Body>
      </Card>
    </Pressable>
  );
}
