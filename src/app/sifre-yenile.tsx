import { router } from 'expo-router';
import { useState } from 'react';
import { Body, Button, Card, ErrorText, Field, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/** E-postadaki şifre sıfırlama bağlantısıyla açılır; oturum RecoveryLinkHandler tarafından kurulmuştur. */
export default function ResetPasswordScreen() {
  const { session } = useAuth();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!session) {
    return (
      <Screen>
        <Card>
          <Title>Bağlantı geçersiz</Title>
          <Body>Şifre sıfırlama bağlantısının süresi dolmuş veya daha önce kullanılmış olabilir. Lütfen yeniden isteyin.</Body>
          <Button title="Şifremi unuttum" onPress={() => router.replace('/sifremi-unuttum')} />
        </Card>
      </Screen>
    );
  }

  async function save() {
    if (password.length < 8) return setError('Şifre en az 8 karakter olmalı.');
    if (password !== again) return setError('Şifreler aynı değil.');
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (e) return setError(e.code === 'same_password' ? 'Yeni şifre eskisiyle aynı olamaz.' : 'Şifre değiştirilemedi. Lütfen tekrar deneyin.');
    setDone(true);
  }

  return (
    <Screen>
      <Card>
        {done ? (
          <>
            <Title>Şifreniz değiştirildi ✅</Title>
            <Button title="Devam" onPress={() => router.replace('/')} />
          </>
        ) : (
          <>
            <Title>Yeni şifre belirleyin</Title>
            <Field label="Yeni şifre (en az 8 karakter)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
            <Field label="Yeni şifre (tekrar)" value={again} onChangeText={setAgain} secureTextEntry autoComplete="new-password" />
            <ErrorText message={error} />
            <Button title="Şifreyi kaydet" onPress={save} loading={busy} disabled={!password || !again} />
          </>
        )}
      </Card>
    </Screen>
  );
}
