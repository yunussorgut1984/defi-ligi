// YALNIZCA TEST ORTAMI: defi-test projesine sahte oyuncular ekler.
// Kullanım: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/seed-test.mjs
// Kullanıcılar: test01@defiligi.test … test12@defiligi.test, şifre: Test1234!
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error('SUPABASE_URL ve SUPABASE_SECRET_KEY gerekli');
if (!url.includes('urkhpxctldjsdppvgrkk')) throw new Error('Bu betik yalnızca test projesinde çalışır.');

const admin = createClient(url, secret, { auth: { persistSession: false } });
const NAMES = ['Ahmet Yılmaz', 'Mehmet Kaya', 'Ayşe Demir', 'Fatma Çelik', 'Can Şahin', 'Elif Arslan', 'Burak Koç', 'Zeynep Aydın', 'Emre Öztürk', 'Selin Kılıç', 'Mert Aslan', 'Deniz Kurt'];

for (let i = 0; i < NAMES.length; i++) {
  const n = String(i + 1).padStart(2, '0');
  const { error } = await admin.auth.admin.createUser({
    email: `test${n}@defiligi.test`,
    password: 'Test1234!',
    email_confirm: true,
    user_metadata: { full_name: NAMES[i], phone: `0532000${n}${n}`, kvkk_version: 'v1-taslak' },
  });
  if (error && !/already/i.test(error.message)) throw error;
  console.log(error ? `zaten var: test${n}` : `eklendi: test${n} ${NAMES[i]}`);
}
