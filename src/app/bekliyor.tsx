import { View } from 'react-native';
import { Body, Button, Card, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useLeague } from '@/lib/league';

const MESSAGES: Record<string, { title: string; body: string }> = {
  onay_bekliyor: {
    title: 'Hesabınız onay bekliyor',
    body: 'Kaydınız alındı. Lig yöneticisi hesabınızı onayladığında sıralamaya eklenecek ve teklif yapabileceksiniz. Onaylandığında bu ekran kendiliğinden açılır.',
  },
  reddedildi: { title: 'Başvurunuz onaylanmadı', body: 'Kayıt başvurunuz lig yönetimi tarafından onaylanmadı. Bilgi için lig yönetimiyle iletişime geçebilirsiniz.' },
  pasif: { title: 'Hesabınız pasif', body: 'Lig yönetimi hesabınızı geçici olarak ligden çıkardı. Bilgi için lig yönetimiyle iletişime geçebilirsiniz.' },
};

export default function PendingScreen() {
  const { me, signOut, refreshMe } = useAuth();
  const { ladder } = useLeague();
  const msg = MESSAGES[me?.status ?? 'onay_bekliyor'] ?? MESSAGES.onay_bekliyor;

  return (
    <Screen>
      <View style={{ paddingTop: 48 }} />
      <Card>
        <Title>{msg.title}</Title>
        <Body>{msg.body}</Body>
        <Button variant="secondary" title="Durumu yenile" onPress={refreshMe} />
      </Card>
      <Card>
        <Title>Güncel sıralama</Title>
        {ladder.slice(0, 20).map((p) => (
          <Body key={p.id}>
            {p.rank}. {p.full_name}
          </Body>
        ))}
        {ladder.length > 20 && <Body muted>… ve {ladder.length - 20} oyuncu daha</Body>}
        {ladder.length === 0 && <Body muted>Henüz sıralamada oyuncu yok.</Body>}
      </Card>
      <Button variant="ghost" title="Çıkış yap" onPress={signOut} />
    </Screen>
  );
}
