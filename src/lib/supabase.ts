import 'react-native-get-random-values';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as aesjs from 'aes-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import type { Database } from './database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
if (!url || !key) throw new Error('EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY tanımlı değil (.env.local).');

/**
 * Oturum bilgisi telefonda şifreli saklanır: AES anahtarı SecureStore'da (Keychain/Keystore),
 * şifreli oturum AsyncStorage'da (SecureStore 2 KB sınırı nedeniyle). Yönetici yetkisi sınırsız olduğu için önemli.
 */
class LargeSecureStore {
  private async encrypt(storageKey: string, value: string) {
    const encryptionKey = crypto.getRandomValues(new Uint8Array(256 / 8));
    const cipher = new aesjs.ModeOfOperation.ctr(encryptionKey, new aesjs.Counter(1));
    const encrypted = cipher.encrypt(aesjs.utils.utf8.toBytes(value));
    await SecureStore.setItemAsync(storageKey, aesjs.utils.hex.fromBytes(encryptionKey));
    return aesjs.utils.hex.fromBytes(encrypted);
  }

  private async decrypt(storageKey: string, value: string) {
    const encryptionKeyHex = await SecureStore.getItemAsync(storageKey);
    if (!encryptionKeyHex) return null;
    const cipher = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(encryptionKeyHex), new aesjs.Counter(1));
    return aesjs.utils.utf8.fromBytes(cipher.decrypt(aesjs.utils.hex.toBytes(value)));
  }

  async getItem(storageKey: string) {
    const encrypted = await AsyncStorage.getItem(storageKey);
    return encrypted ? this.decrypt(storageKey, encrypted) : null;
  }

  async setItem(storageKey: string, value: string) {
    await AsyncStorage.setItem(storageKey, await this.encrypt(storageKey, value));
  }

  async removeItem(storageKey: string) {
    await AsyncStorage.removeItem(storageKey);
    await SecureStore.deleteItemAsync(storageKey);
  }
}

const isWeb = Platform.OS === 'web';

export const supabase = createClient<Database>(url, key, {
  auth: {
    // Web (yalnızca geliştirme önizlemesi): tarayıcı localStorage.
    storage: isWeb ? undefined : new LargeSecureStore(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

if (!isWeb) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
