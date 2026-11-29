// Hesap silme (CLAUDE.md 9 — Apple App Store zorunluluğu).
// 1) Oyuncu kaydını anonimleştirir (delete_my_account: sıralamadan çıkarır, iletişim bilgilerini siler).
// 2) Supabase Auth kullanıcısını (e-posta, şifre) kalıcı olarak siler.
// Yalnızca giriş yapmış kullanıcı kendi hesabını silebilir; tam yetkili anahtar yalnızca bu sunucu fonksiyonunda bulunur.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Yalnızca POST' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'Giriş yapılmamış.' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // Kullanıcının kendi yetkisiyle (RLS ve RPC kontrolleri geçerli)
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: 'Oturum geçersiz.' }, 401);

  const { error: rpcError } = await userClient.rpc('delete_my_account');
  if (rpcError) return json({ error: rpcError.message }, 400);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { error: deleteError } = await admin.auth.admin.deleteUser(userData.user.id);
  if (deleteError) {
    console.error('auth kullanıcısı silinemedi', userData.user.id, deleteError.message);
    return json({ error: 'Oyuncu kaydınız silindi ancak giriş hesabı silinemedi. Lütfen lig yönetimine bildirin.' }, 500);
  }
  return json({ ok: true });
});
