import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Button, Card, Screen, Title, theme } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useInbox } from '@/lib/inbox';
import { openNotificationTarget, registerForPush, type PushResult } from '@/lib/notifications';

export default function NotificationsScreen() {
  const { items, markAllRead } = useInbox();
  const [push, setPush] = useState<PushResult | null>(null);

  // Ekran açıldığında okundu say (rozet sıfırlanır)
  useEffect(() => {
    const t = setTimeout(markAllRead, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Screen>
      {push !== 'ok' && (
        <Card>
          <Body>Defi, cevap süresi ve maç hatırlatmalarını telefonunuza bildirim olarak almak için izin verin.</Body>
          {push === 'denied' && <Body muted>Bildirim izni verilmedi. Telefon Ayarlar → Defi Ligi → Bildirimler bölümünden açabilirsiniz.</Body>}
          {push === 'unsupported' && <Body muted>Bu cihaz/sürümde telefon bildirimi kullanılamıyor; bildirimleriniz bu listede görünmeye devam eder.</Body>}
          {push === 'error' && <Body muted>Telefon bildirimi kaydedilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.</Body>}
          <Button variant="secondary" title="Telefon bildirimlerini aç" onPress={async () => setPush(await registerForPush())} />
        </Card>
      )}
      {items.length === 0 && <Body muted center>Henüz bildiriminiz yok.</Body>}
      {items.map((n) => (
        <Pressable key={n.id} accessibilityRole="button" onPress={() => openNotificationTarget(n.data as Record<string, unknown>)}>
          <Card style={!n.read_at ? { borderColor: theme.primary, borderWidth: 2 } : undefined}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Title>{n.title}</Title>
              </View>
              <Body muted>{formatDateTime(n.created_at)}</Body>
            </View>
            <Body>{n.body}</Body>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
