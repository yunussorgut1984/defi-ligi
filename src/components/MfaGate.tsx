/**
 * Yönetici ekranlarının kapısı: lig ayarında açıksa iki aşamalı giriş (TOTP) istenir (CLAUDE.md 7.5; varsayılan kapalı).
 * - Doğrulama uygulaması kurulmamışsa: kurulum (gizli anahtar + uygulamada aç).
 * - Kuruluysa ve bu oturumda doğrulanmadıysa: 6 haneli kod sorulur.
 * Sunucu da her yönetici işleminde aal2 kontrol eder; bu ekran yalnızca kullanıcıyı yönlendirir.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Linking, Platform, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Loading, Screen, Title, theme } from '@/components/ui';
import { useLeague } from '@/lib/league';
import { supabase } from '@/lib/supabase';

type State =
  | { kind: 'loading' }
  | { kind: 'ok' }
  | { kind: 'verify'; factorId: string }
  | { kind: 'enroll' }
  | { kind: 'enrolling'; factorId: string; secret: string; uri: string; qr: string };

/** Lig ayarında iki aşamalı giriş kapalıysa (varsayılan) doğrudan içeriği gösterir. */
export function MfaGate({ children }: { children: ReactNode }) {
  const { settings } = useLeague();
  if (!settings) return <Loading />;
  if (!settings.require_admin_mfa) return <>{children}</>;
  return <RequiredMfaGate>{children}</RequiredMfaGate>;
}

function RequiredMfaGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === 'aal2') return setState({ kind: 'ok' });
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.totp.find((f) => f.status === 'verified');
    setState(verified ? { kind: 'verify', factorId: verified.id } : { kind: 'enroll' });
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  async function startEnroll() {
    setError(null);
    setBusy(true);
    // Yarım kalmış (doğrulanmamış) kurulumları temizle
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const f of factors?.all ?? []) {
      if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Defi Ligi ${Date.now()}` });
    setBusy(false);
    if (e || !data) return setError('Kurulum başlatılamadı. Lütfen tekrar deneyin.');
    setState({ kind: 'enrolling', factorId: data.id, secret: data.totp.secret, uri: data.totp.uri, qr: data.totp.qr_code });
  }

  async function verify(factorId: string) {
    setError(null);
    setBusy(true);
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (e) return setError('Kod hatalı veya süresi geçmiş. Uygulamadaki güncel kodu girin.');
    setCode('');
    await check();
  }

  if (state.kind === 'loading') return <Loading />;
  if (state.kind === 'ok') return <>{children}</>;

  return (
    <Screen>
      <Card>
        <Title>İki aşamalı giriş</Title>
        <Body>
          Yönetici yetkisi sınırsız olduğu için yönetici işlemleri, şifrenize ek olarak doğrulama uygulamasındaki (Google Authenticator, Microsoft
          Authenticator vb.) 6 haneli kodla korunur.
        </Body>
      </Card>

      {state.kind === 'enroll' && (
        <Card>
          <Body>Henüz doğrulama uygulaması kurmadınız. Telefonunuza bir doğrulama uygulaması yükleyin ve kuruluma başlayın.</Body>
          <Button title="Kuruluma başla" onPress={startEnroll} loading={busy} />
        </Card>
      )}

      {state.kind === 'enrolling' && (
        <Card>
          <Body>1. Doğrulama uygulamasına Defi Ligi hesabını ekleyin:</Body>
          {Platform.OS === 'web' ? (
            // Bilgisayarda: telefondaki doğrulama uygulamasıyla bu QR kodunu okutun
            <Image source={{ uri: state.qr }} style={{ width: 200, height: 200, alignSelf: 'center', backgroundColor: '#fff' }} accessibilityLabel="Doğrulama QR kodu" />
          ) : (
            <Button variant="secondary" title="Doğrulama uygulamasında aç" onPress={() => Linking.openURL(state.uri)} />
          )}
          <Body muted>
            {Platform.OS === 'web' ? 'Okutamazsanız' : 'Açılmazsa'} uygulamada "kurulum anahtarı gir" seçeneğine şu anahtarı yazın:
          </Body>
          <Text selectable style={{ fontFamily: 'monospace', fontSize: 16, color: theme.text, letterSpacing: 1 }}>
            {state.secret}
          </Text>
          <Body>2. Uygulamada görünen 6 haneli kodu girin:</Body>
          <Field label="Doğrulama kodu" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
          <ErrorText message={error} />
          <Button title="Doğrula ve etkinleştir" onPress={() => verify(state.factorId)} loading={busy} disabled={code.trim().length !== 6} />
        </Card>
      )}

      {state.kind === 'verify' && (
        <Card>
          <Body>Doğrulama uygulamanızdaki Defi Ligi kodunu girin:</Body>
          <Field label="Doğrulama kodu" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoFocus />
          <ErrorText message={error} />
          <Button title="Doğrula" onPress={() => verify(state.factorId)} loading={busy} disabled={code.trim().length !== 6} />
          <View style={{ height: 4 }} />
          <Body muted>Telefonunuzu kaybettiyseniz başka bir yönetici veya Supabase panelinden doğrulama uygulamanız sıfırlanabilir.</Body>
        </Card>
      )}
    </Screen>
  );
}
