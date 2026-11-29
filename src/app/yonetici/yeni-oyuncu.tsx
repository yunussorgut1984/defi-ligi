import { router } from 'expo-router';
import { useState } from 'react';
import { Body, Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { call } from '@/lib/api';
import { useLeague } from '@/lib/league';
import { useAdminAction } from '@/lib/useAdminAction';

/** Yönetici oyuncuyu doğrudan ekler; oyuncu aynı e-postayla kaydolunca hesabı bu kayda bağlanır (7.0). */
export default function NewPlayerScreen() {
  const { ladder } = useLeague();
  const { busy, error, run } = useAdminAction();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [rank, setRank] = useState('');

  return (
    <Screen>
      <Card>
        <Field label="Ad Soyad" value={name} onChangeText={setName} />
        <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Field label={`Sıra (boş = son sıra: ${ladder.length + 1})`} value={rank} onChangeText={(v) => setRank(v.replace(/\D/g, ''))} keyboardType="number-pad" />
        <Body muted>
          Oyuncu hemen sıralamaya eklenir. Uygulamaya bu e-posta adresiyle kaydolduğunda hesabı otomatik olarak bu kayda bağlanır ve onay beklemez.
        </Body>
        <ErrorText message={error} />
        <Button
          title="Oyuncuyu ekle"
          loading={busy}
          disabled={name.trim().length < 2}
          onPress={async () => {
            const ok = await run(() =>
              call('admin_add_player', { p_full_name: name, p_email: email || undefined, p_phone: phone || undefined, p_rank: rank ? Number(rank) : undefined }),
            );
            if (ok) router.back();
          }}
        />
      </Card>
    </Screen>
  );
}
