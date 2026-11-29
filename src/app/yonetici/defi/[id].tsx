/** Yönetici: açık bir defiyi sonuçlandırma, iptal, itiraz ve ceza kararı, süre değiştirme. */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Body, Button, Card, ErrorText, Field, Screen, Title, useConfirm } from '@/components/ui';
import { call } from '@/lib/api';
import { formatDateTime, formatSets } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useAdminAction } from '@/lib/useAdminAction';
import { validateMatch, type SetScore } from '@/rules';
import { CHALLENGE_STATUS } from '../defiler';

/** "6-4 3-6 7-5" → [[6,4],[3,6],[7,5]] */
function parseSets(text: string): SetScore[] | null {
  const parts = text.trim().split(/[\s,]+/).filter(Boolean);
  const sets: SetScore[] = [];
  for (const p of parts) {
    const m = /^(\d)[-:/](\d)$/.exec(p);
    if (!m) return null;
    sets.push([Number(m[1]), Number(m[2])]);
  }
  return sets;
}

export default function AdminChallengeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { openChallenges, byId } = useLeague();
  const c = openChallenges.find((x) => x.id === id);
  const { busy, error, done, run } = useAdminAction();
  const { confirm, modal } = useConfirm();
  const [scoreText, setScoreText] = useState('');
  const [extendDays, setExtendDays] = useState('2');

  if (!c) {
    return (
      <Screen>
        {done ? <Body>✓ {done}</Body> : <Body muted>Bu defi artık açık değil.</Body>}
        <Button variant="secondary" title="Defilere dön" onPress={() => router.back()} />
      </Screen>
    );
  }

  const ch = byId.get(c.challenger_id)!;
  const de = byId.get(c.defender_id)!;
  const parsed = scoreText.trim() ? parseSets(scoreText) : null;
  const check = parsed ? validateMatch(parsed) : null;
  const deadline = c.status === 'bekliyor' ? c.respond_by : c.status === 'kabul' ? c.play_by : null;

  async function setWinner(challengerWon: boolean) {
    const w = challengerWon ? ch : de;
    if (await confirm('Sonucu belirle', `${w.full_name} kazanan olarak işaretlensin mi? Sıralama kurallara göre güncellenir.`, 'Onayla'))
      run(() => call('admin_set_result', { p_challenge: c!.id, p_challenger_won: challengerWon, p_note: 'Yönetici kararı' }), 'Sonuç kaydedildi.');
  }

  return (
    <Screen>
      {modal}
      <Card>
        <Badge text={CHALLENGE_STATUS[c.status].text} color={CHALLENGE_STATUS[c.status].color} />
        <Title>
          {ch.rank}. {ch.full_name} → {de.rank}. {de.full_name}
        </Title>
        <Body muted>Gönderildi: {formatDateTime(c.sent_at)}</Body>
        {c.accepted_at && <Body muted>Kabul: {formatDateTime(c.accepted_at)}</Body>}
        {deadline && <Body muted>Süre: {formatDateTime(deadline)}</Body>}
        {c.sets && (
          <Body>
            Girilen skor: {formatSets(c.sets)} (önce {ch.full_name}) · Kazanan: {byId.get(c.winner_id ?? '')?.full_name}
          </Body>
        )}
      </Card>

      <ErrorText message={error} />
      {done && <Body>✓ {done}</Body>}

      {c.status === 'itirazli' && c.sets && (
        <Card>
          <Title>İtiraz kararı</Title>
          <Button
            title="Girilen skoru onayla"
            loading={busy}
            onPress={() =>
              run(
                () => call('admin_set_result', { p_challenge: c.id, p_sets: c.sets!, p_note: 'İtiraz: girilen skor onaylandı' }),
                'Skor onaylandı.',
              )
            }
          />
          <Body muted>veya aşağıdan doğru skoru girin / kazananı belirleyin.</Body>
        </Card>
      )}

      {c.status === 'ceza_onay_bekliyor' && (
        <Card>
          <Title>4 gün cezası</Title>
          <Body>Maç süresinde oynanmadı. Onaylarsanız iki oyuncu da hükmen mağlup sayılır ve ikisi de 10 sıra düşer.</Body>
          <Button
            variant="danger"
            title="Cezayı onayla"
            disabled={busy}
            onPress={async () => {
              if (await confirm('Cezayı onayla', `${ch.full_name} ve ${de.full_name} sıra düşecek.`, 'Onayla', true))
                run(() => call('admin_penalty_decision', { p_challenge: c.id, p_approve: true }), 'Ceza uygulandı.');
            }}
          />
          <Field label="Veya ek süre ver (gün)" value={extendDays} onChangeText={(v) => setExtendDays(v.replace(/\D/g, ''))} keyboardType="number-pad" />
          <Button
            variant="secondary"
            title={`Ceza yok, ${extendDays || 0} gün ek süre ver`}
            disabled={busy || !extendDays || extendDays === '0'}
            onPress={() =>
              run(() => call('admin_penalty_decision', { p_challenge: c.id, p_approve: false, p_extend_days: Number(extendDays) }), 'Ek süre verildi.')
            }
          />
        </Card>
      )}

      <Card>
        <Title>Sonucu belirle</Title>
        <Field
          label={`Skor (önce ${ch.full_name}), ör. 6-4 3-6 7-5`}
          value={scoreText}
          onChangeText={setScoreText}
          autoCapitalize="none"
        />
        {scoreText.trim() !== '' && !parsed && <Body>⚠️ Biçim: 6-4 3-6 7-5</Body>}
        {check && !check.ok && <Body>⚠️ {check.error}</Body>}
        {check?.ok && <Body>Kazanan: {check.winner === 'challenger' ? ch.full_name : de.full_name}</Body>}
        <Button
          title="Skorla sonuçlandır"
          disabled={busy || !check?.ok}
          onPress={() => run(() => call('admin_set_result', { p_challenge: c.id, p_sets: check && check.ok ? check.sets.flat() : [] }), 'Sonuç kaydedildi.')}
        />
        <Body muted>Skor olmadan (hükmen) karar:</Body>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button small variant="secondary" title={`${ch.full_name} kazandı`} disabled={busy} onPress={() => setWinner(true)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button small variant="secondary" title={`${de.full_name} kazandı`} disabled={busy} onPress={() => setWinner(false)} />
          </View>
        </View>
      </Card>

      {deadline && (
        <Card>
          <Title>Süre</Title>
          <Button
            variant="secondary"
            title="Süreyi 1 gün uzat"
            loading={busy}
            onPress={() =>
              run(
                () => call('admin_set_deadline', { p_challenge: c.id, p_deadline: new Date(new Date(deadline).getTime() + 86400000).toISOString() }),
                'Süre uzatıldı.',
              )
            }
          />
        </Card>
      )}

      <Button
        variant="danger"
        title="Defiyi iptal et (sonuçsuz)"
        disabled={busy}
        onPress={async () => {
          if (await confirm('Defiyi iptal et', 'Defi sonuçsuz iptal edilecek; sıralama değişmez.', 'İptal et', true))
            run(() => call('admin_cancel_challenge', { p_challenge: c.id, p_note: 'Yönetici iptali' }), 'Defi iptal edildi.');
        }}
      />
    </Screen>
  );
}
