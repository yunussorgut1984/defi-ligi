import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { theme } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useLeague } from '@/lib/league';

export default function TabsLayout() {
  const { me } = useAuth();
  const { openChallenges } = useLeague();
  const isAdmin = me?.role === 'admin';

  // Oyuncudan işlem bekleyen açık defi var mı? (rozet)
  const mine = openChallenges.find((c) => c.challenger_id === me?.id || c.defender_id === me?.id);
  const needsAction =
    !!mine &&
    ((mine.status === 'bekliyor' && mine.defender_id === me?.id) ||
      mine.status === 'kabul' ||
      (mine.status === 'skor_onay_bekliyor' && mine.score_entered_by !== me?.id));

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.primary },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        sceneStyle: { backgroundColor: theme.bg },
      }}
    >
      <Tabs.Screen
        name="siralama"
        options={{
          title: 'Sıralama',
          tabBarIcon: ({ color, size }) => <Ionicons name="trophy" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="defilerim"
        options={{
          title: 'Defilerim',
          tabBarBadge: needsAction ? '!' : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="tennisball" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          title: 'Profilim',
          tabBarIcon: ({ color, size }) => <Ionicons name="person" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="yonetim"
        options={{
          title: 'Yönetim',
          href: isAdmin ? undefined : null,
          tabBarIcon: ({ color, size }) => <Ionicons name="shield-checkmark" color={color as string} size={size} />,
        }}
      />
    </Tabs>
  );
}
