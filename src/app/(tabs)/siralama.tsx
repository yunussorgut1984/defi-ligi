import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Badge, Body, Button, Card, ErrorText, Loading, theme, useConfirm } from '@/components/ui';
import { call, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { toPlayerState, toRuleSettings, useLeague } from '@/lib/league';
import type { Player } from '@/lib/types';
import { canChallenge } from '@/rules';

export default function LadderScreen() {
  const { me } = useAuth();
  const { ladder, locks, settings, loading, reload } = useLeague();
  const { confirm, modal } = useConfirm();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const rules = toRuleSettings(settings);
  const now = new Date();
  const meState = me ? toPlayerState(me, locks) : null;

  const eligible = useMemo(() => {
    const set = new Set<string>();
    if (!meState) return set;
    for (const p of ladder) if (canChallenge(meState, toPlayerState(p, locks), now, rules).ok) set.add(p.id);
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ladder, locks, me, settings]);

  // Neden teklif yapamıyorum? (hemen üstümdeki oyuncuya göre kendi durumumu kontrol et)
  const myBlock = useMemo(() => {
    if (!meState || meState.rank === null) return null;
    const above = ladder.find((p) => p.rank === (meState.rank ?? 0) - 1);
    if (!above) return 'Birinci sıradasınız 🏆';
    const r = canChallenge(meState, { ...toPlayerState(above, locks), hasOpenChallenge: false, status: 'aktif', vacationDelayed: false }, now, rules);
    return r.ok ? null : r.message;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ladder, locks, me, settings]);

  async function challenge(p: Player) {
    const ok = await confirm(
      'Defi gönder',
      `${p.rank}. sıradaki ${p.full_name} oyuncusuna defi gönderilsin mi?\n\nRakibiniz ertesi gün saat ${rules.responseHour}:00'a kadar cevap vermezse veya reddederse hükmen galip sayılırsınız.`,
      'Defi Gönder',
    );
    if (!ok) return;
    setError(null);
    setBusyId(p.id);
    try {
      await call('send_challenge', { p_defender: p.id });
      await reload();
      router.push('/defilerim');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <Loading />;

  return (
    <View style={{ flex: 1 }}>
      {modal}
      <FlatList
        data={ladder}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 12, gap: 6, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 8, marginBottom: 6 }}>
            {me?.rank != null && (
              <Card style={{ backgroundColor: theme.primary, borderColor: theme.primary }}>
                <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 15 }}>SIRANIZ</Text>
                <Text style={{ color: '#fff', fontSize: 36, fontWeight: '800' }}>{me.rank}.</Text>
                <Text style={{ color: '#fff' }}>
                  {eligible.size > 0
                    ? `${eligible.size} oyuncuya defi gönderebilirsiniz.`
                    : myBlock ?? 'Şu an defi gönderebileceğiniz uygun rakip yok.'}
                </Text>
              </Card>
            )}
            <ErrorText message={error} />
          </View>
        }
        ListEmptyComponent={<Body muted center>Henüz sıralamada oyuncu yok.</Body>}
        renderItem={({ item: p }) => {
          const isMe = p.id === me?.id;
          const canDefi = eligible.has(p.id);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Oyuncu profilini açar"
              onPress={() => router.push({ pathname: '/oyuncu/[id]', params: { id: p.id } })}
              style={[styles.row, isMe && styles.meRow, canDefi && styles.eligibleRow]}
            >
              <Text style={styles.rank}>{p.rank}</Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.name, isMe && { fontWeight: '800' }]} numberOfLines={1}>
                  {p.full_name}
                  {isMe ? ' (siz)' : ''}
                </Text>
                <StatusBadges player={p} inChallenge={locks.has(p.id)} />
              </View>
              {canDefi && <Button small title="Defi Et" loading={busyId === p.id} onPress={() => challenge(p)} />}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

function StatusBadges({ player, inChallenge }: { player: Player; inChallenge: boolean }) {
  const badges: Array<{ text: string; color: string }> = [];
  if (player.status === 'tatilde') badges.push({ text: 'Tatilde', color: theme.info });
  if (player.status === 'kirmizi') badges.push({ text: 'Kırmızı', color: theme.red });
  if (inChallenge) badges.push({ text: 'Defide', color: theme.warning });
  if (player.vacation_delayed) badges.push({ text: 'Tatile çıkıyor', color: theme.info });
  if (player.role === 'admin') badges.push({ text: 'Yönetici', color: theme.muted });
  if (badges.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {badges.map((b) => (
        <Badge key={b.text} text={b.text} color={b.color} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.card,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: theme.border,
    minHeight: 56,
  },
  meRow: { borderColor: theme.primary, borderWidth: 2 },
  eligibleRow: { backgroundColor: '#F3F9E3' },
  rank: { width: 34, fontSize: 18, fontWeight: '800', color: theme.primary, textAlign: 'center' },
  name: { fontSize: 16, color: theme.text },
});
