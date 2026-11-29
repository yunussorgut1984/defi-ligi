/** Yönetici: tek oyuncu üzerinde her türlü işlem (CLAUDE.md 7.2). */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { PlayerPicker } from '@/components/PlayerPicker';
import { Body, Button, Card, ErrorText, Field, Screen, Title, useConfirm } from '@/components/ui';
import { call } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import type { RankHistory } from '@/lib/types';
import { RANKED } from '@/lib/types';
import { RANK_REASON as REASON } from '@/lib/labels';
import { useAdminAction } from '@/lib/useAdminAction';


export default function AdminPlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useAuth();
  const { byId, ladder, locks } = useLeague();
  const p = byId.get(id);
  const { busy, error, done, run } = useAdminAction();
  const { confirm, modal } = useConfirm();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [rank, setRank] = useState('');
  const [swapOpen, setSwapOpen] = useState(false);
  const [history, setHistory] = useState<RankHistory[]>([]);

  useEffect(() => {
    if (!p) return;
    setName(p.full_name);
    supabase
      .from('player_contacts')
      .select('*')
      .eq('player_id', p.id)
      .maybeSingle()
      .then(({ data }) => {
        setEmail(data?.email ?? '');
        setPhone(data?.phone ?? '');
      });
    supabase
      .from('rank_history')
      .select('*')
      .eq('player_id', p.id)
      .order('id', { ascending: false })
      .limit(15)
      .then(({ data }) => setHistory(data ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id, p?.rank]);

  if (!p) return <Screen><Body muted>Oyuncu bulunamadı.</Body></Screen>;
  const ranked = RANKED.includes(p.status);
  const isSelf = p.id === me?.id;

  return (
    <Screen>
      {modal}
      <Card>
        <Title>
          {p.rank ? `${p.rank}. ` : ''}
          {p.full_name}
        </Title>
        <Body muted>
          Durum: {p.status}
          {p.role === 'admin' ? (p.is_founder ? ' · Kurucu yönetici' : ' · Yönetici') : ''}
          {locks.has(p.id) ? ' · Açık defisi var' : ''}
        </Body>
      </Card>

      <ErrorText message={error} />
      {done && <Body>✓ {done}</Body>}

      <Card>
        <Title>Bilgiler</Title>
        <Field label="Ad Soyad" value={name} onChangeText={setName} />
        <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Button
          variant="secondary"
          title="Bilgileri kaydet"
          loading={busy}
          onPress={() => run(() => call('admin_update_player', { p_player: p.id, p_full_name: name, p_email: email, p_phone: phone }), 'Bilgiler kaydedildi.')}
        />
      </Card>

      {ranked && (
        <Card>
          <Title>Sıralama</Title>
          <Field label={`Yeni sıra (1–${ladder.length})`} value={rank} onChangeText={(v) => setRank(v.replace(/\D/g, ''))} keyboardType="number-pad" />
          <Button
            title="Bu sıraya taşı"
            disabled={!rank || busy}
            onPress={async () => {
              if (await confirm('Sıra taşı', `${p.full_name} ${p.rank}. sıradan ${rank}. sıraya taşınsın mı? Aradaki oyuncular kayar.`, 'Taşı'))
                run(() => call('admin_move_player', { p_player: p.id, p_rank: Number(rank) }), 'Sıra değiştirildi.');
            }}
          />
          <Button variant="secondary" title="Başka bir oyuncuyla yer değiştir" onPress={() => setSwapOpen(true)} />
        </Card>
      )}

      <Card>
        <Title>Durum</Title>
        {(p.status === 'aktif' || p.status === 'tatilde') && (
          <Button
            variant="danger"
            title="Kırmızıya al"
            disabled={busy}
            onPress={async () => {
              if (await confirm('Kırmızıya al', `${p.full_name} kırmızıya alınacak ve hemen sıra düşecek. Açık defisi varsa iptal edilir.`, 'Kırmızıya al', true))
                run(() => call('admin_set_red', { p_player: p.id, p_red: true }), 'Oyuncu kırmızıya alındı.');
            }}
          />
        )}
        {p.status === 'kirmizi' && (
          <Button title="Kırmızıdan çıkar" loading={busy} onPress={() => run(() => call('admin_set_red', { p_player: p.id, p_red: false }), 'Oyuncu kırmızıdan çıkarıldı.')} />
        )}
        {ranked && (
          <Button
            variant="secondary"
            title="Pasif yap (ligden geçici çıkar)"
            disabled={busy}
            onPress={async () => {
              if (await confirm('Pasif yap', `${p.full_name} sıralamadan çıkarılacak, alttakiler yukarı kayar. Açık defisi iptal edilir.`, 'Pasif yap', true))
                run(() => call('admin_deactivate_player', { p_player: p.id }), 'Oyuncu pasif yapıldı.');
            }}
          />
        )}
        {(p.status === 'pasif' || p.status === 'reddedildi' || p.status === 'onay_bekliyor') && (
          <Button
            title={`Lige ekle (${rank ? `${rank}. sıra` : 'son sıra'})`}
            loading={busy}
            onPress={() => run(() => call('admin_approve_player', { p_player: p.id, p_rank: rank ? Number(rank) : undefined }), 'Oyuncu lige eklendi.')}
          />
        )}
        {(p.status === 'pasif' || p.status === 'reddedildi' || p.status === 'onay_bekliyor') && (
          <Field label="Eklenecek sıra (isteğe bağlı)" value={rank} onChangeText={(v) => setRank(v.replace(/\D/g, ''))} keyboardType="number-pad" />
        )}
      </Card>

      <Card>
        <Title>Yetki</Title>
        {p.role === 'admin' ? (
          <Button
            variant="secondary"
            title="Yöneticilikten çıkar"
            disabled={busy || p.is_founder}
            onPress={async () => {
              if (await confirm('Yetkiyi kaldır', `${p.full_name} artık yönetici olmayacak.`, 'Kaldır', true))
                run(() => call('admin_set_role', { p_player: p.id, p_role: 'player' }), 'Yöneticilik kaldırıldı.');
            }}
          />
        ) : (
          <Button
            variant="secondary"
            title="Yönetici yap (sınırsız yetki)"
            disabled={busy || p.status === 'silindi' || !p.user_id}
            onPress={async () => {
              if (await confirm('Yönetici yap', `${p.full_name} sınırsız yönetici yetkisi alacak.`, 'Yönetici yap'))
                run(() => call('admin_set_role', { p_player: p.id, p_role: 'admin' }), 'Oyuncu yönetici yapıldı.');
            }}
          />
        )}
        {p.is_founder && <Body muted>Kurucu yöneticinin yetkisi kaldırılamaz.</Body>}
        {!p.user_id && p.role !== 'admin' && <Body muted>Oyuncu henüz uygulamaya kaydolmadığı için yönetici yapılamaz.</Body>}
      </Card>

      <Card>
        <Title>Sıra geçmişi</Title>
        {history.length === 0 && <Body muted>Kayıt yok.</Body>}
        {history.map((h) => (
          <Body key={h.id}>
            {formatDateTime(h.created_at)} · {h.old_rank ?? '–'} → {h.new_rank ?? '–'} · {REASON[h.reason] ?? h.reason}
          </Body>
        ))}
      </Card>

      {!isSelf && !p.is_founder && p.status !== 'silindi' && (
        <Button
          variant="danger"
          title="Oyuncuyu sil"
          disabled={busy}
          onPress={async () => {
            if (
              await confirm(
                'Oyuncuyu sil',
                `${p.full_name} silinecek: sıralamadan çıkar, iletişim bilgileri silinir, geçmişte "Silinmiş oyuncu" görünür. Geri alınamaz.`,
                'Sil',
                true,
              )
            ) {
              const ok = await run(() => call('admin_delete_player', { p_player: p.id }), 'Oyuncu silindi.');
              if (ok) router.back();
            }
          }}
        />
      )}

      <PlayerPicker
        visible={swapOpen}
        title="Yer değiştirilecek oyuncu"
        players={ladder.filter((x) => x.id !== p.id)}
        onClose={() => setSwapOpen(false)}
        onPick={async (other) => {
          setSwapOpen(false);
          if (await confirm('Yer değiştir', `${p.full_name} (${p.rank}.) ile ${other.full_name} (${other.rank}.) yer değiştirsin mi?`, 'Değiştir'))
            run(() => call('admin_swap_players', { p_a: p.id, p_b: other.id }), 'Yer değiştirildi.');
        }}
      />
      <View style={{ height: 8 }} />
    </Screen>
  );
}
