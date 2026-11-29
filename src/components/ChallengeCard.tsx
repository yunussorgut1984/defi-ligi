import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { MatchScheduler } from '@/components/MatchScheduler';
import { Badge, Body, Button, Card, ErrorText, Title, theme, useConfirm } from '@/components/ui';
import { call, errorMessage } from '@/lib/api';
import { formatDateTime, formatSets, timeLeft } from '@/lib/format';
import { useLeague } from '@/lib/league';
import type { Challenge, Player } from '@/lib/types';

/** Türkiye numarasını WhatsApp biçimine çevirir: 0532... → 90532... */
function waNumber(phone: string) {
  const d = phone.replace(/\D/g, '');
  if (d.startsWith('90')) return d;
  if (d.startsWith('0')) return `9${d}`;
  if (d.length === 10) return `90${d}`;
  return d;
}

export function ChallengeCard({ challenge: c, me }: { challenge: Challenge; me: Player }) {
  const { byId, reload } = useLeague();
  const { confirm, modal } = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);

  const iAmChallenger = c.challenger_id === me.id;
  const opponent = byId.get(iAmChallenger ? c.defender_id : c.challenger_id);
  const challenger = byId.get(c.challenger_id);
  const defender = byId.get(c.defender_id);

  useEffect(() => {
    call('opponent_contact', { p_challenge: c.id })
      .then((rows) => setPhone((rows as Array<{ phone: string | null }>)[0]?.phone ?? null))
      .catch(() => setPhone(null));
  }, [c.id]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <View style={{ gap: 4 }}>
      <Badge text={iAmChallenger ? 'Gönderdiğiniz defi' : 'Size gelen defi'} color={iAmChallenger ? theme.info : theme.warning} />
      <Title>
        {challenger?.full_name} ({challenger?.rank}.) → {defender?.full_name} ({defender?.rank}.)
      </Title>
    </View>
  );

  const contact = phone && (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Button small variant="secondary" title="📞 Ara" onPress={() => Linking.openURL(`tel:${phone}`)} />
      </View>
      <View style={{ flex: 1 }}>
        <Button small variant="secondary" title="💬 WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${waNumber(phone)}`)} />
      </View>
    </View>
  );

  let body: React.ReactNode = null;
  switch (c.status) {
    case 'bekliyor':
      body = iAmChallenger ? (
        <Body>
          {opponent?.full_name} cevap bekleniyor. Son cevap: {formatDateTime(c.respond_by)} ({timeLeft(c.respond_by)}). Cevap gelmezse hükmen galip
          sayılırsınız.
        </Body>
      ) : (
        <>
          <Body>
            Son cevap: <Body>{formatDateTime(c.respond_by)}</Body> ({timeLeft(c.respond_by)}). Cevap vermezseniz hükmen mağlup sayılırsınız.
          </Body>
          {c.defender_must_accept && <Body muted>Maç sonrası bekleme süresinde geldiği için bu defi reddedilemez.</Body>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title="Kabul Et" loading={busy} onPress={() => run(() => call('respond_challenge', { p_challenge: c.id, p_accept: true }))} />
            </View>
            {!c.defender_must_accept && (
              <View style={{ flex: 1 }}>
                <Button
                  variant="danger"
                  title="Reddet"
                  disabled={busy}
                  onPress={async () => {
                    const ok = await confirm(
                      'Defiyi reddet',
                      `Reddederseniz hükmen mağlup sayılırsınız ve ${opponent?.full_name} sizin sıranıza (${me.rank}.) geçer. Emin misiniz?`,
                      'Reddet',
                      true,
                    );
                    if (ok) await run(() => call('respond_challenge', { p_challenge: c.id, p_accept: false }));
                  }}
                />
              </View>
            )}
          </View>
        </>
      );
      break;
    case 'kabul':
      body = (
        <>
          <Body>
            Maç en geç <Body>{formatDateTime(c.play_by)}</Body> tarihine kadar oynanmalı ({timeLeft(c.play_by)}). Süre içinde skor girilmezse ikiniz de
            hükmen mağlup sayılabilirsiniz.
          </Body>
          {contact}
          <MatchScheduler challenge={c} me={me} />
          <Button title="Skor Gir" onPress={() => router.push({ pathname: '/skor/[id]', params: { id: c.id } })} />
        </>
      );
      break;
    case 'skor_onay_bekliyor':
      body =
        c.score_entered_by === me.id ? (
          <Body>
            Girdiğiniz skor: {formatSets(c.sets)}. {opponent?.full_name} onayı bekleniyor; {formatDateTime(c.confirm_by)} tarihine kadar itiraz edilmezse
            otomatik onaylanır.
          </Body>
        ) : (
          <>
            <Body>
              {opponent?.full_name} skoru girdi: <Body>{formatSets(c.sets)}</Body> (önce {challenger?.full_name}). Kazanan:{' '}
              {byId.get(c.winner_id ?? '')?.full_name}.
            </Body>
            <Body muted>{formatDateTime(c.confirm_by)} tarihine kadar onaylamaz veya itiraz etmezseniz skor otomatik onaylanır.</Body>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button title="Onayla" loading={busy} onPress={() => run(() => call('confirm_score', { p_challenge: c.id, p_accept: true }))} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  variant="danger"
                  title="İtiraz Et"
                  disabled={busy}
                  onPress={async () => {
                    const ok = await confirm('Skora itiraz', 'Skor yönetici kararına gönderilecek. Emin misiniz?', 'İtiraz Et', true);
                    if (ok) await run(() => call('confirm_score', { p_challenge: c.id, p_accept: false }));
                  }}
                />
              </View>
            </View>
          </>
        );
      break;
    case 'itirazli':
      body = <Body>Skor ({formatSets(c.sets)}) itiraz edildi. Yönetici kararı bekleniyor.</Body>;
      break;
    case 'ceza_onay_bekliyor':
      body = <Body>Maçın 4 günlük oynanma süresi doldu. Yönetici kararı bekleniyor (ceza: ikinize de sıra düşüşü).</Body>;
      break;
  }

  return (
    <Card>
      {modal}
      {header}
      {body}
      <ErrorText message={error} />
    </Card>
  );
}
