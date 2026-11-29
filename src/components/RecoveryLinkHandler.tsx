/**
 * Şifre sıfırlama bağlantısı uygulamayı açtığında (defiligi://sifre-yenile#access_token=…&refresh_token=…&type=recovery)
 * oturumu kurar ve yeni şifre ekranına yönlendirir.
 */
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

function parseFragment(url: string): Record<string, string> {
  const hash = url.split('#')[1] ?? '';
  return Object.fromEntries(
    hash
      .split('&')
      .filter(Boolean)
      .map((kv) => {
        const [k, v = ''] = kv.split('=');
        return [decodeURIComponent(k), decodeURIComponent(v)];
      }),
  );
}

export function RecoveryLinkHandler() {
  const url = Linking.useLinkingURL();

  useEffect(() => {
    if (!url || !url.includes('sifre-yenile')) return;
    const p = parseFragment(url);
    if (p.type === 'recovery' && p.access_token && p.refresh_token) {
      supabase.auth
        .setSession({ access_token: p.access_token, refresh_token: p.refresh_token })
        .then(({ error }) => router.replace(error ? '/sifremi-unuttum' : '/sifre-yenile'));
    }
  }, [url]);

  return null;
}
