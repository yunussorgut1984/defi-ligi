import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RecoveryLinkHandler } from '@/components/RecoveryLinkHandler';
import { Loading, theme } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { InboxProvider } from '@/lib/inbox';
import { LeagueProvider } from '@/lib/league';
import { listenNotificationTaps, registerForPush } from '@/lib/notifications';
import { RANKED } from '@/lib/types';

// Web önizlemesi: sayfa dilini Türkçe işaretle (tarayıcının otomatik çevirisi metinleri bozuyordu).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.lang = 'tr';
  document.documentElement.setAttribute('translate', 'no');
}

/** Giriş yapan (onay bekleyen dahil) kullanıcı için telefon bildirimlerini kaydeder ve bildirime dokunulunca yönlendirir. */
function PushBridge() {
  const { me } = useAuth();
  const playerId = me?.id;
  useEffect(() => {
    if (!playerId) return;
    registerForPush();
    return listenNotificationTaps();
  }, [playerId]);
  return null;
}

function RootNavigator() {
  const { session, me, loading } = useAuth();
  if (loading || (session && !me)) return <Loading />;

  const member = !!me && (RANKED.includes(me.status) || me.status === 'yonetici');
  const pending = !!session && !!me && !member;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.primary },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: theme.bg },
        headerBackTitle: 'Geri',
      }}
    >
      <Stack.Protected guard={!session}>
        <Stack.Screen name="giris" options={{ headerShown: false }} />
        <Stack.Screen name="kayit" options={{ title: 'Kayıt Ol' }} />
        <Stack.Screen name="sifremi-unuttum" options={{ title: 'Şifremi Unuttum' }} />
      </Stack.Protected>

      <Stack.Protected guard={pending}>
        <Stack.Screen name="bekliyor" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={member}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="skor/[id]" options={{ title: 'Skor Gir', presentation: 'modal' }} />
        <Stack.Screen name="bildirimler" options={{ title: 'Bildirimler' }} />
        <Stack.Screen name="oyuncu/[id]" options={{ title: 'Oyuncu' }} />
        <Stack.Screen name="sezonlar" options={{ title: 'Geçmiş Sezonlar' }} />
      </Stack.Protected>

      <Stack.Protected guard={member && me?.role === 'admin'}>
        <Stack.Screen name="yonetici" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Açılış yönlendirmesi (index.tsx) ve her durumda erişilebilen metin. */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="kvkk" options={{ title: 'Aydınlatma Metni' }} />
      <Stack.Screen name="sifre-yenile" options={{ title: 'Yeni Şifre' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LeagueProvider>
          <InboxProvider>
            <StatusBar style="light" />
            <PushBridge />
            <RecoveryLinkHandler />
            <RootNavigator />
          </InboxProvider>
        </LeagueProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
