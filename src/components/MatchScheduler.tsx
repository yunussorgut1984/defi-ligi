/** Kabul edilen maç için zaman/kort önerme ve onaylama (CLAUDE.md 7.4). */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Body, Button, ErrorText, Field, theme } from '@/components/ui';
import { call, errorMessage } from '@/lib/api';
import type { Database } from '@/lib/database.types';
import { formatDateTime, upcomingDays } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Challenge, Player } from '@/lib/types';

type Schedule = Database['public']['Tables']['match_schedules']['Row'];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 07:00–22:00

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        borderWidth: 1,
        borderColor: theme.primary,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        backgroundColor: selected ? theme.primary : '#fff',
      }}
    >
      <Text style={{ color: selected ? '#fff' : theme.primary, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function MatchScheduler({ challenge: c, me }: { challenge: Challenge; me: Player }) {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [court, setCourt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('match_schedules').select('*').eq('challenge_id', c.id).maybeSingle();
    setSchedule(data ?? null);
  }, [c.id]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`schedule-${c.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_schedules', filter: `challenge_id=eq.${c.id}` }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [c.id, load]);

  // Bugünden oynama süresinin son gününe kadar
  const days = useMemo(() => {
    const end = c.play_by ? new Date(c.play_by) : new Date();
    return upcomingDays(10).filter((d) => new Date(`${d.value}T00:00:00+03:00`) <= end);
  }, [c.play_by]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      setEditing(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const mineProposal = schedule?.proposed_by === me.id;

  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 10 }}>
      <Text style={{ fontWeight: '700', color: theme.text }}>📅 Maç zamanı</Text>
      {schedule ? (
        <Body>
          {formatDateTime(schedule.starts_at)}
          {schedule.court ? `, ${schedule.court}` : ''} —{' '}
          {schedule.status === 'onaylandi' ? 'planlandı ✅' : mineProposal ? 'rakibinizin onayı bekleniyor' : 'rakibiniz önerdi'}
        </Body>
      ) : (
        <Body muted>Henüz planlanmadı.</Body>
      )}

      {schedule?.status === 'onerildi' && !mineProposal && !editing && (
        <Button small title="Bu zamanı onayla" loading={busy} onPress={() => run(() => call('accept_match_time', { p_challenge: c.id }))} />
      )}

      {!editing && (
        <Button small variant="secondary" title={schedule ? 'Başka zaman öner' : 'Zaman öner'} onPress={() => setEditing(true)} />
      )}

      {editing && (
        <View style={{ gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {days.map((d) => (
              <Chip key={d.value} label={d.label} selected={day === d.value} onPress={() => setDay(d.value)} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {HOURS.map((h) => (
              <Chip key={h} label={`${String(h).padStart(2, '0')}:00`} selected={hour === h} onPress={() => setHour(h)} />
            ))}
          </ScrollView>
          <Field label="Kort (isteğe bağlı)" value={court} onChangeText={setCourt} placeholder="ör. Kort 2" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button small variant="ghost" title="Vazgeç" onPress={() => setEditing(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                small
                title="Öner"
                loading={busy}
                disabled={!day || hour === null}
                onPress={() =>
                  run(() =>
                    call('propose_match_time', {
                      p_challenge: c.id,
                      p_starts_at: `${day}T${String(hour).padStart(2, '0')}:00:00+03:00`,
                      p_court: court || undefined,
                    }),
                  )
                }
              />
            </View>
          </View>
        </View>
      )}
      <ErrorText message={error} />
    </View>
  );
}
