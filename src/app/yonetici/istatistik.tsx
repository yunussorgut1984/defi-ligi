/** Yönetici lig istatistikleri: sezonun maç sayıları, hükmen/ceza oranları, en aktifler, hiç oynamayanlar, ayın hareketleri. */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StatBox } from '@/components/Stats';
import { Body, Card, ErrorText, Loading, Screen, Title, theme } from '@/components/ui';
import { toRuleSettings, useLeague } from '@/lib/league';
import { leagueStats, monthStart, rankMovers } from '@/lib/stats';
import { supabase } from '@/lib/supabase';
import type { Challenge, RankHistory } from '@/lib/types';
import { currentSeason, toIstanbul } from '@/rules';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export default function LeagueStatsScreen() {
  const { ladder, byId, settings } = useLeague();
  const rules = toRuleSettings(settings);
  const now = new Date();
  const ist = toIstanbul(now);
  // Sezon içindeysek bu sezon, sezon arasındaysak biten sezon
  const seasonYear = currentSeason(now, rules)?.startYear ?? (ist.month >= rules.seasonStartMonth ? ist.year : ist.year - 1);

  const [matches, setMatches] = useState<Challenge[] | null>(null);
  const [history, setHistory] = useState<RankHistory[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [m, h] = await Promise.all([
        supabase.from('challenges').select('*').eq('season_start_year', seasonYear).in('status', ['tamamlandi', 'iptal']).limit(5000),
        supabase.from('rank_history').select('*').gte('created_at', monthStart(new Date()).toISOString()).order('created_at').limit(5000),
      ]);
      if (m.error || h.error) setError('İstatistikler yüklenemedi.');
      setMatches(m.data ?? []);
      setHistory(h.data ?? []);
    })();
  }, [seasonYear]);

  const stats = useMemo(() => (matches ? leagueStats(matches, ladder, 10) : null), [matches, ladder]);
  const movers = useMemo(() => rankMovers(history, ladder, monthStart(new Date())), [history, ladder]);

  if (!stats) return error ? <ErrorText message={error} /> : <Loading />;

  const name = (id: string) => byId.get(id)?.full_name ?? 'Silinmiş oyuncu';
  const pct = (n: number) => (stats.completed ? `%${Math.round((n / stats.completed) * 100)}` : '—');
  const maxMonth = Math.max(1, ...stats.perMonth.map((x) => x.count));
  const onVacation = ladder.filter((p) => p.status === 'tatilde').length;
  const onRed = ladder.filter((p) => p.status === 'kirmizi').length;
  const up = movers.filter((m) => m.gain > 0).slice(0, 5);
  const down = [...movers].filter((m) => m.gain < 0).reverse().slice(0, 5);

  return (
    <Screen>
      <ErrorText message={error} />
      <Card>
        <Title>
          {seasonYear}–{seasonYear + 1} sezonu
        </Title>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <StatBox value={ladder.length} label="Sıralamadaki oyuncu" />
          <StatBox value={onVacation} label="Tatilde" />
          <StatBox value={onRed} label="Kırmızıda" />
          <StatBox value={stats.completed} label="Sonuçlanan defi" />
          <StatBox value={stats.normal} label="Oynanan maç" />
          <StatBox value={stats.cancelled} label="İptal edilen" />
        </View>
      </Card>

      <Card>
        <Title>Sonuç türleri</Title>
        <Row label="Oynanıp skoru girilen" value={`${stats.normal} (${pct(stats.normal)})`} />
        <Row label="Reddedildi → hükmen" value={`${stats.forfeitRejected} (${pct(stats.forfeitRejected)})`} />
        <Row label="Cevapsız kaldı → hükmen" value={`${stats.forfeitNoAnswer} (${pct(stats.forfeitNoAnswer)})`} />
        <Row label="Süresinde oynanmadı (çifte hükmen)" value={`${stats.doubleForfeits} (${pct(stats.doubleForfeits)})`} warn={stats.doubleForfeits > 0} />
        <Row label="Yönetici kararı" value={`${stats.adminDecisions} (${pct(stats.adminDecisions)})`} />
        {stats.forfeitPct !== null && (
          <Body muted>Defilerin %{stats.forfeitPct}'i sahada oynanmadan sonuçlandı.</Body>
        )}
      </Card>

      <Card>
        <Title>Aylara göre sonuçlanan defi</Title>
        {stats.perMonth.length === 0 && <Body muted>Bu sezon henüz sonuçlanan defi yok.</Body>}
        {stats.perMonth.map(({ month, count }) => {
          const [y, mo] = month.split('-').map(Number);
          return (
            <View key={month} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ width: 92, color: theme.text }}>
                {MONTHS[mo - 1]} {y}
              </Text>
              <View style={{ flex: 1, height: 14, backgroundColor: theme.bg, borderRadius: 4, overflow: 'hidden' }}>
                <View style={{ width: `${(count / maxMonth) * 100}%`, height: '100%', backgroundColor: theme.primary }} />
              </View>
              <Text style={{ width: 32, textAlign: 'right', fontWeight: '700', color: theme.text }}>{count}</Text>
            </View>
          );
        })}
      </Card>

      <Card>
        <Title>En aktif oyuncular</Title>
        {stats.mostActive.length === 0 && <Body muted>Henüz maç yok.</Body>}
        {stats.mostActive.map((a, i) => (
          <PlayerLine key={a.playerId} id={a.playerId} left={`${i + 1}. ${name(a.playerId)}`} right={`${a.played} maç · ${a.wins} G`} />
        ))}
      </Card>

      <Card>
        <Title>Bu sezon hiç maç yapmayanlar ({stats.inactive.length})</Title>
        {stats.inactive.length === 0 ? (
          <Body muted>Sıralamadaki herkes en az bir maç yaptı.</Body>
        ) : (
          stats.inactive.map((id) => <PlayerLine key={id} id={id} left={`${byId.get(id)?.rank ?? '—'}. ${name(id)}`} right={statusText(byId.get(id)?.status)} />)
        )}
      </Card>

      <Card>
        <Title>{MONTHS[ist.month - 1]} ayında en çok yükselenler</Title>
        {up.length === 0 && <Body muted>Bu ay henüz sıra değişikliği yok.</Body>}
        {up.map((m) => (
          <PlayerLine key={m.playerId} id={m.playerId} left={name(m.playerId)} right={`↑${m.gain} (${m.from}. → ${m.to}.)`} color={theme.primary} />
        ))}
      </Card>

      <Card>
        <Title>{MONTHS[ist.month - 1]} ayında en çok düşenler</Title>
        {down.length === 0 && <Body muted>Bu ay sıra kaybeden yok.</Body>}
        {down.map((m) => (
          <PlayerLine key={m.playerId} id={m.playerId} left={name(m.playerId)} right={`↓${-m.gain} (${m.from}. → ${m.to}.)`} color={theme.danger} />
        ))}
        <Body muted>Düşüşler defi kaybı, kırmızı, ceza ve yönetici taşımalarını kapsar.</Body>
      </Card>
    </Screen>
  );
}

function statusText(s: string | undefined) {
  return s === 'tatilde' ? 'Tatilde' : s === 'kirmizi' ? 'Kırmızı' : '';
}

function Row({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
      <Text style={{ flex: 1, color: theme.text }}>{label}</Text>
      <Text style={{ fontWeight: '700', color: warn ? theme.danger : theme.text }}>{value}</Text>
    </View>
  );
}

function PlayerLine({ id, left, right, color = theme.muted }: { id: string; left: string; right: string; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/yonetici/oyuncu/[id]', params: { id } })}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 4 }}
    >
      <Text style={{ flex: 1, color: theme.text }} numberOfLines={1}>
        {left}
      </Text>
      <Text style={{ color, fontWeight: '600' }}>{right}</Text>
    </Pressable>
  );
}
