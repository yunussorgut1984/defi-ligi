import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Loading, theme } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { LeagueProvider } from '@/lib/league';
import { RANKED } from '@/lib/types';

// Web önizlemesi: sayfa dilini Türkçe işaretle (tarayıcının otomatik çevirisi metinleri bozuyordu).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.lang = 'tr';
  document.documentElement.setAttribute('translate', 'no');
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
      </Stack.Protected>

      <Stack.Protected guard={pending}>
        <Stack.Screen name="bekliyor" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={member}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="skor/[id]" options={{ title: 'Skor Gir', presentation: 'modal' }} />
      </Stack.Protected>

      <Stack.Protected guard={member && me?.role === 'admin'}>
        <Stack.Screen name="yonetici" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Açılış yönlendirmesi (index.tsx) ve her durumda erişilebilen metin. */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="kvkk" options={{ title: 'Aydınlatma Metni' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LeagueProvider>
          <StatusBar style="light" />
          <RootNavigator />
        </LeagueProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
