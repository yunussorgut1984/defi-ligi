import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Screen, theme } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setError(null);
    setBusy(true);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (e) {
      setError(
        e.code === 'email_not_confirmed'
          ? 'E-posta adresiniz henüz doğrulanmadı. Gelen kutunuzdaki bağlantıya tıklayın.'
          : 'E-posta veya şifre hatalı.',
      );
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ alignItems: 'center', paddingTop: 48, paddingBottom: 16, gap: 6 }}>
          <Text style={{ fontSize: 44 }} accessibilityElementsHidden>
            🎾
          </Text>
          <Text style={{ fontSize: 30, fontWeight: '800', color: theme.primary }}>Defi Ligi</Text>
          <Body muted>Tenis merdiven ligi</Body>
        </View>
        <Card>
          <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={signIn} />
          <ErrorText message={error} />
          <Button title="Giriş Yap" onPress={signIn} loading={busy} disabled={!email || !password} />
          <Button variant="ghost" title="Şifremi unuttum" onPress={() => router.push('/sifremi-unuttum')} />
        </Card>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Body muted>Hesabınız yok mu?</Body>
          <Button variant="secondary" title="Kayıt Ol" onPress={() => router.push('/kayit')} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
