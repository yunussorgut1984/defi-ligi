import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Screen, Title, theme } from '@/components/ui';
import { KVKK_VERSION } from '@/lib/kvkk';
import { EMAIL_CONFIRMED_URL } from '@/lib/links';
import { supabase } from '@/lib/supabase';

export default function SignUpScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function signUp() {
    setError(null);
    if (password.length < 8) return setError('Şifre en az 8 karakter olmalı.');
    setBusy(true);
    const { error: e } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim(), phone: phone.trim(), kvkk_version: KVKK_VERSION },
        // Doğrulamadan sonra "Hesabınız doğrulandı" sayfası açılır (docs/dogrulandi.html)
        emailRedirectTo: EMAIL_CONFIRMED_URL,
      },
    });
    setBusy(false);
    if (e) {
      setError(e.code === 'user_already_exists' ? 'Bu e-posta ile zaten bir hesap var.' : `Kayıt yapılamadı: ${e.message}`);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <Screen>
        <Card>
          <Title>Neredeyse tamam!</Title>
          <Body>
            {email} adresine bir doğrulama e-postası gönderdik. Bağlantıya tıkladıktan sonra giriş yapabilirsiniz.
          </Body>
          <Body muted>Giriş yaptıktan sonra hesabınız yönetici onayına gönderilir; onaylanınca lige dahil olursunuz.</Body>
          <Button title="Giriş ekranına dön" onPress={() => router.back()} />
        </Card>
      </Screen>
    );
  }

  const valid = fullName.trim().length > 1 && email.includes('@') && password.length >= 8 && consent;

  return (
    <Screen>
      <Card>
        <Field label="Ad Soyad" value={fullName} onChangeText={setFullName} autoComplete="name" textContentType="name" />
        <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Telefon (rakiplerinizin size ulaşması için)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="05xx xxx xx xx" />
        <Field label="Şifre (en az 8 karakter)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          onPress={() => setConsent(!consent)}
          style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: theme.primary,
              backgroundColor: consent ? theme.primary : '#fff',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {consent && <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text>}
          </View>
          <Text style={{ flex: 1, color: theme.text, lineHeight: 20 }}>
            <Link href="/kvkk" style={{ color: theme.primary, fontWeight: '700' }}>
              KVKK Aydınlatma Metni
            </Link>
            'ni okudum; kişisel verilerimin lig yönetimi amacıyla işlenmesini kabul ediyorum.
          </Text>
        </Pressable>

        <ErrorText message={error} />
        <Button title="Kayıt Ol" onPress={signUp} loading={busy} disabled={!valid} />
      </Card>
    </Screen>
  );
}
