/** Geçmiş sezonlar: sezon sonu sıralamaları (her 30 Haziran sonrası otomatik arşivlenir). */
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Card, Screen, Title, theme } from '@/components/ui';
import type { Database } from '@/lib/database.types';
import { formatDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type Archive = Database['public']['Tables']['season_archives']['Row'];
type Row = Database['public']['Tables']['season_rankings']['Row'];

export default function SeasonsScreen() {
  const [archives, setArchives] = useState<Archive[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    supabase
      .from('season_archives')
      .select('*')
      .order('season_start_year', { ascending: false })
      .then(({ data }) => {
        setArchives(data ?? []);
        if (data?.[0]) setSelected(data[0].season_start_year);
      });
  }, []);

  useEffect(() => {
    if (selected === null) return;
    supabase
      .from('season_rankings')
      .select('*')
      .eq('season_start_year', selected)
      .order('rank')
      .then(({ data }) => setRows(data ?? []));
  }, [selected]);

  if (archives.length === 0) {
    return (
      <Screen>
        <Card>
          <Title>Henüz arşivlenmiş sezon yok</Title>
          <Body muted>Her sezonun sonunda (30 Haziran) final sıralaması otomatik olarak burada saklanır.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {archives.map((a) => (
          <Pressable
            key={a.season_start_year}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === a.season_start_year }}
            onPress={() => setSelected(a.season_start_year)}
            style={{
              borderWidth: 1,
              borderColor: theme.primary,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 8,
              backgroundColor: selected === a.season_start_year ? theme.primary : '#fff',
            }}
          >
            <Text style={{ color: selected === a.season_start_year ? '#fff' : theme.primary, fontWeight: '700' }}>
              {a.season_start_year}–{a.season_start_year + 1}
            </Text>
          </Pressable>
        ))}
      </View>
      {selected !== null && (
        <Body muted>Arşivlendi: {formatDate(archives.find((a) => a.season_start_year === selected)?.archived_at)}</Body>
      )}
      {rows.map((r) => (
        <Card key={r.rank} style={{ paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ width: 32, fontSize: 17, fontWeight: '800', color: theme.primary, textAlign: 'center' }}>
            {r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}
          </Text>
          <View style={{ flex: 1 }}>
            <Body>{r.full_name}</Body>
            <Body muted>
              {r.wins} G · {r.losses} M
            </Body>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
