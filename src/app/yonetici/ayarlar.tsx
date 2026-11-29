import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Screen, Title, theme, useConfirm } from '@/components/ui';
import { call } from '@/lib/api';
import { useLeague } from '@/lib/league';
import type { Settings } from '@/lib/types';
import { useAdminAction } from '@/lib/useAdminAction';

const NUMBERS: Array<{ key: keyof Settings; label: string }> = [
  { key: 'challenge_range', label: 'Defi sıra sınırı (kaç sıra yukarı)' },
  { key: 'response_hour', label: 'Cevap / bekleme saati (ertesi gün, 0–23)' },
  { key: 'play_days', label: 'Maç oynama süresi (gün, kabul günü dahil)' },
  { key: 'no_show_penalty', label: 'Oynanmayan maç cezası (sıra)' },
  { key: 'vacations_per_season', label: 'Sezonluk tatil hakkı (adet)' },
  { key: 'vacation_days', label: 'Tatil süresi (gün)' },
  { key: 'red_initial_drop', label: 'Kırmızıya girişte düşüş (sıra)' },
  { key: 'red_weekly_drop', label: 'Kırmızıda haftalık düşüş (sıra)' },
  { key: 'season_start_month', label: 'Sezon başlangıç ayı (1–12)' },
  { key: 'season_end_month', label: 'Sezon bitiş ayı (1–12)' },
  { key: 'end_of_season_blackout_days', label: 'Sezon sonu teklif yasağı (gün)' },
];

export default function SettingsScreen() {
  const { settings } = useLeague();
  const { busy, error, done, run } = useAdminAction();
  const { confirm, modal } = useConfirm();
  const [values, setValues] = useState<Record<string, string>>({});
  const [rulesText, setRulesText] = useState('');

  useEffect(() => {
    if (!settings) return;
    setValues(Object.fromEntries(NUMBERS.map((n) => [n.key, String(settings[n.key])])));
    setRulesText(settings.rules_text);
  }, [settings]);

  if (!settings) return null;

  const changes = Object.fromEntries(
    NUMBERS.filter((n) => values[n.key] !== undefined && values[n.key] !== '' && Number(values[n.key]) !== settings[n.key]).map((n) => [n.key, Number(values[n.key])]),
  );

  return (
    <Screen>
      {modal}
      <Card>
        <Title>Lig durumu</Title>
        <Body>{settings.league_paused ? '⏸ Lig duraklatıldı: yeni defi gönderilemez, kırmızı düşüşleri işlemez.' : '▶ Lig aktif.'}</Body>
        <Button
          variant={settings.league_paused ? 'primary' : 'danger'}
          title={settings.league_paused ? 'Ligi devam ettir' : 'Ligi duraklat'}
          loading={busy}
          onPress={async () => {
            const pause = !settings.league_paused;
            if (await confirm(pause ? 'Ligi duraklat' : 'Ligi devam ettir', pause ? 'Yeni defi gönderilemeyecek. Mevcut açık defilerin süreleri işlemeye devam eder.' : 'Lig yeniden aktif olacak.', 'Onayla', pause))
              run(() => call('admin_update_settings', { p_changes: { league_paused: pause } }), pause ? 'Lig duraklatıldı.' : 'Lig devam ediyor.');
          }}
        />
      </Card>

      <ErrorText message={error} />
      {done && <Body>✓ {done}</Body>}

      <Card>
        <Title>Kurallar</Title>
        {NUMBERS.map((n) => (
          <Field
            key={n.key}
            label={n.label}
            value={values[n.key] ?? ''}
            onChangeText={(v) => setValues({ ...values, [n.key]: v.replace(/\D/g, '') })}
            keyboardType="number-pad"
          />
        ))}
        <Button
          title="Kural değişikliklerini kaydet"
          disabled={busy || Object.keys(changes).length === 0}
          onPress={async () => {
            if (await confirm('Kuralları değiştir', `${Object.keys(changes).length} kural değişecek ve hemen yürürlüğe girecek.`, 'Kaydet'))
              run(() => call('admin_update_settings', { p_changes: changes }), 'Kurallar güncellendi.');
          }}
        />
      </Card>

      <Card>
        <Title>Kurallar sayfası metni</Title>
        <Body muted>Oyuncuların Profilim sekmesindeki "Lig kuralları" bölümünde görünür.</Body>
        <TextInput
          multiline
          value={rulesText}
          onChangeText={setRulesText}
          style={{ minHeight: 140, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12, backgroundColor: '#fff', textAlignVertical: 'top', fontSize: 15 }}
        />
        <Button
          variant="secondary"
          title="Metni kaydet"
          disabled={busy || rulesText === settings.rules_text}
          onPress={() => run(() => call('admin_update_settings', { p_changes: { rules_text: rulesText } }), 'Kurallar metni kaydedildi.')}
        />
      </Card>

      <Card>
        <Title>Sezon arşivi</Title>
        <Body muted>Her sezon sonunda (30 Haziran) sıralama otomatik arşivlenir. İsterseniz şu anki sıralamayı bu sezonun arşivi olarak hemen kaydedebilirsiniz (sonraki otomatik arşiv üzerine yazar).</Body>
        <Button
          variant="secondary"
          title="Şu anki sıralamayı arşivle"
          disabled={busy}
          onPress={async () => {
            if (await confirm('Sezonu arşivle', 'Şu anki sıralama bu sezonun arşivi olarak kaydedilsin mi? Sıralama değişmez.', 'Arşivle'))
              run(() => call('admin_archive_season', {}), 'Sıralama arşivlendi.');
          }}
        />
      </Card>

      <Card>
        <Title>Güvenlik</Title>
        <Body>
          Yöneticiler için iki aşamalı giriş (doğrulama uygulaması kodu): {settings.require_admin_mfa ? 'AÇIK' : 'kapalı'}.
        </Body>
        <Body muted>Kapalıyken yönetici hesaplarının güvenliği yalnızca şifreye bağlıdır; yöneticilerin güçlü şifre kullanması önerilir.</Body>
        <Button
          variant="secondary"
          title={settings.require_admin_mfa ? 'İki aşamalı girişi kapat' : 'İki aşamalı girişi aç'}
          disabled={busy}
          onPress={async () => {
            const on = !settings.require_admin_mfa;
            if (
              await confirm(
                on ? 'İki aşamalı girişi aç' : 'İki aşamalı girişi kapat',
                on
                  ? 'Tüm yöneticiler, yönetici ekranlarına girerken doğrulama uygulamasındaki kodu girmek zorunda olacak (ilk girişte kurulum yapılır).'
                  : 'Yönetici işlemleri yalnızca şifreyle yapılabilecek.',
                'Onayla',
                !on,
              )
            )
              run(() => call('admin_update_settings', { p_changes: { require_admin_mfa: on } }), on ? 'İki aşamalı giriş açıldı.' : 'İki aşamalı giriş kapatıldı.');
          }}
        />
      </Card>
    </Screen>
  );
}
