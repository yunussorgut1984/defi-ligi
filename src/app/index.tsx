import { Redirect } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { RANKED } from '@/lib/types';

/** Açılış: oturum durumuna göre doğru ekrana yönlendirir. */
export default function Index() {
  const { session, me } = useAuth();
  if (!session) return <Redirect href="/giris" />;
  if (me && (RANKED.includes(me.status) || me.status === 'yonetici')) return <Redirect href="/siralama" />;
  return <Redirect href="/bekliyor" />;
}
