import { Stack } from 'expo-router';
import { MfaGate } from '@/components/MfaGate';
import { theme } from '@/components/ui';

/** Yönetici ekranları: hepsi iki aşamalı giriş kapısının arkasında. */
export default function AdminLayout() {
  return (
    <MfaGate>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.primary },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: theme.bg },
          headerBackTitle: 'Geri',
        }}
      >
        <Stack.Screen name="basvurular" options={{ title: 'Kayıt Başvuruları' }} />
        <Stack.Screen name="oyuncular" options={{ title: 'Oyuncular' }} />
        <Stack.Screen name="oyuncu/[id]" options={{ title: 'Oyuncu' }} />
        <Stack.Screen name="yeni-oyuncu" options={{ title: 'Yeni Oyuncu' }} />
        <Stack.Screen name="defiler" options={{ title: 'Defiler' }} />
        <Stack.Screen name="defi/[id]" options={{ title: 'Defi' }} />
        <Stack.Screen name="yeni-defi" options={{ title: 'Defi Oluştur' }} />
        <Stack.Screen name="ayarlar" options={{ title: 'Lig Ayarları' }} />
        <Stack.Screen name="kayitlar" options={{ title: 'İşlem Kayıtları' }} />
        <Stack.Screen name="duyuru" options={{ title: 'Duyurular' }} />
        <Stack.Screen name="disa-aktar" options={{ title: "Excel'e Aktar" }} />
        <Stack.Screen name="istatistik" options={{ title: 'Lig İstatistikleri' }} />
        <Stack.Screen name="ice-aktar" options={{ title: 'Sıralama Yükle' }} />
      </Stack>
    </MfaGate>
  );
}
