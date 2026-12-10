/** Yönetici özet ekranı (CLAUDE.md 7.5): bekleyen işler sayaçlı, tıklanınca ilgili ekrana gider. */
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { MfaGate } from '@/components/MfaGate';
import { Body, Button, Card, Screen, Title, theme } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useLeague } from '@/lib/league';

function Counter({ label, count, href, color = theme.primary }: { label: string; count: number; href: Href; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href)}
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        backgroundColor: theme.card,
        borderRadius: theme.radius,
        borderWidth: 1,
        borderColor: count > 0 ? color : theme.border,
        padding: 14,
        gap: 4,
      }}
    >
      <Text style={{ fontSize: 28, fontWeight: '800', color: count > 0 ? color : theme.muted }}>{count}</Text>
      <Text style={{ color: theme.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Dashboard() {
  const { players, openChallenges, byId } = useLeague();
  const now = Date.now();
  const pending = players.filter((p) => p.status === 'onay_bekliyor').length;
  const disputes = openChallenges.filter((c) => c.status === 'itirazli').length;
  const penalties = openChallenges.filter((c) => c.status === 'ceza_onay_bekliyor').length;
  const soon = openChallenges.filter((c) => {
    const d = c.status === 'bekliyor' ? c.respond_by : c.status === 'kabul' ? c.play_by : null;
    return d && new Date(d).getTime() - now < 24 * 3600 * 1000;
  });
  const onVacation = players.filter((p) => p.status === 'tatilde').length;
  const red = players.filter((p) => p.status === 'kirmizi').length;

  return (
    <Screen>
      <Title>Bekleyen işler</Title>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Counter label="Kayıt başvurusu" count={pending} href="/yonetici/basvurular" color={theme.warning} />
        <Counter label="İtirazlı maç" count={disputes} href="/yonetici/defiler" color={theme.danger} />
        <Counter label="Ceza onayı" count={penalties} href="/yonetici/defiler" color={theme.danger} />
        <Counter label="Açık defi" count={openChallenges.length} href="/yonetici/defiler" />
        <Counter label="Tatilde" count={onVacation} href="/yonetici/oyuncular" color={theme.info} />
        <Counter label="Kırmızıda" count={red} href="/yonetici/oyuncular" color={theme.red} />
      </View>

      {soon.length > 0 && (
        <Card>
          <Title>24 saat içinde süresi dolacaklar</Title>
          {soon.map((c) => (
            <Pressable key={c.id} onPress={() => router.push({ pathname: '/yonetici/defi/[id]', params: { id: c.id } })}>
              <Body>
                {byId.get(c.challenger_id)?.full_name} → {byId.get(c.defender_id)?.full_name}:{' '}
                {c.status === 'bekliyor' ? `cevap ${formatDateTime(c.respond_by)}` : `maç ${formatDateTime(c.play_by)}`}
              </Body>
            </Pressable>
          ))}
        </Card>
      )}

      <Title>Yönetim</Title>
      <Button variant="secondary" title="Oyuncular ve sıralama" onPress={() => router.push('/yonetici/oyuncular')} />
      <Button variant="secondary" title="Yeni oyuncu ekle" onPress={() => router.push('/yonetici/yeni-oyuncu')} />
      <Button variant="secondary" title="Excel'den sıralama yükle" onPress={() => router.push('/yonetici/ice-aktar')} />
      <Button variant="secondary" title="Defiler ve maçlar" onPress={() => router.push('/yonetici/defiler')} />
      <Button variant="secondary" title="Lig istatistikleri" onPress={() => router.push('/yonetici/istatistik')} />
      <Button variant="secondary" title="Duyuru gönder" onPress={() => router.push('/yonetici/duyuru')} />
      <Button variant="secondary" title="Excel'e aktar" onPress={() => router.push('/yonetici/disa-aktar')} />
      <Button variant="secondary" title="Lig ayarları" onPress={() => router.push('/yonetici/ayarlar')} />
      <Button variant="secondary" title="İşlem kayıtları ve geri alma" onPress={() => router.push('/yonetici/kayitlar')} />
    </Screen>
  );
}

export default function AdminScreen() {
  return (
    <MfaGate>
      <Dashboard />
    </MfaGate>
  );
}
