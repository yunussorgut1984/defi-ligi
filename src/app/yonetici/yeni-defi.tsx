import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PlayerPicker } from '@/components/PlayerPicker';
import { Body, Button, Card, ErrorText, Screen, theme } from '@/components/ui';
import { call } from '@/lib/api';
import { useLeague } from '@/lib/league';
import type { Player } from '@/lib/types';
import { useAdminAction } from '@/lib/useAdminAction';

/** Yönetici, kural kontrolü olmadan iki oyuncu arasında defi oluşturur (yalnızca tek açık defi kuralı korunur). */
export default function NewChallengeScreen() {
  const { ladder, locks } = useLeague();
  const { busy, error, run } = useAdminAction();
  const [challenger, setChallenger] = useState<Player | null>(null);
  const [defender, setDefender] = useState<Player | null>(null);
  const [accepted, setAccepted] = useState(true);
  const [picking, setPicking] = useState<'c' | 'd' | null>(null);
  const free = ladder.filter((p) => !locks.has(p.id));

  return (
    <Screen>
      <Card>
        <Body>Teklif yapan</Body>
        <Button variant="secondary" title={challenger ? `${challenger.rank}. ${challenger.full_name}` : 'Seç'} onPress={() => setPicking('c')} />
        <Body>Savunan</Body>
        <Button variant="secondary" title={defender ? `${defender.rank}. ${defender.full_name}` : 'Seç'} onPress={() => setPicking('d')} />
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: accepted }} onPress={() => setAccepted(!accepted)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: theme.primary, backgroundColor: accepted ? theme.primary : '#fff' }} />
          <Text style={{ color: theme.text, flex: 1 }}>Kabul edilmiş olarak oluştur (4 günlük oynama süresi hemen başlar)</Text>
        </Pressable>
        <Body muted>Yönetici defisinde 10 sıra sınırı, bekleme süresi gibi kurallar uygulanmaz. Açık defisi olan oyuncular listede yoktur.</Body>
        <ErrorText message={error} />
        <Button
          title="Defi oluştur"
          loading={busy}
          disabled={!challenger || !defender || challenger.id === defender.id}
          onPress={async () => {
            const ok = await run(() => call('admin_create_challenge', { p_challenger: challenger!.id, p_defender: defender!.id, p_accepted: accepted }), 'Defi oluşturuldu.');
            if (ok) router.back();
          }}
        />
      </Card>
      <PlayerPicker
        visible={picking !== null}
        title={picking === 'c' ? 'Teklif yapan' : 'Savunan'}
        players={free}
        onClose={() => setPicking(null)}
        onPick={(p) => {
          if (picking === 'c') setChallenger(p);
          else setDefender(p);
          setPicking(null);
        }}
      />
    </Screen>
  );
}
