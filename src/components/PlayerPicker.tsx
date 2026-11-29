import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Button, theme } from '@/components/ui';
import type { Player } from '@/lib/types';

/** Oyuncu seçme penceresi (arama ile). */
export function PlayerPicker({
  visible,
  players,
  onPick,
  onClose,
  title = 'Oyuncu seç',
}: {
  visible: boolean;
  players: Player[];
  onPick: (p: Player) => void;
  onClose: () => void;
  title?: string;
}) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return players.filter((p) => !s || p.full_name.toLocaleLowerCase('tr').includes(s) || String(p.rank ?? '') === s);
  }, [players, q]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: theme.bg, padding: 16, paddingTop: 48, gap: 10 }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: theme.text }}>{title}</Text>
        <TextInput
          placeholder="Ad veya sıra numarası ara"
          placeholderTextColor={theme.muted}
          value={q}
          onChangeText={setQ}
          style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12, backgroundColor: '#fff', fontSize: 16 }}
        />
        <FlatList
          data={list}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ gap: 6 }}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onPick(item);
                setQ('');
              }}
              style={{ backgroundColor: '#fff', borderRadius: 10, padding: 14, borderWidth: 1, borderColor: theme.border }}
            >
              <Text style={{ fontSize: 16, color: theme.text }}>
                {item.rank ? `${item.rank}. ` : ''}
                {item.full_name}
              </Text>
            </Pressable>
          )}
        />
        <Button variant="secondary" title="Kapat" onPress={onClose} />
      </View>
    </Modal>
  );
}
