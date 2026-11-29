import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Body, Button, Card, ErrorText, Field, Screen, Title } from '@/components/ui';
import { supabase } from '@/lib/supabase';

/**
 * Şifre sıfırlama: e-postaya bağlantı gönderilir; bağlantıya telefonda dokununca uygulama açılır
 * ve yeni şifre ekranı gelir (bkz. RecoveryLinkHandler, sifre-yenile.tsx).
 */
export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL('sifre-yenile') });
    setBusy(false);
    if (e) {
      setError(e.status === 429 ? 'Çok sık deneme yapıldı. Birkaç dakika sonra tekrar deneyin.' : 'E-posta gönderilemedi. Adresi kontrol edip tekrar deneyin.');
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <Screen>
        <Card>
          <Title>E-postanızı kontrol edin</Title>
          <Body>
            {email} adresi kayıtlıysa şifre sıfırlama bağlantısı gönderildi. Bağlantıya bu telefondan dokunun; Defi Ligi açılacak ve yeni şifrenizi
            belirleyebileceksiniz.
          </Body>
          <Body muted>E-posta birkaç dakika içinde gelmezse istenmeyen (spam) klasörüne bakın.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <Body>Kayıtlı e-posta adresinizi girin; şifre sıfırlama bağlantısı gönderelim.</Body>
        <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <ErrorText message={error} />
        <Button title="Bağlantı gönder" onPress={send} loading={busy} disabled={!email.includes('@')} />
      </Card>
    </Screen>
  );
}
