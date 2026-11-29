import { useCallback, useEffect, useState } from 'react';
import { TextInput } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Screen, Title, theme, useConfirm } from '@/components/ui';
import { call } from '@/lib/api';
import type { Database } from '@/lib/database.types';
import { formatDateTime } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import { useAdminAction } from '@/lib/useAdminAction';

type Announcement = Database['public']['Tables']['announcements']['Row'];

export default function AnnouncementScreen() {
  const { byId } = useLeague();
  const { busy, error, done, run } = useAdminAction();
  const { confirm, modal } = useConfirm();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [past, setPast] = useState<Announcement[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase.from('announcements').select('*').order('id', { ascending: false }).limit(30);
    setPast(data ?? []);
  }, []);
  useEffect(() => {
    load();
  }, [load, done]);

  return (
    <Screen>
      {modal}
      <Card>
        <Title>Yeni duyuru</Title>
        <Field label="Başlık" value={title} onChangeText={setTitle} maxLength={80} />
        <TextInput
          multiline
          placeholder="Duyuru metni"
          placeholderTextColor={theme.muted}
          value={body}
          onChangeText={setBody}
          maxLength={1000}
          style={{ minHeight: 120, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12, backgroundColor: '#fff', textAlignVertical: 'top', fontSize: 15 }}
        />
        <Body muted>Ligdeki tüm oyunculara bildirim olarak gönderilir.</Body>
        <ErrorText message={error} />
        {done && <Body>✓ {done}</Body>}
        <Button
          title="Duyuruyu gönder"
          loading={busy}
          disabled={!title.trim() || !body.trim()}
          onPress={async () => {
            if (!(await confirm('Duyuru gönder', `"${title.trim()}" tüm oyunculara gönderilsin mi?`, 'Gönder'))) return;
            const ok = await run(() => call('admin_announce', { p_title: title, p_body: body }), 'Duyuru gönderildi.');
            if (ok) {
              setTitle('');
              setBody('');
            }
          }}
        />
      </Card>

      <Title>Geçmiş duyurular</Title>
      {past.length === 0 && <Body muted>Henüz duyuru yok.</Body>}
      {past.map((a) => (
        <Card key={a.id}>
          <Title>{a.title}</Title>
          <Body>{a.body}</Body>
          <Body muted>
            {formatDateTime(a.created_at)} · {byId.get(a.admin_id ?? '')?.full_name ?? 'Yönetici'} · {a.recipients} kişiye
          </Body>
        </Card>
      ))}
    </Screen>
  );
}
