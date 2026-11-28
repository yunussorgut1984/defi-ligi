import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, ErrorText, Screen, theme } from '@/components/ui';
import { call, errorMessage } from '@/lib/api';
import { useLeague } from '@/lib/league';
import { validateMatch, type SetScore } from '@/rules';

export default function ScoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { openChallenges, byId, reload } = useLeague();
  const c = openChallenges.find((x) => x.id === id);
  const [values, setValues] = useState<string[]>(['', '', '', '', '', '']);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!c) return <Screen><Body muted>Maç bulunamadı.</Body></Screen>;
  const challenger = byId.get(c.challenger_id);
  const defender = byId.get(c.defender_id);

  const nums = values.map((v) => (v === '' ? null : Number(v)));
  const setAt = (i: number): SetScore | null => {
    const a = nums[2 * i];
    const b = nums[2 * i + 1];
    return a !== null && b !== null ? [a, b] : null;
  };
  const first = [setAt(0), setAt(1)].filter((s): s is SetScore => s !== null);
  // 3. set yalnızca ilk iki set 1-1 ise girilir
  const thirdNeeded = first.length === 2 && first.filter(([a, b]) => a > b).length === 1;
  const third = thirdNeeded ? setAt(2) : null;
  const sets: SetScore[] = third ? [...first, third] : first;
  const check = validateMatch(sets);
  const winnerName = check.ok ? (check.winner === 'challenger' ? challenger?.full_name : defender?.full_name) : null;

  async function submit() {
    if (!check.ok) return;
    setBusy(true);
    setError(null);
    try {
      await call('submit_score', { p_challenge: c!.id, p_sets: check.sets.flat() });
      await reload();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const set = (i: number, v: string) => setValues((old) => old.map((x, j) => (j === i ? v.replace(/\D/g, '').slice(0, 1) : x)));

  return (
    <Screen>
      <Card>
        <View style={styles.row}>
          <Text style={[styles.cell, styles.head]} />
          <Text style={[styles.name, styles.head]} numberOfLines={1}>{challenger?.full_name}</Text>
          <Text style={[styles.name, styles.head]} numberOfLines={1}>{defender?.full_name}</Text>
        </View>
        {[0, 1, 2].map((i) => {
          const disabled = i === 2 && !thirdNeeded;
          return (
            <View key={i} style={[styles.row, disabled && { opacity: 0.35 }]}>
              <Text style={[styles.cell, styles.head]}>{i + 1}. set</Text>
              {[0, 1].map((k) => (
                <TextInput
                  key={k}
                  accessibilityLabel={`${i + 1}. set ${k === 0 ? challenger?.full_name : defender?.full_name}`}
                  style={styles.input}
                  keyboardType="number-pad"
                  maxLength={1}
                  editable={!disabled}
                  value={disabled ? '' : values[2 * i + k]}
                  onChangeText={(v) => set(2 * i + k, v)}
                />
              ))}
            </View>
          );
        })}
        <Body muted>Geçerli set skorları: 6-0 … 6-4, 7-5, 7-6. 3. set yalnızca 1-1 ise oynanır.</Body>
        {sets.length >= 2 && !check.ok && <Body>⚠️ {check.error}</Body>}
        {winnerName && <Body>Kazanan: {winnerName}</Body>}
        <Body muted>Skoru gönderdikten sonra rakibiniz onaylar; ertesi gün 10:00'a kadar itiraz edilmezse otomatik onaylanır.</Body>
        <ErrorText message={error} />
        <Button title="Skoru Gönder" onPress={submit} loading={busy} disabled={!check.ok} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cell: { width: 56 },
  head: { fontWeight: '700', color: theme.text },
  name: { flex: 1, textAlign: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    paddingVertical: 12,
    fontSize: 22,
    textAlign: 'center',
    backgroundColor: '#fff',
    color: theme.text,
  },
});
