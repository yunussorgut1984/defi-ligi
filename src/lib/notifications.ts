/**
 * Telefon bildirimleri (Expo Push). Bildirimler sunucuda oluşturulur (notifications tablosu) ve
 * her dakika Expo üzerinden telefona gönderilir. Bu dosya: izin, anahtar kaydı ve bildirime dokunulunca yönlendirme.
 *
 * Not: Telefona bildirim (push) için EAS proje kimliği ve geliştirme/yayın derlemesi gerekir;
 * Expo Go'da (özellikle Android) push çalışmaz. Uygulama içi bildirim listesi her durumda çalışır.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { call } from './api';

let currentToken: string | null = null;

if (Platform.OS !== 'web') {
  // Uygulama açıkken gelen bildirim de gösterilsin
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function projectId(): string | undefined {
  return (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
}

export type PushResult = 'ok' | 'denied' | 'unsupported' | 'error';

/**
 * İzin ister ve bu cihazın bildirim anahtarını sunucuya kaydeder. Desteklenmiyorsa sessizce geçer.
 * 'error': anahtar alındı ama sunucuya kaydedilemedi (ör. ağ hatası, oturum süresi dolmuş) — tekrar denenebilir.
 */
export async function registerForPush(): Promise<PushResult> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unsupported';
  const id = projectId();
  if (!id) return 'unsupported';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Defi Ligi',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'denied';
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    try {
      await call('register_push_token', { p_token: token, p_platform: Platform.OS });
    } catch {
      return 'error';
    }
    currentToken = token;
    return 'ok';
  } catch {
    return 'unsupported';
  }
}

/** Çıkışta bu cihazın anahtarını sil (başkasının bildirimleri gelmesin). */
export async function unregisterPush() {
  if (!currentToken) return;
  try {
    await call('unregister_push_token', { p_token: currentToken });
  } catch {
    // ağ hatası: anahtar bir sonraki girişte başka hesaba taşınır
  }
  currentToken = null;
}

const SCREENS: Record<string, string> = {
  defilerim: '/defilerim',
  siralama: '/siralama',
  profil: '/profil',
  yonetici_basvurular: '/yonetici/basvurular',
};

/** Bildirim verisindeki ekrana git. */
export function openNotificationTarget(data: Record<string, unknown> | undefined) {
  const screen = data?.screen as string | undefined;
  if (screen === 'yonetici_defi' && typeof data?.challenge_id === 'string') {
    router.push({ pathname: '/yonetici/defi/[id]', params: { id: data.challenge_id } });
  } else if (screen && SCREENS[screen]) {
    router.push(SCREENS[screen] as never);
  }
}

/** Bildirime dokunulunca ilgili ekranı aç. Abonelik sonlandırıcısını döndürür. */
export function listenNotificationTaps(): () => void {
  if (Platform.OS === 'web') return () => {};
  Notifications.getLastNotificationResponseAsync().then((r) => {
    if (r) openNotificationTarget(r.notification.request.content.data as Record<string, unknown>);
  });
  const sub = Notifications.addNotificationResponseReceivedListener((r) =>
    openNotificationTarget(r.notification.request.content.data as Record<string, unknown>),
  );
  return () => sub.remove();
}
