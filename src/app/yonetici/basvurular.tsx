import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Screen, Title, useConfirm } from '@/components/ui';
import { call } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import { useAdminAction } from '@/lib/useAdminAction';

export default function ApplicationsScreen() {
  const { players, ladder } = useLeague();
  const { busy, error, done, run } = useAdminAction();
  const { confirm, modal } = useConfirm();
  const [ranks, setRanks] = useState<Record<string, string>>({});
  const [contacts, setContacts] = useState<Record<string, { email: string | null; phone: string | null }>>({});
  const pending = players.filter((p) => p.status === 'onay_bekliyor');

  useEffect(() => {
    if (pending.length === 0) return;
    supabase
      .from('player_contacts')
      .select('*')
      .in('player_id', pending.map((p) => p.id))
      .then(({ data }) => setContacts(Object.fromEntries((data ?? []).map((c) => [c.player_id, c]))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.length]);

  return (
    <Screen>
      {modal}
      <ErrorText message={error} />
      {done && <Body>✓ {done}</Body>}
      {pending.length === 0 && <Body muted center>Bekleyen kayıt başvurusu yok.</Body>}
      {pending.map((p) => (
        <Card key={p.id}>
          <Title>{p.full_name}</Title>
          <Body muted>
            {contacts[p.id]?.email ?? ''} {contacts[p.id]?.phone ? `· ${contacts[p.id]?.phone}` : ''} · Kayıt: {formatDate(p.created_at)}
          </Body>
          <Field
            label={`Başlangıç sırası (boş bırakılırsa son sıra: ${ladder.length + 1})`}
            keyboardType="number-pad"
            value={ranks[p.id] ?? ''}
            onChangeText={(v) => setRanks({ ...ranks, [p.id]: v.replace(/\D/g, '') })}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                title="Onayla"
                loading={busy}
                onPress={() =>
                  run(
                    () => call('admin_approve_player', { p_player: p.id, p_rank: ranks[p.id] ? Number(ranks[p.id]) : undefined }),
                    `${p.full_name} lige eklendi.`,
                  )
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                variant="danger"
                title="Reddet"
                disabled={busy}
                onPress={async () => {
                  if (await confirm('Başvuruyu reddet', `${p.full_name} başvurusu reddedilsin mi?`, 'Reddet', true))
                    run(() => call('admin_reject_player', { p_player: p.id }), 'Başvuru reddedildi.');
                }}
              />
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
