import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Badge, Body, Button, Card, ErrorText, Screen, Title, theme, useConfirm } from '@/components/ui';
import { call, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatDateTime, upcomingDays } from '@/lib/format';
import { toRuleSettings, useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';
import { currentSeason, nextWeeklyDrop } from '@/rules';

const STATUS_LABEL: Record<string, string> = {
  aktif: 'Aktif',
  tatilde: 'Tatilde',
  kirmizi: 'Kırmızı',
  yonetici: 'Yönetici (ligde oynamıyor)',
};

export default function ProfileScreen() {
  const { me, signOut } = useAuth();
  const { absences, locks, settings, reload } = useLeague();
  const { confirm, modal } = useConfirm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [usedVacations, setUsed] = useState(0);
  const [stats, setStats] = useState({ wins: 0, losses: 0, best: null as number | null });

  const rules = toRuleSettings(settings);
  const season = currentSeason(new Date(), rules);
  const myAbsences = absences.filter((a) => a.player_id === me?.id);
  const planned = myAbsences.find((a) => a.kind === 'tatil' && !a.started_at);
  const activeVacation = myAbsences.find((a) => a.kind === 'tatil' && a.started_at);
  const hasOpen = !!me && locks.has(me.id);

  useEffect(() => {
    if (!me) return;
    (async () => {
      if (season) {
        const { count } = await supabase
          .from('absences')
          .select('id', { count: 'exact', head: true })
          .eq('player_id', me.id)
          .eq('kind', 'tatil')
          .eq('season_start_year', season.startYear)
          .is('cancelled_at', null);
        setUsed(count ?? 0);
      }
      const { data: done } = await supabase
        .from('challenges')
        .select('winner_id, result_type')
        .or(`challenger_id.eq.${me.id},defender_id.eq.${me.id}`)
        .eq('status', 'tamamlandi');
      const wins = (done ?? []).filter((c) => c.winner_id === me.id).length;
      const { data: best } = await supabase
        .from('rank_history')
        .select('new_rank')
        .eq('player_id', me.id)
        .not('new_rank', 'is', null)
        .order('new_rank', { ascending: true })
        .limit(1);
      setStats({ wins, losses: (done ?? []).length - wins, best: best?.[0]?.new_rank ?? null });
    })();
  }, [me, absences, season?.startYear]);

  const days = useMemo(() => {
    if (!season) return [];
    return upcomingDays(45).filter((d) => new Date(`${d.value}T00:00:00+03:00`) <= season.end);
  }, [season]);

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

  if (!me) return null;
  const remaining = Math.max(0, rules.vacationsPerSeason - usedVacations);
  const playing = me.rank !== null;

  return (
    <Screen>
      {modal}
      <Card>
        <Title>{me.full_name}</Title>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {playing && <Badge text={`${me.rank}. sıra`} color={theme.primary} />}
          <Badge text={STATUS_LABEL[me.status] ?? me.status} color={me.status === 'kirmizi' ? theme.red : theme.muted} />
          {me.role === 'admin' && <Badge text={me.is_founder ? 'Kurucu yönetici' : 'Yönetici'} color={theme.info} />}
        </View>
        {playing && (
          <Body>
            Galibiyet: {stats.wins} · Mağlubiyet: {stats.losses}
            {stats.best ? ` · En iyi sıra: ${stats.best}.` : ''}
          </Body>
        )}
        <Button
          variant="secondary"
          title="İstatistiklerim ve rozetlerim"
          onPress={() => router.push({ pathname: '/oyuncu/[id]', params: { id: me.id } })}
        />
      </Card>

      <ErrorText message={error} />

      {playing && (
        <Card>
          <Title>Tatil</Title>
          {me.status === 'tatilde' && activeVacation ? (
            <Body>Tatildesiniz. Tatiliniz {formatDateTime(activeVacation.ends_at)} tarihinde biter; sıranız korunuyor.</Body>
          ) : planned ? (
            <>
              <Body>
                Planlanmış tatil: {formatDate(planned.planned_start)} başlangıç, 5 gün.
                {me.vacation_delayed ? ' Açık maçınız olduğu için maç bitince başlayacak.' : ''}
              </Body>
              <Button variant="secondary" title="Tatili iptal et (hak geri gelir)" loading={busy} onPress={() => run(() => call('cancel_vacation'))} />
            </>
          ) : !season ? (
            <Body muted>Sezon arasında tatil hakkı kullanılmaz.</Body>
          ) : (
            <>
              <Body>
                Bu sezon kalan tatil hakkı: {remaining} / {rules.vacationsPerSeason}. Her tatil {rules.vacationDays} gündür; tatilde sıranız korunur ve teklif almazsınız.
              </Body>
              {me.status === 'aktif' && remaining > 0 && !picking && <Button variant="secondary" title="Tatil planla" onPress={() => setPicking(true)} />}
              {picking && (
                <>
                  <Body muted>Başlangıç gününü seçin:</Body>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {days.map((d) => (
                      <Pressable
                        key={d.value}
                        accessibilityRole="button"
                        onPress={async () => {
                          const ok = await confirm(
                            'Tatil planla',
                            `${d.label} günü başlayan ${rules.vacationDays} günlük tatil planlansın mı? Bu, ${rules.vacationsPerSeason} hakkınızdan birini kullanır. O gün açık maçınız varsa tatil maç bitince başlar.`,
                            'Planla',
                          );
                          if (ok) {
                            setPicking(false);
                            await run(() => call('schedule_vacation', { p_start: d.value }));
                          }
                        }}
                        style={{ borderWidth: 1, borderColor: theme.primary, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#fff' }}
                      >
                        <Text style={{ color: theme.primary, fontWeight: '600' }}>{d.label}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <Button variant="ghost" title="Vazgeç" onPress={() => setPicking(false)} />
                </>
              )}
            </>
          )}
        </Card>
      )}

      {playing && (
        <Card>
          <Title>Kırmızı</Title>
          {me.status === 'kirmizi' ? (
            <>
              <Body>
                Kırmızıdasınız. Teklif alamaz ve gönderemezsiniz. Kırmızıda kaldığınız sürece her Pazar 23:59'da {rules.redWeeklyDrop} sıra düşersiniz
                (sıradaki düşüş: {formatDateTime(nextWeeklyDrop(new Date()))}).
              </Body>
              <Button
                title="Kırmızıdan çık"
                loading={busy}
                onPress={async () => {
                  const ok = await confirm('Kırmızıdan çık', `${me.rank}. sıradan lige geri dönülsün mü?`, 'Lige dön');
                  if (ok) await run(() => call('exit_red'));
                }}
              />
            </>
          ) : (
            <>
              <Body muted>
                Uzun süre oynayamayacaksanız kırmızıya geçebilirsiniz: geçtiğiniz an {rules.redInitialDrop} sıra, sonra her Pazar {rules.redWeeklyDrop} sıra düşersiniz.
              </Body>
              <Button
                variant="danger"
                title="Kırmızıya geç"
                disabled={busy || hasOpen || !season}
                onPress={async () => {
                  const ok = await confirm(
                    'Kırmızıya geç',
                    `Kırmızıya geçerseniz hemen ${rules.redInitialDrop} sıra düşersiniz (${me.rank}. → ${(me.rank ?? 0) + rules.redInitialDrop}.) ve kırmızıda kaldığınız sürece her Pazar ${rules.redWeeklyDrop} sıra daha düşersiniz. Emin misiniz?`,
                    'Kırmızıya geç',
                    true,
                  );
                  if (ok) await run(() => call('enter_red'));
                }}
              />
              {hasOpen && <Body muted>Açık definiz sonuçlanmadan kırmızıya geçemezsiniz.</Body>}
            </>
          )}
        </Card>
      )}

      <Card>
        <Title>Lig kuralları</Title>
        {settings?.rules_text ? <Body>{settings.rules_text}</Body> : null}
        <Body>
          • En fazla {rules.challengeRange} sıra yukarıya defi gönderilir. Bir oyuncunun aynı anda tek açık defisi olur.{'\n'}• Defiye ertesi gün saat {rules.responseHour}:00'a kadar
          cevap verilir; cevap vermeyen veya reddeden hükmen mağlup olur.{'\n'}• Kabul edilen maç, kabul günü dahil {rules.playDays} gün içinde oynanır; oynanmazsa
          yönetici onayıyla ikiniz de {rules.noShowPenalty} sıra düşersiniz.{'\n'}• Maç 3 set üzerinden oynanır, 2 seti alan kazanır. Alttaki kazanırsa üsttekinin
          sırasına geçer.{'\n'}• Maç sonrası ertesi gün {rules.responseHour}:00'a kadar teklif gönderemezsiniz; gelen teklifi kabul etmek zorundasınız.{'\n'}• Sezonda{' '}
          {rules.vacationsPerSeason} kez {rules.vacationDays} günlük tatil hakkı vardır.{'\n'}• Sezon Kasım–Haziran arasıdır; son {rules.endOfSeasonBlackoutDays} gün
          teklif yapılmaz.
        </Body>
      </Card>

      <Button variant="secondary" title="Geçmiş sezonlar" onPress={() => router.push('/sezonlar')} />
      <Button variant="ghost" title="KVKK Aydınlatma Metni" onPress={() => router.push('/kvkk')} />
      <Button variant="secondary" title="Çıkış yap" onPress={signOut} />
      <Button
        variant="ghost"
        title="Hesabımı sil"
        onPress={async () => {
          const ok = await confirm(
            'Hesabı sil',
            'Hesabınız silinir, sıralamadan çıkarılırsınız ve iletişim bilgileriniz silinir. Geçmiş maçlarda adınız "Silinmiş oyuncu" olarak görünür. Bu işlem geri alınamaz.',
            'Hesabımı sil',
            true,
          );
          if (ok)
            await run(async () => {
              // Oyuncu kaydı + giriş hesabı birlikte silinir (sunucu fonksiyonu: supabase/functions/delete-account)
              const { error: fnError } = await supabase.functions.invoke('delete-account', { method: 'POST' });
              if (fnError) throw new Error('Hesap silinemedi. Lütfen tekrar deneyin veya lig yönetimine bildirin.');
              await signOut();
            });
        }}
      />
    </Screen>
  );
}
