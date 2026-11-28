/**
 * Sunucu fonksiyonları (RPC). Tüm yazma işlemleri buradan geçer; kurallar sunucuda uygulanır.
 * Hata mesajları sunucudan Türkçe gelir ve doğrudan kullanıcıya gösterilir.
 */
import { supabase } from './supabase';
import type { Database } from './database.types';

type Fns = Database['public']['Functions'];

export class ApiError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

export async function call<K extends keyof Fns>(fn: K, args?: Fns[K]['Args']): Promise<Fns[K]['Returns']> {
  // Tip parametreleri her RPC için ayrı ayrı çözümlenir; burada genel çağrı yapıyoruz.
  const { data, error } = await (supabase.rpc as (f: string, a?: object) => ReturnType<typeof supabase.rpc>)(fn, args ?? {});
  if (error) {
    throw new ApiError(
      error.code === 'P0001' ? error.message : 'Bir hata oluştu. Lütfen tekrar deneyin.',
      error.hint ?? error.code,
    );
  }
  return data as Fns[K]['Returns'];
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Bir hata oluştu.';
}
