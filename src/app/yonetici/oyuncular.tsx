import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Badge, Button, theme } from '@/components/ui';
import { useLeague } from '@/lib/league';
import type { Player } from '@/lib/types';

const STATUS: Record<string, { text: string; color: string }> = {
  aktif: { text: 'Aktif', color: theme.primary },
  tatilde: { text: 'Tatilde', color: theme.info },
  kirmizi: { text: 'Kırmızı', color: theme.red },
  pasif: { text: 'Pasif', color: theme.muted },
  onay_bekliyor: { text: 'Onay bekliyor', color: theme.warning },
  reddedildi: { text: 'Reddedildi', color: theme.muted },
  yonetici: { text: 'Yalnız yönetici', color: theme.info },
  silindi: { text: 'Silindi', color: theme.muted },
};

export default function PlayersScreen() {
  const { players } = useLeague();
  const [q, setQ] = useState('');
  const [showAll, setShowAll] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return players
      .filter((p) => showAll || p.status !== 'silindi')
      .filter((p) => !s || p.full_name.toLocaleLowerCase('tr').includes(s) || String(p.rank ?? '') === s)
      .sort((a, b) => (a.rank ?? 10000) - (b.rank ?? 10000) || a.full_name.localeCompare(b.full_name, 'tr'));
  }, [players, q, showAll]);

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 12, gap: 6, paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 8, marginBottom: 6 }}>
            <TextInput
              placeholder="Ad veya sıra numarası ara"
              placeholderTextColor={theme.muted}
              value={q}
              onChangeText={setQ}
              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12, backgroundColor: '#fff', fontSize: 16 }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button small variant="secondary" title="+ Yeni oyuncu" onPress={() => router.push('/yonetici/yeni-oyuncu')} />
              </View>
              <View style={{ flex: 1 }}>
                <Button small variant="ghost" title={showAll ? 'Silinenleri gizle' : 'Silinenleri göster'} onPress={() => setShowAll(!showAll)} />
              </View>
            </View>
          </View>
        }
        renderItem={({ item }) => <Row p={item} />}
      />
    </View>
  );
}

function Row({ p }: { p: Player }) {
  const s = STATUS[p.status] ?? { text: p.status, color: theme.muted };
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/yonetici/oyuncu/[id]', params: { id: p.id } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: theme.border }}
    >
      <Text style={{ width: 34, fontSize: 17, fontWeight: '800', color: theme.primary, textAlign: 'center' }}>{p.rank ?? '–'}</Text>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontSize: 16, color: theme.text }}>{p.full_name}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Badge text={s.text} color={s.color} />
          {p.role === 'admin' && <Badge text={p.is_founder ? 'Kurucu' : 'Yönetici'} color={theme.info} />}
        </View>
      </View>
      <Text style={{ color: theme.muted, fontSize: 18 }}>›</Text>
    </Pressable>
  );
}
